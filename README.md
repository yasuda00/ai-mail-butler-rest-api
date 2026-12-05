# AI Mail Butler REST API

Express 5 and PostgreSQL backend using Prisma ORM, with separated health and database-readiness endpoints, Prisma migrations, and an explicit test area for agents.

## Local setup

Requires Node.js 22+ (required by Kysely, a Better Auth dependency) and a Supabase project (PostgreSQL).

1. `npm install`
2. In Supabase, open **Project Settings → Database → Connection string** and copy a direct connection URI. Use the direct connection for migrations; for the app runtime, Supabase's session pooler is also supported. Add `?sslmode=require` if it is not present.
3. Copy `.env.example` to `.env`, set `DATABASE_URL` to your Supabase URI, and replace placeholders. URL-encode special characters in the database password. Never commit `.env` or paste credentials into source files.
4. Configure Google sign-in and the session secret as described in [the auth guide](docs/auth.md).
5. Run `npm run db:deploy` against the intended development database to apply the checked-in auth migration, then `npm start`. With `.env.example` settings, the API listens on `http://localhost:3000`.

`GET /health` checks process liveness without querying PostgreSQL. `GET /ready` runs a Prisma `SELECT 1` and returns 503 if PostgreSQL is unavailable. Unknown routes return JSON 404s.

## Agent testing

- `tests/unit/`: fast, isolated public-HTTP behavior tests; use `npm test` or `npm run test:unit`. Auth unit tests use in-memory storage only.
- `tests/integration/`: PostgreSQL-backed checks against dedicated local databases only. See the [test guide](tests/README.md) for `npm run test:integration` and the separate opt-in auth fixture.
- Do not put live Gmail, hosted-database, or production writes in routine tests. Use deterministic fixtures locally; obtain separate approval before credentialed/live tests.
- Add future tests at observable API boundaries, not private helper methods. Add database tests only against the dedicated test DB.

## Migrations

Define data models in `prisma/schema.prisma`; use `npm run db:migrate -- --name <name>` to create development migrations under `prisma/migrations/`. Generate the client with `npm run db:generate` (also run after install). Apply reviewed migrations to Supabase using the direct database connection. Review and back up before any hosted schema changes.
