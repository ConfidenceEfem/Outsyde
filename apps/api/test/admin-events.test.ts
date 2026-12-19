import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { events, sessions } from '../src/db/schema.js';
import {
  ORIGIN,
  clearAuth,
  clearEvents,
  connectTestDb,
  cookieFrom,
  createUser,
  hoursFromNow,
  makeEvent,
} from './helpers.js';

type App = Awaited<ReturnType<typeof buildApp>>;

const valid = () => ({
  title: 'Test Night',
  category: 'party',
  city: 'lagos',
  area: 'Lekki',
  venue: 'Test Venue',
  startsAt: hoursFromNow(48).toISOString(),
  ticketUrl: 'https://example.com/tickets/1',
});

describe('Admin events API', () => {
  const { db, pool } = connectTestDb();
  let app: App;
  let cookie: string;

  beforeAll(async () => {
    app = await buildApp({ db, loginRateLimitMax: 1000, rateLimitMax: 100_000 });
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });
  beforeEach(async () => {
    await clearEvents(db);
    await clearAuth(db);
    const admin = await createUser(db, { role: 'admin' });
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: admin.email, password: admin.password },
      headers: { origin: ORIGIN },
    });
    cookie = cookieFrom(res);
  });

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown, headers?: Record<string, string>) =>
    app.inject({
      method,
      url: `/api/v1/admin${url}`,
      payload: payload as object | undefined,
      headers: headers ?? { origin: ORIGIN, cookie },
    });
  const create = async (overrides: Record<string, unknown> = {}) => {
    const res = await call('POST', '/events', { ...valid(), ...overrides });
    return { res, event: res.json().event as Record<string, unknown> };
  };

  describe('who can get in', () => {
    const someId = '00000000-0000-4000-8000-000000000000';
    const routes: Array<['GET' | 'POST' | 'PATCH' | 'DELETE', string, unknown?]> = [
      ['GET', '/events'],
      ['GET', `/events/${someId}`],
      ['POST', '/events', valid()],
      ['PATCH', `/events/${someId}`, { featured: true }],
      ['DELETE', `/events/${someId}`],
    ];

    it('turns away visitors who are not signed in', async () => {
      for (const [method, url, body] of routes) {
        const res = await call(method, url, body, { origin: ORIGIN });
        expect(res.statusCode, `${method} ${url}`).toBe(401);
      }
    });

    it('turns away a made-up or expired cookie', async () => {
      const res = await call('GET', '/events', undefined, { origin: ORIGIN, cookie: 'outsyde_session=forged' });
      expect(res.statusCode).toBe(401);
    });

    it('turns away signed-in people who are not admins', async () => {
      const user = await createUser(db, { role: 'user' });
      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: user.email, password: user.password },
        headers: { origin: ORIGIN },
      });
      const userCookie = cookieFrom(login);
      expect(userCookie).not.toBe('');
      for (const [method, url, body] of routes) {
        const res = await call(method, url, body, { origin: ORIGIN, cookie: userCookie });
        expect(res.statusCode, `${method} ${url}`).toBe(403);
      }
    });

    it('refuses changes that come from another website, even with a valid admin cookie', async () => {
      const { event } = await create();
      const id = event.id as string;
      const evil = { origin: 'http://evil.example', cookie };
      expect((await call('POST', '/events', valid(), evil)).statusCode).toBe(403);
      expect((await call('PATCH', `/events/${id}`, { featured: true }, evil)).statusCode).toBe(403);
      expect((await call('DELETE', `/events/${id}`, undefined, evil)).statusCode).toBe(403);
      // and nothing happened
      const [row] = await db.select().from(events).where(eq(events.id, id));
      expect(row!.featured).toBe(false);
    });

    it('refuses changes with no origin at all', async () => {
      expect((await call('POST', '/events', valid(), { cookie })).statusCode).toBe(403);
    });

    it('stops working the moment the admin signs out', async () => {
      await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { origin: ORIGIN, cookie } });
      expect((await call('GET', '/events')).statusCode).toBe(401);
    });

    it('stops working when the session expires', async () => {
      await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
      expect((await call('GET', '/events')).statusCode).toBe(401);
    });
  });

  describe('create', () => {
    it('adds an approved manual event, with sensible defaults', async () => {
      const { res, event } = await create();
      expect(res.statusCode).toBe(201);
      expect(event).toMatchObject({
        title: 'Test Night',
        status: 'approved',
        source: 'manual',
        priceMin: 0,
        featured: false,
        city: 'lagos',
      });
      expect(event).not.toHaveProperty('dedupeKey');
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('can add an event as pending, so it stays hidden', async () => {
      const { event } = await create({ status: 'pending' });
      const pub = await app.inject({ method: 'GET', url: '/api/v1/events' });
      expect(event.status).toBe('pending');
      expect(pub.json().events).toHaveLength(0);
    });

    it('shows an approved event on the public site straight away', async () => {
      await create({ title: 'Public Soon' });
      const pub = await app.inject({ method: 'GET', url: '/api/v1/events' });
      expect(pub.json().events.map((e: { title: string }) => e.title)).toEqual(['Public Soon']);
    });

    it('trims text and turns blank optional fields into nothing', async () => {
      const { event } = await create({ title: '  Spaced Out  ', description: '   ', address: '' });
      expect(event.title).toBe('Spaced Out');
      expect(event).not.toHaveProperty('description');
      expect(event).not.toHaveProperty('address');
    });

    it('refuses bad input', async () => {
      const long = (n: number) => 'x'.repeat(n);
      const bad: Array<[string, Record<string, unknown>]> = [
        ['no title', { title: undefined }],
        ['short title', { title: 'ab' }],
        ['long title', { title: long(201) }],
        ['bad category', { category: 'rave' }],
        ['bad city', { city: 'atlantis' }],
        ['javascript ticket link', { ticketUrl: 'javascript:alert(1)' }],
        ['not a link', { ticketUrl: 'buy it here' }],
        ['data flyer link', { flyerUrl: 'data:text/html,<script>alert(1)</script>' }],
        ['ftp link', { ticketUrl: 'ftp://example.com/t' }],
        ['huge link', { ticketUrl: 'https://example.com/' + long(2001) }],
        ['date as words', { startsAt: 'next friday' }],
        ['date with no timezone', { startsAt: '2026-12-20T20:00:00' }],
        ['end before start', { endsAt: hoursFromNow(1).toISOString() }],
        ['highest price below lowest', { priceMin: 5000, priceMax: 1000 }],
        ['negative price', { priceMin: -1 }],
        ['fractional price', { priceMin: 10.5 }],
        ['absurd price', { priceMin: 99_999_999 }],
        ['price as text', { priceMin: '5000' }],
        ['bad status', { status: 'published' }],
        ['long description', { description: long(5001) }],
        ['set the source yourself', { source: 'csv' }],
        ['set the duplicate key yourself', { dedupeKey: 'mine' }],
        ['set the id yourself', { id: '00000000-0000-4000-8000-000000000000' }],
      ];
      for (const [name, overrides] of bad) {
        const res = await call('POST', '/events', { ...valid(), ...overrides });
        expect(res.statusCode, name).toBe(400);
        expect(res.json().error, name).toBe('Invalid request');
      }
      expect(await db.select().from(events)).toHaveLength(0);
    });

    it('refuses a body that is not an object, or not JSON at all', async () => {
      expect((await call('POST', '/events', [])).statusCode).toBe(400);
      expect((await call('POST', '/events', 'plain text')).statusCode).toBe(415);
      const broken = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/events',
        payload: '{"title": ',
        headers: { origin: ORIGIN, cookie, 'content-type': 'application/json' },
      });
      expect(broken.statusCode).toBe(400);
    });

    it('refuses the same event twice, however it is written', async () => {
      const first = valid();
      expect((await call('POST', '/events', first)).statusCode).toBe(201);
      const again = await call('POST', '/events', { ...first, title: 'TEST NIGHT!!', venue: 'test-venue' });
      expect(again.statusCode).toBe(409);
      expect(again.json()).toEqual({ error: 'This event already exists' });
    });

    it('keeps text exactly as typed, so the page can show it safely', async () => {
      const { event } = await create({ title: 'Rock <b>Night</b> & "Fun"' });
      expect(event.title).toBe('Rock <b>Night</b> & "Fun"');
    });
  });

  describe('list and read', () => {
    it('shows every event with its status and source, newest first', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Live one', status: 'approved' }),
        makeEvent({ title: 'Waiting one', status: 'pending', source: 'submission' }),
        makeEvent({ title: 'Turned down', status: 'rejected' }),
      ]);
      const res = await call('GET', '/events');
      expect(res.statusCode).toBe(200);
      const list = res.json().events as Array<Record<string, unknown>>;
      expect(res.json().total).toBe(3);
      expect(list.map((e) => e.status).sort()).toEqual(['approved', 'pending', 'rejected']);
      expect(list.find((e) => e.title === 'Waiting one')).toMatchObject({ source: 'submission' });
      expect(list.every((e) => !('dedupeKey' in e))).toBe(true);
    });

    it('filters by status and by search', async () => {
      await db.insert(events).values([
        makeEvent({ title: 'Alpha Night', venue: 'Pearl Hall', status: 'approved' }),
        makeEvent({ title: 'Beta Brunch', venue: 'Garden', status: 'pending' }),
      ]);
      const pending = (await call('GET', '/events?status=pending')).json();
      expect(pending.events.map((e: { title: string }) => e.title)).toEqual(['Beta Brunch']);
      const byTitle = (await call('GET', '/events?q=alpha')).json();
      expect(byTitle.events).toHaveLength(1);
      const byVenue = (await call('GET', '/events?q=garden')).json();
      expect(byVenue.events.map((e: { title: string }) => e.title)).toEqual(['Beta Brunch']);
    });

    it('treats % and _ in a search as plain characters', async () => {
      await db.insert(events).values([makeEvent({ title: 'Alpha' }), makeEvent({ title: 'Beta' })]);
      expect((await call('GET', '/events?q=%25')).json().events).toHaveLength(0);
      expect((await call('GET', '/events?q=_lpha')).json().events).toHaveLength(0);
    });

    it('pages through results', async () => {
      await db.insert(events).values([makeEvent(), makeEvent(), makeEvent()]);
      const page = (await call('GET', '/events?limit=2&offset=0')).json();
      expect(page.events).toHaveLength(2);
      expect(page.total).toBe(3);
      expect((await call('GET', '/events?limit=2&offset=2')).json().events).toHaveLength(1);
    });

    it('refuses bad list options', async () => {
      for (const q of ['?status=weird', '?limit=0', '?limit=201', '?offset=-1', '?nope=1']) {
        expect((await call('GET', `/events${q}`)).statusCode, q).toBe(400);
      }
    });

    it('reads one event, including pending ones', async () => {
      const [row] = await db.insert(events).values(makeEvent({ status: 'pending' })).returning();
      const res = await call('GET', `/events/${row!.id}`);
      expect(res.statusCode).toBe(200);
      expect(res.json().event.status).toBe('pending');
    });

    it('says 404 for an unknown event and 400 for a malformed id', async () => {
      expect((await call('GET', '/events/00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
      expect((await call('GET', '/events/not-a-uuid')).statusCode).toBe(400);
    });
  });

  describe('edit', () => {
    it('changes only what is sent', async () => {
      const { event } = await create({ priceMin: 5000 });
      const res = await call('PATCH', `/events/${event.id}`, { priceMin: 7500, featured: true });
      expect(res.statusCode).toBe(200);
      expect(res.json().event).toMatchObject({ title: 'Test Night', priceMin: 7500, featured: true });
    });

    it('approving shows the event publicly, rejecting hides it again', async () => {
      const { event } = await create({ status: 'pending' });
      const publicTitles = async () =>
        (await app.inject({ method: 'GET', url: '/api/v1/events' })).json().events.map((e: { title: string }) => e.title);

      expect(await publicTitles()).toEqual([]);
      await call('PATCH', `/events/${event.id}`, { status: 'approved' });
      expect(await publicTitles()).toEqual(['Test Night']);
      await call('PATCH', `/events/${event.id}`, { status: 'rejected' });
      expect(await publicTitles()).toEqual([]);
    });

    it('can clear an optional field with null', async () => {
      const { event } = await create({ endsAt: hoursFromNow(60).toISOString(), priceMax: 9000, flyerUrl: 'https://example.com/f.jpg' });
      const res = await call('PATCH', `/events/${event.id}`, { endsAt: null, priceMax: null, flyerUrl: null });
      expect(res.statusCode).toBe(200);
      for (const gone of ['endsAt', 'priceMax', 'flyerUrl']) expect(res.json().event).not.toHaveProperty(gone);
    });

    it('checks the rules against the event as it will be after the change', async () => {
      const { event } = await create({ priceMax: 9000, endsAt: hoursFromNow(60).toISOString() });
      const id = event.id;
      expect((await call('PATCH', `/events/${id}`, { priceMin: 20000 })).statusCode).toBe(400); // above existing max
      expect((await call('PATCH', `/events/${id}`, { endsAt: hoursFromNow(1).toISOString() })).statusCode).toBe(400); // before start
      expect((await call('PATCH', `/events/${id}`, { startsAt: hoursFromNow(100).toISOString() })).statusCode).toBe(400); // after end
    });

    it('refuses empty, unknown and forbidden fields', async () => {
      const { event } = await create();
      for (const body of [{}, { nope: 1 }, { source: 'csv' }, { dedupeKey: 'x' }, { id: 'x' }, { createdAt: '2020-01-01T00:00:00Z' }, { ticketUrl: 'javascript:alert(1)' }, { title: 'a' }]) {
        expect((await call('PATCH', `/events/${event.id}`, body)).statusCode, JSON.stringify(body)).toBe(400);
      }
    });

    it('keeps the duplicate protection working after a rename', async () => {
      const a = (await create({ title: 'First Night', venue: 'Hall A' })).event;
      await create({ title: 'Second Night', venue: 'Hall A', startsAt: (a.startsAt as string) });

      // renaming the second into the first is refused
      const second = (await db.select().from(events).where(eq(events.title, 'Second Night')))[0]!;
      expect((await call('PATCH', `/events/${second.id}`, { title: 'first night' })).statusCode).toBe(409);

      // renaming the first frees up its old name
      expect((await call('PATCH', `/events/${a.id}`, { title: 'Renamed Night' })).statusCode).toBe(200);
      expect((await create({ title: 'First Night', venue: 'Hall A', startsAt: (a.startsAt as string) })).res.statusCode).toBe(201);
    });

    it('says 404 for an unknown event and 400 for a malformed id', async () => {
      expect((await call('PATCH', '/events/00000000-0000-4000-8000-000000000000', { featured: true })).statusCode).toBe(404);
      expect((await call('PATCH', '/events/not-a-uuid', { featured: true })).statusCode).toBe(400);
    });
  });

  describe('delete', () => {
    it('removes an event for good', async () => {
      const { event } = await create();
      expect((await call('DELETE', `/events/${event.id}`)).statusCode).toBe(204);
      expect((await call('GET', `/events/${event.id}`)).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url: '/api/v1/events' })).json().events).toHaveLength(0);
    });

    it('says 404 the second time, and 400 for a malformed id', async () => {
      const { event } = await create();
      await call('DELETE', `/events/${event.id}`);
      expect((await call('DELETE', `/events/${event.id}`)).statusCode).toBe(404);
      expect((await call('DELETE', '/events/not-a-uuid')).statusCode).toBe(400);
    });
  });
});