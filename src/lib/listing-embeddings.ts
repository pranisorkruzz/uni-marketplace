import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export async function saveListingEmbedding(listingId: string, embedding: number[]) {
  const vector = `[${embedding.join(",")}]`;
  await prisma.$executeRaw(Prisma.sql`UPDATE "Listing" SET "embedding" = ${vector}::vector WHERE "id" = ${listingId}`);
}

export function embeddingVector(embedding: number[]) {
  return `[${embedding.join(",")}]`;
}
