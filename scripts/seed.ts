import "dotenv/config";
import { hash } from "bcryptjs";
import { closeDb, query } from "../src/lib/db";
import { newId } from "../src/lib/db/id";

async function upsertPlatformAdmin(email: string, passwordHash: string, name: string) {
  await query(
    `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "collegeId")
     VALUES ($1, $2, $3, $4, 'PLATFORM_ADMIN', 'ACTIVE', NULL)
     ON CONFLICT ("email") DO UPDATE
     SET "name" = EXCLUDED."name", "passwordHash" = EXCLUDED."passwordHash",
         "role" = 'PLATFORM_ADMIN', "status" = 'ACTIVE', "collegeId" = NULL`,
    [newId(), name, email, passwordHash],
  );
}

async function ensureCategory(name: string, slug: string, collegeId: string | null) {
  const existing = await query<{ id: string }>(
    `SELECT "id" FROM "Category" WHERE "collegeId" IS NOT DISTINCT FROM $1 AND "slug" = $2`,
    [collegeId, slug],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const inserted = await query<{ id: string }>(
    `INSERT INTO "Category" ("id", "name", "slug", "collegeId") VALUES ($1, $2, $3, $4) RETURNING "id"`,
    [newId(), name, slug, collegeId],
  );
  return inserted.rows[0].id;
}

async function ensureCollege(name: string, slug: string, city: string, status: string) {
  const existing = await query<{ id: string }>(
    `SELECT "id" FROM "College" WHERE "slug" = $1`,
    [slug],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const inserted = await query<{ id: string }>(
    `INSERT INTO "College" ("id", "name", "slug", "city", "status")
     VALUES ($1, $2, $3, $4, $5::"CollegeStatus")
     RETURNING "id"`,
    [newId(), name, slug, city, status],
  );
  return inserted.rows[0].id;
}

async function main() {
  const email = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  const name = process.env.PLATFORM_ADMIN_NAME?.trim() || "Platform Admin";
  if (!email || !password || password.length < 12) {
    throw new Error("Set PLATFORM_ADMIN_EMAIL and a PLATFORM_ADMIN_PASSWORD with at least 12 characters.");
  }
  await upsertPlatformAdmin(email, await hash(password, 12), name);

  const defaults = [
    { name: "Books", slug: "books" },
    { name: "Electronics", slug: "electronics" },
    { name: "Cycles", slug: "cycles" },
    { name: "Dorm & Hostel", slug: "dorm-hostel" },
  ];
  for (const category of defaults) {
    await ensureCategory(category.name, category.slug, null);
  }

  const hetaudaCollegeId = await ensureCollege("Hetauda City College", "hetaudacitycollege", "Hetauda", "ACTIVE");
  for (const category of [
    { name: "Mobiles", slug: "mobiles" },
    { name: "Laptop", slug: "laptop" },
    { name: "Shoes", slug: "shoes" },
    { name: "Study table", slug: "study-table" },
  ]) {
    await ensureCategory(category.name, category.slug, hetaudaCollegeId);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => closeDb());
