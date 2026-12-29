import { query } from "@/lib/db";
import { newId } from "@/lib/db/id";
import type { ListingCondition, ListingStatus } from "@/types/db";

export type ListingCard = {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  photos: string[];
  category: { id: string; name: string };
  member: { name: string };
  isSaved: boolean;
};

type ListingCardRow = {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  photos: string[] | null;
  categoryId: string;
  categoryName: string;
  memberName: string;
  isSaved?: boolean;
};

export type ListingFilters = {
  collegeId: string;
  categoryId?: string;
  condition?: ListingCondition;
  minPrice?: number;
  maxPrice?: number;
  query?: string;
  rankedIds?: string[];
  viewerId?: string;
  vector?: string;
};

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function toCard(row: ListingCardRow): ListingCard {
  return {
    id: row.id,
    title: row.title,
    price: row.price,
    condition: row.condition,
    photos: row.photos ?? [],
    category: { id: row.categoryId, name: row.categoryName },
    member: { name: row.memberName },
    isSaved: Boolean(row.isSaved),
  };
}

export async function listBrowseCategories(collegeId: string) {
  const result = await query<{ id: string; name: string }>(
    `SELECT c."id", c."name"
     FROM "Category" c
     WHERE c."collegeId" IS NULL
        OR (c."collegeId" = $1 AND EXISTS (
          SELECT 1 FROM "Listing" l
          WHERE l."categoryId" = c."id" AND l."collegeId" = $1 AND l."status" = 'AVAILABLE'
        ))
     ORDER BY c."name" ASC`,
    [collegeId],
  );
  return result.rows;
}

export async function listCategoryOptions(collegeId: string) {
  const result = await query<{ id: string; name: string }>(
    `SELECT "id", "name" FROM "Category"
     WHERE "collegeId" IS NULL OR "collegeId" = $1
     ORDER BY "name" ASC`,
    [collegeId],
  );
  return result.rows;
}

export type CampusBoardListing = {
  id: string;
  title: string;
  price: number;
  photo: string;
};

export async function listCampusBoardListings(collegeSlug: string, limit = 4): Promise<CampusBoardListing[]> {
  const result = await query<{ id: string; title: string; price: number; photo: string }>(
    `SELECT l."id", l."title", l."price", l."photos"[1] AS "photo"
     FROM "Listing" l
     JOIN "College" col ON col."id" = l."collegeId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE col."slug" = $1
       AND col."status" = 'ACTIVE'
       AND l."status" = 'AVAILABLE'
       AND u."status" = 'ACTIVE'
       AND cardinality(l."photos") > 0
     ORDER BY l."createdAt" DESC
     LIMIT $2`,
    [collegeSlug, limit],
  );
  return result.rows;
}

export async function listListingCards(filters: ListingFilters) {
  if (filters.rankedIds && filters.rankedIds.length === 0) return [];
  const params: unknown[] = [filters.collegeId, filters.viewerId ?? null];
  const where = [
    `l."collegeId" = $1`,
    `l."status" = 'AVAILABLE'`,
    `u."status" = 'ACTIVE'`,
    `(c."collegeId" IS NULL OR c."collegeId" = $1)`,
  ];
  if (filters.categoryId) {
    params.push(filters.categoryId);
    where.push(`l."categoryId" = $${params.length}`);
  }
  if (filters.condition) {
    params.push(filters.condition);
    where.push(`l."condition"::text = $${params.length}`);
  }
  if (filters.minPrice !== undefined) {
    params.push(filters.minPrice);
    where.push(`l."price" >= $${params.length}`);
  }
  if (filters.maxPrice !== undefined) {
    params.push(filters.maxPrice);
    where.push(`l."price" <= $${params.length}`);
  }
  if (filters.query) {
    params.push(`%${escapeLike(filters.query)}%`);
    const placeholder = `$${params.length}`;
    where.push(`(l."title" ILIKE ${placeholder} ESCAPE '\\' OR l."description" ILIKE ${placeholder} ESCAPE '\\')`);
  }
  let orderBy = `l."createdAt" DESC`;
  if (filters.rankedIds) {
    params.push(filters.rankedIds);
    const placeholder = `$${params.length}`;
    where.push(`l."id" = ANY(${placeholder}::text[])`);
    orderBy = `array_position(${placeholder}::text[], l."id")`;
  }
  if (filters.vector) {
    params.push(filters.vector);
    const placeholder = `$${params.length}`;
    where.push(`l."embedding" IS NOT NULL AND (1 - (l."embedding" <=> ${placeholder}::vector)) >= 0.28`);
    orderBy = `l."embedding" <=> ${placeholder}::vector`;
  }
  const result = await query<ListingCardRow>(
    `SELECT l."id", l."title", l."price", l."condition", l."photos",
            c."id" AS "categoryId", c."name" AS "categoryName", u."name" AS "memberName",
            EXISTS (
              SELECT 1 FROM "SavedListing" sl
              WHERE sl."memberId" = $2 AND sl."listingId" = l."id"
            ) AS "isSaved"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE ${where.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT 100`,
    params,
  );
  return result.rows.map(toCard);
}

export async function semanticListingIds(input: {
  collegeId: string;
  categoryId?: string;
  condition?: ListingCondition;
  minPrice?: number;
  maxPrice?: number;
  vector: string;
}) {
  const result = await query<{ id: string }>(
    `SELECT l."id"
     FROM "Listing" l
     JOIN "User" s ON s."id" = l."sellerId"
     JOIN "Category" c ON c."id" = l."categoryId"
     WHERE l."collegeId" = $1 AND l."status" = 'AVAILABLE' AND s."status" = 'ACTIVE' AND s."collegeId" = $1
       AND (c."collegeId" IS NULL OR c."collegeId" = $1)
       AND ($2::text IS NULL OR l."categoryId" = $2)
       AND ($3::text IS NULL OR l."condition"::text = $3)
       AND ($4::integer IS NULL OR l."price" >= $4)
       AND ($5::integer IS NULL OR l."price" <= $5)
       AND l."embedding" IS NOT NULL
       AND (1 - (l."embedding" <=> $6::vector)) >= 0.28
     ORDER BY l."embedding" <=> $6::vector
     LIMIT 100`,
    [
      input.collegeId,
      input.categoryId ?? null,
      input.condition ?? null,
      input.minPrice ?? null,
      input.maxPrice ?? null,
      input.vector,
    ],
  );
  return result.rows.map((row) => row.id);
}

export async function findListingDetail(id: string, collegeId: string) {
  const result = await query<{
    id: string;
    title: string;
    description: string;
    price: number;
    condition: ListingCondition;
    photos: string[] | null;
    meetupSpot: string | null;
    categoryId: string;
    categoryName: string;
    sellerId: string;
    sellerName: string;
    sellerDepartmentBatch: string | null;
  }>(
    `SELECT l."id", l."title", l."description", l."price", l."condition", l."photos", l."meetupSpot",
            c."id" AS "categoryId", c."name" AS "categoryName",
            u."id" AS "sellerId", u."name" AS "sellerName", u."departmentBatch" AS "sellerDepartmentBatch"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."id" = $1 AND l."collegeId" = $2 AND l."status" IN ('AVAILABLE', 'RESERVED')
       AND u."status" = 'ACTIVE' AND u."collegeId" = $2`,
    [id, collegeId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    condition: row.condition,
    photos: row.photos ?? [],
    meetupSpot: row.meetupSpot,
    category: { id: row.categoryId, name: row.categoryName },
    seller: { id: row.sellerId, name: row.sellerName, departmentBatch: row.sellerDepartmentBatch },
  };
}

export async function isListingSaved(memberId: string, listingId: string) {
  const result = await query(
    `SELECT 1 FROM "SavedListing" WHERE "memberId" = $1 AND "listingId" = $2`,
    [memberId, listingId],
  );
  return result.rowCount === 1;
}

export async function findListingEmbeddingText(id: string) {
  const result = await query<{ embedding: string | null }>(
    `SELECT "embedding"::text AS "embedding" FROM "Listing" WHERE "id" = $1`,
    [id],
  );
  return result.rows[0]?.embedding ?? null;
}

export async function findSimilarListingIds(collegeId: string, excludeId: string, vector: string) {
  const result = await query<{ id: string }>(
    `SELECT l."id"
     FROM "Listing" l
     JOIN "User" s ON s."id" = l."sellerId"
     WHERE l."collegeId" = $1 AND l."status" = 'AVAILABLE' AND s."status" = 'ACTIVE' AND s."collegeId" = $1
       AND l."id" <> $2 AND l."embedding" IS NOT NULL
       AND (1 - (l."embedding" <=> $3::vector)) >= 0.28
     ORDER BY l."embedding" <=> $3::vector
     LIMIT 4`,
    [collegeId, excludeId, vector],
  );
  return result.rows.map((row) => row.id);
}

export async function findRelatedListingCards(ids: string[], collegeId: string) {
  if (!ids.length) return [];
  const result = await query<ListingCardRow>(
    `SELECT l."id", l."title", l."price", l."condition", l."photos",
            c."id" AS "categoryId", c."name" AS "categoryName", u."name" AS "memberName"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."id" = ANY($1::text[]) AND l."collegeId" = $2 AND l."status" = 'AVAILABLE'
       AND u."status" = 'ACTIVE' AND u."collegeId" = $2
     ORDER BY array_position($1::text[], l."id")`,
    [ids, collegeId],
  );
  return result.rows.map(toCard);
}

export async function findFallbackRelatedListings(collegeId: string, categoryId: string, excludeId: string) {
  const result = await query<ListingCardRow>(
    `SELECT l."id", l."title", l."price", l."condition", l."photos",
            c."id" AS "categoryId", c."name" AS "categoryName", u."name" AS "memberName"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."collegeId" = $1 AND l."status" = 'AVAILABLE' AND u."status" = 'ACTIVE' AND u."collegeId" = $1
       AND l."categoryId" = $2 AND l."id" <> $3
     ORDER BY l."createdAt" DESC
     LIMIT 4`,
    [collegeId, categoryId, excludeId],
  );
  return result.rows.map(toCard);
}

export async function findListingDetailForViewer(id: string, collegeId: string, memberId: string) {
  const result = await query<{
    id: string;
    title: string;
    description: string;
    price: number;
    condition: ListingCondition;
    photos: string[] | null;
    meetupSpot: string | null;
    categoryId: string;
    categoryName: string;
    sellerId: string;
    sellerName: string;
    sellerDepartmentBatch: string | null;
    isSaved: boolean;
    embedding: string | null;
  }>(
    `SELECT l."id", l."title", l."description", l."price", l."condition", l."photos", l."meetupSpot",
            c."id" AS "categoryId", c."name" AS "categoryName",
            u."id" AS "sellerId", u."name" AS "sellerName", u."departmentBatch" AS "sellerDepartmentBatch",
            EXISTS (
              SELECT 1 FROM "SavedListing" sl
              WHERE sl."memberId" = $3 AND sl."listingId" = l."id"
            ) AS "isSaved",
            l."embedding"::text AS "embedding"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."id" = $1 AND l."collegeId" = $2 AND l."status" IN ('AVAILABLE', 'RESERVED')
       AND u."status" = 'ACTIVE' AND u."collegeId" = $2`,
    [id, collegeId, memberId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    listing: {
      id: row.id,
      title: row.title,
      description: row.description,
      price: row.price,
      condition: row.condition,
      photos: row.photos ?? [],
      meetupSpot: row.meetupSpot,
      category: { id: row.categoryId, name: row.categoryName },
      seller: { id: row.sellerId, name: row.sellerName, departmentBatch: row.sellerDepartmentBatch },
      isSaved: row.isSaved,
    },
    embedding: row.embedding,
  };
}

export async function findSimilarListingCards(collegeId: string, excludeId: string, vector: string) {
  const result = await query<ListingCardRow>(
    `SELECT l."id", l."title", l."price", l."condition", l."photos",
            c."id" AS "categoryId", c."name" AS "categoryName", u."name" AS "memberName",
            false AS "isSaved"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."collegeId" = $1 AND l."status" = 'AVAILABLE' AND u."status" = 'ACTIVE' AND u."collegeId" = $1
       AND l."id" <> $2 AND l."embedding" IS NOT NULL
       AND (1 - (l."embedding" <=> $3::vector)) >= 0.28
     ORDER BY l."embedding" <=> $3::vector
     LIMIT 4`,
    [collegeId, excludeId, vector],
  );
  return result.rows.map(toCard);
}

export async function listMyListings(sellerId: string, collegeId: string) {
  const result = await query<{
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
    categoryName: string;
  }>(
    `SELECT l."id", l."title", l."description", l."price", l."condition", l."status", l."photos",
            l."meetupSpot", l."reviewReason", l."collegeId", l."sellerId", l."categoryId",
            l."createdAt", l."updatedAt", c."name" AS "categoryName"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     WHERE l."sellerId" = $1 AND l."collegeId" = $2 AND l."status" <> 'REMOVED'
     ORDER BY l."updatedAt" DESC`,
    [sellerId, collegeId],
  );
  return result.rows.map(({ categoryName, photos, ...listing }) => ({
    ...listing,
    photos: photos ?? [],
    category: { id: listing.categoryId, name: categoryName },
  }));
}

export async function findListingForOwner(id: string, sellerId: string, collegeId: string) {
  const result = await query<{
    id: string;
    status: ListingStatus;
    photos: string[] | null;
  }>(
    `SELECT "id", "status", "photos" FROM "Listing"
     WHERE "id" = $1 AND "sellerId" = $2 AND "collegeId" = $3`,
    [id, sellerId, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function createListingRecord(input: {
  title: string;
  description: string;
  price: number;
  condition: ListingCondition;
  categoryId: string;
  collegeId: string;
  sellerId: string;
  photos: string[];
  meetupSpot: string | null;
}) {
  const result = await query<{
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
  }>(
    `INSERT INTO "Listing" ("id", "title", "description", "price", "condition", "status", "photos", "meetupSpot", "collegeId", "sellerId", "categoryId", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"ListingCondition", 'PENDING', $6, $7, $8, $9, $10, NOW())
     RETURNING "id", "title", "description", "price", "condition", "status", "photos", "meetupSpot", "reviewReason",
               "collegeId", "sellerId", "categoryId", "createdAt", "updatedAt"`,
    [
      newId(),
      input.title,
      input.description,
      input.price,
      input.condition,
      input.photos,
      input.meetupSpot,
      input.collegeId,
      input.sellerId,
      input.categoryId,
    ],
  );
  const listing = result.rows[0];
  return { ...listing, photos: listing.photos ?? [] };
}

export async function updateListingStatus(id: string, status: ListingStatus) {
  await query(`UPDATE "Listing" SET "status" = $2::"ListingStatus", "updatedAt" = NOW() WHERE "id" = $1`, [id, status]);
}

export async function updateListingDetails(input: {
  id: string;
  title: string;
  description: string;
  price: number;
  condition: ListingCondition;
  meetupSpot: string | null;
  categoryId: string;
  photos: string[];
}) {
  await query(
    `UPDATE "Listing"
     SET "title" = $2, "description" = $3, "price" = $4, "condition" = $5::"ListingCondition",
         "meetupSpot" = $6, "categoryId" = $7, "photos" = $8, "status" = 'PENDING',
         "reviewReason" = NULL, "updatedAt" = NOW()
     WHERE "id" = $1`,
    [input.id, input.title, input.description, input.price, input.condition, input.meetupSpot, input.categoryId, input.photos],
  );
}

export async function findListingForAdminReview(id: string, collegeId: string) {
  const result = await query<{
    id: string;
    title: string;
    description: string;
    status: ListingStatus;
    categoryName: string;
    photos: string[] | null;
  }>(
    `SELECT l."id", l."title", l."description", l."status", c."name" AS "categoryName", l."photos"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     WHERE l."id" = $1 AND l."collegeId" = $2`,
    [id, collegeId],
  );
  return result.rows[0] ?? null;
}

export async function updateListingForAdmin(input: {
  id: string;
  collegeId: string;
  fromStatuses: ListingStatus[];
  status: ListingStatus;
  reviewReason: string | null;
}) {
  const result = await query(
    `UPDATE "Listing"
     SET "status" = $3::"ListingStatus", "reviewReason" = $4, "updatedAt" = NOW()
     WHERE "id" = $1 AND "collegeId" = $2 AND "status" = ANY($5::"ListingStatus"[])`,
    [input.id, input.collegeId, input.status, input.reviewReason, input.fromStatuses],
  );
  return result.rowCount ?? 0;
}

export async function listCollegeAdminListings(collegeId: string, statuses: ListingStatus[], order: "asc" | "desc" = "desc") {
  const result = await query<{
    id: string;
    title: string;
    description: string;
    price: number;
    condition: ListingCondition;
    status: ListingStatus;
    photos: string[] | null;
    meetupSpot: string | null;
    reviewReason: string | null;
    createdAt: Date;
    updatedAt: Date;
    categoryName: string;
    sellerName: string;
    sellerEmail: string;
  }>(
    `SELECT l."id", l."title", l."description", l."price", l."condition", l."status", l."photos",
            l."meetupSpot", l."reviewReason", l."createdAt", l."updatedAt",
            c."name" AS "categoryName", u."name" AS "sellerName", u."email" AS "sellerEmail"
     FROM "Listing" l
     JOIN "Category" c ON c."id" = l."categoryId"
     JOIN "User" u ON u."id" = l."sellerId"
     WHERE l."collegeId" = $1 AND l."status" = ANY($2::"ListingStatus"[])
     ORDER BY l."createdAt" ${order === "asc" ? "ASC" : "DESC"}`,
    [collegeId, statuses],
  );
  return result.rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    condition: row.condition,
    status: row.status,
    photos: row.photos ?? [],
    meetupSpot: row.meetupSpot,
    reviewReason: row.reviewReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    category: { name: row.categoryName },
    seller: { name: row.sellerName, email: row.sellerEmail },
  }));
}

export async function saveListingEmbedding(listingId: string, embedding: number[]) {
  await query(`UPDATE "Listing" SET "embedding" = $1::vector WHERE "id" = $2`, [embeddingVector(embedding), listingId]);
}

export function embeddingVector(embedding: number[]) {
  return `[${embedding.join(",")}]`;
}

export function listingEmbeddingText(title: string, categoryName: string, description: string) {
  return `${title}\n${categoryName}\n${description}`;
}
