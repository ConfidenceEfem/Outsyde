import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { events } from '../src/db/schema.js';
import { clearEvents, connectTestDb, hoursFromNow, makeEvent } from './helpers.js';

type App = Awaited<ReturnType<typeof buildApp>>;

describe('Events API', () => {
  const { db, pool } = connectTestDb();
  let app: App;

  beforeAll(async () => {
    app = await buildApp({ db });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  beforeEach(async () => {
    await clearEvents(db);
  });

  const list = async (query = '') => {
    const res = await app.inject({ method: 'GET', url: `/api/v1/events${query}` });
    return { res, events: (res.json().events ?? []) as Record<string, unknown>[] };
  };
  const titles = (list: Record<string, unknown>[]) => list.map((e) => e.title);

  describe('GET /api/v1/events', () => {
    it('returns approved upcoming events, soonest first', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Later', startsAt: hoursFromNow(100) }),
        makeEvent({ title: 'Sooner', startsAt: hoursFromNow(10) }),
      ]);
      const { res, events: result } = await list();
      expect(res.statusCode).toBe(200);
      expect(titles(result)).toEqual(['Sooner', 'Later']);
    });

    it('never shows pending or rejected events', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Live' }),
        makeEvent({ title: 'Waiting', status: 'pending' }),
        makeEvent({ title: 'Turned down', status: 'rejected' }),
      ]);
      expect(titles((await list()).events)).toEqual(['Live']);
    });

    it('hides events that have finished', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Yesterday', startsAt: hoursFromNow(-30) }),
        makeEvent({ title: 'Ended with end time', startsAt: hoursFromNow(-10), endsAt: hoursFromNow(-2) }),
        makeEvent({ title: 'Upcoming' }),
      ]);
      expect(titles((await list()).events)).toEqual(['Upcoming']);
    });

    it('keeps a no-end-time event for 6 hours after it starts, then hides it', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Started 3h ago', startsAt: hoursFromNow(-3) }),
        makeEvent({ title: 'Started 7h ago', startsAt: hoursFromNow(-7) }),
      ]);
      expect(titles((await list()).events)).toEqual(['Started 3h ago']);
    });

    it('keeps a multi-day event that is still running', async () => {
      await db.insert(events).values(
        makeEvent({ title: 'Carnival', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(30) }),
      );
      expect(titles((await list()).events)).toEqual(['Carnival']);
    });

    it('filters by city and by category', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Lagos party', city: 'lagos', category: 'party' }),
        makeEvent({ title: 'Abuja party', city: 'abuja', category: 'party' }),
        makeEvent({ title: 'Abuja comedy', city: 'abuja', category: 'comedy' }),
      ]);
      expect(titles((await list('?city=abuja')).events).sort()).toEqual(['Abuja comedy', 'Abuja party']);
      expect(titles((await list('?city=abuja&category=comedy')).events)).toEqual(['Abuja comedy']);
    });

    it('respects the limit', async () => {
      await db.insert(events).values([makeEvent(), makeEvent(), makeEvent()]);
      expect((await list('?limit=2')).events).toHaveLength(2);
    });

    it('rejects bad input with a 400, including injection attempts', async () => {
      for (const q of [
        '?city=atlantis',
        '?category=nope',
        '?limit=0',
        '?limit=501',
        '?limit=abc',
        '?unknown=1',
        `?city=${encodeURIComponent("lagos' OR 1=1 --")}`,
        `?city=${encodeURIComponent("'; DROP TABLE events; --")}`,
      ]) {
        const { res } = await list(q);
        expect(res.statusCode, q).toBe(400);
        expect(res.json().error).toBe('Invalid request');
      }
      // and the table is still there
      await db.insert(events).values(makeEvent());
      expect((await list()).events).toHaveLength(1);
    });

    it('only exposes public fields', async () => {
      await db.insert(events).values(makeEvent({ title: 'Public one', description: 'Fun night' }));
      const [e] = (await list()).events;
      expect(e).toBeDefined();
      for (const secret of ['status', 'source', 'dedupeKey', 'dedupe_key', 'createdAt', 'updatedAt']) {
        expect(e, secret).not.toHaveProperty(secret);
      }
      expect(e).toMatchObject({ title: 'Public one', description: 'Fun night', city: 'lagos', priceMin: 10000 });
    });

    it('sends dates as ISO strings and leaves out empty fields', async () => {
      await db.insert(events).values(makeEvent());
      const [e] = (await list()).events;
      expect(typeof e!.startsAt).toBe('string');
      expect(() => new Date(e!.startsAt as string).toISOString()).not.toThrow();
      for (const empty of ['endsAt', 'priceMax', 'flyerUrl', 'description', 'address']) {
        expect(e, empty).not.toHaveProperty(empty);
      }
    });

    it('can be cached briefly', async () => {
      const { res } = await list();
      expect(res.headers['cache-control']).toBe('public, max-age=60');
    });
  });

  describe('GET /api/v1/events/:id', () => {
    it('returns one approved event', async () => {
      const [row] = await db.insert(events).values(makeEvent({ title: 'Single' })).returning();
      const res = await app.inject({ method: 'GET', url: `/api/v1/events/${row!.id}` });
      expect(res.statusCode).toBe(200);
      expect(res.json().event).toMatchObject({ id: row!.id, title: 'Single' });
      expect(res.json().event).not.toHaveProperty('status');
    });

    it('returns 404 for a pending event, as if it did not exist', async () => {
      const [row] = await db.insert(events).values(makeEvent({ status: 'pending' })).returning();
      const res = await app.inject({ method: 'GET', url: `/api/v1/events/${row!.id}` });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'Event not found' });
    });

    it('returns 404 for an unknown id and 400 for a malformed one', async () => {
      const missing = await app.inject({ method: 'GET', url: '/api/v1/events/00000000-0000-4000-8000-000000000000' });
      expect(missing.statusCode).toBe(404);
      const bad = await app.inject({ method: 'GET', url: '/api/v1/events/not-a-uuid' });
      expect(bad.statusCode).toBe(400);
    });
  });

  describe('database rules', () => {
    it('refuses the same event twice', async () => {
      const first = makeEvent({ title: 'Zobo and Vinyl', venue: 'Record Room' });
      await db.insert(events).values(first);
      const copy = makeEvent({ title: 'ZOBO & VINYL', venue: 'record room', startsAt: first.startsAt as Date });
      await expect(db.insert(events).values(copy)).rejects.toThrow();
    });
  });
});