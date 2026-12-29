# PostgreSQL Image Storage and Polling-Based Messaging

Listing photos are validated as JPEG, PNG, or WebP images and stored as `BYTEA` in the PostgreSQL `UploadedImage` table. Listings persist ordered `/api/uploads/[id]` URLs, and the route serves the image bytes with the stored image MIME type and `nosniff`. Keeping uploads in PostgreSQL makes listing photo uploads available across Netlify serverless instances instead of relying on instance-local disk.

**Conversations** and **Messages** use lightweight ~3-second polling inside Next.js instead of a separate WebSocket server. Online payment integrations (eSewa/Khalti) are intentionally omitted in favor of in-person campus meetups.
