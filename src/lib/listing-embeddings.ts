import { query } from "@/lib/db";

export async function saveListingEmbedding(listingId: string, embedding: number[]) {
  const vector = `[${embedding.join(",")}]`;
  await query(`UPDATE "Listing" SET "embedding" = $1::vector WHERE "id" = $2`, [vector, listingId]);
}

export function embeddingVector(embedding: number[]) {
  return `[${embedding.join(",")}]`;
}
