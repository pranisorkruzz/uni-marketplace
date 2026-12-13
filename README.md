# Campus Market

A college-by-college marketplace built with Next.js, TypeScript, Tailwind CSS, Prisma, and local PostgreSQL.

## Run locally

1. Install dependencies with `npm install`.
2. Start PostgreSQL in Postgres.app.
3. Copy `.env.example` to `.env` and set `DATABASE_URL` to your local PostgreSQL username, password if needed, and `campus_marketplace_dev` database.
4. Set `AUTH_SECRET` to the output of `npx auth secret` in `.env`.
5. Run `npm run db:generate` and `npm run db:migrate`.
6. Set `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD` (at least 12 characters), and `DEMO_MEMBER_PASSWORD` (at least 12 characters) in `.env`, then run `npm run db:seed`.
7. Start the app with `npm run dev` and open `http://localhost:3000`.

College registration creates a pending College and its initial pending College Admin together. Admins log in at `/login`. The seeded Platform Admin can review all College applications at `/platform-admin`, approve pending applications, or reject and suspend Colleges with an optional reason. Approval activates the College and its initial College Admin together. College Admin access is blocked if either the College or admin is inactive.

The Platform Admin dashboard also shows live counts of Colleges, Members, and Listings, manages the default global Categories, and can suspend or remove any Member and suspend or remove any Listing in any College. College Admins can remove active Listings in their own College and rename or delete their College's custom Categories from `/college-admin`.

The seed also creates the demo Colleges, default Categories, and Available Listings. It includes a public Hetauda demo catalog with committed images, attached to a synthetic demo account rather than copying local student accounts. Browse at `/browse` after signing in with `demo-kathmandu@market.demo`, `demo-pokhara@market.demo`, or `demo-hetauda@market.demo`; all use the password set in `DEMO_MEMBER_PASSWORD`.

## Free deployment (Vercel + Neon)

This app needs a hosted PostgreSQL database at runtime. Vercel does not connect to your laptop's local PostgreSQL. Neon supplies the hosted database; Vercel hosts the Next.js app. The committed files in `public/images` and `public/uploads` remain available as static assets, and new listing photos are stored in PostgreSQL.

1. Create a free Neon PostgreSQL project and copy its pooled connection string. Keep the `sslmode=require` part and set it as `DATABASE_URL` in Vercel.
2. Import this GitHub repository into Vercel. Set `AUTH_SECRET` to a long random secret, plus `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_PASSWORD` (at least 12 characters), `PLATFORM_ADMIN_NAME`, and `DEMO_MEMBER_PASSWORD` (at least 12 characters) in the Vercel project environment variables.
3. Deploy. The build command generates the Prisma client before running `next build`.
4. From a trusted local terminal with the same Neon URL and seed environment variables, run `npx prisma migrate deploy`, then `npm run db:seed`. This creates the tables and demo catalog. Seed again after future fixture changes; the seed is safe to rerun.

Use a separate local `DATABASE_URL` for development. Do not commit `.env` or real account data. If your database host applies connection limits, use Neon's pooled URL for the app and its direct URL for migrations if needed.

## Registration integration tests

Create a local `campus_marketplace_test` database, copy `.env.test.example` to `.env.test`, and set its `DATABASE_URL` to that database. Run `npm run db:generate`, `npm run db:migrate:test`, then `npm test`. The test suite refuses to run against a database URL that does not contain `campus_marketplace_test`.

## Useful commands

- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm run db:generate`
- `npm run db:migrate`
- `npm run db:migrate:test`
- `npm test`
