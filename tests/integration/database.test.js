import 'dotenv/config';

const appUrl = process.env.DATABASE_URL;
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error('TEST_DATABASE_URL is required for integration tests.');
if (!appUrl || appUrl === testUrl) throw new Error('Set TEST_DATABASE_URL to a database distinct from DATABASE_URL.');

const app = new URL(appUrl);
const test = new URL(testUrl);
if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(test.hostname)) {
  throw new Error('Integration tests are restricted to a loopback PostgreSQL server.');
}
if (test.hostname !== app.hostname || test.port !== app.port || test.pathname === app.pathname) {
  throw new Error('TEST_DATABASE_URL must name a distinct database on the same local PostgreSQL server.');
}
console.log('Integration database safety checks passed (loopback and distinct database).');
