import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../../src/app.js';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const prisma = new PrismaClient();
const app = createApp({ prisma });
const server = app.listen(0, '127.0.0.1');

try {
  await new Promise((resolve) => server.once('listening', resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/ready`);
  if (response.status !== 200 || JSON.stringify(await response.json()) !== JSON.stringify({ status: 'ready' })) {
    throw new Error('API readiness check failed against the test database');
  }
  console.log('API readiness verified against test database');
} finally {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}
