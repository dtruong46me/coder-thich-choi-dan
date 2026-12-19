// A real PostgreSQL (PGlite, compiled to WebAssembly) on 127.0.0.1:5432, for local
// development without Docker. Data is kept in .data/pglite. Stop it with Ctrl+C.
//
//   npm run db:local            then, in another terminal:  npm run db:migrate && npm run db:seed
//
// PGlite serves one database and accepts any user name and password, so the default
// DATABASE_URL from .env.example works unchanged.
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { loadEnv, root } from "./lib/env.mjs";

loadEnv();
const url = new URL(process.env.DATABASE_URL || "postgresql://notebook@127.0.0.1:5432/notebook");
const port = Number(url.port || 5432);
const dataDir = root + ".data/pglite";
mkdirSync(dataDir, { recursive: true });

const db = await PGlite.create(dataDir);
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 100 });

try {
  await server.start();
} catch (error) {
  console.error(`Could not listen on 127.0.0.1:${port} (${error.message}). Is another Postgres running there?`);
  process.exit(1);
}
console.log(`Local PostgreSQL (PGlite) on 127.0.0.1:${port}, data in .data/pglite. Ctrl+C to stop.`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
