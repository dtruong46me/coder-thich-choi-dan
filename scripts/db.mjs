// Database tasks. Every command reads DATABASE_URL from .env.local (or the shell).
//
//   npm run db:migrate                 apply new files in db/migrations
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
const TABLES = ["collections", "tags", "posts", "post_revisions", "post_tags", "comments", "likes", "settings", "sessions"];
const SERIAL_TABLES = ["collections", "tags", "posts", "comments"];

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

async function load(client, data, replace) {
  if (data?.format !== "ctcd-export") throw new Error("This file is not an export from `npm run db:export`.");
  const { rows } = await client.query("SELECT count(*)::int AS n FROM posts");
  if (rows[0].n > 0 && !replace) {
    throw new Error("The target database already has posts. Add --replace to overwrite everything in it.");
  }
  await client.query("BEGIN");
  try {
    await client.query(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`);
    for (const t of TABLES) {
      for (const row of data.tables[t] ?? []) {
        const cols = Object.keys(row);
        // jsonb values go in as JSON text; pg would otherwise turn arrays into Postgres arrays
        // (timestamps arrive as ISO strings from the JSON file, which Postgres accepts)
        const values = cols.map((c) => (row[c] !== null && typeof row[c] === "object" ? JSON.stringify(row[c]) : row[c]));
        await client.query(
          `INSERT INTO ${t} (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")})`,
          values,
        );
      }
      console.log(`  ${t}: ${(data.tables[t] ?? []).length} rows`);
    }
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
      console.log(readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(0, 14).join("\n"));
      process.exitCode = command ? 1 : 0;
  }
}

main().catch((error) => {
  console.error(`\n✗ ${error.message}`);
  process.exit(1);
});
