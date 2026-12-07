# 05: Post a Listing, Local Photo Uploads & College Admin Approval Queue

**What to build:** An approved **Member** can click **Post Listing**, upload 1–5 photos stored locally on disk, pick an existing **Category** or type a new **College**-scoped **Category**, and submit into `Pending`; their **College Admin** can click **Approve** (publishing the **Listing** as `Available` and revealing any new custom **Category** on the browse feed) or **Reject** with a reason; the selling **Member** can manage **My Listings** to edit and resubmit rejected **Listings** and toggle `Available`, `Reserved`, `Sold`, or `Removed`.

**Blocked by:** 04: Campus Browse Feed, Filters & Listing Detail

**Status:** ready-for-agent

- [ ] **Member** can submit a **Listing** with title, description, NPR price, condition, existing or newly typed **Category**, 1–5 uploaded photos saved locally, and optional meetup spot
- [ ] Newly submitted **Listings** start as `Pending` and do not appear on the browse feed; any newly typed custom **Category** stays hidden from browse filters until a **Listing** using it is approved
- [ ] **College Admin** can view pending **Listings** for their **College** and click **Approve** (`Available`) or **Reject** (with optional reason)
- [ ] Selling **Member** can view all their **Listings** in **My Listings**, edit and resubmit a `Rejected` **Listing** back to `Pending`, and toggle approved **Listings** between `Available`, `Reserved`, `Sold`, and `Removed`
- [ ] Integration tests verify photo upload persistence, custom **Category** visibility gating, **College Admin** approval/rejection, and seller lifecycle transitions
