import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { events } from '../src/db/schema.js';
import { ORIGIN, clearAuth, clearEvents, connectTestDb, cookieFrom, createUser, hoursFromNow, makeEvent } from './helpers.js';

type App = Awaited<ReturnType<typeof buildApp>>;

const dateStr = (hours: number) => hoursFromNow(hours).toISOString().slice(0, 10);
const row = (over: Record<string, string> = {}) => ({
  Title: 'Import Night',
  Type: 'party',
  City: 'Lagos',
  Area: 'Lekki',
  Venue: 'Import Hall',
  Date: dateStr(72),
  Time: '8pm',
  Price: '5000',
  'Ticket Link': 'https://example.com/t/imp',
  ...over,
});

describe('Admin CSV import', () => {
  const { db, pool } = connectTestDb();
  let app: App;
  let cookie: string;

  beforeAll(async () => {
    app = await buildApp({ db, rateLimitMax: 100_000, loginRateLimitMax: 1000 });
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
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: admin.email, password: admin.password },
      headers: { origin: ORIGIN },
    });
    cookie = cookieFrom(login);
  });

  const send = (payload: unknown, headers: Record<string, string> = { origin: ORIGIN, cookie }) =>
    app.inject({ method: 'POST', url: '/api/v1/admin/events/import', payload: payload as object, headers });
  const publicTitles = async () =>
    (await app.inject({ method: 'GET', url: '/api/v1/events' })).json().events.map((e: { title: string }) => e.title).sort();

  describe('checking (dry run)', () => {
    it('reports what would happen without saving anything', async () => {
      const res = await send({
        rows: [
          row(),
          row({ Title: 'Bad City Night', City: 'Kano' }),
          row(), // same event again in the same file
          row({ Title: 'Old Night', Date: dateStr(-72) }),
        ],
      });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.dryRun).toBe(true);
      expect(body.summary).toEqual({ total: 4, ready: 1, duplicate: 1, past: 1, invalid: 1 });
      expect(body.rows.map((r: { status: string }) => r.status)).toEqual(['ready', 'invalid', 'duplicate', 'past']);
      expect(body.rows.map((r: { row: number }) => r.row)).toEqual([1, 2, 3, 4]);
      expect(body.rows[1].title).toBe('Bad City Night');
      expect(body.rows[1].errors[0]).toMatch(/not a city/);
      expect(await db.select().from(events)).toHaveLength(0);
    });

    it('defaults to a dry run when not told otherwise', async () => {
      const res = await send({ rows: [row()] });
      expect(res.json().dryRun).toBe(true);
      expect(await db.select().from(events)).toHaveLength(0);
    });

    it('spots events that already exist, however they are written', async () => {
      await db.insert(events).values(makeEvent({ title: 'Import Night', venue: 'Import Hall', startsAt: new Date(`${dateStr(72)}T19:00:00Z`) }));
      const res = await send({ rows: [row({ Title: 'IMPORT NIGHT!!', Venue: 'import-hall' })] });
      expect(res.json().summary).toMatchObject({ duplicate: 1, ready: 0 });
    });

    it('explains every problem in a row', async () => {
      const res = await send({ rows: [{ Title: 'Half a row' }] });
      const errors = res.json().rows[0].errors as string[];
      expect(res.json().rows[0].status).toBe('invalid');
      expect(errors.length).toBeGreaterThanOrEqual(7);
      expect(errors).toContain('Missing city');
    });
  });

  describe('importing for real', () => {
    it('saves the good rows, skips the rest, and the events appear on the site', async () => {
      const res = await send({
        dryRun: false,
        rows: [row({ Title: 'Good One', Price: '₦5,000 - 15,000', City: 'Port Harcourt' }), row({ Title: 'Broken', Date: 'soon' }), row({ Title: 'Good Two', Featured: 'yes' })],
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().summary).toEqual({ total: 3, ready: 2, duplicate: 0, past: 0, invalid: 1, inserted: 2 });

      const saved = await db.select().from(events);
      expect(saved.map((e) => e.title).sort()).toEqual(['Good One', 'Good Two']);
      const one = saved.find((e) => e.title === 'Good One')!;
      expect(one).toMatchObject({ status: 'approved', source: 'csv', city: 'port-harcourt', priceMin: 5000, priceMax: 15000, featured: false, submitterEmail: null });
      expect(saved.find((e) => e.title === 'Good Two')!.featured).toBe(true);
      expect(await publicTitles()).toEqual(['Good One', 'Good Two']);
    });

    it('can keep imported events hidden until they are approved', async () => {
      await send({ dryRun: false, publish: false, rows: [row()] });
      const [saved] = await db.select().from(events);
      expect(saved!.status).toBe('pending');
      expect(await publicTitles()).toEqual([]);
    });

    it('is safe to run twice: the second run adds nothing', async () => {
      const rows = [row({ Title: 'Once' }), row({ Title: 'Twice' })];
      expect((await send({ dryRun: false, rows })).json().summary.inserted).toBe(2);
      const again = await send({ dryRun: false, rows });
      expect(again.json().summary).toMatchObject({ inserted: 0, duplicate: 2, ready: 0 });
      expect(await db.select().from(events)).toHaveLength(2);
    });

    it('does not save past events', async () => {
      const res = await send({ dryRun: false, rows: [row({ Date: dateStr(-100) })] });
      expect(res.json().summary).toMatchObject({ past: 1, inserted: 0 });
      expect(await db.select().from(events)).toHaveLength(0);
    });

    it('refuses unsafe links in a row but still imports the others', async () => {
      const res = await send({
        dryRun: false,
        rows: [row({ Title: 'Evil Link', 'Ticket Link': 'javascript:alert(1)' }), row({ Title: 'Fine One' })],
      });
      expect(res.json().summary).toMatchObject({ invalid: 1, inserted: 1 });
      expect(await publicTitles()).toEqual(['Fine One']);
    });

    it('keeps risky-looking text as plain text', async () => {
      await send({ dryRun: false, rows: [row({ Title: '<script>alert(1)</script> Night' })] });
      expect(await publicTitles()).toEqual(['<script>alert(1)</script> Night']);
    });

    it('handles a full 500-row spreadsheet', async () => {
      const rows = Array.from({ length: 500 }, (_, i) => row({ Title: `Bulk Event ${i + 1}` }));
      const started = Date.now();
      const res = await send({ dryRun: false, rows });
      expect(res.json().summary).toMatchObject({ total: 500, inserted: 500 });
      expect(await db.select().from(events)).toHaveLength(500);
      expect(Date.now() - started).toBeLessThan(10_000);
    });
  });

  describe('bad requests', () => {
    it('refuses malformed bodies and saves nothing', async () => {
      const big = Array.from({ length: 501 }, (_, i) => row({ Title: `Too many ${i}` }));
      const bad: Array<[string, unknown]> = [
        ['no rows', { rows: [] }],
        ['rows missing', {}],
        ['rows not a list', { rows: 'many' }],
        ['row not an object', { rows: ['text'] }],
        ['too many rows', { dryRun: false, rows: big }],
        ['number in a cell', { dryRun: false, rows: [{ Title: 'x', Price: 5000 }] }],
        ['cell too long', { dryRun: false, rows: [{ Title: 'x'.repeat(5001) }] }],
        ['header too long', { dryRun: false, rows: [{ ['h'.repeat(101)]: 'x' }] }],
        ['dryRun not a boolean', { dryRun: 'no', rows: [row()] }],
        ['unknown field', { dryRun: false, rows: [row()], status: 'approved' }],
        ['not an object', []],
      ];
      for (const [name, body] of bad) {
        const res = await send(body);
        expect(res.statusCode, name).toBe(400);
      }
      expect(await db.select().from(events)).toHaveLength(0);
    });
  });

  describe('who can import', () => {
    it('turns away visitors who are not signed in', async () => {
      const res = await send({ dryRun: false, rows: [row()] }, { origin: ORIGIN });
      expect(res.statusCode).toBe(401);
      expect(await db.select().from(events)).toHaveLength(0);
    });

    it('turns away signed-in people who are not admins', async () => {
      const user = await createUser(db, { role: 'user' });
      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: user.email, password: user.password },
        headers: { origin: ORIGIN },
      });
      const res = await send({ dryRun: false, rows: [row()] }, { origin: ORIGIN, cookie: cookieFrom(login) });
      expect(res.statusCode).toBe(403);
      expect(await db.select().from(events)).toHaveLength(0);
    });

    it('refuses an import that comes from another website, even with an admin cookie', async () => {
      const res = await send({ dryRun: false, rows: [row()] }, { origin: 'http://evil.example', cookie });
      expect(res.statusCode).toBe(403);
      expect(await db.select().from(events)).toHaveLength(0);
    });
  });
});