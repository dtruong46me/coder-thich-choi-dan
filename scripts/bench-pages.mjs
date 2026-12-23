// Click-to-content time for the public site and the admin, in a real browser.
//
//   npm run build && node scripts/bench-pages.mjs [--net=120] [--db=4] [--rounds=5] [--only=admin|public] [--cold] [--serve]
//
// --net  simulated round trip browser <-> server (ms)
// --db   simulated round trip server <-> PostgreSQL (ms)
// --serve only start the server, for trying things by hand
// --cold no browser cache: the first visit after a deploy
//
// Runs the local production build against synthetic data in an in-memory PGlite; it
// never touches DATABASE_URL. Needs Playwright (global or local install) with Chromium.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const NET = Number(arg("net", 120));
const DB = Number(arg("db", 4));
const ROUNDS = Number(arg("rounds", 5));
const ONLY = arg("only", "");
const COLD = process.argv.includes("--cold");
const OWNER = "owner@example.test";
const BASE = Number(arg("port", 15440));
const [WEB_PORT, PG_PORT, PG_SLOW_PORT] = [BASE, BASE + 1, BASE + 2];
const root = `http://127.0.0.1:${WEB_PORT}`;

Object.assign(process.env, {
  NODE_ENV: "production", OWNER_EMAIL: OWNER, DATABASE_SSL: "false", WEB_URL: root,
  DATABASE_URL: `postgresql://notebook@127.0.0.1:${PG_SLOW_PORT}/notebook`,
});
const require = createRequire(resolve("package.json"));

// ---------------------------------------------------------------- fixtures
const db = await PGlite.create();
for (const dir of ["db/migrations", "db/seed"]) {
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve(dir, file), "utf8"));
  }
}
await db.exec(`
  WITH copies AS (
    INSERT INTO posts(slug, title, excerpt, body_md, status, published_at)
    SELECT 'bench-' || i, 'Sample ' || i, 'Excerpt ' || i, repeat(src.body_md || E'\\n\\n', 4), 'published',
           timestamp '2030-01-01' + i * interval '1 day'
    FROM generate_series(1, 60) i
    CROSS JOIN (SELECT body_md FROM live_posts WHERE listed ORDER BY published_at DESC LIMIT 1) src
    RETURNING id, title, excerpt, body_md
  )
  INSERT INTO published_posts(post_id, title, excerpt, body_md) SELECT id, title, excerpt, body_md FROM copies;
`);
const token = "bench-session-token";
await db.query("INSERT INTO sessions (id, email, name, picture, expires_at) VALUES ($1, $2, 'Bench', '', now() + interval '1 day')", [
  createHash("sha256").update(token).digest("hex"), OWNER,
]);
const pgSocket = new PGLiteSocketServer({ db, port: PG_PORT, host: "127.0.0.1", maxConnections: 100 });
await pgSocket.start();

/** TCP proxy that delays every chunk by half the round trip in each direction. */
function slowProxy(listen, target, rtt) {
  const delayed = (from, to) => {
    from.on("data", (chunk) => setTimeout(() => to.writable && to.write(chunk), rtt / 2));
    from.on("close", () => setTimeout(() => to.destroy(), rtt / 2));
    from.on("error", () => to.destroy());
  };
  const server = net.createServer((client) => {
    const upstream = net.connect(target, "127.0.0.1");
    client.setNoDelay(true);
    upstream.setNoDelay(true);
    delayed(client, upstream);
    delayed(upstream, client);
  });
  return new Promise((done) => server.listen(listen, "127.0.0.1", () => done(server)));
}
await slowProxy(PG_SLOW_PORT, PG_PORT, DB);

let sql = 0;
const proto = require("pg").Client.prototype;
const query = proto.query;
proto.query = function (...args) {
  sql++;
  return query.apply(this, args);
};

// Keep fixtures out of the developer's Next data cache.
const cache = resolve("apps/web/.next/cache/fetch-cache");
const scratch = mkdtempSync(resolve("apps/web/.next/bench-"));
if (existsSync(cache)) renameSync(cache, resolve(scratch, "saved"));
process.on("exit", () => {
  if (existsSync(cache)) renameSync(cache, resolve(scratch, "fixtures"));
  if (existsSync(resolve(scratch, "saved"))) renameSync(resolve(scratch, "saved"), cache);
});

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));

const app = require("next")({ dev: false, dir: "./apps/web" });
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await slowProxy(WEB_PORT, server.address().port, NET);

if (process.argv.includes("--serve")) {
  console.log(`${root} (session cookie: ctcd_session=${token}). Ctrl+C to stop.`);
  await new Promise(() => {});
}

// ---------------------------------------------------------------- browser
let playwright;
try { playwright = require("playwright"); } catch { playwright = require("playwright-core"); }
const browser = await playwright.chromium.launch();

const h1 = (text) => ({ selector: "h1", text });
const ADMIN = {
  start: "/admin",
  steps: [
    ["Dashboard → Posts", '.side-nav a[href="/admin/posts"]', "/admin/posts", h1("Posts")],
    ["Posts → Collections", '.side-nav a[href="/admin/collections"]', "/admin/collections", h1("Collections")],
    ["Collections → Comments", '.side-nav a[href="/admin/comments"]', "/admin/comments", h1("Comments")],
    ["Comments → Settings", '.side-nav a[href="/admin/settings"]', "/admin/settings", h1("Settings")],
    ["Settings → Dashboard", '.side-nav a[href="/admin"]', "/admin", h1("Good")],
    ["Dashboard → Posts (again)", '.side-nav a[href="/admin/posts"]', "/admin/posts", h1("Posts")],
    ["Posts → Edit post", "a.post-title", /^\/admin\/posts\/\d+$/, { selector: ".editor-head", text: "" }],
    ["Edit post → Posts", '.editor-head a[href="/admin/posts"]', "/admin/posts", h1("Posts")],
  ],
};
const PUBLIC = {
  start: "/",
  steps: [
    ["Home → Blog", '.nav a[href="/blog"]', "/blog", { selector: "a.post-row", text: "" }],
    ["Blog → Article", "a.post-row", /^\/blog\/bench-/, { selector: "article h1", text: "Sample" }],
    ["Article → Older post", ".more-posts a", /^\/blog\/bench-/, { selector: "article h1", text: "Sample" }],
    ["Article → Collections", '.nav a[href="/collections"]', "/collections", h1("Collections")],
    ["Collections → One", "a.coll-card", /^\/collections\/./, { selector: ".collection-detail h1", text: "" }],
    ["Collection → Diary", '.nav a[href="/diary"]', "/diary", h1("Diary")],
    ["Diary → About", '.nav a[href="/about"]', "/about", { selector: "main h1", text: "" }],
    ["About → Blog", '.nav a[href="/blog"]', "/blog", { selector: "a.post-row", text: "" }],
    ["Blog → Home", '.nav a[href="/"]', "/", { selector: ".home-feed", text: "" }],
  ],
};

/** Clicks and resolves with ms until the pathname and the real content of the next page are on screen. */
const clickAndWait = (el, { path, isRegex, want }) =>
  new Promise((done, fail) => {
    const matches = isRegex ? (p) => new RegExp(path).test(p) : (p) => p === path;
    const from = location.pathname;
    const previousTitle = document.querySelector("article h1")?.textContent;
    const before = document.querySelector(".main, #main")?.firstElementChild;
    let feedback = 0;
    const start = performance.now();
    const timer = setTimeout(() => fail(Error(`timeout ${from} → ${path}, at ${location.pathname}`)), 15000);
    const check = () => {
      const now = performance.now() - start;
      if (!feedback && (document.querySelector("[data-pending], .page-skeleton") || document.querySelector(".main, #main")?.firstElementChild !== before)) feedback = now;
      const target = document.querySelector(want.selector);
      if (location.pathname !== from && matches(location.pathname) && target?.getBoundingClientRect().height &&
          target.textContent.includes(want.text) && !(previousTitle && target.textContent === previousTitle)) {
        clearTimeout(timer);
        done([now, feedback || now]);
      } else requestAnimationFrame(check);
    };
    el.click();
    requestAnimationFrame(check);
  });

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const p95 = (xs) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * 0.95) - 1];

/** pause: ms between arriving and the next click; hover: ms the pointer rests on the link first. */
async function tour(label, { start, steps }, { signedIn, pause = 600, hover = 0 }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (signedIn) await context.addCookies([{ name: "ctcd_session", value: token, url: root }]);
  const page = await context.newPage();
  // Request interception turns the HTTP cache off, so every round downloads the JS again.
  if (COLD) await page.route("**/*", (route) => (route.request().url().startsWith(root + "/") ? route.continue() : route.abort()));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let requests = 0, bytes = 0;
  page.on("requestfinished", async (r) => {
    if (r.headers().rsc) { requests++; bytes += (await r.sizes().catch(() => null))?.responseBodySize ?? 0; }
  });
  const times = steps.map(() => []), seen = steps.map(() => []);
  sql = 0;
  for (let round = 0; round <= ROUNDS; round++) {
    if (round === 1) { sql = 0; requests = 0; bytes = 0; } // round 0 only warms the server
    await page.goto(root + start, { waitUntil: "load" });
    for (const [i, [, selector, path, want]] of steps.entries()) {
      await page.waitForTimeout(pause);
      const link = page.locator(selector).first();
      if (hover) { await link.hover(); await page.waitForTimeout(hover); } else await page.mouse.move(1, 1);
      const isRegex = path instanceof RegExp;
      const [ms, first] = await link.evaluate(clickAndWait, { path: isRegex ? path.source : path, isRegex, want });
      if (round) { times[i].push(ms); seen[i].push(first); }
    }
  }
  console.log(`\n## ${label} (net ${NET} ms, db ${DB} ms, pause ${pause} ms, hover ${hover} ms)`);
  console.log("| Step | content p50 | p95 | first change p50 |\n|---|---:|---:|---:|");
  steps.forEach(([name], i) => console.log(`| ${name} | ${Math.round(median(times[i]))} | ${Math.round(p95(times[i]))} | ${Math.round(median(seen[i]))} |`));
  console.log(`| **All** | **${Math.round(median(times.flat()))}** | ${Math.round(p95(times.flat()))} | ${Math.round(median(seen.flat()))} |`);
  console.log(`per round: ${(sql / ROUNDS).toFixed(1)} SQL, ${(requests / ROUNDS).toFixed(1)} RSC requests, ${Math.round(bytes / ROUNDS / 1024)} KB RSC`);
  assert.deepEqual(errors, []);
  await context.close();
}

if (ONLY !== "public") {
  await tour("Admin, no hover", ADMIN, { signedIn: true });
  await tour("Admin, hover 150", ADMIN, { signedIn: true, hover: 150 });
}
if (ONLY !== "admin") {
  await tour("Public visitor, no hover", PUBLIC, {});
  await tour("Public visitor, hover 150", PUBLIC, { hover: 150 });
  await tour("Public, signed in", PUBLIC, { signedIn: true });
}
await browser.close();
process.exit(0);
