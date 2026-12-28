import type { ListingCondition } from "@/types/db";

export const listingConditionLabels: Record<ListingCondition, string> = {
  NEW: "New",
  LIKE_NEW: "Like New",
  GOOD: "Good",
  FAIR: "Fair",
};

export const formatListingPrice = (price: number) => `NPR ${price.toLocaleString("en-NP")}`;
