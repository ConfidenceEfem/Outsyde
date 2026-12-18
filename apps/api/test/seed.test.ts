import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { events } from '../src/db/schema.js';
import { sampleRows, seedEvents } from '../src/db/seed-data.js';
import { clearEvents, connectTestDb } from './helpers.js';

describe('sample data', () => {
  const { db, pool } = connectTestDb();

  beforeEach(async () => {
    await clearEvents(db);
  });
  afterAll(async () => {
    await pool.end();
  });

  it('adds every sample event as approved', async () => {
    const added = await seedEvents(db);
    expect(added).toBe(sampleRows().length);
    const approved = await db.select().from(events).where(eq(events.status, 'approved'));
    expect(approved).toHaveLength(added);
  });

  it('can be run twice without making duplicates', async () => {
    await seedEvents(db);
    expect(await seedEvents(db)).toBe(0);
    expect(await db.select().from(events)).toHaveLength(sampleRows().length);
  });

  it('has no two samples with the same key', () => {
    const keys = sampleRows().map((r) => r.dedupeKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});