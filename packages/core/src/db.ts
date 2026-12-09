import pg from "pg";
import { env } from "./env";

// Return int8 (count(*), bigint) as JavaScript numbers; our counts stay far below 2^53.
pg.types.setTypeParser(20, (v) => Number(v));

type Global = typeof globalThis & { __ctcdPool?: pg.Pool };
const g = globalThis as Global;

/** One pool per server process (kept across hot reloads in development). */
export function pool(): pg.Pool {
  if (!g.__ctcdPool) {
    if (!env.databaseUrl) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local (or run `npm run setup`).");
    }
    g.__ctcdPool = new pg.Pool({
      connectionString: env.databaseUrl,
      ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined,
      max: 5,
      idleTimeoutMillis: 30_000,
    });
  }
  return g.__ctcdPool;
}

export type Queryable = Pick<pg.Pool, "query">;

/** Runs a parameterised query and returns its rows. Always use $1, $2… for values. */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  db: Queryable = pool(),
): Promise<T[]> {
  const res = await db.query<T>(text, params);
  return res.rows;
}

export async function one<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  db: Queryable = pool(),
): Promise<T | undefined> {
  return (await query<T>(text, params, db))[0];
}

/** Runs `fn` inside a transaction; rolls back if it throws. */
export async function transaction<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
