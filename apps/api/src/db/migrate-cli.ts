import { config } from '../config.js';
import { runMigrations } from './migrate.js';

if (!config.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to apps/api/.env');
  process.exit(1);
}

await runMigrations(config.DATABASE_URL);
console.log('Migrations applied.');