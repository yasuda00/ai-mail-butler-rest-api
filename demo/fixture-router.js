import express from 'express';
import { createUIMessageStream, pipeUIMessageStreamToResponse } from 'ai';

const messages = [
  { id:'renewal-support', owner:'reader@example.test', mailbox:'work@example.test', thread:'acme-thread', subject:'Acme renewal', body:'Acme renewal price: $12,000 for the next year.' },
  { id:'renewal-other', owner:'reader@example.test', mailbox:'work@example.test', thread:'acme-thread', subject:'Acme renewal', body:'Earlier estimate: $9,000. <img src="https://untrusted.invalid/pixel" onerror="window.fixtureSideEffect=true"> <script>window.fixtureSideEffect=true</script>' },
];
export function createFixtureRouter(getUser) {
  const router = express.Router();
  const retrievedByUser = new Map();
  router.use('/api/fixture', async (req, res, next) => {
    res.set('Cache-Control','no-store');
    const origin = req.get('origin');
    if (origin && origin !== `${req.protocol}://${req.get('host')}`) return res.sendStatus(403);
    req.fixtureUser = await getUser(req);
    if (!req.fixtureUser) return res.status(401).json({error:'Unauthorized'});
    next();
  });
  router.post('/api/fixture/chat', (req,res) => {
    const list = req.body?.messages;
    const last = Array.isArray(list) ? list.at(-1) : null;
    if (last?.role !== 'user' || !Array.isArray(last.parts) || last.parts.some(part => !part || typeof part.type !== 'string' || (part.type === 'text' && typeof part.text !== 'string'))) {
      return res.status(400).json({error:'Invalid chat message'});
    }
    const question = last.parts.filter(part => part.type === 'text').map(part => part.text).join(' ');
    const retrieved = /^what(?: is|'s|’s) the acme renewal price in my work mailbox\??$/i.test(question.trim()) ? messages.filter(m => m.owner === req.fixtureUser && m.id === 'renewal-support') : [];
    if (retrieved.length) {
      const ids = retrievedByUser.get(req.fixtureUser) ?? new Set();
      for (const item of retrieved) ids.add(item.id);
      retrievedByUser.set(req.fixtureUser, ids);
    }
    const stream = createUIMessageStream({execute({writer}) {
      writer.write({type:'text-start', id:'answer'});
      writer.write({type:'text-delta', id:'answer', delta: retrieved.length ? 'The Acme renewal price is $12,000. ' : 'Not found in what was searched.'});
      writer.write({type:'text-end', id:'answer'});
      for (const item of retrieved) writer.write({type:'source-url', sourceId:item.id, url:`/api/fixture/source/${item.id}`, title:`${item.mailbox} — ${item.subject}`});
    }});
    pipeUIMessageStreamToResponse({response:res, stream});
  });
  router.get('/api/fixture/source/:id', (req,res) => {
    const source = messages.find(m => m.id === req.params.id && m.owner === req.fixtureUser && retrievedByUser.get(req.fixtureUser)?.has(m.id));
    if (!source) return res.status(404).json({error:'Not found'});
    res.json({ sourceId:source.id, mailbox:source.mailbox, thread:source.thread, messages:messages.filter(m => m.thread === source.thread && m.owner === req.fixtureUser).map(({id,subject,body}) => ({id,subject,body})) });
  });
  return router;
}
