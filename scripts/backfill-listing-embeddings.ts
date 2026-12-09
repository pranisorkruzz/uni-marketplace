import "dotenv/config";
import { ListingStatus } from "../src/generated/prisma/client";
import { Prisma } from "../src/generated/prisma/client";
import { createListingEmbedding } from "../src/lib/cloudflare-ai";
import { saveListingEmbedding } from "../src/lib/listing-embeddings";
import { prisma } from "../src/lib/prisma";

async function main() {
  if (!process.env.CLOUDFLARE_ACCOUNT_ID || !process.env.CLOUDFLARE_API_TOKEN) throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN before backfilling.");
  let embedded = 0;
  while (true) {
    const pending = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`SELECT "id" FROM "Listing" WHERE "status" = ${ListingStatus.AVAILABLE} AND "embedding" IS NULL ORDER BY "createdAt" ASC LIMIT 20`);
    if (!pending.length) break;
    const listings = await prisma.listing.findMany({ where: { id: { in: pending.map(({ id }) => id) } }, select: { id: true, title: true, description: true, category: { select: { name: true } } } });
    if (!listings.length) break;
    for (const listing of listings) {
      const vector = await createListingEmbedding(`${listing.title}\n${listing.category.name}\n${listing.description}`);
      if (!vector) throw new Error(`Cloudflare AI did not return an embedding for Listing ${listing.id}; stopping the backfill.`);
      await saveListingEmbedding(listing.id, vector);
      embedded++;
      console.log(`Embedded ${embedded} approved Listings.`);
    }
  }
  console.log(`Backfill complete. Created ${embedded} Listing embeddings.`);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
