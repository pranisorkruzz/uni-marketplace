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

The seed also creates the demo Colleges, default Categories, and Available Listings. Browse at `/browse` after signing in with `demo-kathmandu@market.demo` or `demo-pokhara@market.demo`; both use the password set in `DEMO_MEMBER_PASSWORD`.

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
