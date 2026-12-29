import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { recordQueryDuration } from "@/lib/perf";

const globalForDb = globalThis as unknown as { pgPool?: Pool };
const connectionString = process.env.DATABASE_URL ?? "postgresql://localhost:5432/campus_marketplace_dev";

export function getPool() {
  if (!globalForDb.pgPool) {
    const configuredMax = Number(process.env.PG_POOL_MAX ?? 3);
    const max = Number.isInteger(configuredMax) && configuredMax > 0 ? configuredMax : 3;
    globalForDb.pgPool = new Pool({
      connectionString,
      max,
      keepAlive: true,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 15_000,
    });
  }
  return globalForDb.pgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<T>> {
  const startedAt = performance.now();
  try {
    return await getPool().query<T>(text, values);
  } finally {
    recordQueryDuration(performance.now() - startedAt);
  }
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
