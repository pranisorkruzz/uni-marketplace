# 02: Platform Admin Login & College Approval Queue

**What to build:** A seeded **Platform Admin** can log in, view pending, active, rejected, and suspended **Colleges** in an approval queue, and click **Approve**, **Reject** (with optional reason), or **Suspend**; an approved **College Admin** can then log in to their campus admin view, while pending or rejected **College Admins** see their current status screen.

**Blocked by:** 01: Branded Landing Page & College Registration

**Status:** ready-for-agent

- [ ] A seeded **Platform Admin** account can log in and access the **Platform Admin** dashboard
- [ ] Attempting to log in as a `Pending`, `Rejected`, or `Suspended` **College Admin** displays a clear status screen (including any rejection reason) instead of granting dashboard access
- [ ] **Platform Admin** can click **Approve** on a `Pending` **College**, activating both the **College** and its initial **College Admin** so they can log in
- [ ] **Platform Admin** can click **Reject** or **Suspend** on a **College** with an optional reason, immediately blocking login for that **College**'s accounts
- [ ] Integration tests verify **Platform Admin** authorization boundaries and **College** approval/rejection/suspension state transitions
