import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { CollegeStatus, ConversationSafetyStatus, ListingCondition, ListingStatus, UserRole, UserStatus } from "@/types/db";

export type TestCollege = {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: CollegeStatus;
  statusReason: string | null;
  createdAt: Date;
};

export type TestUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  statusReason: string | null;
  studentId: string | null;
  departmentBatch: string | null;
  collegeId: string | null;
  createdAt: Date;
};

export type TestCategory = {
  id: string;
  name: string;
  slug: string;
  collegeId: string | null;
  createdAt: Date;
};

export type TestListing = {
  id: string;
  title: string;
  description: string;
  price: number;
  condition: ListingCondition;
  status: ListingStatus;
  photos: string[] | null;
  meetupSpot: string | null;
  reviewReason: string | null;
  collegeId: string;
  sellerId: string;
  categoryId: string;
  createdAt: Date;
  updatedAt: Date;
};

export async function createCollege(input: {
  name: string;
  slug: string;
  city: string;
  status?: CollegeStatus;
  statusReason?: string | null;
}) {
  const id = newId();
  const result = await query<TestCollege>(
    `INSERT INTO "College" ("id", "name", "slug", "city", "status", "statusReason")
     VALUES ($1, $2, $3, $4, $5::"CollegeStatus", $6)
     RETURNING *`,
    [id, input.name, input.slug, input.city, input.status ?? "ACTIVE", input.statusReason ?? null],
  );
  return result.rows[0];
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash?: string;
  role?: UserRole;
  status?: UserStatus;
  statusReason?: string | null;
  collegeId?: string | null;
  studentId?: string | null;
  departmentBatch?: string | null;
}) {
  const id = newId();
  const result = await query<TestUser>(
    `INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "status", "statusReason", "collegeId", "studentId", "departmentBatch")
     VALUES ($1, $2, $3, $4, $5::"UserRole", $6::"UserStatus", $7, $8, $9, $10)
     RETURNING *`,
    [
      id,
      input.name,
      input.email,
      input.passwordHash ?? "unused",
      input.role ?? "MEMBER",
      input.status ?? "ACTIVE",
      input.statusReason ?? null,
      input.collegeId ?? null,
      input.studentId ?? null,
      input.departmentBatch ?? null,
    ],
  );
  return result.rows[0];
}

export async function createCategory(input: { name: string; slug: string; collegeId?: string | null }) {
  const id = newId();
  const result = await query<TestCategory>(
    `INSERT INTO "Category" ("id", "name", "slug", "collegeId")
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [id, input.name, input.slug, input.collegeId ?? null],
  );
  return result.rows[0];
}

export async function createListing(input: {
  title: string;
  description: string;
  price: number;
  condition?: ListingCondition;
  status?: ListingStatus;
  photos?: string[];
  meetupSpot?: string | null;
  collegeId: string;
  sellerId: string;
  categoryId: string;
}) {
  const id = newId();
  const result = await query<TestListing>(
    `INSERT INTO "Listing" ("id", "title", "description", "price", "condition", "status", "photos", "meetupSpot", "collegeId", "sellerId", "categoryId", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"ListingCondition", $6::"ListingStatus", $7, $8, $9, $10, $11, NOW())
     RETURNING *`,
    [
      id,
      input.title,
      input.description,
      input.price,
      input.condition ?? "GOOD",
      input.status ?? "AVAILABLE",
      input.photos ?? [],
      input.meetupSpot ?? null,
      input.collegeId,
      input.sellerId,
      input.categoryId,
    ],
  );
  return result.rows[0];
}

export async function createConversation(input: {
  listingId: string;
  buyerId: string;
  sellerId: string;
  safetyStatus?: ConversationSafetyStatus;
  safetyReason?: string | null;
}) {
  const id = newId();
  const result = await query<{ id: string }>(
    `INSERT INTO "Conversation" ("id", "listingId", "buyerId", "sellerId", "safetyStatus", "safetyReason", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"ConversationSafetyStatus", $6, NOW())
     RETURNING "id"`,
    [id, input.listingId, input.buyerId, input.sellerId, input.safetyStatus ?? "NONE", input.safetyReason ?? null],
  );
  return result.rows[0];
}

export async function deleteByIds(table: "College" | "User" | "Category" | "Listing" | "Conversation", ids: string[]) {
  if (!ids.length) return;
  await query(`DELETE FROM "${table}" WHERE "id" = ANY($1::text[])`, [ids]);
}
