# Local fixture demo

Use Node.js 22.12+ on the Node 22 line, or Node.js 24 LTS. From the repository root, run `npm ci`, `npm ci --prefix demo`, and `npm run demo`, then open http://127.0.0.1:4173. Click **Sign in as fixture reader**, ask the prefilled question, and click the mailbox citation. Try an unrelated question to see the no-evidence response. Stop the server with Ctrl+C. If port 4173 is occupied, set `FIXTURE_PORT` to an unused port and open the URL printed at startup.

This separate loopback-only server uses an in-memory Better Auth session with a synthetic user, app-owned messages and a deterministic response; it does not perform Google sign-in, connect to Gmail, call a model provider, or use PostgreSQL. It refuses to start with `NODE_ENV=production` and is not mounted by the production server. Fixture sign-in bypasses OAuth and is for this local demonstration only. Do not expose the demo server to other users or networks.

The source reader renders plain text, never message HTML. Citation lookups are authorized against the active session. The matching logic is deliberately narrow and is not a general mail search.
