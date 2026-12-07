import type { ListingCondition } from "@/generated/prisma/client";

export const listingConditionLabels: Record<ListingCondition, string> = {
  NEW: "New",
  LIKE_NEW: "Like New",
  GOOD: "Good",
  FAIR: "Fair",
};

export const formatListingPrice = (price: number) => `NPR ${price.toLocaleString("en-NP")}`;
