# 4 AI Features I Added to My College Marketplace (And How I'd Scale Them)

I built Handover as a college buy-and-sell web app for my CSE portfolio. Early on, I didn't want to slap a floating chatbot onto the corner and call it an "AI project." Nobody browsing used textbooks wants to talk to a chatbot.

I picked four spots where AI helps students finish what they came to do:

1. Finding listings when their search words don't match the title
2. Showing similar items on a listing page
3. Cleaning up sloppy five-word listing descriptions
4. Flagging risky chat messages for a campus admin to review

All four run on Cloudflare Workers AI backed by PostgreSQL (with `pgvector` for semantic search and similar-item recommendations). One provider kept the free-tier setup small and made the code easy to follow.

## 1. Semantic search inside Postgres (`pgvector`)

Student listing titles are messy. Someone looking for a desk lamp might search `hostel study light` while the seller titled it `LED reading lamp`. Plain `ILIKE` misses that every time.

Instead of spinning up a separate vector database like Pinecone or Qdrant, I added `pgvector` straight to the Postgres database I was already running on Neon.

```sql
CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE "Listing" ADD COLUMN "embedding" vector(1024);
CREATE INDEX "Listing_embedding_hnsw_idx"
  ON "Listing" USING hnsw ("embedding" vector_cosine_ops);
```

Search queries go to Cloudflare's `@cf/baai/bge-large-en-v1.5` model, which returns a 1024-number vector. Postgres compares that vector against stored listing embeddings with cosine similarity and keeps matches at `0.28` or higher:

```sql
WHERE l."embedding" IS NOT NULL
  AND (1 - (l."embedding" <=> $vector::vector)) >= 0.28
ORDER BY l."embedding" <=> $vector::vector
LIMIT 100
```

Two small decisions saved me a lot of headaches here:

**Only embed approved listings.** Every listing starts in `PENDING` until a College Admin approves it. Calling the embedding API inside the approval handler (`src/app/api/college-admin/listings/route.ts`) means rejected spam and half-finished drafts never burn API calls or pollute search results. For items that existed before I added vectors, I wrote a backfill script (`scripts/backfill-listing-embeddings.ts`) that processes `AVAILABLE` rows missing an embedding in batches of 20.

**Expect the AI call to fail.** Cloudflare calls time out or return errors occasionally. I set a 2.5-second timeout on query embeddings and added a tiny 200-entry, 5-minute in-memory `Map` cache so repeated searches don't hit the API twice. If the call fails, times out, or returns zero semantic matches, `loadBrowseData` falls back to normal `ILIKE` search with `%`, `_`, and `\` escaped properly. Search stays working even when Cloudflare has a bad minute.

## 2. "Similar listings" for free

Once every approved listing had a vector in Postgres, recommending related items took one extra query.

On a listing detail page, `loadListingDetailPage` passes the current item's stored embedding into `findSimilarListingCards`. It filters to the same `collegeId`, excludes the current item, uses the same `0.28` cosine cutoff, and returns up to four cards. No extra model call happens at page load.

If a listing doesn't have an embedding yet (maybe the API failed during approval and hasn't been backfilled) or no other listing clears the `0.28` cutoff, the loader falls back to the four newest `AVAILABLE` listings in the same category.

## 3. Description rewriting without hallucinated specs

Students post descriptions like `good condition dm me`. Buyers ignore those, or end up asking five follow-up questions in chat.

I added a button that sends the draft title, category, and text to `@cf/meta/llama-3.1-8b-instruct-fast` with `temperature: 0.25` and `max_tokens: 220`. The prompt keeps the model on a short leash:

> Rewrite a student's marketplace listing description to be clear, helpful, and honest. Keep every factual claim grounded in the supplied text. Do not invent condition, specifications, included items, reasons for selling, or promises. Do not add personal contact details. Return only the improved description, in the same language as the draft. Keep it under 120 words.

I also sliced the draft sent to the model at 1,500 characters and checked the response length on the server, rejecting anything over 5,000 characters just in case the model ignores instructions.

The trickier part was rate limiting. I wanted a cap of 5 rewrites per student per day. Doing a `SELECT` count and then an `UPDATE` opens a race condition if someone double-clicks the button. Doing it in one Postgres statement avoids that:

```sql
INSERT INTO "AiEnhanceUsage" ("id", "userId", "usageDate", "count")
VALUES ($1, $2, CURRENT_DATE, 1)
ON CONFLICT ("userId", "usageDate") DO UPDATE
  SET "count" = "AiEnhanceUsage"."count" + 1
WHERE "AiEnhanceUsage"."count" < 5
RETURNING "count"
```

If that returns no row, the student hit their daily limit and gets a `429`. If the reservation succeeds and Cloudflare AI fails afterward, the route calls `decrementAiEnhanceUsage` (`GREATEST("count" - 1, 0)`) and returns `503`. Nobody loses one of their five daily tries because my upstream API went down.

## 4. Hybrid chat safety moderation

Students meet up in person to trade stuff, which creates real risks: scammers asking for advance payment, people pushing chats onto WhatsApp immediately, or creepier requests to meet off campus.

I didn't want students waiting two seconds for an LLM check every time they send `"Is this still available?"`. So both `POST /api/conversations` and `POST /api/conversations/[id]/messages` write the message to Postgres first, return `201`, and schedule the safety scan after the response using Next.js `after()` (wrapped in `src/lib/schedule-after.ts`).

The classifier sends up to five recent messages as context plus the newest message to `@cf/meta/llama-3.1-8b-instruct-fast` at `temperature: 0`, asking for strict JSON matching one of four categories:

- `OFF_PLATFORM_CONTACT`
- `OFF_CAMPUS_MEETUP`
- `SCAM_UNSAFE_REQUEST`
- `ABUSIVE_LANGUAGE`

Small 8B models sometimes wrap JSON in extra text or fail outright, so the parser accepts an object response directly or extracts the `{...}` JSON block, validates the category name against the enum (and that `reason` is a string), and returns `null` if anything looks off.

That's where the hybrid part comes in. If the AI returns `null` or `NONE`, the code still runs a fast regex check (`detectMessageSafetyConcern`). In the unit tests (`src/lib/cloudflare-ai.test.ts`), `"Message me on WhatsApp 9812345678"` gets flagged as `OFF_PLATFORM_CONTACT`, while `"Can we meet at the library entrance at noon?"` returns `null`.

Flagged messages are never auto-deleted and students are never auto-banned. The row goes into the College Admin's safety review queue so a human decides what to do. False positives happen, and on a small campus community, letting an automated model ban a student over a joke or quoted text is a bad idea.

## What breaks if this grows (and how I'd fix it)

Right now this setup fits a college-sized app on free tiers. If traffic grew to dozens of campuses, I already know which parts would show cracks first:

1. **In-memory embedding cache.** My `Map` cache in `src/lib/cloudflare-ai.ts` lives inside a single serverless function instance. Every cold start wipes it, and two concurrent instances don't share entries. Moving that cache to Redis or Upstash fixes both.
2. **Fire-and-forget `after()` jobs.** If a serverless invocation crashes before the safety check finishes, that message silently goes unchecked. Same story if embedding generation fails right after an admin clicks Approve. Moving both into a durable background queue with retries would make them reliable.
3. **Guessing the `0.28` similarity threshold.** I picked `0.28` by eyeballing test listings, not from real user behavior. With actual search logs, I'd blend `pgvector` similarity with Postgres full-text search (hybrid ranking) and tune the cutoff based on what students click after searching.
4. **Measuring moderation accuracy.** Right now I don't track how often a College Admin dismisses an AI flag versus taking action. Logging dismissal rates per category would show which prompt rules or regex patterns cause noisy alerts.
5. **Model and budget controls.** A single daily quota per user protects the description button, but a busy campus could still rack up embedding or moderation calls. Adding per-college rate limits and keeping the prompt/model versions in config would make costs predictable.

None of those need to exist on day one for a student project. Knowing where the shortcuts are matters more than overbuilding them before there are users.
