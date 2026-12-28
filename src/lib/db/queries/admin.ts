import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { CollegeStatus, ListingCondition, ListingStatus, UserStatus } from "@/types/db";

export async function listCollegeAdmins(collegeId: string) {
  const result = await query<{
    id: string;
    name: string;
    email: string;
    status: UserStatus;
    createdAt: Date;
  }>(
    `SELECT "id", "name", "email", "status", "createdAt"
     FROM "User"
     WHERE "collegeId" = $1 AND "role" = 'COLLEGE_ADMIN' AND "status" IN ('ACTIVE', 'PENDING')
     ORDER BY "createdAt" ASC, "name" ASC`,
    [collegeId],
  );
  return result.rows;
}

export async function createCollegeAdmin(input: {
  name: string;
  email: string;
  passwordHash: string;
  collegeId: string;
}) {
  const result = await query<{ id: string; name: string; email: string }>(
    `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "collegeId")
     VALUES ($1, $2, $3, $4, 'COLLEGE_ADMIN', 'ACTIVE', $5)
     RETURNING "id", "name", "email"`,
    [newId(), input.name, input.email, input.passwordHash, input.collegeId],
  );
  return result.rows[0];
}

export async function listCollegeMembers(collegeId: string) {
  const result = await query<{
    id: string;
    name: string;
    email: string;
    status: UserStatus;
    statusReason: string | null;
    studentId: string | null;
    departmentBatch: string | null;
    createdAt: Date;
  }>(
    `SELECT "id", "name", "email", "status", "statusReason", "studentId", "departmentBatch", "createdAt"
     FROM "User"
     WHERE "collegeId" = $1 AND "role" = 'MEMBER' AND "status" IN ('PENDING', 'ACTIVE')
     ORDER BY "createdAt" ASC`,
    [collegeId],
  );
  return result.rows;
}

export async function updateCollegeMemberStatus(input: {
  id: string;
  collegeId: string;
  fromStatuses: UserStatus[];
  status: UserStatus;
  statusReason: string | null;
}) {
  const result = await query(
    `UPDATE "User"
     SET "status" = $3::"UserStatus", "statusReason" = $4
     WHERE "id" = $1 AND "role" = 'MEMBER' AND "collegeId" = $2
       AND "status" = ANY($5::"UserStatus"[])`,
    [input.id, input.collegeId, input.status, input.statusReason, input.fromStatuses],
  );
  return result.rowCount ?? 0;
}

export async function getCollegeOverview(collegeId: string) {
  const result = await query<{
    id: string;
    name: string;
    city: string;
    slug: string;
    status: CollegeStatus;
    pendingMembers: number;
    activeMembers: number;
    pendingListings: number;
    availableListings: number;
    categories: number;
    openSafetyReports: number;
  }>(
    `SELECT c."id", c."name", c."city", c."slug", c."status",
            (SELECT COUNT(*)::int FROM "User" u WHERE u."collegeId" = $1 AND u."role" = 'MEMBER' AND u."status" = 'PENDING') AS "pendingMembers",
            (SELECT COUNT(*)::int FROM "User" u WHERE u."collegeId" = $1 AND u."role" = 'MEMBER' AND u."status" = 'ACTIVE') AS "activeMembers",
            (SELECT COUNT(*)::int FROM "Listing" l WHERE l."collegeId" = $1 AND l."status" = 'PENDING') AS "pendingListings",
            (SELECT COUNT(*)::int FROM "Listing" l WHERE l."collegeId" = $1 AND l."status" = 'AVAILABLE') AS "availableListings",
            (SELECT COUNT(*)::int FROM "Category" cat WHERE cat."collegeId" = $1) AS "categories",
            (SELECT COUNT(*)::int
             FROM "Conversation" cv
             JOIN "Listing" l ON l."id" = cv."listingId"
             JOIN "User" b ON b."id" = cv."buyerId"
             JOIN "User" s ON s."id" = cv."sellerId"
             WHERE cv."safetyStatus" IN ('FLAGGED', 'REPORTED')
               AND l."collegeId" = $1 AND b."collegeId" = $1 AND s."collegeId" = $1) AS "openSafetyReports"
     FROM "College" c
     WHERE c."id" = $1`,
    [collegeId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    college: { id: row.id, name: row.name, city: row.city, slug: row.slug, status: row.status },
    counts: {
      pendingMembers: row.pendingMembers,
      activeMembers: row.activeMembers,
      pendingListings: row.pendingListings,
      availableListings: row.availableListings,
      categories: row.categories,
      openSafetyReports: row.openSafetyReports,
    },
  };
}

export async function listPlatformMembers() {
  const result = await query<{
    id: string;
    name: string;
    email: string;
    status: UserStatus;
    statusReason: string | null;
    studentId: string | null;
    departmentBatch: string | null;
    createdAt: Date;
    collegeId: string | null;
    collegeName: string | null;
    collegeSlug: string | null;
    collegeStatus: CollegeStatus | null;
  }>(
    `SELECT u."id", u."name", u."email", u."status", u."statusReason", u."studentId", u."departmentBatch", u."createdAt",
            c."id" AS "collegeId", c."name" AS "collegeName", c."slug" AS "collegeSlug", c."status" AS "collegeStatus"
     FROM "User" u
     LEFT JOIN "College" c ON c."id" = u."collegeId"
     WHERE u."role" = 'MEMBER'
     ORDER BY u."createdAt" DESC`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    statusReason: row.statusReason,
    studentId: row.studentId,
    departmentBatch: row.departmentBatch,
    createdAt: row.createdAt,
    college: row.collegeId
      ? { id: row.collegeId, name: row.collegeName ?? "", slug: row.collegeSlug ?? "", status: row.collegeStatus ?? "PENDING" }
      : null,
  }));
}

export async function updatePlatformMemberStatus(id: string, status: UserStatus, statusReason: string | null) {
  const result = status === "REMOVED"
    ? await query(
        `UPDATE "User" SET "status" = 'REMOVED', "statusReason" = $2
         WHERE "id" = $1 AND "role" = 'MEMBER' AND "status" <> 'REMOVED'`,
        [id, statusReason],
      )
    : await query(
        `UPDATE "User" SET "status" = $2::"UserStatus", "statusReason" = $3
         WHERE "id" = $1 AND "role" = 'MEMBER' AND "status" IN ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED')`,
        [id, status, statusReason],
      );
  return result.rowCount ?? 0;
}

export async function getPlatformOverview() {
  const result = await query<{
    colleges: number;
    activeColleges: number;
    members: number;
    activeMembers: number;
    listings: number;
    availableListings: number;
  }>(
    `SELECT
       (SELECT COUNT(*)::int FROM "College") AS "colleges",
       (SELECT COUNT(*)::int FROM "College" WHERE "status" = 'ACTIVE') AS "activeColleges",
       (SELECT COUNT(*)::int FROM "User" WHERE "role" = 'MEMBER') AS "members",
       (SELECT COUNT(*)::int FROM "User" WHERE "role" = 'MEMBER' AND "status" = 'ACTIVE') AS "activeMembers",
       (SELECT COUNT(*)::int FROM "Listing" WHERE "status" <> 'REMOVED') AS "listings",
       (SELECT COUNT(*)::int FROM "Listing" WHERE "status" = 'AVAILABLE') AS "availableListings"`,
  );
  const row = result.rows[0];
  return {
    counts: { colleges: row.colleges, members: row.members, listings: row.listings },
    active: { colleges: row.activeColleges, members: row.activeMembers, listings: row.availableListings },
  };
}

export async function listPlatformListings() {
  const result = await query<{
    id: string;
    title: string;
    description: string;
    price: number;
    condition: ListingCondition;
    status: ListingStatus;
    reviewReason: string | null;
    meetupSpot: string | null;
    photos: string[] | null;
    createdAt: Date;
    collegeId: string;
    collegeName: string;
    collegeSlug: string;
    collegeStatus: CollegeStatus;
    sellerId: string;
    sellerName: string;
    sellerEmail: string;
    sellerStatus: UserStatus;
    categoryId: string;
    categoryName: string;
  }>(
    `SELECT l."id", l."title", l."description", l."price", l."condition", l."status", l."reviewReason",
            l."meetupSpot", l."photos", l."createdAt",
            c."id" AS "collegeId", c."name" AS "collegeName", c."slug" AS "collegeSlug", c."status" AS "collegeStatus",
            u."id" AS "sellerId", u."name" AS "sellerName", u."email" AS "sellerEmail", u."status" AS "sellerStatus",
            cat."id" AS "categoryId", cat."name" AS "categoryName"
     FROM "Listing" l
     JOIN "College" c ON c."id" = l."collegeId"
     JOIN "User" u ON u."id" = l."sellerId"
     JOIN "Category" cat ON cat."id" = l."categoryId"
     WHERE l."status" <> 'REMOVED'
     ORDER BY l."createdAt" DESC`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    condition: row.condition,
    status: row.status,
    reviewReason: row.reviewReason,
    meetupSpot: row.meetupSpot,
    photos: row.photos ?? [],
    createdAt: row.createdAt,
    college: { id: row.collegeId, name: row.collegeName, slug: row.collegeSlug, status: row.collegeStatus },
    seller: { id: row.sellerId, name: row.sellerName, email: row.sellerEmail, status: row.sellerStatus },
    category: { id: row.categoryId, name: row.categoryName },
  }));
}

export async function findPlatformListingForModeration(id: string) {
  const result = await query<{
    id: string;
    status: ListingStatus;
    photos: string[] | null;
    title: string;
    description: string;
    categoryName: string;
  }>(
    `SELECT l."id", l."status", l."photos", l."title", l."description", c."name" AS "categoryName"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     WHERE l."id" = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function updatePlatformListingStatus(input: {
  id: string;
  fromStatuses: ListingStatus[];
  status: ListingStatus;
  reviewReason: string | null;
}) {
  const result = await query(
    `UPDATE "Listing"
     SET "status" = $3::"ListingStatus", "reviewReason" = $4, "updatedAt" = NOW()
     WHERE "id" = $1 AND "status" = ANY($2::"ListingStatus"[])`,
    [input.id, input.fromStatuses, input.status, input.reviewReason],
  );
  return result.rowCount ?? 0;
}
