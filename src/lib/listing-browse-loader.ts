import { createListingEmbedding } from "@/lib/cloudflare-ai";
import {
  embeddingVector,
  listBrowseCategories,
  listListingCards,
  type ListingCard,
  type ListingFilters,
} from "@/lib/db/queries/listings";
import { LISTING_CONDITIONS, type ListingCondition } from "@/types/db";

export type BrowseData = {
  categories: { id: string; name: string }[];
  listings: ListingCard[];
};

export async function loadBrowseData(
  searchParams: URLSearchParams,
  member: { id: string; collegeId: string },
): Promise<{ data: BrowseData } | { error: string }> {
  const searchQuery = searchParams.get("q")?.trim() ?? "";
  const categoryId = searchParams.get("category")?.trim();
  const condition = searchParams.get("condition");
  const minPrice = readPrice(searchParams.get("minPrice"));
  const maxPrice = readPrice(searchParams.get("maxPrice"));
  if (minPrice === false || maxPrice === false || (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)) {
    return { error: "Enter a valid NPR price range." };
  }
  if (condition && !LISTING_CONDITIONS.includes(condition as ListingCondition)) {
    return { error: "Choose a valid condition." };
  }

  const baseFilters: ListingFilters = {
    collegeId: member.collegeId,
    viewerId: member.id,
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
            const semanticListings = await listListingCards({ ...baseFilters, vector: embeddingVector(embedding) });
            if (semanticListings.length) return semanticListings;
          } catch (error) {
            console.error("Semantic listing search failed; using text search.", error);
          }
        }
        return listListingCards({ ...baseFilters, query: searchQuery });
      }
      return listListingCards(baseFilters);
    })(),
  ]);

  return { data: { categories, listings } };
}

function readPrice(value: string | null): number | undefined | false {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : false;
}
