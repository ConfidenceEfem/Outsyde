import { config } from '../config.js';
import { createDb } from '../db/client.js';
import { AdminError, createAdmin, resetAdminPassword } from './admin.js';

const args = process.argv.slice(2);
const reset = args.includes('--reset');
const email = args.find((a) => !a.startsWith('--'));

if (!email) {
  console.error('Usage: npm run admin:create -w apps/api -- you@example.com [--reset]');
  process.exit(1);
}
if (!config.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to apps/api/.env');
  process.exit(1);
}

const { db, pool } = createDb(config.DATABASE_URL);
try {
  const result = reset ? await resetAdminPassword(db, email) : await createAdmin(db, email);
  console.log(`\n${reset ? 'Password reset' : 'Admin created'} for ${result.email}`);
  console.log(`Password: ${result.password}`);
  console.log('\nSave this password now. It is shown only once. Change it after your first login.\n');
} catch (err) {
  if (err instanceof AdminError) {
    console.error(err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
} finally {
  await pool.end();
}