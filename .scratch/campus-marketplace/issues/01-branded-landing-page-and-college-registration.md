# 01: Branded Landing Page & College Registration

**What to build:** A prospective **College Admin** can open the cobalt-blue and electric-lime Campus Marketplace landing page in the browser, click **Register Your College**, submit a **College** (name, slug, city) along with their initial **College Admin** credentials, and see a pending confirmation screen backed by local PostgreSQL.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Visiting the root URL renders the branded cobalt-blue and electric-lime landing page with navigation to register a **College**, sign up as a **Member**, or log in
- [ ] Submitting the **College** registration form creates a `Pending` **College** and its initial `Pending` **College Admin** in local PostgreSQL
- [ ] Duplicate **College** slugs or duplicate **College Admin** emails return a clear validation error without creating partial records
- [ ] Submitting valid registration details redirects to a clear pending-approval confirmation screen
- [ ] Integration tests verify **College** registration persistence and duplicate-input rejection against a test PostgreSQL database
