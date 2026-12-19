// `npm run setup`: first-time setup.
//   1. creates .env.local from .env.example (with a random REVALIDATE_SECRET)
//   2. if the database in DATABASE_URL is already running, migrates and seeds it
//      (otherwise `npm run dev` starts the local one and does it)
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dbAddress, loadEnv, portOpen, root } from "./lib/env.mjs";

const envFile = root + ".env.local";
if (existsSync(envFile)) {
  console.log("✓ .env.local already exists (left unchanged)");
} else {
  const text = readFileSync(root + ".env.example", "utf8").replace(
    /^REVALIDATE_SECRET=.*$/m,
    `REVALIDATE_SECRET=${randomBytes(24).toString("base64url")}`,
  );
  writeFileSync(envFile, text, { mode: 0o600 });
  console.log("✓ created .env.local from .env.example");
}

loadEnv();
const { host, port } = dbAddress();
if (await portOpen(host, port)) {
  for (const task of ["migrate", "seed"]) {
    const r = spawnSync("node", ["scripts/db.mjs", task], { stdio: "inherit", cwd: root });
    if (r.status !== 0) process.exit(1);
  }
} else {
  console.log(`· no database on ${host}:${port} yet: \`npm run dev\` starts the local one and fills it`);
}

console.log(`
✓ Setup done. Next:
    npm run dev          public site http://localhost:3000, admin http://localhost:3000/admin

  Sign in to the admin with "Continue as …" (development only) until Google is set up:
  docs/GOOGLE_AUTH.md`);
