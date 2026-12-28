import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";

export async function reserveAiEnhanceUsage(userId: string) {
  const result = await query<{ count: number }>(
    `INSERT INTO "AiEnhanceUsage" ("id", "userId", "usageDate", "count")
     VALUES ($1, $2, CURRENT_DATE, 1)
     ON CONFLICT ("userId", "usageDate") DO UPDATE SET "count" = "AiEnhanceUsage"."count" + 1
     WHERE "AiEnhanceUsage"."count" < 5
     RETURNING "count"`,
    [newId(), userId],
  );
  return result.rows[0] ?? null;
}

export async function decrementAiEnhanceUsage(userId: string) {
  await query(
    `UPDATE "AiEnhanceUsage" SET "count" = GREATEST("count" - 1, 0)
     WHERE "userId" = $1 AND "usageDate" = CURRENT_DATE`,
    [userId],
  );
}

export async function getAiEnhanceUsage(userId: string) {
  const result = await query<{ count: number }>(
    `SELECT "count" FROM "AiEnhanceUsage" WHERE "userId" = $1 AND "usageDate" = CURRENT_DATE`,
    [userId],
  );
  return result.rows[0]?.count ?? null;
}
