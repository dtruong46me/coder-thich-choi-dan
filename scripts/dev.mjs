// `npm run dev`: starts the public site (:3000) and the admin (:3001) together, with
// prefixed output. Ctrl+C stops everything. To run only one: npm run dev:web / dev:admin.
//
// If DATABASE_URL points at this machine and nothing is listening there yet, it also
// starts the local PGlite database (scripts/local-db.mjs) and applies migrations and
// sample data, so one command is enough. Using Docker instead? Run `docker compose up -d`
// first and this step is skipped.
import { spawn, spawnSync } from "node:child_process";
import { dbAddress, isLocalUrl, loadEnv, portOpen, root } from "./lib/env.mjs";

loadEnv();
const reset = "\x1b[0m";
const children = [];
let stopping = false;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Run `npm run setup` first (see README).");
  process.exit(1);
}

function run(name, color, command, args) {
  const child = spawn(command, args, { shell: true, env: process.env, cwd: root });
  const prefix = (stream, out) => {
    let buf = "";
    stream.on("data", (d) => {
      buf += d;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) out.write(`${color}${name}${reset} │ ${line}\n`);
    });
  };
  prefix(child.stdout, process.stdout);
  prefix(child.stderr, process.stderr);
  child.on("exit", (code) => {
    console.log(`${color}${name}${reset} │ exited (${code})`);
    stopAll();
  });
  children.push(child);
  return child;
}

// ------------------------------------------------------------ database
const { host, port } = dbAddress();
if (!(await portOpen(host, port))) {
  if (!isLocalUrl(process.env.DATABASE_URL)) {
    console.error(`Cannot reach the database at ${host}:${port}. Check DATABASE_URL in .env.local.`);
    process.exit(1);
  }
  console.log(`No database on ${host}:${port}: starting the local one (npm run db:local)…`);
  run("db   ", "\x1b[33m", "node", ["scripts/local-db.mjs"]);
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500));
    up = await portOpen(host, port);
  }
  if (!up) {
    console.error("The local database did not start. See the `db` lines above.");
    stopAll();
  }
}
// both are safe to repeat: migrate applies only new files, seed only fills an empty database
for (const task of ["migrate", "seed"]) {
  const r = spawnSync("node", ["scripts/db.mjs", task], { stdio: "inherit", cwd: root });
  if (r.status !== 0) {
    stopAll();
    process.exit(1);
  }
}

// ------------------------------------------------------------ apps
run("web  ", "\x1b[36m", "npm", ["run", "dev", "-w", "@ctcd/web"]);
run("admin", "\x1b[35m", "npm", ["run", "dev", "-w", "@ctcd/admin"]);
console.log(`\n  Public site  ${process.env.WEB_URL ?? "http://localhost:3000"}\n  Admin        ${process.env.ADMIN_URL ?? "http://localhost:3001"}\n`);

function stopAll() {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    if (c.exitCode === null) {
      if (process.platform === "win32") spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"]);
      else c.kill("SIGINT");
    }
  }
  setTimeout(() => process.exit(0), 800);
}
process.on("SIGINT", stopAll);
process.on("SIGTERM", stopAll);
