import "dotenv/config";
import { createListingEmbedding } from "../src/lib/cloudflare-ai";
import { closeDb, query } from "../src/lib/db";
import { listingEmbeddingText, saveListingEmbedding } from "../src/lib/db/queries/listings";

async function main() {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_API_TOKEN) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN before backfilling.");
  let embedded = 0;
  while (true) {
    const pending = await query<{ id: string }>(
      `SELECT "id" FROM "Listing" WHERE "status" = 'AVAILABLE' AND "embedding" IS NULL ORDER BY "createdAt" ASC LIMIT 20`,
    );
    if (!pending.rows.length) break;
    const ids = pending.rows.map(({ id }) => id);
    const listings = await query<{ id: string; title: string; description: string; categoryName: string }>(
      `SELECT l."id", l."title", l."description", c."name" AS "categoryName"
       FROM "Listing" l
       JOIN "Category" c ON c."id" = l."categoryId"
       WHERE l."id" = ANY($1::text[])
       ORDER BY array_position($1::text[], l."id")`,
      [ids],
    );
    if (!listings.rows.length) break;
    for (const listing of listings.rows) {
      const vector = await createListingEmbedding(listingEmbeddingText(listing.title, listing.categoryName, listing.description));
      if (!vector) throw new Error(`Cloudflare AI did not return an embedding for Listing ${listing.id}; stopping the backfill.`);
      await saveListingEmbedding(listing.id, vector);
      embedded++;
      console.log(`Embedded ${embedded} approved Listings.`);
    }
  }
  console.log(`Backfill complete. Created ${embedded} Listing embeddings.`);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; }).finally(() => closeDb());
