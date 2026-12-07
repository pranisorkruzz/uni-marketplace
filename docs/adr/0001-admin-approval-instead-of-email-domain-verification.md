# Two-Tier Admin Approval Instead of Email-Domain Verification

We isolate each **College** by `collegeId` and gate access via explicit admin approval rather than `.edu` email-domain verification: a **Platform Admin** approves new **Colleges** (and their initial **College Admin**), while each **College Admin** approves pending **Members** (using Student ID and Department/Batch) and pending **Listings** before they appear on the college browse page. Custom **Categories** created by a **Member** remain hidden from browse filters until at least one **Listing** in that **Category** is approved.
