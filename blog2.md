# Why I Skipped `.edu` Emails, WebSockets, and S3 for My Student Project

When I planned Handover, a multi-tenant buy-and-sell app for colleges, I kept reading architecture guides built for teams with cloud budgets and 100,000 daily users. Copying those stacks would have left me with five extra services to configure and a half-finished repo.

Instead, I made four boring choices that let me ship the full app on Netlify and Neon's free tiers.

## 1. No `.edu` email verification

Every "build a college marketplace" tutorial starts with: *"Just verify `.edu` emails!"*

That assumption breaks fast where I live. In Nepal, plenty of colleges (including Hetauda City College, which I seeded as the first campus) don't give every student an institutional `.edu` email address. Requiring one would lock out the exact students the app is meant for.

I replaced automated email-domain checks with a two-tier approval gate (documented in `docs/adr/0001-admin-approval-instead-of-email-domain-verification.md`):

1. A **Platform Admin** approves each new **College** and its initial **College Admin**.
2. Students register with their name, email, password, Student ID, and Department/Batch, then wait in `PENDING` status until their **College Admin** approves them.
3. New **Listings** also start as `PENDING` until the College Admin approves them for the browse feed.

Every campus-facing database query scopes data by `collegeId`, so a member from one campus can't see another campus's listings, custom categories, or messages. Even custom categories created by students stay hidden from browse filters unless at least one listing in that category is approved and `AVAILABLE`.

The trade-off is obvious: admins have to review signups manually. For a single college onboarding a few dozen or a few hundred students, that takes minutes a day and stops outsiders from slipping in with a bought or old email account.

## 2. Polling instead of WebSockets

Buyers and sellers need to message each other to arrange campus meetups. On paper, WebSockets feel like the "proper" choice. In practice, Netlify serverless functions don't hold open long-lived WebSocket connections, so I would have needed a separate WebSocket server or a paid realtime service just to let two students ask *"Is this still available?"*.

I went with cursor-based HTTP polling inside Next.js instead. Each poll sends the ID of the last saved message as `?after=<id>`, and Postgres returns only newer rows using a `(createdAt, id)` tuple comparison:

```sql
AND ($4::text IS NULL OR EXISTS (
  SELECT 1 FROM "Message" cur
  WHERE cur."id" = $4 AND cur."conversationId" = c."id"
    AND (m."createdAt", m."id") > (cur."createdAt", cur."id")
))
```

I started with a 3-second interval and later relaxed it to 5 seconds once the server started passing `initialDetails` and `initialMessages` via SSR. The polling loop also pauses when `document.visibilityState === "hidden"` and triggers a fresh check when the user switches back to the tab or refocuses the window. Sending a message adds an optimistic pending bubble right away, so the chat still feels responsive.

### The React bug that broke my polling

Early on, my polling interval kept resetting erratically. In commit `4904e5c`, I tracked it down to `useCallback`:

```ts
// Before: messages in deps recreated refresh on every new message
const refresh = useCallback(async (signal?: AbortSignal) => {
  const cursor = messages.at(-1)?.id;
  // ...
}, [conversationId, messages]);
```

Because `refresh` was a dependency of the `useEffect` that set up `setInterval`, every incoming message tore down the timer, created a new one, and fired an extra request. Storing the list in `messagesRef` fixed the loop and kept polling steady (and I later added an `inFlightRef` guard so slow requests can't overlap).

If I ever add typing indicators or online presence, I'll switch to WebSockets or a realtime sync service. For arranging a textbook handoff near the library, 5-second polling works fine and has zero extra infrastructure to babysit.

## 3. PostgreSQL `BYTEA` instead of S3 (for now)

My original spec (`docs/SPEC.md`) saved uploaded listing photos to local disk under `public/uploads`. That worked great on my laptop and broke completely once I thought about Netlify, where serverless instances don't share a persistent filesystem.

Setting up S3, IAM policies, and CORS rules felt heavy when I just wanted the deployed site to accept real photos. So I added a single Postgres table in `db/migrations/20261213120000_uploaded_images.sql`:

```sql
CREATE TABLE "UploadedImage" (
    "id" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadedImage_pkey" PRIMARY KEY ("id")
);
```

Even with a shortcut, I still validated uploads carefully in `src/lib/listing-upload.ts`:

- Between 1 and 5 photos, max 4 MB per file, max 4.5 MB total per request (matching serverless payload limits)
- Binary magic-byte checks for JPEG (`ff d8 ff`), PNG (8-byte header), and WebP (`RIFF` + `WEBP`) alongside the declared MIME type, instead of trusting only the file extension or `Content-Type`
- Cleanup of already-inserted image rows if a later insert throws
- Serving `/api/uploads/[id]` with `X-Content-Type-Options: nosniff` and `Cache-Control: public, max-age=31536000, immutable`

I'm not pretending `BYTEA` is the final answer. As I noted in `docs/performance.md`, every uncached image load still wakes a serverless function and pulls raw bytes out of Neon. When the app grows, the upgrade path is simple: put a storage adapter behind `src/lib/listing-upload.ts` pointing at Cloudflare R2, Neon Object Storage, or Netlify Blobs, keep `/api/uploads/[id]` as a read fallback while backfilling old rows, and drop the table once the fallback window closes.

## 4. No online payments

Adding eSewa, Khalti, or Stripe sounds impressive on a README. In reality, campus trading happens in person. Two students from the same department meet between classes, inspect the calculator or textbook, and hand over cash or scan each other's QR directly.

Building checkout, escrow, disputes, and refund logic would have tripled the project scope to solve a problem my users didn't have. Skipping payments gave me time to focus on trust and safety instead: member approval, blocking, reporting, and admin moderation queues, backed by 76 integration and unit tests across 16 test files.

## What I learned from saying no

Every time I skipped a "standard" piece of infrastructure (`.edu` checks, WebSockets, S3, payment gateways), I wrote down why in `docs/SPEC.md` or a short ADR in `docs/adr/`, along with what would make me revisit the decision later. Shipping a working, tested app with four clear trade-offs beat leaving a "production-grade" architecture diagram unfinished on my laptop.
