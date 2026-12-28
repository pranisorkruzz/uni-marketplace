import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { CollegeStatus, UserRole, UserStatus } from "@/types/db";

export type UserWithCollegeRow = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  statusReason: string | null;
  collegeId: string | null;
  collegeName: string | null;
  collegeStatus: CollegeStatus | null;
  collegeStatusReason: string | null;
};

export async function findUserWithCollegeByEmail(email: string) {
  const result = await query<UserWithCollegeRow>(
    `SELECT u."id", u."name", u."email", u."passwordHash", u."role", u."status", u."statusReason", u."collegeId",
            c."name" AS "collegeName", c."status" AS "collegeStatus", c."statusReason" AS "collegeStatusReason"
     FROM "User" u
     LEFT JOIN "College" c ON c."id" = u."collegeId"
     WHERE u."email" = $1`,
    [email],
  );
  return result.rows[0] ?? null;
}

export async function isCurrentSessionUserValid(id: string, role: UserRole, collegeId: string | null) {
  const result = await query(
    `SELECT u."id"
     FROM "User" u
     LEFT JOIN "College" c ON c."id" = u."collegeId"
     WHERE u."id" = $1
       AND u."role" = $2::"UserRole"
       AND u."status" = 'ACTIVE'
       AND u."collegeId" IS NOT DISTINCT FROM $3
       AND ($2::"UserRole" NOT IN ('COLLEGE_ADMIN', 'MEMBER') OR c."status" = 'ACTIVE')`,
    [id, role, collegeId],
  );
  return result.rowCount === 1;
}

export async function isActiveCollegeAdminInCollege(id: string, collegeId: string) {
  const result = await query(
    `SELECT 1
     FROM "User" u
     JOIN "College" c ON c."id" = u."collegeId"
     WHERE u."id" = $1 AND u."role" = 'COLLEGE_ADMIN' AND u."status" = 'ACTIVE'
       AND u."collegeId" = $2 AND c."status" = 'ACTIVE'`,
    [id, collegeId],
  );
  return result.rowCount === 1;
}

export async function isActiveMemberInCollege(id: string, collegeId: string) {
  const result = await query(
    `SELECT 1
     FROM "User" u
     JOIN "College" c ON c."id" = u."collegeId"
     WHERE u."id" = $1 AND u."role" = 'MEMBER' AND u."status" = 'ACTIVE'
       AND u."collegeId" = $2 AND c."status" = 'ACTIVE'`,
    [id, collegeId],
  );
  return result.rowCount === 1;
}

export async function findUserStatusByEmail(email: string) {
  const result = await query<{ status: UserStatus }>(`SELECT "status" FROM "User" WHERE "email" = $1`, [email]);
  return result.rows[0]?.status ?? null;
}

export async function findMemberStatusByStudentId(collegeId: string, studentId: string) {
  const result = await query<{ status: UserStatus }>(
    `SELECT "status" FROM "User" WHERE "collegeId" = $1 AND "studentId" = $2`,
    [collegeId, studentId],
  );
  return result.rows[0]?.status ?? null;
}

export async function createPendingMember(input: {
  name: string;
  email: string;
  passwordHash: string;
  collegeId: string;
  studentId: string;
  departmentBatch: string;
}) {
  const result = await query<{ id: string; status: UserStatus }>(
    `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "collegeId", "studentId", "departmentBatch")
     VALUES ($1, $2, $3, $4, 'MEMBER', 'PENDING', $5, $6, $7)
     RETURNING "id", "status"`,
    [newId(), input.name, input.email, input.passwordHash, input.collegeId, input.studentId, input.departmentBatch],
  );
  return result.rows[0];
}
