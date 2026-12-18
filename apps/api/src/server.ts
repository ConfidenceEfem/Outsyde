import { buildApp } from './app.js';
import { config } from './config.js';
import { createDb } from './db/client.js';

if (!config.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Add it to apps/api/.env');
  process.exit(1);
}

const { db, pool } = createDb(config.DATABASE_URL);
const app = await buildApp({ db });
app.addHook('onClose', async () => {
  await pool.end();
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    app.close().then(() => process.exit(0));
  });
}

try {
  await app.listen({ port: config.PORT, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}