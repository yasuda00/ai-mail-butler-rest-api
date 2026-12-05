import 'dotenv/config';
import { createApp, createPrismaClient } from './app.js';

const prisma = createPrismaClient();
const app = createApp({ prisma, authConfig: process.env });
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';
let shuttingDown = false;

const server = app.listen(port, host, () => {
  if (shuttingDown) return;
  console.log(`API listening on ${host}:${port}`);
});

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; shutting down`);
  server.close(async () => {
    try {
      await prisma.$disconnect();
      process.exit(0);
    } catch {
      console.error('API shutdown failed');
      process.exit(1);
    }
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
