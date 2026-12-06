import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createHmac } from 'node:crypto';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { fromNodeHeaders } from 'better-auth/node';
import { createAuth } from '../../src/auth.js';
import { createApp } from '../../src/app.js';
import { createFixtureRouter } from '../../demo/fixture-router.js';

const secret = 'local-fixture-secret-never-use-in-production';
const ask = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', parts: [{ type: 'text', text: 'What is the Acme renewal price in my work mailbox?' }] }] }) };
test('independent authenticated users cannot reuse citations on the same server', async () => {
  const auth = createAuth({ prisma: {}, env: { BETTER_AUTH_URL: 'http://127.0.0.1:3000', BETTER_AUTH_SECRET: secret, GOOGLE_CLIENT_ID: 'fixture', GOOGLE_CLIENT_SECRET: 'fixture' }, database: memoryAdapter({ user: [], session: [], account: [], verification: [] }) });
  const ctx = await auth.$context;
  async function cookie(email) {
    const user = await ctx.internalAdapter.createUser({ email, name: email, emailVerified: true });
    const session = await ctx.internalAdapter.createSession(user.id);
    const signature = createHmac('sha256', secret).update(session.token).digest('base64');
    return `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
  }
  const reader = await cookie('reader@example.test');
  const other = await cookie('other@example.test');
  const app = express();
  app.use(express.json());
  app.use(createFixtureRouter(async req => (await auth.api.getSession({ headers: fromNodeHeaders(req.headers) }))?.user.email));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const request = (path, cookie, options = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { ...options, headers: { ...options.headers, cookie } });
  try {
    assert.equal((await request('/api/fixture/source/renewal-support', reader)).status, 404);
    assert.equal((await request('/api/fixture/chat', reader, ask)).status, 200);
    assert.equal((await request('/api/fixture/source/renewal-support', reader)).status, 200);
    assert.equal((await request('/api/fixture/source/renewal-support', other)).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('production app does not mount fixture routes', async () => {
  const server = createApp({ prisma: { $queryRaw: async () => {} } }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    for (const [path, options] of [['/api/fixture/chat', ask], ['/api/fixture/source/renewal-support', {}], ['/fixture-sign-in', { method: 'POST' }]]) {
      assert.equal((await fetch(`http://127.0.0.1:${server.address().port}${path}`, options)).status, 404);
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});
