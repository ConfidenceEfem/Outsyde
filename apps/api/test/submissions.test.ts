import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { events } from '../src/db/schema.js';
import { ORIGIN, clearAuth, clearEvents, connectTestDb, cookieFrom, createUser, hoursFromNow, makeEvent } from './helpers.js';

type App = Awaited<ReturnType<typeof buildApp>>;

const valid = (over: Record<string, unknown> = {}) => ({
  title: 'Community Cookout',
  category: 'food',
  city: 'abuja',
  area: 'Wuse II',
  venue: 'Rooftop 21',
  startsAt: hoursFromNow(72).toISOString(),
  ticketUrl: 'https://example.com/tickets/cookout',
  submitterEmail: 'Organizer@Example.com',
  consent: true,
  ...over,
});

describe('Public event submissions', () => {
  const { db, pool } = connectTestDb();
  let app: App;

  beforeAll(async () => {
    app = await buildApp({ db, rateLimitMax: 100_000, submissionRateLimitMax: 1000, loginRateLimitMax: 1000 });
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });
  beforeEach(async () => {
    await clearEvents(db);
    await clearAuth(db);
  });

  const submit = (payload: unknown, headers: Record<string, string> = { origin: ORIGIN }, target: App = app) =>
    target.inject({ method: 'POST', url: '/api/v1/submissions', payload: payload as object, headers });

  it('saves a submission as waiting, from a stranger, with their email kept private', async () => {
    const res = await submit(valid());
    expect(res.statusCode).toBe(202);
    expect(res.json().message).toMatch(/review/);
    expect(res.headers['cache-control']).toBe('no-store');

    const rows = await db.select().from(events);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: 'Community Cookout',
      status: 'pending',
      source: 'submission',
      featured: false,
      submitterEmail: 'organizer@example.com',
      priceMin: 0,
    });
  });

  it('never shows a submission publicly until an admin approves it', async () => {
    await submit(valid());
    const pub = await app.inject({ method: 'GET', url: '/api/v1/events' });
    expect(pub.json().events).toHaveLength(0);
  });

  it('never exposes the submitter email on the public site, even after approval', async () => {
    await submit(valid());
    await db.update(events).set({ status: 'approved' });
    const list = (await app.inject({ method: 'GET', url: '/api/v1/events' })).json().events;
    expect(list).toHaveLength(1);
    expect(JSON.stringify(list)).not.toContain('organizer@example.com');
    expect(list[0]).not.toHaveProperty('submitterEmail');
    const one = await app.inject({ method: 'GET', url: `/api/v1/events/${list[0].id}` });
    expect(JSON.stringify(one.json())).not.toContain('organizer@example.com');
  });

  it('lets an admin see who submitted it, and approve it', async () => {
    const admin = await createUser(db, { role: 'admin' });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: admin.email, password: admin.password },
      headers: { origin: ORIGIN },
    });
    const cookie = cookieFrom(login);
    await submit(valid());

    const list = await app.inject({ method: 'GET', url: '/api/v1/admin/events?status=pending', headers: { cookie, origin: ORIGIN } });
    const event = list.json().events[0];
    expect(event).toMatchObject({ source: 'submission', status: 'pending', submitterEmail: 'organizer@example.com' });

    const approve = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/events/${event.id}`,
      payload: { status: 'approved' },
      headers: { cookie, origin: ORIGIN },
    });
    expect(approve.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/events' })).json().events).toHaveLength(1);
  });

  it('quietly ignores a bot that fills in the hidden box', async () => {
    const res = await submit(valid({ website: 'http://spam.example' }));
    expect(res.statusCode).toBe(202);
    expect(await db.select().from(events)).toHaveLength(0);
  });

  it('gives the same friendly answer for an event that is already listed, without adding it again', async () => {
    const existing = makeEvent({ title: 'Community Cookout', venue: 'Rooftop 21', startsAt: new Date(valid().startsAt), status: 'approved' });
    await db.insert(events).values(existing);
    const res = await submit(valid());
    expect(res.statusCode).toBe(202);
    expect(await db.select().from(events)).toHaveLength(1);
  });

  it('refuses things a stranger must not control', async () => {
    for (const extra of [
      { status: 'approved' },
      { featured: true },
      { source: 'manual' },
      { id: '00000000-0000-4000-8000-000000000000' },
      { dedupeKey: 'mine' },
      { createdAt: '2020-01-01T00:00:00Z' },
    ]) {
      const res = await submit(valid(extra));
      expect(res.statusCode, JSON.stringify(extra)).toBe(400);
    }
    expect(await db.select().from(events)).toHaveLength(0);
  });

  it('refuses bad input', async () => {
    const long = (n: number) => 'x'.repeat(n);
    const bad: Array<[string, Record<string, unknown>]> = [
      ['no consent', { consent: undefined }],
      ['consent false', { consent: false }],
      ['consent as text', { consent: 'yes' }],
      ['no email', { submitterEmail: undefined }],
      ['bad email', { submitterEmail: 'not-an-email' }],
      ['long email', { submitterEmail: long(250) + '@example.com' }],
      ['past event', { startsAt: hoursFromNow(-5).toISOString() }],
      ['far future', { startsAt: hoursFromNow(24 * 800).toISOString() }],
      ['javascript link', { ticketUrl: 'javascript:alert(1)' }],
      ['data flyer', { flyerUrl: 'data:text/html,<script>1</script>' }],
      ['short title', { title: 'ab' }],
      ['long title', { title: long(201) }],
      ['bad city', { city: 'atlantis' }],
      ['bad category', { category: 'rave' }],
      ['end before start', { endsAt: hoursFromNow(1).toISOString() }],
      ['price order', { priceMin: 5000, priceMax: 100 }],
      ['negative price', { priceMin: -1 }],
      ['long description', { description: long(5001) }],
    ];
    for (const [name, over] of bad) {
      const res = await submit(valid(over));
      expect(res.statusCode, name).toBe(400);
      expect(res.json().error, name).toBe('Invalid request');
    }
    expect(await db.select().from(events)).toHaveLength(0);
  });

  it('refuses a body that is not an object', async () => {
    expect((await submit([])).statusCode).toBe(400);
    expect((await submit('text')).statusCode).toBe(415);
  });

  it('limits how many events one person can have waiting', async () => {
    for (let i = 1; i <= 5; i++) {
      expect((await submit(valid({ title: `Cookout ${i}` }))).statusCode, `submission ${i}`).toBe(202);
    }
    const sixth = await submit(valid({ title: 'Cookout 6' }));
    expect(sixth.statusCode).toBe(429);
    expect(sixth.json().error).toMatch(/waiting for review/);
    // a different person is not affected
    expect((await submit(valid({ title: 'Other', submitterEmail: 'someone@else.com' }))).statusCode).toBe(202);
    expect(await db.select().from(events)).toHaveLength(6);
  });

  it('counts the same person even if they change capital letters in their email', async () => {
    for (let i = 1; i <= 5; i++) await submit(valid({ title: `Cookout ${i}`, submitterEmail: i % 2 ? 'A@B.com' : 'a@b.COM' }));
    expect((await submit(valid({ title: 'Cookout 6', submitterEmail: ' a@B.com ' }))).statusCode).toBe(429);
  });

  it('stops accepting submissions when the review queue is full', async () => {
    const small = await buildApp({ db, rateLimitMax: 100_000, submissionRateLimitMax: 1000, maxWaitingSubmissions: 2 });
    await small.ready();
    expect((await submit(valid({ title: 'A one', submitterEmail: 'a@x.com' }), { origin: ORIGIN }, small)).statusCode).toBe(202);
    expect((await submit(valid({ title: 'B two', submitterEmail: 'b@x.com' }), { origin: ORIGIN }, small)).statusCode).toBe(202);
    const full = await submit(valid({ title: 'C three', submitterEmail: 'c@x.com' }), { origin: ORIGIN }, small);
    expect(full.statusCode).toBe(503);
    await small.close();
  });

  it('limits how fast one address can submit', async () => {
    const limited = await buildApp({ db, rateLimitMax: 100_000, submissionRateLimitMax: 2 });
    await limited.ready();
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) {
      codes.push((await submit(valid({ title: `Rapid ${i}`, submitterEmail: `r${i}@x.com` }), { origin: ORIGIN }, limited)).statusCode);
    }
    expect(codes).toEqual([202, 202, 429, 429]);
    await limited.close();
  });

  it('refuses submissions that come from another website or from no website', async () => {
    expect((await submit(valid(), { origin: 'http://evil.example' })).statusCode).toBe(403);
    expect((await submit(valid(), {})).statusCode).toBe(403);
    expect(await db.select().from(events)).toHaveLength(0);
  });

  it('keeps text exactly as typed, so the page can show it safely', async () => {
    await submit(valid({ title: 'Rock <b>Night</b> & "Fun"' }));
    const [row] = await db.select().from(events);
    expect(row!.title).toBe('Rock <b>Night</b> & "Fun"');
  });
});