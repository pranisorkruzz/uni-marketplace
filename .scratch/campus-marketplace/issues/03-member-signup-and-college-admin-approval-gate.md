# 03: Member Signup & College Admin Approval Gate

**What to build:** A prospective **Member** can select an active **College** in the browser and sign up with their full name, email, password, Student ID, and Department/Batch; logging in before approval shows a pending or rejected status screen, while that **College**'s **College Admin** can review pending **Members**, click **Approve**, **Reject** (with reason), or **Ban/Suspend**, and add additional **College Admins** for their **College**.

**Blocked by:** 02: Platform Admin Login & College Approval Queue

**Status:** ready-for-agent

- [ ] **Member** signup lists only `Active` **Colleges** and collects full name, email, password, Student ID, and Department/Batch
- [ ] Attempting to log in as a `Pending`, `Rejected`, or `Suspended` **Member** shows a clear status screen (with any rejection reason) and denies marketplace access
- [ ] **College Admin** sees only pending and active **Members** belonging to their own **College** (including Student ID and Department/Batch)
- [ ] **College Admin** can click **Approve**, **Reject** (with optional reason), or **Ban/Suspend** on a **Member** in their **College**, and can add another **College Admin** for their **College**
- [ ] Integration tests verify cross-college isolation for **College Admin** actions and all **Member** approval/ban transitions
