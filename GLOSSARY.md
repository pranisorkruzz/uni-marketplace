# Campus Marketplace

Multi-tenant college marketplace where each **College** operates an isolated campus buy-and-sell environment moderated by its own **College Admin** and overseen by a **Platform Admin**.

## Language

**College**:
An isolated campus marketplace tenant that owns its **Members**, **College Admins**, and **Listings**, and must be approved by a **Platform Admin** before becoming active.
_Avoid_: Campus, school, tenant, organization

**Platform Admin**:
A system-wide operator who approves new **Colleges** and can moderate any **College**, **Member**, or **Listing** across the platform.
_Avoid_: Developer, super admin, root

**College Admin**:
An administrator scoped to a single **College** who reviews and approves pending **Members** and pending **Listings**, and moderates active **Listings** and custom **Categories** within that **College**.
_Avoid_: Moderator, campus manager, local admin

**Member**:
A user belonging to a single **College** who can both publish **Listings** and purchase **Listings** within that **College** once approved by a **College Admin**.
_Avoid_: User, student, account, buyer, seller

**Listing**:
An item posted for sale by a **Member** inside their **College**'s marketplace, which starts in a pending state and must be approved by a **College Admin** before appearing on the browse page.
_Avoid_: Product, item, post

**Category**:
A classification label for **Listings**, pre-seeded with defaults and extensible by **Members** when posting new kinds of items.
_Avoid_: Tag, group, section

**Conversation**:
A private message thread between a prospective buyer **Member** and the selling **Member**, scoped to a single **Listing**.
_Avoid_: Chat, DM, inquiry

**Message**:
An individual text entry sent by a **Member** inside a **Conversation**.
_Avoid_: Note, reply, comment
