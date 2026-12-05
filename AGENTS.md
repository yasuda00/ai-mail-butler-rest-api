## Agent skills

### Issue tracker

Track work in GitHub Issues for `yasuda00/ai-mail-butler-rest-api` using `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Use the single-context layout with root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.

### Testing

Run `npm test` for the isolated unit suite. Add tests under `tests/unit/` for HTTP behavior and under `tests/integration/` for PostgreSQL-backed checks; see `tests/README.md`. Integration tests must use a dedicated loopback PostgreSQL test database, never a hosted or production database.
