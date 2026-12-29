import {
  findFallbackRelatedListings,
  findListingDetailForViewer,
  findSimilarListingCards,
  type ListingCard,
} from "@/lib/db/queries/listings";
import type { ListingCondition } from "@/types/db";

export type ListingDetailView = {
  id: string;
  title: string;
  description: string;
  price: number;
  condition: ListingCondition;
  photos: string[];
  meetupSpot: string | null;
  category: { id: string; name: string };
  member: { id: string; name: string; departmentBatch: string | null };
  currentMemberId: string;
  isSaved: boolean;
};

export async function loadListingDetailPage(listingId: string, memberId: string, collegeId: string) {
  const detail = await findListingDetailForViewer(listingId, collegeId, memberId);
  if (!detail) return null;

  let relatedListings: ListingCard[] = [];
  if (detail.embedding) {
    relatedListings = await findSimilarListingCards(collegeId, listingId, detail.embedding);
  }
  if (!relatedListings.length) {
    relatedListings = await findFallbackRelatedListings(collegeId, detail.listing.category.id, listingId);
  }

  const { seller, isSaved, ...listingDetails } = detail.listing;
  return {
    listing: {
      ...listingDetails,
      member: seller,
      currentMemberId: memberId,
      isSaved,
    } satisfies ListingDetailView,
    relatedListings,
  };
}
