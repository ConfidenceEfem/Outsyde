export default async function setup() {
  process.env.NODE_ENV = 'test';
  const { config } = await import('../src/config.js');
  const { assertTestDatabase } = await import('./helpers.js');
  const { runMigrations } = await import('../src/db/migrate.js');

  await runMigrations(assertTestDatabase(config.DATABASE_URL));
}