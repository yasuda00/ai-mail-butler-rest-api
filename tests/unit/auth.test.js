import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryAdapter } from 'better-auth/adapters/memory';
import {
  authContract, browserSignIn, googleFixture, json, serveAuth,
} from '../helpers/auth-contract.js';

function withAuth(run, { wrapDatabase = (database) => database } = {}) {
  const store = { user: [], account: [], session: [], verification: [] };
  return serveAuth((request) => run(request, store), { authDatabase: wrapDatabase(memoryAdapter(store)) });
}

authContract(withAuth);

test('sign-out reports a sanitized 503 when session deletion fails', async (t) => {
  googleFixture(t);
  let fail = true;
  const wrapDatabase = (database) => (options) => {
    const adapter = database(options);
    return { ...adapter, delete(args) {
      if (fail && args.model === 'session') throw new Error('synthetic storage detail');
      return adapter.delete(args);
    } };
  };
  await withAuth(async (request) => {
    const headers = await browserSignIn(request);
    const signOut = () => request('/api/auth/sign-out', json({}, { ...headers, Origin: 'https://app.example.test' }));
    const failed = await signOut();
    assert.equal(failed.status, 503);
    assert.equal(failed.headers.get('set-cookie'), null);
    assert.deepEqual(await failed.json(), { message: 'Unable to end session' });
    assert.equal((await request('/api/me', { headers })).status, 200);
    fail = false;
    assert.equal((await signOut()).status, 200);
    assert.equal((await request('/api/me', { headers })).status, 401);
  }, { wrapDatabase });
});

test('browser sign-in never retains Google tokens on account creation or update', async (t) => {
  googleFixture(t);
  await withAuth(async (request, store) => {
    for (let i = 0; i < 2; i++) {
      const headers = await browserSignIn(request);
      assert.equal((await request('/api/me', { headers })).status, 200);
      assert.equal(store.account.length, 1);
      for (const field of ['accessToken', 'refreshToken', 'idToken', 'accessTokenExpiresAt', 'refreshTokenExpiresAt']) {
        assert.equal(store.account[0][field] ?? null, null, field);
      }
    }
  });
});
