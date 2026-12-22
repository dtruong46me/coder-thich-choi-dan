import { createRequire } from "node:module";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { existsSync, readFileSync, readdirSync, renameSync, mkdtempSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import assert from "node:assert/strict";

// Run against a local production build. Only synthetic fixtures in RAM.
Object.assign(process.env, {
  NODE_ENV: "production", OWNER_EMAIL: "owner@example.test", DATABASE_SSL: "false",
  DATABASE_URL: "postgresql://notebook@127.0.0.1:15439/notebook",
});
const require = createRequire(resolve("package.json"));
const db = await PGlite.create();
for (const dir of ["db/migrations", "db/seed"]) {
  for (const file of readdirSync(dir).filter(f => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve(dir, file), "utf8"));
  }
}
// Different slugs and timestamps force per-article cache misses.
await db.exec(`
  WITH copies AS (
    INSERT INTO posts(slug, title, body_md, status, published_at)
    SELECT 'bench-' || i, 'Sample ' || i, src.body_md, 'published',
           timestamp '2030-01-01' + i * interval '1 day'
    FROM generate_series(1, 30) i
    CROSS JOIN (SELECT body_md FROM live_posts WHERE listed ORDER BY published_at DESC LIMIT 1) src
    RETURNING id, title, body_md
  )
  INSERT INTO published_posts(post_id,title,excerpt,body_md)
  SELECT id,title,'',body_md FROM copies
`);
const socket = new PGLiteSocketServer({ db, port: 15439, host: "127.0.0.1", maxConnections: 100 });
await socket.start();
let sql = 0;
const pool = require("pg").Pool.prototype;
const query = pool.query;
pool.query = function(...args) {
  sql++;
  return query.apply(this, args);
};
// Keep fixtures out of the developer's Next data cache. Run with no other server on this build.
const cache = resolve("apps/web/.next/cache/fetch-cache");
const scratch = mkdtempSync(resolve("apps/web/.next/bench-"));
const saved = resolve(scratch, "saved");
if (existsSync(cache)) renameSync(cache, saved);
process.on("exit", () => {
  if (existsSync(cache)) renameSync(cache, resolve(scratch, "fixtures"));
  if (existsSync(saved)) renameSync(saved, cache);
});
const app = require("next")({ dev: false, dir: "./apps/web" });
await app.prepare();
assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
process.on("uncaughtException", error => { console.error(error); process.exit(1); });
const server = createServer(app.getRequestHandler());
await new Promise(r => server.listen(0, "127.0.0.1", r));
const root = "http://127.0.0.1:" + server.address().port;
const posts = Array.from({ length: 30 }, (_, i) => "/blog/bench-" + (30 - i));
async function sample(path) {
  sql = 0;
  const start = performance.now();
  const res = await fetch(root + path, { headers: { RSC: "1" } });
  const body = await res.text();
  const ms = performance.now() - start;
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/x-component/);
  assert(!body.includes("NEXT_HTTP_ERROR_FALLBACK") && !body.includes(':E{"digest"'));
  if (path.startsWith("/blog/bench-")) {
    const id = Number(path.split("-").pop());
    assert(body.includes("Sample " + id) && body.includes("CopyLinkButton"));
    if (id > 1) assert(body.includes("/blog/bench-" + (id - 1)));
    assert(!body.includes("Open in the editor"));
  }
  return { ms, sql, bytes: Buffer.byteLength(body) };
}
async function measure(label, paths) {
  const samples = [];
  for (const path of paths) samples.push(await sample(path));
  const times = samples.map(r => r.ms).sort((a,b) => a-b);
  const percentile = p => times[Math.ceil(p * times.length) - 1].toFixed(2);
  const mean = key => samples.reduce((n,r) => n+r[key],0) / samples.length;
  console.log(label, "p50/p95 ms, SQL, bytes", percentile(.5), percentile(.95), mean("sql"), Math.round(mean("bytes")));
}
await measure("first list", ["/blog"]);
await measure("new articles", posts);
await measure("repeat articles", [...posts, ...posts]);
await measure("repeat list", Array(60).fill("/blog"));
await measure("home", ["/"]);
await measure("repeat home", Array(60).fill("/"));
if (process.argv.includes("--browser")) {
  const { chromium } = createRequire(import.meta.url)("../.data/nav-tools/node_modules/playwright-core");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    await page.route("**/*", route => route.request().url().startsWith(root + "/") ? route.continue() : route.abort());
    const groups = [[], []];
    for (let i = 0; i < 22; i++) {
      await page.mouse.move(1, 1);
      await page.goto(root + "/blog");
      const link = page.locator('a.post-row[href="/blog/bench-30"]').first();
      await link.waitFor({ timeout: 5000 });
      await page.waitForTimeout(300);
      if (i % 2) await link.hover();
      await page.waitForTimeout(250);
      const ms = await link.evaluate(el => new Promise((done, fail) => {
        const start = performance.now();
        const timer = setTimeout(() => fail(Error("Article did not render")), 4000);
        const check = () => {
          const title = document.querySelector("article h1");
          if (title?.textContent === "Sample 30" && title.getBoundingClientRect().height) {
            clearTimeout(timer);
            done(performance.now() - start);
          } else requestAnimationFrame(check);
        };
        el.click();
        requestAnimationFrame(check);
      }));
      if (i >= 2) groups[i % 2].push(Math.round(ms));
    }
    console.log("Click to article heading (ms), direct / hover", JSON.stringify(groups));
  } finally {
    await browser.close();
  }
}
server.close();
await socket.stop();
await db.close();
process.exit(0);
