import { query, withTransaction } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { CollegeStatus, UserStatus } from "@/types/db";

export async function listActiveColleges() {
  const result = await query<{ id: string; name: string; city: string }>(
    `SELECT "id", "name", "city" FROM "College" WHERE "status" = 'ACTIVE' ORDER BY "name" ASC`,
  );
  return result.rows;
}

export async function findActiveCollegeById(id: string) {
  const result = await query<{ id: string }>(`SELECT "id" FROM "College" WHERE "id" = $1 AND "status" = 'ACTIVE'`, [id]);
  return result.rows[0] ?? null;
}

export async function getCollegeById(id: string) {
  const result = await query<{
    name: string;
    city: string;
    slug: string;
    status: CollegeStatus;
    createdAt: Date;
  }>(`SELECT "name", "city", "slug", "status", "createdAt" FROM "College" WHERE "id" = $1`, [id]);
  return result.rows[0] ?? null;
}

export async function createCollegeAndInitialAdmin(input: {
  collegeName: string;
  slug: string;
  city: string;
  adminName: string;
  adminEmail: string;
  passwordHash: string;
}) {
  return withTransaction(async (client) => {
    const collegeId = newId();
    const college = await client.query<{ name: string; slug: string; status: CollegeStatus }>(
      `INSERT INTO "College" ("id", "name", "slug", "city", "status")
       VALUES ($1, $2, $3, $4, 'PENDING')
       RETURNING "name", "slug", "status"`,
      [collegeId, input.collegeName, input.slug, input.city],
    );
    await client.query(
      `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "collegeId")
       VALUES ($1, $2, $3, $4, 'COLLEGE_ADMIN', 'PENDING', $5)`,
      [newId(), input.adminName, input.adminEmail, input.passwordHash, collegeId],
    );
    return college.rows[0];
  });
}

export async function listCollegesWithAdmins() {
  const result = await query<{
    id: string;
    name: string;
    slug: string;
    city: string;
    status: CollegeStatus;
    statusReason: string | null;
    createdAt: Date;
    admins: Array<{ name: string; email: string; status: UserStatus }>;
  }>(
    `SELECT c."id", c."name", c."slug", c."city", c."status", c."statusReason", c."createdAt",
            COALESCE(
              json_agg(json_build_object('name', u."name", 'email', u."email", 'status', u."status") ORDER BY u."createdAt" ASC, u."name" ASC)
                FILTER (WHERE u."id" IS NOT NULL),
              '[]'::json
            ) AS "admins"
     FROM "College" c
     LEFT JOIN "User" u ON u."collegeId" = c."id" AND u."role" = 'COLLEGE_ADMIN'
     GROUP BY c."id"
     ORDER BY c."createdAt" DESC`,
  );
  return result.rows;
}

export async function updateCollegeAndAdminStatuses(collegeId: string, status: CollegeStatus, statusReason: string | null) {
  const adminStatus: UserStatus = status === "ACTIVE" ? "ACTIVE" : status === "REJECTED" ? "REJECTED" : "SUSPENDED";
  return withTransaction(async (client) => {
    const college = await client.query(
      `UPDATE "College" SET "status" = $2::"CollegeStatus", "statusReason" = $3 WHERE "id" = $1 RETURNING "id"`,
      [collegeId, status, statusReason],
    );
    if (!college.rowCount) return false;
    await client.query(
      `UPDATE "User" SET "status" = $2::"UserStatus" WHERE "collegeId" = $1 AND "role" = 'COLLEGE_ADMIN'`,
      [collegeId, adminStatus],
    );
    return true;
  });
}
