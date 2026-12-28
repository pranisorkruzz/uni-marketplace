import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";

export async function listCategoriesWithListingCount(collegeId: string | null) {
  const result = await query<{
    id: string;
    name: string;
    slug: string;
    createdAt: Date;
    listingCount: number;
  }>(
    `SELECT c."id", c."name", c."slug", c."createdAt", COUNT(l."id")::int AS "listingCount"
     FROM "Category" c
     LEFT JOIN "Listing" l ON l."categoryId" = c."id"
     WHERE c."collegeId" IS NOT DISTINCT FROM $1
     GROUP BY c."id"
     ORDER BY c."name" ASC`,
    [collegeId],
  );
  return result.rows;
}

export async function findCategoryInScope(id: string, collegeId: string | null) {
  const result = await query<{ id: string }>(
    `SELECT "id" FROM "Category" WHERE "id" = $1 AND "collegeId" IS NOT DISTINCT FROM $2`,
    [id, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function getCategoryWithListingCount(id: string, collegeId: string | null) {
  const result = await query<{ id: string; listingCount: number }>(
    `SELECT c."id", COUNT(l."id")::int AS "listingCount"
     FROM "Category" c
     LEFT JOIN "Listing" l ON l."categoryId" = c."id"
     WHERE c."id" = $1 AND c."collegeId" IS NOT DISTINCT FROM $2
     GROUP BY c."id"`,
    [id, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function findCategoryByNameInScope(name: string, collegeId: string | null) {
  const result = await query<{ id: string }>(
    `SELECT "id" FROM "Category"
     WHERE LOWER("name") = LOWER($1) AND ("collegeId" IS NULL OR "collegeId" = $2)
     LIMIT 1`,
    [name, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function findCategoryBySlug(collegeId: string | null, slug: string, excludeId?: string) {
  const result = await query<{ id: string }>(
    `SELECT "id" FROM "Category"
     WHERE "collegeId" IS NOT DISTINCT FROM $1 AND "slug" = $2
       AND ($3::text IS NULL OR "id" <> $3)
     LIMIT 1`,
    [collegeId, slug, excludeId ?? null],
  );
  return result.rows[0] ?? null;
}

export async function duplicateCategoryNameExists(name: string, collegeId: string | null, excludeId?: string) {
  const result = await query<{ id: string }>(
    `SELECT "id" FROM "Category"
     WHERE LOWER("name") = LOWER($1)
       AND ("collegeId" IS NULL OR "collegeId" = $2)
       AND ($3::text IS NULL OR "id" <> $3)
     LIMIT 1`,
    [name, collegeId, excludeId ?? null],
  );
  return result.rows[0] ?? null;
}

export async function findCategoryForResolver(categoryId: string, collegeId: string) {
  const result = await query<{ id: string }>(
    `SELECT "id" FROM "Category"
     WHERE "id" = $1 AND ("collegeId" IS NULL OR "collegeId" = $2)`,
    [categoryId, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function createCategoryRecord(input: { name: string; slug: string; collegeId: string | null }) {
  const result = await query<{ id: string }>(
    `INSERT INTO "Category" ("id", "name", "slug", "collegeId")
     VALUES ($1, $2, $3, $4)
     RETURNING "id"`,
    [newId(), input.name, input.slug, input.collegeId],
  );
  return result.rows[0];
}

export async function updateCategoryRecord(id: string, name: string, slug: string) {
  const result = await query<{ id: string; name: string; slug: string }>(
    `UPDATE "Category" SET "name" = $2, "slug" = $3 WHERE "id" = $1 RETURNING "id", "name", "slug"`,
    [id, name, slug],
  );
  return result.rows[0];
}

export async function deleteCategoryRecord(id: string) {
  await query(`DELETE FROM "Category" WHERE "id" = $1`, [id]);
}
