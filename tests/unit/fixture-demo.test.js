import test from 'node:test';
import assert from 'node:assert/strict';
import { createFixtureRouter } from '../../demo/fixture-router.js';
import express from 'express';

async function serve(user, run) {
  const app = express();
  app.use(express.json());
  app.use(createFixtureRouter(async () => user));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try { await run((path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, options)); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const ask = text => ({method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({messages:[{role:'user',parts:[{type:'text',text}]}]})});
test('fixture stream cites only retrieved source and source is user scoped', async () => {
  await serve('reader@example.test', async request => {
    const malformed = { ...ask(''), body: JSON.stringify({ messages: [{ role: 'user', parts: [null] }] }) };
    assert.equal((await request('/api/fixture/chat', malformed)).status, 400);
    assert.equal((await request('/api/fixture/source/renewal-support')).status, 404);
    const response = await request('/api/fixture/chat', ask('What is the Acme renewal price in my work mailbox?'));
    assert.equal(response.status, 200);
    const stream = await response.text();
    assert.match(stream, /12,000/); assert.match(stream, /work@example.test/); assert.match(stream, /renewal-support/);
    const source = await request('/api/fixture/source/renewal-support');
    assert.equal(source.status, 200); assert.match(await source.text(), /12,000/);
    assert.equal((await request('/api/fixture/source/invented')).status, 404);
    const empty = await (await request('/api/fixture/chat', ask('Who negotiated the Acme renewal at work?'))).text();
    assert.match(empty, /not found in what was searched/i); assert.doesNotMatch(empty, /renewal-support/);
  });
  await serve('other@example.test', async request => assert.equal((await request('/api/fixture/source/renewal-support')).status, 404));
  await serve(null, async request => assert.equal((await request('/api/fixture/chat', ask('Acme renewal'))).status, 401));
});
