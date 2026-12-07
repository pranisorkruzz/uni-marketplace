# Campus Marketplace Specification

## Problem Statement

College students need a trusted, campus-specific place to buy and sell second-hand items such as textbooks, electronics, hostel essentials, cycles, lab gear, and notes with fellow students on their own campus. General marketplaces mix listings across entire cities and lack campus-level verification, while individual colleges rarely have the engineering resources to build and maintain their own marketplace from scratch.

## Solution

Campus Marketplace is a multi-tenant web application where each **College** operates an isolated campus buy-and-sell environment moderated by its own **College Admin**, while a **Platform Admin** oversees college onboarding and global moderation. Prospective **Colleges** register with an initial **College Admin** account and go live once approved by a **Platform Admin**. **Members** sign up under their **College** with their Student ID and Department/Batch, log in once approved by their **College Admin**, post **Listings** (which are reviewed and approved by their **College Admin** before appearing on the campus browse page), and coordinate in-person campus meetups via Facebook Marketplace–style **Conversations** and **Messages**.

## User Stories

1. As a prospective **College Admin**, I want to register my **College** along with my initial **College Admin** credentials, so that our campus can apply to join the marketplace.
2. As a prospective **College Admin**, I want to see a clear pending or rejected status message if I try to log in before **Platform Admin** approval, so that I understand why the **College** dashboard is not yet accessible.
3. As a **Platform Admin**, I want to view all pending, active, rejected, and suspended **Colleges**, so that I can manage campus onboarding across the platform.
4. As a **Platform Admin**, I want to approve a pending **College** (activating both the **College** and its initial **College Admin**), so that the campus can begin onboarding **Members**.
5. As a **Platform Admin**, I want to reject or suspend a **College** with an optional reason, so that unauthorized or problematic campuses cannot operate on the platform.
6. As a **Platform Admin**, I want to view platform-wide counts of **Colleges**, **Members**, and **Listings**, so that I can monitor overall system activity.
7. As a **Platform Admin**, I want to moderate or remove any **Member** or **Listing** across any **College**, so that I can intervene when campus-level moderation is insufficient.
8. As a **Platform Admin**, I want to manage the default global **Categories** seeded for all **Colleges**, so that every newly approved campus starts with relevant **Category** options.
9. As a prospective **Member**, I want to sign up by selecting my **College** and providing my full name, email, password, Student ID, and Department/Batch, so that my **College Admin** can verify I belong to the campus.
10. As a **Member** whose account is pending or rejected, I want to see my current status (and any rejection reason) when I attempt to log in, so that I know whether I am waiting for review or why I was declined.
11. As a **College Admin**, I want to view pending **Member** registrations for my **College** including their Student ID and Department/Batch, so that I can verify their campus identity.
12. As a **College Admin**, I want to approve or reject (with an optional reason) pending **Members** in my **College**, so that only verified students from my campus can access our marketplace.
13. As a **College Admin**, I want to ban or suspend an active **Member** in my **College**, so that bad actors lose access to posting and messaging.
14. As a **College Admin**, I want to add additional **College Admins** for my **College**, so that moderation duties can be shared on campus.
15. As an approved **Member**, I want to browse only the approved `Available` **Listings** belonging to my own **College**, so that every item I see is local to my campus.
16. As an approved **Member**, I want to search **Listings** by keyword and filter by **Category**, condition, and price range, so that I can quickly find what I need.
17. As an approved **Member**, I want to view a **Listing** detail page with its photo gallery, price in NPR/Rs., condition, **Category**, description, optional campus meetup spot, and seller info, so that I can evaluate the item before reaching out.
18. As an approved **Member**, I want to create a new **Listing** with a title, description, price (NPR/Rs.), condition (`New`, `Like New`, `Good`, `Fair`), **Category**, 1–5 uploaded photos, and an optional campus meetup spot, so that I can sell items to other **Members** on my campus.
19. As an approved **Member**, I want to type a new custom **Category** when creating a **Listing** if none of the existing **Categories** fit, so that unique campus items are still properly classified.
20. As an approved **Member**, I want my newly submitted **Listing** to enter a `Pending` state for **College Admin** review, so that campus listings stay relevant and moderated.
21. As a **College Admin**, I want to review a queue of `Pending` **Listings** in my **College** (including any newly proposed custom **Category**), so that I can approve valid items before they appear on the browse page.
22. As a **College Admin**, I want to approve a `Pending` **Listing** (making both the **Listing** and any new custom **Category** visible on my **College**'s browse page) or reject it with an optional reason, so that inappropriate or spam **Listings** never go public.
23. As a **College Admin**, I want to remove any active **Listing** in my **College** and rename or delete custom **Categories** scoped to my **College**, so that our campus feed stays clean and organized.
24. As a selling **Member**, I want to view all my **Listings** across `Pending`, `Available`, `Reserved`, `Sold`, `Rejected`, and `Removed` states under "My Listings", so that I can track their status in one place.
25. As a selling **Member**, I want to see the rejection reason on a `Rejected` **Listing** and edit and resubmit it for **College Admin** approval, so that I can fix issues without recreating the **Listing** from scratch.
26. As a selling **Member**, I want to toggle my approved **Listing** between `Available`, `Reserved`, and `Sold` (or mark it `Removed`), so that buyers know whether the item is still up for grabs.
27. As a buying **Member**, I want to start a **Conversation** on a **Listing** using quick-reply starter buttons (such as *"Is this still available?"*) or a custom **Message**, so that I can contact the seller effortlessly like on Facebook Marketplace.
28. As a buying or selling **Member**, I want a single **Conversation** thread per `(Listing, buyer Member)` pair, so that all **Messages** about that item stay organized in one thread.
29. As a **Member**, I want my open **Conversation** to automatically refresh **Messages** via lightweight polling and show an inbox of all my active **Conversations**, so that I can coordinate campus meetups smoothly without manual page reloads.
30. As any **Member** or admin, I want the interface to reflect the cobalt-blue and electric-lime visual identity on a clean, photo-first layout, so that the marketplace feels energetic while keeping item photos easy to browse.

## Implementation Decisions

- **Framework & Stack**: Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, local PostgreSQL (via Postgres.app), and Auth.js (Credentials provider) storing user role (`Platform Admin`, `College Admin`, `Member`), `collegeId`, and approval status in the session.
- **Multi-Tenant Isolation**: Every **College** is an isolated tenant keyed by `collegeId`. All **Member** queries, **Listing** browse feeds, custom **Categories**, and **Conversations** enforce `collegeId` scoping at the server boundary; **Platform Admin** is the only role permitted to query across **Colleges**.
- **Two-Tier Onboarding & Approval Gates**:
  - **College** onboarding registers both the **College** (name, slug, city) and its initial **College Admin** in `Pending` status until a **Platform Admin** approves or rejects the **College**.
  - **Member** signup requires **College** selection, Student ID, and Department/Batch, starting in `Pending` status until a **College Admin** approves or rejects (with optional reason). Suspended/banned **Members** are blocked from logging in and posting.
  - **Listing** creation starts in `Pending` status until a **College Admin** approves (transitioning to `Available`) or rejects (transitioning to `Rejected` with an optional reason). Rejected **Listings** can be edited and resubmitted to `Pending` by their selling **Member**.
- **Categories Visibility Rule**: Default **Categories** are seeded globally and available to all **Colleges**. **Member**-created **Categories** are scoped to the **Member**'s **College** and remain hidden from the college's browse filters until at least one **Listing** in that **Category** has been approved by a **College Admin**.
- **Local Image Storage**: **Listing** uploads accept 1–5 image files, store them locally on disk under the project's public uploads directory, and persist their file paths and display order in PostgreSQL.
- **Messaging Architecture**: One **Conversation** per `(Listing, buyer Member)` pair, enforcing that both participants belong to the same **College** and the **Listing** is active (`Available` or `Reserved`). The **Conversation** view uses ~3-second HTTP polling against Next.js route handlers rather than a separate WebSocket server.
- **Visual Design**: Cobalt-blue and electric-lime brand palette derived from the design inspirations, paired with high-contrast neutral surfaces for **Listing** cards, photo galleries, and admin tables.

## Testing Decisions

- **What Makes a Good Test**: Tests should exercise external behavior through high-level HTTP/API and server-action boundaries against a real test PostgreSQL database, asserting observable state transitions, authorization/tenant-isolation guarantees, and returned payloads rather than internal function calls or ORM query shapes.
- **Proposed Testing Seams** (highest-level seams, covering the whole system with minimal surface area):
  1. **Authenticated API / Server Boundary Seam**: Drive full workflows through the Next.js Route Handlers / Server Actions with real session contexts (`Platform Admin`, `College Admin`, `Member` across two distinct **Colleges**) against a seeded test PostgreSQL database—verifying tenant isolation (`College A` cannot see `College B` **Listings**, **Categories**, or **Conversations**), approval state machines (**College**, **Member**, and **Listing** approvals/rejections/resubmissions), custom **Category** visibility gating, **Listing** photo upload persistence, and **Conversation**/**Message** creation and polling.
  2. **Critical End-to-End UI Smoke Seam (Optional/Playwright)**: Verify core user journeys in a real browser (signup status screen, **College Admin** approval queue, creating & approving a **Listing**, and sending a **Message** in a **Conversation**).
- **Prior Art**: This is a greenfield project with no existing test suite yet; the first integration tests will establish the test harness (Vitest + test PostgreSQL database reset between suites).

## Out of Scope

- Online payment integrations (including eSewa, Khalti, Stripe, or any checkout/escrow flow).
- `.edu` or college email-domain verification.
- Cloud deployment or cloud object storage (Vercel hosting, Vercel Blob, S3, Cloudinary).
- Real-time WebSocket / push notification servers.
- Cross-college browsing or trading between different **Colleges**.

## Further Notes

- No issue tracker or triage label configuration was present in the repository, so this specification is captured locally in the repository docs.
- Visual references live in the design inspirations folder alongside the original project idea notes.
