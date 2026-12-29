# Campus Market

A college-by-college marketplace built with Next.js, TypeScript, Tailwind CSS, PostgreSQL, and `pg`.

## Run locally

1. Install dependencies with `npm install`.
2. Start PostgreSQL in Postgres.app.
3. Copy `.env.example` to `.env` and set `DATABASE_URL` to your local PostgreSQL username, password if needed, and `campus_marketplace_dev` database.
4. Set `AUTH_SECRET` to the output of `npx auth secret` in `.env`.
5. Run `npm run db:migrate`.
6. Set `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` (at least 12 characters) in `.env`, then run `npm run db:seed`.
7. Start the app with `npm run dev` and open `http://localhost:3000`.

College registration creates a pending College and its initial pending College Admin together. Admins log in at `/login`. The seeded Platform Admin can review all College applications at `/platform-admin`, approve pending applications, or reject and suspend Colleges with an optional reason. Approval activates the College and its initial College Admin together. College Admin access is blocked if either the College or admin is inactive.

The Platform Admin dashboard also shows live counts of Colleges, Members, and Listings, manages the default global Categories, and can suspend or remove any Member and suspend or remove any Listing in any College. College Admins can remove active Listings in their own College and rename or delete their College's custom Categories from `/college-admin`.

The seed creates the Platform Admin account, default global Categories, and Hetauda City College with its custom Categories. It does not seed demo Colleges, demo Members, or sample Listings; the homepage Campus Board displays real Available Listings from Hetauda City College.

## Free deployment (Netlify + Neon)

This app needs a hosted PostgreSQL database at runtime. Netlify does not connect to your laptop's local PostgreSQL. Neon supplies the hosted database; Netlify hosts the Next.js app. The committed files in `public/uploads` remain available as static assets, and new listing photos are stored in PostgreSQL.

1. Create a free Neon PostgreSQL project and copy its pooled connection string. Keep the `sslmode=require` part and set it as `DATABASE_URL` in Netlify.
2. Import this GitHub repository into Netlify. Set `AUTH_SECRET` to a long random secret, plus `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD` (at least 12 characters), and `PLATFORM_ADMIN_NAME` in the Netlify project environment variables.
3. Optionally set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` to enable Workers AI features, and `PG_POOL_MAX` to adjust the PostgreSQL pool size (defaults to 5). Deploy; the build command runs `next build`.
4. From a trusted local terminal with the same Neon URL and seed environment variables, run `npm run db:migrate`, then `npm run db:seed`. This creates the tables, Platform Admin, default Categories, and Hetauda City College. The seed is safe to rerun.

Use a separate local `DATABASE_URL` for development. Do not commit `.env` or real account data. If your database host applies connection limits, use Neon's pooled URL for the app and its direct URL for migrations if needed.

## Registration integration tests

Create a local `campus_marketplace_test` database, copy `.env.test.example` to `.env.test`, and set its `DATABASE_URL` to that database. Run `npm run db:migrate:test`, then `npm test`. The test suite refuses to run against a database URL that does not contain `campus_marketplace_test`.

## Useful commands

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm run db:migrate`
- `npm run db:migrate:test`
- `npm test`
