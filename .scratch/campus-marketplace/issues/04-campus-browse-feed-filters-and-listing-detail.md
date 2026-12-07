# 04: Campus Browse Feed, Filters & Listing Detail

**What to build:** An approved **Member** can log in and immediately browse seeded `Available` **Listings** strictly isolated to their own **College**, search by keyword, filter by **Category**, condition, and price range, and click into a **Listing** detail page showing its photo gallery, NPR price, condition, **Category**, description, optional campus meetup spot, and seller info.

**Blocked by:** 03: Member Signup & College Admin Approval Gate

**Status:** complete

- [x] Seeded default **Categories** and sample `Available` **Listings** exist for demo **Colleges** so the browse feed is immediately clickable
- [x] Browse feed displays only approved `Available` **Listings** belonging to the signed-in **Member**'s **College**
- [x] **Members** can search by keyword and filter by **Category**, condition (`New`, `Like New`, `Good`, `Fair`), and min/max NPR price
- [x] Clicking a **Listing** card opens its detail page with photo gallery, NPR price, condition, **Category**, description, optional campus meetup spot, and seller name/department
- [x] Integration tests verify strict **College** isolation (a **Member** of College A cannot view or fetch **Listings** from College B) and filter accuracy
