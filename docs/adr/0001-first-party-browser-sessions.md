# Use first-party session cookies for Vue

Vue and the API can deploy on separate hosts, but the browser uses one public origin. A reverse proxy forwards `/api` and the Google OAuth callback to the API. This lets Vue use an HttpOnly Mail Butler session cookie without relying on cross-site cookies or exposing a session credential to JavaScript.

The trade-off is that the proxy must preserve the callback path, query string, and `Set-Cookie` headers. See the [auth guide](../auth.md) for setup and live checks. Native mobile sign-in is out of scope.