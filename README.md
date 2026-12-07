# Campus Market

A college-by-college marketplace built with Next.js, TypeScript, Tailwind CSS, Prisma, and local PostgreSQL.

## Run locally

1. Install dependencies with `npm install`.
2. Start PostgreSQL in Postgres.app.
3. Copy `.env.example` to `.env` and set `DATABASE_URL` to your local PostgreSQL username, password if needed, and `campus_marketplace_dev` database.
4. Run `npm run db:generate` and `npm run db:migrate`.
5. Start the app with `npm run dev` and open `http://localhost:3000`.

The first browser flow is College registration. Each application creates a pending College and its initial pending College Admin together. College Admin passwords are hashed before storage. Platform Admin approval and member sign-up are built in later tickets.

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
