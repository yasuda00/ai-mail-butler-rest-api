# Tests for agents

## Unit tests (no services)

Run `npm test` for isolated HTTP behavior tests. The auth suite under `tests/unit/` always uses Better Auth's in-memory adapter; it does not require PostgreSQL, provider credentials, or `.env`. Keep external provider calls simulated. Live OAuth checks require separate approval; see the [auth guide](../docs/auth.md#live-checks-before-release).

## Local PostgreSQL integration

For the database and API suites, configure separate local `DATABASE_URL` and `TEST_DATABASE_URL` database names in `.env`. Prisma uses `DATABASE_URL`; the integration API runner temporarily points Prisma at `TEST_DATABASE_URL`. Run `npm run test:integration`. The guard refuses unset or identical URLs and non-loopback test hosts. Never aim these suites at a hosted, shared, or production database.

### Opt-in auth database fixture

The Prisma-backed auth check is separate from the unit suite. Create a fresh disposable PostgreSQL database named `auth_fixture_<hex>` on `127.0.0.1` and apply the checked-in migrations to that database. Set `AUTH_FIXTURE_DATABASE_URL` in the test process to its `postgresql://` URL (no query or fragment), then run `node --test tests/integration/auth.test.js`. This entry point requires explicit opt-in via that variable and guards the fixture target before connecting. Use a fresh database for each run: the assertions create users and sessions. Do not reuse the app database or point the fixture at Supabase. Google remains simulated even in this suite.
