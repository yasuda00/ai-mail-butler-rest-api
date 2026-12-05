# Google sign-in for Vue

Mail Butler uses Google as its only sign-in provider. First sign-in creates a Mail Butler user. Google Cloud controls eligibility; there is no app allowlist or password login. Sign-in requests only identity scopes (`openid`, `email`, `profile`). The API does not persist Google ID, access, or refresh tokens, and sign-in does not connect a Gmail inbox or grant Gmail access. See the [session architecture decision](adr/0001-first-party-browser-sessions.md).

## Server setup

1. Choose an audience in **Google Auth Platform → Audience**. For **External** apps in **Testing**, Google's [identity-only exception](https://support.google.com/cloud/answer/15549945) means users do not need to be on the Test users list when the app requests only the sign-in scopes above. Testing is not an invite list for Mail Butler. Use **Internal** when sign-in should be limited to a Google Workspace organization and the project belongs to that organization. **Personal** is optional for a new app that only its creator should use; that audience cannot be changed later.
2. Create a **Web application** OAuth client. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the API; never ship the secret to clients. Set `BETTER_AUTH_URL` to the browser-visible origin (no `/api` or trailing path) and register `<BETTER_AUTH_URL>/api/auth/callback/google` as an exact authorized redirect URI for the web client. Use `http://localhost:3000` for direct local API calls or the Vue development origin (e.g. `http://localhost:5173`) when using its proxy. Use HTTPS for production.
3. Set `BETTER_AUTH_SECRET` to a stable random value of at least 32 characters. Generate one locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Do not paste the output in chat or expose it to either client.
4. Apply the checked-in Prisma migration to the intended database before starting the API. The auth tables are backend-only; leave Supabase Row Level Security enabled with no public policies for them, and use an appropriate backend database role.

## Vue: browser session cookie

- In production, rewrite `/api/:path*` from Vercel to `https://YOUR-API.onrender.com/api/:path*`, preserving the prefix, query, and response `Set-Cookie` headers. This is a proxy rewrite, not a redirect. Point `BETTER_AUTH_URL` and the Google callback at the Vercel origin. Vue's development proxy also needs to preserve `/api`; it is not part of the production build. Do not fetch the Render origin directly from the browser. Do not cache auth routes or `/api/me` at the proxy.
- `POST /api/auth/sign-in/social` with JSON `{"provider":"google","callbackURL":"/inbox","errorCallbackURL":"/login","disableRedirect":true}`. Navigate the browser to the returned `url`. Google returns the browser to `/api/auth/callback/google`; the API sets a session cookie and redirects to the app. Use actual Vue routes for the success/error destinations.
- `GET /api/me` uses the same-origin cookie. `POST /api/auth/sign-out` with JSON `{}` revokes the current Mail Butler session and clears the cookie on success. If sign-out fails, show that it did not complete and let the user retry.

`GET /api/me` returns `200` with `{user: {id, name, email, image, emailVerified}, expiresAt}` or `401` without a valid Mail Butler session. Signing out of Mail Butler does not sign the user out of Google or revoke a Google grant.

## Live checks before release

This repository ships no frontend, mobile app, or deployment config. [Fixture tests](../tests/README.md) do not verify live Google sign-in. With separate approval, test the OAuth callback, cookie, and sign-out through the real browser proxy. Exercise retry after a sign-out failure.
