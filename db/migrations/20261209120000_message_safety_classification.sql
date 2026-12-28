CREATE TYPE "MessageSafetyCategory" AS ENUM (
  'OFF_PLATFORM_CONTACT',
  'ABUSIVE_LANGUAGE',
  'OFF_CAMPUS_MEETUP',
  'SCAM_UNSAFE_REQUEST',
  'USER_REPORTED'
);

ALTER TABLE "Message"
  ADD COLUMN "safetyCategory" "MessageSafetyCategory",
  ADD COLUMN "safetyReason" TEXT,
  ADD COLUMN "safetyDismissedAt" TIMESTAMP(3);

CREATE INDEX "Message_safetyCategory_safetyDismissedAt_createdAt_idx"
  ON "Message"("safetyCategory", "safetyDismissedAt", "createdAt");

ALTER TABLE "Conversation" DROP COLUMN "safetySummary";
