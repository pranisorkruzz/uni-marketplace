# 06: Marketplace Conversations & Live-Polling Messages

**What to build:** On any active **Listing** detail page, a buying **Member** can click Facebook Marketplace–style quick-reply starter buttons (such as *"Is this still available?"*) or type a custom **Message** to open a **Conversation** with the selling **Member**; both **Members** can browse their **Conversations** inbox and exchange **Messages** with ~3-second polling.

**Blocked by:** 05: Post a Listing, Local Photo Uploads & College Admin Approval Queue

**Status:** ready-for-agent

- [ ] Clicking a quick-reply starter or sending a custom **Message** on an `Available` or `Reserved` **Listing** creates or reuses the single **Conversation** for that `(Listing, buyer Member)` pair
- [ ] **Members** cannot start a **Conversation** on their own **Listing** or on a **Listing** outside their **College**
- [ ] Both buyer and seller **Members** see their active **Conversations** in an inbox showing the **Listing** thumbnail/title, other participant, and latest **Message**
- [ ] An open **Conversation** polls for new **Messages** approximately every 3 seconds and appends incoming **Messages** without a full page reload
- [ ] Integration tests verify unique `(Listing, buyer Member)` **Conversation** enforcement, same-**College** access control, and **Message** persistence/retrieval
