# Performance notes

## Measuring requests

Set `PERF_LOG=1` before starting the server. Key API handlers log one line per request with total wall time, SQL query count, and summed SQL time:

```
[perf] GET /api/listings total=84ms queries=2 sql=61ms
```

No request bodies, query parameters, or user data are logged.

## Infrastructure checklist (Netlify + Neon)

- Keep the Netlify serverless function region as close as possible to Neon. Neon is in `ap-southeast-1` (Singapore), so Netlify functions should run in Singapore when the plan allows it. If not, move the Neon project to the closest available Netlify region, or host the Next.js app in a Singapore region (for example Vercel `sin1`).
- `DATABASE_URL` in Netlify must use Neon's **`-pooler`** host. The current local `.env` already does.
- Keep `sslmode=require`. Removing `channel_binding=require` did not reduce cold connect time in local measurements (about 630–780 ms with and without it), so leave it unchanged unless Neon recommends otherwise in the future. Note that `pg` warns that `sslmode=require` will become stricter in its next major version.
- Run the new migration against the deployed database with `npm run db:migrate` (uses `DATABASE_URL`).
- Optionally set `PG_POOL_MAX` (now defaults to 3) to control connections per serverless instance.

## Query round-trips before / after

| Operation | Before | After (typical) |
| --- | --- | --- |
| `GET /api/listings` | 5–6 sequential | 1 parallel step (categories + cards, with saved flag embedded); semantic search is 1 vector query with cached short-timeout embeddings |
| `GET /api/listings/[id]` | 7–8 sequential | 2 (detail + embedding/saved in 1, related in 1) |
| `GET /api/conversations` | auth + active + list | 1 |
| `POST /api/conversations` | 9 including 4-query transaction | 3 (active check, listing+block check, conversation+message CTE) |
| `GET /api/conversations/[id]/messages` | 4–5 | 1 (conversation + messages in one query) |
| `POST /api/conversations/[id]/messages` | 9 | 3 (active check, conversation+block, message CTE) |
| Login submit | 2 DB lookups + 2 bcrypt comparisons | 1 DB lookup + 1 bcrypt comparison, then signed short-lived ticket |

Session validation in the JWT callback is refreshed at most once every 60 seconds; GET routes skip a duplicate DB check while fresh, while mutations still force an active-account check. Admin mutations also force a DB check.

## Caching and SSR

- `/browse`, `/listings/[id]`, `/messages`, `/messages/[id]`, and the admin overviews receive initial server data, so they no longer wait for a mount-time `fetch`.
- The landing page's campus board is cached for 60 seconds with `unstable_cache`.
- Upload image responses are immutable for one year.
- Conversation polling skips the initial fetch when server data exists, pauses while the tab is hidden, and polls every 5 seconds instead of every 3.

## Follow-up: move photos out of Postgres

Listing photos are still stored as `BYTEA` in `UploadedImage`, so each image request hits a serverless function and Neon. Recommended follow-up:

1. Choose object storage with a CDN (Cloudflare R2, Neon Object Storage, or Netlify Blobs).
2. Add a storage adapter behind `src/lib/listing-upload.ts` that returns CDN URLs and updates listing photos atomically.
3. Keep `/api/uploads/[id]` as a read fallback for existing rows while dual-reading.
4. Backfill existing `UploadedImage` rows to object storage and rewrite `Listing.photos` in batches.
5. Remove the Postgres bytea upload path after the fallback window and drop the table.
