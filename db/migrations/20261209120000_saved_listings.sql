CREATE TABLE "SavedListing" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedListing_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedListing_memberId_listingId_key" ON "SavedListing"("memberId", "listingId");
CREATE INDEX "SavedListing_memberId_createdAt_idx" ON "SavedListing"("memberId", "createdAt");

ALTER TABLE "SavedListing" ADD CONSTRAINT "SavedListing_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SavedListing" ADD CONSTRAINT "SavedListing_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
