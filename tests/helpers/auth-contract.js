import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createApp } from '../../src/app.js';

const loopbackFetch = globalThis.fetch;

export async function serveAuth(run, { prisma, authDatabase } = {}) {
  const server = createApp({
    prisma: prisma ?? { $queryRaw: async () => [] },
    authConfig: {
      BETTER_AUTH_URL: 'https://app.example.test',
      BETTER_AUTH_SECRET: 'fixture-secret-not-for-production-e7adeb01',
      GOOGLE_CLIENT_ID: 'web-client.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'fixture-google-secret',
    },
    authDatabase,
  }).listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
  try {
    await run((path, options) => loopbackFetch(`http://127.0.0.1:${server.address().port}${path}`, {
      redirect: 'manual', signal: AbortSignal.timeout(5000), ...options,
    }));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

export function json(body, headers = {}) {
  return { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) };
}

export function googleFixture(t) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = 'test-key';
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const issue = (audience, nonce) => {
    const iat = Math.floor(Date.now() / 1000);
    const message = `${encode({ alg: 'RS256', kid })}.${encode({
      iss: 'https://accounts.google.com', aud: audience, sub: 'fixture-subject', nonce,
      iat, exp: iat + 600, email: 'reader@example.test', email_verified: true, name: 'Test Reader',
    })}`;
    return `${message}.${sign('RSA-SHA256', Buffer.from(message), privateKey).toString('base64url')}`;
  };
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256' }] });
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      const params = new URLSearchParams(options?.body ?? await input.text());
      assert.ok(params.get('code_verifier'));
      assert.equal(params.get('redirect_uri'), 'https://app.example.test/api/auth/callback/google');
      return Response.json({ id_token: issue('web-client.apps.googleusercontent.com'),
        access_token: 'fixture-provider-token', refresh_token: 'fixture-refresh-token', expires_in: 3600,
        token_type: 'Bearer', scope: 'openid email profile' });
    }
    throw new Error(`Unexpected fixture network request: ${url}`);
  });
  return issue;
}

export async function browserSignIn(request) {
  const start = await request('/api/auth/sign-in/social', json({ provider: 'google', callbackURL: '/inbox' }, {
    Origin: 'https://app.example.test',
  }));
  assert.equal(start.status, 200);
  const state = new URL((await start.json()).url).searchParams.get('state');
  const cookies = (response) => response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  const callback = await request(`/api/auth/callback/google?code=fixture-code&state=${encodeURIComponent(state)}`, {
    headers: { Cookie: cookies(start) },
  });
  assert.equal(callback.status, 302);
  assert.equal(new URL(callback.headers.get('location'), 'https://app.example.test').href, 'https://app.example.test/inbox');
  assert.equal(callback.headers.get('set-auth-token'), null);
  return { Cookie: cookies(callback) };
}

export function authContract(withAuth) {
  test('Google browser sign-in uses the public callback, PKCE, and identity scopes only', async () => {
    await withAuth(async (request) => {
      const response = await request('/api/auth/sign-in/social', json({ provider: 'google', callbackURL: '/inbox' }, {
        Origin: 'https://app.example.test',
      }));
      assert.equal(response.status, 200);
      const url = new URL((await response.json()).url);
      assert.equal(url.origin, 'https://accounts.google.com');
      assert.equal(url.searchParams.get('client_id'), 'web-client.apps.googleusercontent.com');
      assert.equal(url.searchParams.get('redirect_uri'), 'https://app.example.test/api/auth/callback/google');
      assert.deepEqual(url.searchParams.get('scope').split(' ').sort(), ['email', 'openid', 'profile']);
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
      assert.ok(url.searchParams.get('state'));
      assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
      assert.match(response.headers.get('set-cookie'), /Secure/i);
    });
  });

  test('browser-only auth does not expose a native challenge or accept ID-token sign-in', async () => {
    await withAuth(async (request) => {
      assert.equal((await request('/api/auth/native-challenge', { method: 'POST' })).status, 404);
      const response = await request('/api/auth/sign-in/social', json({
        provider: 'google', idToken: { token: 'unused-fixture-token' },
      }));
      assert.equal(response.status, 400);
      assert.deepEqual(await response.json(), { message: 'Use Google browser redirect sign-in' });
    });
  });

  test('browser callback sets a cookie without exposing a bearer credential', async (t) => {
    googleFixture(t);
    await withAuth(async (request) => {
      const headers = await browserSignIn(request);
      assert.equal((await request('/api/me', { headers })).status, 200);
      assert.equal((await request('/api/auth/sign-out', json({}, { ...headers, Origin: 'https://elsewhere.example.test' }))).status, 403);
      assert.equal((await request('/api/me', { headers })).status, 200);
      const signedOut = await request('/api/auth/sign-out', json({}, { ...headers, Origin: 'https://app.example.test' }));
      assert.equal(signedOut.status, 200);
      assert.deepEqual(await signedOut.json(), { success: true });
      assert.match(signedOut.headers.get('set-cookie'), /Max-Age=0/i);
      assert.equal((await request('/api/me', { headers })).status, 401);
    });
  });

  for (const [transport, send] of [
    ['fixed-length', (body) => ({ body })],
    ['chunked', (body) => ({ duplex: 'half', body: (async function* () {
      yield body.slice(0, 8192);
      yield body.slice(8192);
    })() })],
  ]) {
    test(`auth POSTs reject oversized ${transport} JSON`, async () => {
      await withAuth(async (request) => {
        const body = JSON.stringify({ provider: 'google', padding: 'x'.repeat(16 * 1024) });
        for (const path of ['sign-in/social', 'sign-out']) {
          const response = await request(`/api/auth/${path}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, ...send(body),
          });
          assert.equal(response.status, 413, path);
          assert.deepEqual(await response.json(), { error: 'Request body too large' });
          assert.equal(response.headers.get('cache-control'), 'no-store');
        }
      });
    });
  }

  test('password endpoints are absent and sign-in cannot request extra scopes or off-site redirects', async () => {
    await withAuth(async (request) => {
      assert.equal((await request('/api/me')).status, 401);
      assert.equal((await request('/api/auth/mail-butler-sign-out', json({}))).status, 404);
      assert.equal((await request('/api/auth/sign-in/email', json({}))).status, 404);
      const start = (body) => request('/api/auth/sign-in/social', json({ provider: 'google', ...body }, {
        Origin: 'https://app.example.test',
      }));
      assert.equal((await start({ scopes: ['https://mail.google.com/'] })).status, 400);
      assert.equal((await start({ callbackURL: 'https://elsewhere.example.test' })).status, 403);
    });
  });
}
