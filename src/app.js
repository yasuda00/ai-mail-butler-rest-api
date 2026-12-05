import { PrismaClient } from '@prisma/client';
import express from 'express';
import { fromNodeHeaders, toNodeHandler } from 'better-auth/node';
import { createAuth, revokeSessionPath } from './auth.js';

const authJson = express.json({ limit: '16kb', inflate: false });

export function createApp({ prisma, authConfig, authDatabase }) {
  if (!prisma || typeof prisma.$queryRaw !== 'function') {
    throw new TypeError('createApp requires a Prisma client');
  }

  const app = express();
  app.disable('x-powered-by');
  if (authConfig) {
    const auth = createAuth({ prisma, env: authConfig, database: authDatabase });
    const handler = toNodeHandler(auth);
    app.post('/api/auth/sign-in/social', noStore, parseAuthJson, handler);
    app.post('/api/auth/sign-out', noStore, parseAuthJson, (request, response) => {
      // Keep the public route while dispatching through Better Auth's router and hooks.
      request.url = `/api/auth${revokeSessionPath}`;
      return handler(request, response);
    });
    app.get('/api/auth/callback/google', noStore, handler);
    app.get('/api/auth/error', noStore, handler);

    app.get('/api/me', noStore, async (request, response) => {
      const { response: session, headers } = await auth.api.getSession({
        headers: fromNodeHeaders(request.headers),
        returnHeaders: true,
      });
      for (const cookie of headers.getSetCookie()) response.append('Set-Cookie', cookie);
      if (!session) return response.status(401).json({ error: 'Unauthorized' });
      const { id, name, email, image, emailVerified } = session.user;
      return response.json({ user: { id, name, email, image, emailVerified }, expiresAt: session.session.expiresAt });
    });
  }
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.get('/ready', async (_request, response) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      response.status(200).json({ status: 'ready' });
    } catch {
      response.status(503).json({ status: 'unavailable' });
    }
  });

  app.use((_request, response) => {
    response.status(404).json({ error: 'Not found' });
  });

  app.use((error, _request, response, _next) => {
    if (error?.type === 'entity.parse.failed') {
      return response.status(400).json({ error: 'Invalid JSON' });
    }
    if (error?.type === 'entity.too.large') {
      return response.status(413).json({ error: 'Request body too large' });
    }
    if (['encoding.unsupported', 'charset.unsupported'].includes(error?.type)) {
      return response.status(415).json({ error: 'Unsupported request body encoding' });
    }
    return response.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

export function createPrismaClient(options) {
  return new PrismaClient(options);
}

function parseAuthJson(request, response, next) {
  const hasBody = request.headers['transfer-encoding'] !== undefined || Number(request.headers['content-length']) > 0;
  if (hasBody && !request.is('application/json')) {
    return response.status(415).json({ error: 'Expected application/json' });
  }
  // Better Call reserializes req.body after Express consumes the stream.
  return authJson(request, response, next);
}

function noStore(_request, response, next) {
  response.set('Cache-Control', 'no-store');
  next();
}
