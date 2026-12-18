import { config } from '../config.js';
import { createDb } from './client.js';
import { seedEvents } from './seed-data.js';

if (config.NODE_ENV === 'production') {
  console.error('Refusing to add sample data in production.');
  process.exit(1);
}
if (!config.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to apps/api/.env');
  process.exit(1);
}

const { db, pool } = createDb(config.DATABASE_URL);
const count = await seedEvents(db);
await pool.end();
console.log(`Added ${count} sample events.`);