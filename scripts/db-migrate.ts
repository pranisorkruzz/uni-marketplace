import "dotenv/config";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";

const migrationsDir = path.resolve(process.cwd(), "db/migrations");

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const exists = await client.query<{ prisma: string | null; college: string | null }>(
      `SELECT to_regclass('"_prisma_migrations"')::text AS prisma, to_regclass('"College"')::text AS college`,
    );
    const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
    if (!files.length) throw new Error("No SQL migrations found in db/migrations.");

    if (exists.rows[0]?.prisma) {
      const applied = await client.query<{ migration_name: string }>(
        `SELECT "migration_name" FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL`,
      );
      const names = new Set(applied.rows.map((row) => row.migration_name));
      const expected = files.map((file) => file.replace(/\.sql$/, ""));
      const missing = expected.filter((name) => !names.has(name));
      if (missing.length) {
        throw new Error(`Existing Prisma migration history is missing: ${missing.join(", ")}. Refusing to run baseline SQL.`);
      }
      console.log(`Verified ${expected.length} existing Prisma migrations; no SQL executed.`);
      return;
    }

    if (exists.rows[0]?.college) {
      throw new Error("Application tables exist without _prisma_migrations; refusing to run baseline SQL.");
    }

    await client.query(`CREATE TABLE IF NOT EXISTS "_sql_migrations" ("name" TEXT PRIMARY KEY, "checksum" TEXT NOT NULL, "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    const applied = await client.query<{ name: string }>(`SELECT "name" FROM "_sql_migrations"`);
    const names = new Set(applied.rows.map((row) => row.name));

    for (const file of files) {
      const name = file.replace(/\.sql$/, "");
      if (names.has(name)) continue;
      const sql = await readFile(path.join(migrationsDir, file), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(`INSERT INTO "_sql_migrations" ("name", "checksum") VALUES ($1, $2)`, [name, checksum]);
        await client.query("COMMIT");
        console.log(`Applied ${name}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
