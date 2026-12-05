import { createPrismaClient } from '../../src/app.js';
import { authContract, serveAuth } from '../helpers/auth-contract.js';

const databaseUrl = process.env.AUTH_FIXTURE_DATABASE_URL;
if (!databaseUrl) throw new Error('Set AUTH_FIXTURE_DATABASE_URL to a fresh, migrated disposable database.');

function parseDatabaseUrl(value) {
  try {
    return new URL(value);
  } catch {
    throw new Error('Invalid database URL for auth fixtures');
  }
}

const url = parseDatabaseUrl(databaseUrl);
if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' ||
    !/^\/auth_fixture_[a-f0-9]+$/.test(url.pathname) || url.search || url.hash) {
  throw new Error('Auth fixtures require a disposable IPv4 loopback database named auth_fixture_<hex>');
}
const appDatabaseUrl = process.env.DATABASE_URL;
if (appDatabaseUrl) {
  const app = parseDatabaseUrl(appDatabaseUrl);
  if (decodeURIComponent(app.pathname) === url.pathname) {
    throw new Error('Auth fixtures must not use the application database name');
  }
}

authContract(async (run) => {
  const prisma = createPrismaClient({ datasourceUrl: databaseUrl });
  try {
    await serveAuth(run, { prisma });
  } finally {
    await prisma.$disconnect();
  }
});
