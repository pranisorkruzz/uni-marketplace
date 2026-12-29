import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

const globalForDb = globalThis as unknown as { pgPool?: Pool };
const connectionString = process.env.DATABASE_URL ?? "postgresql://localhost:5432/campus_marketplace_dev";

export function getPool() {
  if (!globalForDb.pgPool) {
    const configuredMax = Number(process.env.PG_POOL_MAX ?? 5);
    const max = Number.isInteger(configuredMax) && configuredMax > 0 ? configuredMax : 5;
    globalForDb.pgPool = new Pool({ connectionString, max, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 15_000 });
  }
  return globalForDb.pgPool;
}

export function query<T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<T>> {
  return getPool().query<T>(text, values);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw error;
  } finally {
    client.release();
  }
}

export async function closeDb() {
  const pool = globalForDb.pgPool;
  globalForDb.pgPool = undefined;
  if (pool) await pool.end();
}
