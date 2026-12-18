import { config } from '../src/config.js';
import { createDb } from '../src/db/client.js';
import { events, type NewEvent } from '../src/db/schema.js';
import { makeDedupeKey } from '../src/domain/dedupe.js';

/** Tests wipe tables, so they may only ever run against a database whose name ends in _test */
export function assertTestDatabase(url: string | undefined): string {
  if (!url) throw new Error('DATABASE_URL is missing. Create apps/api/.env.test (see the setup notes).');
  const name = new URL(url).pathname.replace('/', '');
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run tests on database "${name}". Its name must end with _test.`);
  }
  return url;
}

export function connectTestDb() {
  return createDb(assertTestDatabase(config.DATABASE_URL));
}

const HOUR = 60 * 60 * 1000;
export const hoursFromNow = (h: number) => new Date(Date.now() + h * HOUR);

let counter = 0;

/** A valid approved event happening soon, ready to insert. Override anything. */
export function makeEvent(overrides: Partial<NewEvent> = {}): NewEvent {
  counter += 1;
  const startsAt = overrides.startsAt ?? hoursFromNow(48);
  const title = overrides.title ?? `Test Event ${counter}`;
  const venue = overrides.venue ?? 'Test Venue';
  return {
    title,
    category: 'party',
    city: 'lagos',
    area: 'Lekki',
    venue,
    startsAt,
    priceMin: 10000,
    ticketUrl: `https://example.com/t/${counter}`,
    status: 'approved',
    source: 'manual',
    dedupeKey: makeDedupeKey({ title, startsAt, venue }),
    ...overrides,
  };
}

export async function clearEvents(db: ReturnType<typeof connectTestDb>['db']) {
  await db.delete(events);
}