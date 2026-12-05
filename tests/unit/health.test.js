import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../../src/app.js';

async function withServer(prisma, run) {
  const server = createApp({ prisma }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('GET /health reports the API is alive without querying the database', async () => {
  await withServer({ $queryRaw: async () => { throw new Error('must not query'); } }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });
});

test('GET /ready reports database connectivity', async () => {
  await withServer({ $queryRaw: async () => [{ '?column?': 1 }] }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/ready`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ready' });
  });
});

test('GET /ready returns a sanitized unavailable response when the database fails', async () => {
  await withServer({ $queryRaw: async () => { throw new Error('private database detail'); } }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/ready`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: 'unavailable' });
  });
});
