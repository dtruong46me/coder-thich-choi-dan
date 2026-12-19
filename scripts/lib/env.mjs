// Loads the repo-root .env.local (then .env) into process.env, without overriding
// variables already set in the shell.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const root = fileURLToPath(new URL("../../", import.meta.url));

export function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const file = root + name;
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m || m[1] in process.env) continue;
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
}

/** Connects to a Postgres URL. TLS when DATABASE_SSL=true or the URL asks for sslmode. */
export async function connect(url = process.env.DATABASE_URL) {
  if (!url) {
    throw new Error("DATABASE_URL is not set. Run `npm run setup` or copy .env.example to .env.local.");
  }
  const ssl = process.env.DATABASE_SSL === "true" || /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined;
  const client = new pg.Client({ connectionString: url, ssl });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Could not connect to ${redact(url)}: ${error.message}\n` +
        (error.code === "28P01"
          ? "Check the database user and password in the connection URL."
          : isLocalUrl(url)
            ? "Start a local database first: `npm run db:local` (no Docker) or `docker compose up -d`."
            : "Check the remote database connection URL and network access."),
    );
  }
  return client;
}

/** True when something accepts TCP connections on host:port. */
export async function portOpen(host, port, timeoutMs = 800) {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

/** host and port of a postgres:// URL (defaults 127.0.0.1:5432). */
export function dbAddress(url = process.env.DATABASE_URL ?? "") {
  try {
    const u = new URL(url);
    return { host: u.hostname.replace(/^\[|\]$/g, "") || "127.0.0.1", port: Number(u.port || 5432) };
  } catch {
    return { host: "127.0.0.1", port: 5432 };
  }
}

export const redact =(url) => url.replace(/\/\/([^:/@]+):[^@]*@/, "//$1:***@");

export const isLocalUrl = (url) => /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
