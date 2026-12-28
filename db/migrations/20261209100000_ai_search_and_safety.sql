CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE "Listing" ADD COLUMN "embedding" vector(1024);
CREATE INDEX "Listing_embedding_hnsw_idx" ON "Listing" USING hnsw ("embedding" vector_cosine_ops);

CREATE TYPE "ConversationSafetyStatus" AS ENUM ('NONE', 'FLAGGED', 'REPORTED', 'DISMISSED');
ALTER TABLE "Conversation"
  ADD COLUMN "safetyStatus" "ConversationSafetyStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "safetyReason" TEXT,
  ADD COLUMN "safetySummary" TEXT,
  ADD COLUMN "safetyUpdatedAt" TIMESTAMP(3),
  ADD COLUMN "safetyReporterId" TEXT;
CREATE INDEX "Conversation_safetyStatus_safetyUpdatedAt_idx" ON "Conversation"("safetyStatus", "safetyUpdatedAt");
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_safetyReporterId_fkey" FOREIGN KEY ("safetyReporterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "UserBlock" (
  "id" TEXT NOT NULL,
  "blockerId" TEXT NOT NULL,
  "blockedId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserBlock_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "UserBlock_blockerId_blockedId_key" ON "UserBlock"("blockerId", "blockedId");
CREATE INDEX "UserBlock_blockedId_idx" ON "UserBlock"("blockedId");
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserBlock" ADD CONSTRAINT "UserBlock_blockedId_fkey" FOREIGN KEY ("blockedId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AiEnhanceUsage" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "usageDate" DATE NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "AiEnhanceUsage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AiEnhanceUsage_userId_usageDate_key" ON "AiEnhanceUsage"("userId", "usageDate");
ALTER TABLE "AiEnhanceUsage" ADD CONSTRAINT "AiEnhanceUsage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
