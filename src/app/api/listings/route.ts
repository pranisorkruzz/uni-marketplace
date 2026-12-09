import { auth } from "@/auth";
import { ListingCondition, ListingStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/member-access";
import { createListingEmbedding } from "@/lib/cloudflare-ai";
import { embeddingVector } from "@/lib/listing-embeddings";
import { Prisma } from "@/generated/prisma/client";

const conditions = Object.values(ListingCondition);

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to browse Listings.");
  if (member instanceof Response) return member;

  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  const categoryId = params.get("category")?.trim();
  const condition = params.get("condition");
  const minPrice = readPrice(params.get("minPrice"));
  const maxPrice = readPrice(params.get("maxPrice"));
  if (minPrice === false || maxPrice === false || (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)) {
    return Response.json({ error: "Enter a valid NPR price range." }, { status: 400 });
  }
  if (condition && !conditions.includes(condition as ListingCondition)) return Response.json({ error: "Choose a valid condition." }, { status: 400 });

  const [categories, listings] = await Promise.all([
    prisma.category.findMany({
      where: {
        OR: [
          { collegeId: null },
          { collegeId: member.collegeId, listings: { some: { collegeId: member.collegeId, status: ListingStatus.AVAILABLE } } },
        ],
      },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true },
    }),
    (async () => {
      const filters = {
        collegeId: member.collegeId,
        status: ListingStatus.AVAILABLE,
        seller: { status: "ACTIVE" as const },
        ...(categoryId ? { category: { id: categoryId, OR: [{ collegeId: null }, { collegeId: member.collegeId }] } } : {}),
        ...(condition ? { condition: condition as ListingCondition } : {}),
        ...(minPrice !== undefined || maxPrice !== undefined ? { price: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}),
      };
      if (query) {
        const embedding = await createListingEmbedding(query);
        if (embedding) {
          try {
            const vector = embeddingVector(embedding);
            const ranked = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
              SELECT l."id" FROM "Listing" l
              JOIN "User" s ON s."id" = l."sellerId"
              JOIN "Category" c ON c."id" = l."categoryId"
              WHERE l."collegeId" = ${member.collegeId} AND l."status" = 'AVAILABLE' AND s."status" = 'ACTIVE'
                AND (c."collegeId" IS NULL OR c."collegeId" = ${member.collegeId})
                AND (${categoryId ?? null}::text IS NULL OR l."categoryId" = ${categoryId ?? null})
                AND (${condition ?? null}::text IS NULL OR l."condition"::text = ${condition ?? null})
                AND (${minPrice ?? null}::integer IS NULL OR l."price" >= ${minPrice ?? null})
                AND (${maxPrice ?? null}::integer IS NULL OR l."price" <= ${maxPrice ?? null})
                AND l."embedding" IS NOT NULL
                AND (1 - (l."embedding" <=> ${vector}::vector)) >= 0.28
              ORDER BY l."embedding" <=> ${vector}::vector LIMIT 100`);
            if (ranked.length) {
              const byId = new Map((await prisma.listing.findMany({ where: { id: { in: ranked.map(({ id }) => id) }, ...filters }, select: { id: true, title: true, price: true, condition: true, photos: true, category: { select: { id: true, name: true } }, seller: { select: { name: true } } } })).map((item) => [item.id, item]));
              return ranked.flatMap(({ id }) => { const item = byId.get(id); return item ? [item] : []; });
            }
          } catch (error) {
            console.error("Semantic listing search failed; using text search.", error);
          }
        }
      }
      return prisma.listing.findMany({
      where: {
        ...filters,
        ...(query ? { OR: [{ title: { contains: query, mode: "insensitive" as const } }, { description: { contains: query, mode: "insensitive" as const } }] } : {}),
        ...(categoryId ? { category: { id: categoryId, OR: [{ collegeId: null }, { collegeId: member.collegeId }] } } : {}),
        ...(condition ? { condition: condition as ListingCondition } : {}),
        ...(minPrice !== undefined || maxPrice !== undefined ? { price: { ...(minPrice !== undefined ? { gte: minPrice } : {}), ...(maxPrice !== undefined ? { lte: maxPrice } : {}) } } : {}),
      },
      orderBy: [{ createdAt: "desc" }],
      take: 100,
      select: {
        id: true, title: true, price: true, condition: true, photos: true,
        category: { select: { id: true, name: true } },
        seller: { select: { name: true } },
      },
      });
    })(),
  ]);

  const saved = await prisma.savedListing.findMany({ where: { memberId: member.id, listingId: { in: listings.map(({ id }) => id) } }, select: { listingId: true } });
  const savedIds = new Set(saved.map(({ listingId }) => listingId));
  return Response.json({ categories, listings: listings.map(({ seller, ...listing }) => ({ ...listing, member: seller, isSaved: savedIds.has(listing.id) })) });
});

function readPrice(value: string | null): number | undefined | false {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : false;
}
