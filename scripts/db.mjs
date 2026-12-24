// Database tasks. Every command reads DATABASE_URL from .env.local (or the shell).
//
//   npm run db:migrate                 apply new files in db/migrations
//   node scripts/db.mjs deploy         the same, but only in a Vercel production build
//   npm run db:seed                    load db/seed/*.sql when the database has no posts
//   npm run db:reset -- --yes          drop everything, migrate, seed (local databases only)
//   npm run db:status                  applied migrations and row counts
//   npm run db:export [-- file.json]   dump every table to JSON (default: backups/<time>.json)
//   npm run db:import -- file.json [--replace]
//                                      load a JSON dump; --replace empties the tables first
//   npm run db:push -- --to <url> [--replace]
//                                      copy this database to another one (e.g. production):
//                                      migrates the target, then imports everything
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { connect, isLocalUrl, loadEnv, redact, root } from "./lib/env.mjs";

loadEnv();

// Tables in foreign-key order (parents first).
const TABLES = ["collections", "tags", "post_types", "posts", "published_posts", "post_tags", "comments", "likes", "settings", "team_owner", "team_roles", "team_members", "sessions"];
const SERIAL_TABLES = ["collections", "tags", "post_types", "posts", "comments"];

const [command, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith("--")));
const args = rest.filter((a, i) => !a.startsWith("--") && rest[i - 1] !== "--to");
const flagValue = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

const sqlFiles = (dir) =>
  readdirSync(root + dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((name) => ({ name, sql: readFileSync(`${root}${dir}/${name}`, "utf8") }));

async function migrate(client) {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  let applied = 0;
  for (const { name, sql } of sqlFiles("db/migrations")) {
    if (done.has(name)) continue;
    await client.query("BEGIN");
    try {
      // Two deployments can build at once: the second waits here, then finds the work done.
      await client.query("SELECT pg_advisory_xact_lock(hashtext('ctcd_migrate'))");
      if ((await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [name])).rowCount) {
        await client.query("COMMIT");
        continue;
      }
      if (name === "004_team_access.sql" || name === "006_transferable_owner.sql") {
        const legacy = (process.env.ADMIN_EMAILS ?? "").split(",").map((address) => address.trim().toLowerCase()).filter(Boolean);
        const owner = process.env.OWNER_EMAIL?.trim().toLowerCase() || legacy[0];
        if (name === "004_team_access.sql") {
          await client.query("SELECT set_config('ctcd.legacy_admin_emails', $1, true)", [legacy.filter((address) => address !== owner).join(",")]);
        } else {
          await client.query("SELECT set_config('ctcd.bootstrap_owner_email', $1, true)", [owner ?? ""]);
        }
      }
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`  applied ${name}`);
      applied++;
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${name} failed: ${error.message}`);
    }
  }
  console.log(applied ? `Migrated (${applied} new).` : "Schema is up to date.");
}

async function seed(client) {
  const { rows } = await client.query("SELECT count(*)::int AS n FROM posts");
  if (rows[0].n > 0) {
    console.log("The database already has posts; seed skipped. Use `npm run db:reset -- --yes` to start over.");
    return;
  }
  await client.query("BEGIN");
  try {
    for (const { name, sql } of sqlFiles("db/seed")) {
      await client.query(sql);
      console.log(`  loaded ${name}`);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw new Error(`Seed failed: ${error.message}`);
  }
  console.log("Sample content is ready.");
}

async function dump(client) {
  const tables = {};
  for (const t of TABLES) tables[t] = (await client.query(`SELECT * FROM ${t}`)).rows;
  return { format: "ctcd-export", version: 1, exportedAt: new Date().toISOString(), tables };
}

function flattenImportedCollections(collections) {
  const byId = new Map(collections.map((collection) => [collection.id, collection]));
  return collections.map(({ parent_id, ...collection }) => {
    const seen = new Set([collection.id]);
    while (parent_id != null && collection.visibility !== "private") {
      const parent = byId.get(parent_id);
      if (!parent || seen.has(parent_id)) {
        throw new Error(`Invalid collection ancestry for ${collection.slug}.`);
      }
      seen.add(parent_id);
      collection.visibility = parent.visibility;
      parent_id = parent.parent_id;
    }
    return collection;
  });
}

// Exports from before migration 010 have these ids instead of names.
const OLD_TYPES = { article: "Technical article", tutorial: "Tutorial", essay: "Personal essay", note: "Note" };

function normalizeImportedTables(tables) {
  const posts = tables.posts ?? [];
  const liveVersions = new Map(posts.map((post) => [post.id, post.live_version]));
  const published = tables.published_posts ?? (tables.post_revisions ?? [])
    .filter((row) => liveVersions.get(row.post_id) === row.version)
    .map(({ version, published_at, ...row }) => row);
  return {
    ...tables,
    collections: flattenImportedCollections(tables.collections ?? []),
    posts: posts.map(({ live_version, ...post }) => ({ ...post, type: (!tables.post_types && OLD_TYPES[post.type]) || post.type })),
    published_posts: published,
  };
}

async function load(client, data, replace) {
  if (data?.format !== "ctcd-export") throw new Error("This file is not an export from `npm run db:export`.");
  const tables = normalizeImportedTables(data.tables);
  const { rows } = await client.query("SELECT count(*)::int AS n FROM posts");
  if (rows[0].n > 0 && !replace) {
    throw new Error("The target database already has posts. Add --replace to overwrite everything in it.");
  }
  await client.query("BEGIN");
  try {
    const importedTables = TABLES.filter((table) => !["post_types", "team_owner", "team_roles", "team_members"].includes(table) || data.tables[table] !== undefined);
    await client.query(`TRUNCATE ${importedTables.join(", ")} RESTART IDENTITY CASCADE`);
    if (!tables.team_roles && tables.team_members?.length) {
      const editor = ["write_posts", "manage_posts", "publish_posts", "delete_posts", "private_posts", "read_diary", "manage_diary"];
      const legacy = [
        ["writer", "Writer", ["write_posts"]],
        ["editor", "Editor", editor],
        ["admin", "Admin", [...editor, "manage_collections", "moderate_comments", "manage_settings"]],
      ];
      const needed = new Set(tables.team_members.map(({ role }) => role));
      for (const [id, name, permissions] of legacy.filter(([id]) => needed.has(id))) {
        const collision = (await client.query("SELECT 1 FROM team_roles WHERE lower(name) = lower($1) AND id <> $2", [name, id])).rowCount;
        await client.query("INSERT INTO team_roles (id, name, permissions) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING",
          [id, collision ? `Legacy ${name} (${id})` : name, permissions]);
      }
    }
    for (const t of importedTables) {
      const rows = tables[t] ?? [];
      for (const row of rows) {
        const cols = Object.keys(row);
        // jsonb values go in as JSON text; pg would otherwise turn arrays into Postgres arrays
        // (timestamps arrive as ISO strings from the JSON file, which Postgres accepts)
        const values = cols.map((c) => (
          t === "team_roles" && c === "permissions" ? row[c]
            : row[c] !== null && typeof row[c] === "object" ? JSON.stringify(row[c]) : row[c]
        ));
        await client.query(
          `INSERT INTO ${t} (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
          values,
        );
      }
      console.log(`  ${t}: ${rows.length} rows`);
    }
    await client.query("INSERT INTO team_owner (singleton) VALUES (true) ON CONFLICT (singleton) DO NOTHING");
    for (const t of SERIAL_TABLES) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence('${t}', 'id'), coalesce(max(id), 1), max(id) IS NOT NULL) FROM ${t}`,
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}
async function main() {
  switch (command) {
    case "migrate": {
      const c = await connect();
      await migrate(c);
      return c.end();
    }
    case "deploy": {
      // Previews may share the production database, so only a production build changes it.
      if (process.env.VERCEL_ENV !== "production") return console.log("Not a production deployment: migrations skipped.");
      const c = await connect();
      await migrate(c);
      return c.end();
    }
    case "seed": {
      const c = await connect();
      await seed(c);
      return c.end();
    }
    case "reset": {
      const url = process.env.DATABASE_URL ?? "";
      if (!flags.has("--yes")) throw new Error("This deletes every row. Run `npm run db:reset -- --yes` to confirm.");
      if (!isLocalUrl(url) && !flags.has("--allow-remote")) {
        throw new Error(`Refusing to reset a non-local database (${redact(url)}). Add --allow-remote if you really mean it.`);
      }
      const c = await connect();
      await c.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log("Dropped all tables.");
      await migrate(c);
      await seed(c);
      return c.end();
    }
    case "status": {
      const c = await connect();
      console.log(`Database: ${redact(process.env.DATABASE_URL)}`);
      const exists = (await c.query("SELECT to_regclass('schema_migrations') AS t")).rows[0].t;
      if (!exists) {
        console.log("No migrations applied yet. Run `npm run db:migrate`.");
        return c.end();
      }
      const applied = (await c.query("SELECT name, applied_at FROM schema_migrations ORDER BY name")).rows;
      const pending = sqlFiles("db/migrations").filter((f) => !applied.some((a) => a.name === f.name));
      for (const a of applied) console.log(`  ✓ ${a.name}  (${a.applied_at.toISOString().slice(0, 16)})`);
      for (const p of pending) console.log(`  · ${p.name}  (pending)`);
      for (const t of TABLES) {
        const n = (await c.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n;
        console.log(`  ${t.padEnd(16)} ${n}`);
      }
      return c.end();
    }
    case "export": {
      const c = await connect();
      const data = await dump(c);
      await c.end();
      const file = args[0] ?? `backups/${new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16)}.json`;
      mkdirSync(root + file.replace(/[^/\\]*$/, ""), { recursive: true });
      writeFileSync(root + file, JSON.stringify(data, null, 2), { mode: 0o600 });
      console.log(`Exported to ${file}`);
      return;
    }
    case "import": {
      if (!args[0]) throw new Error("Usage: npm run db:import -- <file.json> [--replace]");
      const data = JSON.parse(readFileSync(args[0], "utf8"));
      const c = await connect();
      await migrate(c);
      await load(c, data, flags.has("--replace"));
      await c.end();
      console.log("Import finished.");
      return;
    }
    case "push": {
      const target = flagValue("--to") ?? process.env.PUSH_DATABASE_URL;
      if (!target) throw new Error("Usage: npm run db:push -- --to <postgres-url> [--replace]  (or set PUSH_DATABASE_URL)");
      if (target === process.env.DATABASE_URL) throw new Error("Source and target are the same database.");
      const from = await connect();
      const data = await dump(from);
      await from.end();
      console.log(`Pushing ${redact(process.env.DATABASE_URL)} → ${redact(target)}`);
      const to = await connect(target);
      await migrate(to);
      await load(to, data, flags.has("--replace"));
      await to.end();
      console.log("Push finished. Remember to refresh the public site cache (it refreshes by itself within 5 minutes).");
      return;
    }
    default:
      console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(0, 15).join("\n"));
      process.exitCode = command ? 1 : 0;
  }
}

main().catch((error) => {
  console.error(`\n✗ ${error.message}`);
  process.exit(1);
});
