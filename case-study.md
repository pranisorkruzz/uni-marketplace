# Handover

A closed, college-by-college marketplace where students buy and sell second-hand things and meet up on campus. I built it as a college project.

- **Role:** Design and build
- **Context:** College project
- **Stack:** Next.js 16, PostgreSQL + pgvector, Cloudflare Workers AI
- **Hosted on:** Netlify + Neon
- **Live site:** [https://handovermarketplace.netlify.app/](https://handovermarketplace.netlify.app/)
- **Source on GitHub:** [https://github.com/pranisorkruzz/uni-marketplace](https://github.com/pranisorkruzz/uni-marketplace)

![Handover homepage showing the Campus Board with a study table, shoes, notebooks, and a cycle listed by Hetauda City College students.](./homepage.png)

*The public Campus Board, showing live listings from Hetauda City College.*

## 01. Why I built it

Most second-hand selling happens in big groups and classifieds, where students mix with strangers from outside campus. That brings spam, long negotiations, and meetups you have to think twice about.

Handover keeps each college separate. Students join with their Student ID and department or batch, a College Admin approves them, and every listing is checked before it goes live. Deals happen in person on campus.

Verification does not depend on a `.edu` email domain. **A College Admin at the college approves each student by hand** after checking their Student ID and department/batch.

## 02. How it works

1. **A college applies.** A prospective College Admin submits the college name, URL slug, city, admin details, and password. A Platform Admin approves, rejects, or suspends the college. Approving it activates the first College Admin at the same time.
2. **Students register with their college.** They sign up with a Student ID, department/batch, email, and password, and start in a pending state. A College Admin approves or rejects them, and can suspend an active member later. No `.edu` email is required.
3. **Listings pass review before going live.** Every new listing starts as pending. A College Admin approves it, rejects it with a reason, or removes it later. Sellers can edit a rejected listing and resubmit it with the reviewer's feedback.
4. **Students buy and sell inside their campus.** Approved listings show up in that college's browse feed. Buyers can filter by category, condition, and price in NPR, save items, and start a conversation tied to a listing. Deals are arranged in person on campus.

![Handover college registration page headed “Bring your College.”](./register.png)

*College registration starts as a pending application that a Platform Admin reviews.*

### Who does what

| Role | Responsibilities |
| --- | --- |
| **Students** (Members) | Browse and save items in their own college, post listings, and message buyers or sellers. |
| **College Admins** | Approve students and listings, manage custom campus categories, add co-admins, and review flagged conversations. |
| **Platform Admins** | Approve, reject, or suspend colleges, manage default categories, and moderate members and listings across the platform. |

## 03. What it does

### Browsing stays inside one college

The browse feed only shows available listings from active sellers in your own college. Students can filter by category, condition (New, Like New, Good, Fair), and price in NPR, and save listings for later. Custom campus categories stay hidden unless at least one listing in that category is approved and available.

![Handover campus browse page with category, condition, price, and saved-listing controls.](./browse.png)

*Campus browse with category, condition, price, and saved listing controls.*

### Search that falls back to keywords

When a student searches, the server embeds the query with Cloudflare's `bge-large-en-v1.5` model and runs a cosine-similarity search in `pgvector`. That is how "something to travel" can surface a cycle without the words bike or cycle. If Workers AI is not configured, fails, or returns no semantic hits, search falls back to a regular SQL `ILIKE` match on title and description. The same embeddings power the similar-listings section on each item page.

![Handover smart search results for “something to travel,” with a cycle surfaced first.](./smart-search.png)

*Searching for "something to travel" surfaces a cycle first.*

### AI rewrite for listing descriptions

Sellers write their own draft first, then can choose **Improve with AI**. Llama 3.1 8B rewrites the text to be clearer in under 120 words, keeps the same language, and is instructed not to invent facts or contact details. Each member gets five improvements per calendar day, and a failed request does not use up a slot.

![A seller's original short listing description before using Improve with AI.](./before-enhance.png)

*Before: the seller's own draft.*

![The same listing description after Improve with AI rewrote it more clearly.](./after-enhance.png)

*After: rewritten with Llama 3.1 8B, same facts.*

Listings take one to five JPEG, PNG, or WebP photos (checked by MIME type and magic bytes, 4 MB max each and 4.5 MB total per upload), an optional campus meetup spot, and Available, Reserved, or Sold statuses (plus Pending, Rejected, and Removed in the lifecycle).

### Messages tied to a listing

Each conversation belongs to one listing and one buyer. Quick replies like "Is this still available?" and "Can we meet on campus?" start the conversation from the listing page. Inside the thread, messages poll every five seconds with cursor pagination (pausing when the tab is hidden) instead of holding a WebSocket open, and sending is optimistic: a pending message is replaced by the saved one, or reverted to the draft if it fails. **Report chat** and **Block member** sit inside the thread.

![A private Handover conversation tied to a listing, with campus meetup quick replies and reporting controls.](./conversation.png)

*A listing conversation with quick replies, reporting, and blocking.*

## 04. How moderation works

After a student sends a message, a background job classifies the newest message with Llama 3.1 8B using recent conversation context. It runs after the response via Next.js `after()`, so message delivery is not blocked. The goal is to catch requests to move to WhatsApp, insults, off-campus meetups, or advance-payment scams before a College Admin has to read every thread.

If the model is unavailable, returns nothing, or returns `NONE`, a regex fallback checks the message instead. Students can also report a conversation themselves. Anything flagged or reported lands in the College Admin's **Flagged Messages** queue with the flagged messages and per-category counts.

**Categories:** Off-platform contact · Rough or abusive language · Off-campus meetup · Scam or unsafe request · User reported

Admins can dismiss a flag or suspend either participant, which invalidates their session on their next mutation (or within 60 seconds on read requests). The queue states the rule directly: automated flags are suggestions, and a person reviews the messages before acting.

![Handover's College Admin Flagged Messages queue, showing a study table conversation flagged for review with per-category counts.](./flagg-ai-features.png)

*The College Admin Flagged Messages queue, with open counts per category and a link to the full chat.*

## 05. What I left out

A few limits are intentional. They keep the product small enough for one college to trust and run.

- **Online payments and escrow:** No eSewa, Khalti, or card checkout. Deals happen in person on campus.
- **`.edu` email verification:** Students are verified by a College Admin, not by an email domain.
- **WebSockets and push servers:** Messaging uses five-second polling with cursor pagination (paused when the tab is hidden).
- **Cloud object storage:** New listing photos are stored in Postgres for now; the tradeoff is below.
- **Cross-college trading:** Every browse, listing, category, saved item, and conversation query is scoped to the student's college on the server.

## 06. Tech stack & tradeoffs

### Stack

| Layer | Details |
| --- | --- |
| **Framework** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| **Database** | PostgreSQL on Neon with `pgvector` (1024-dimension embeddings, HNSW cosine index). Raw `pg` queries and SQL migrations; Prisma was removed. |
| **Auth** | NextAuth v5 (Credentials provider, JWT sessions), bcryptjs, Zod for validation |
| **AI** | Cloudflare Workers AI: `bge-large-en-v1.5` for embeddings, Llama 3.1 8B Instruct Fast for description rewrites and message safety classification |
| **Hosting** | Netlify + Neon |
| **Tests** | Vitest (16 test files, 76 tests): 12 sequential integration suites against a real PostgreSQL test database, plus 4 unit test files |

### Two decisions that shaped the build

#### Listing photos ended up inside Postgres

At first I wrote uploaded listing photos to `public/uploads/` on local disk, because I was running Postgres.app locally. When I deployed to Netlify + Neon, that disk did not persist across serverless instances. To ship on a free tier without adding another storage provider right away, I moved new uploads into an `UploadedImage` table as `BYTEA` and served them through `/api/uploads/[id]` with immutable one-year caching and `X-Content-Type-Options: nosniff`. Older files already committed under `public/uploads/listings/` still load as static assets.

The tradeoff is real: every uncached image request still goes through a serverless function and Neon. The follow-up I documented is a dual-read migration path to CDN-backed object storage.

#### Dropping Prisma and cutting sequential round-trips

The first version used Prisma and fetched a lot of data sequentially from the client. On a remote serverless database that latency added up quickly. Login was doing two database lookups and two bcrypt comparisons: one to return a clear pending, rejected, or suspended message, then another inside NextAuth. Creating a conversation took nine queries.

I moved to raw `pg` with SQL migrations, passed initial server-rendered data into pages instead of fetching on mount, and collapsed hot paths into CTEs and parallel queries. A short-lived HMAC-signed login ticket (60-second TTL) lets NextAuth skip the second bcrypt check after the status check. `GET /api/listings` went from five or six sequential queries to one parallel step, `POST /api/conversations` went from nine queries down to three, and login went down to one lookup and one bcrypt comparison.

#### Known limits

Cloudflare credentials are optional. Without them, semantic search falls back to keyword search, the description rewrite returns `503`, and safety classification uses the regex fallback. Uploaded images still depend on Postgres and a serverless function on cache misses.

---

*Handover · Designed and built by Pranish Paudel.*
