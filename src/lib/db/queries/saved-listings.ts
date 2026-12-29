import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { ListingCondition, ListingStatus } from "@/types/db";

export type SavedListingRow = {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  status: ListingStatus;
  photos: string[] | null;
  categoryId: string;
  categoryName: string;
  memberName: string;
  savedAt: Date;
};

export async function listSavedListings(memberId: string, collegeId: string) {
  const result = await query<SavedListingRow>(
    `SELECT l."id", l."title", l."price", l."condition", l."status", l."photos",
            c."id" AS "categoryId", c."name" AS "categoryName", u."name" AS "memberName", s."createdAt" AS "savedAt"
     FROM "SavedListing" s
     JOIN "Listing" l ON l."id" = s."listingId"
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE s."memberId" = $1 AND l."collegeId" = $2
     ORDER BY s."createdAt" DESC, s."id" DESC`,
    [memberId, collegeId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    price: row.price,
    condition: row.condition,
    status: row.status,
    photos: row.photos ?? [],
    category: { id: row.categoryId, name: row.categoryName },
    member: { name: row.memberName },
    savedAt: row.savedAt,
  }));
}

export async function findSavableListing(listingId: string, collegeId: string) {
  const result = await query<{ id: string }>(
    `SELECT l."id"
     FROM "Listing" l
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."id" = $1 AND l."collegeId" = $2 AND l."status" IN ('AVAILABLE', 'RESERVED')
       AND u."role" = 'MEMBER' AND u."status" = 'ACTIVE' AND u."collegeId" = $2`,
    [listingId, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function saveListing(memberId: string, listingId: string) {
  await query(
    `INSERT INTO "SavedListing" ("id", "memberId", "listingId")
     VALUES ($1, $2, $3)
     ON CONFLICT ("memberId", "listingId") DO NOTHING`,
    [newId(), memberId, listingId],
  );
}

export async function deleteSavedListing(memberId: string, listingId: string) {
  await query(`DELETE FROM "SavedListing" WHERE "memberId" = $1 AND "listingId" = $2`, [memberId, listingId]);
}

export async function findSavedListingIds(memberId: string, listingIds: string[]) {
  if (!listingIds.length) return [];
  const result = await query<{ listingId: string }>(
    `SELECT "listingId" FROM "SavedListing" WHERE "memberId" = $1 AND "listingId" = ANY($2::text[])`,
    [memberId, listingIds],
  );
  return result.rows.map(({ listingId }) => listingId);
}
