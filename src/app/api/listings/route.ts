import { auth } from "@/auth";
import { createListingEmbedding } from "@/lib/cloudflare-ai";
import { query } from "@/lib/db";
import { embeddingVector } from "@/lib/listing-embeddings";
import { listBrowseCategories, listListingCards, semanticListingIds, type ListingFilters } from "@/lib/db/queries/listings";
import { requireMember } from "@/lib/member-access";
import { LISTING_CONDITIONS, type ListingCondition } from "@/types/db";

export const GET = auth(async (request) => {
  const member = requireMember(request.auth?.user, "Sign in to browse Listings.");
  if (member instanceof Response) return member;

  const params = new URL(request.url).searchParams;
  const searchQuery = params.get("q")?.trim() ?? "";
  const categoryId = params.get("category")?.trim();
  const condition = params.get("condition");
  const minPrice = readPrice(params.get("minPrice"));
  const maxPrice = readPrice(params.get("maxPrice"));
  if (minPrice === false || maxPrice === false || (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)) {
    return Response.json({ error: "Enter a valid NPR price range." }, { status: 400 });
  }
  if (condition && !LISTING_CONDITIONS.includes(condition as ListingCondition)) return Response.json({ error: "Choose a valid condition." }, { status: 400 });

  const baseFilters: ListingFilters = {
    collegeId: member.collegeId,
    ...(categoryId ? { categoryId } : {}),
    ...(condition ? { condition: condition as ListingCondition } : {}),
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
  };

  const [categories, listings] = await Promise.all([
    listBrowseCategories(member.collegeId),
    (async () => {
      if (searchQuery) {
        const embedding = await createListingEmbedding(searchQuery);
        if (embedding) {
          try {
            const rankedIds = await semanticListingIds({
              ...baseFilters,
              vector: embeddingVector(embedding),
            });
            if (rankedIds.length) return listListingCards({ ...baseFilters, rankedIds });
          } catch (error) {
            console.error("Semantic listing search failed; using text search.", error);
          }
        }
        return listListingCards({ ...baseFilters, query: searchQuery });
      }
      return listListingCards(baseFilters);
    })(),
  ]);

  const savedResult = listings.length
    ? await query<{ listingId: string }>(
        `SELECT "listingId" FROM "SavedListing" WHERE "memberId" = $1 AND "listingId" = ANY($2::text[])`,
        [member.id, listings.map(({ id }) => id)],
      )
    : { rows: [] };
  const savedIds = new Set(savedResult.rows.map(({ listingId }) => listingId));
  return Response.json({
    categories,
    listings: listings.map((listing) => ({ ...listing, isSaved: savedIds.has(listing.id) })),
  });
});

function readPrice(value: string | null): number | undefined | false {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : false;
}
