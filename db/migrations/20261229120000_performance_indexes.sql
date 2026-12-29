-- Indexes for conversation cursor pagination, latest-message lookup, and college listing filters.
CREATE INDEX IF NOT EXISTS "Message_conversationId_createdAt_id_idx"
  ON "Message" ("conversationId", "createdAt", "id");

CREATE INDEX IF NOT EXISTS "Listing_collegeId_sellerId_status_idx"
  ON "Listing" ("collegeId", "sellerId", "status");
