import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { Database } from '../src/db/client.js';
import { ORIGIN, clearAuth, connectTestDb, cookieFrom, createUser } from './helpers.js';

describe('health checks', () => {
  const { db, pool } = connectTestDb();
  afterAll(async () => {
    await pool.end();
  });

  it('says the server is running', async () => {
    const app = await buildApp({ db });
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.json()).toEqual({ status: 'ok', service: 'outsyde-api' });
    await app.close();
  });

  it('says it is ready when the database answers', async () => {
    const app = await buildApp({ db });
    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    await app.close();
  });

  it('says it is not ready when the database is down, without leaking why', async () => {
    const broken = { execute: async () => { throw new Error('password authentication failed for user "secret"'); } } as unknown as Database;
    const app = await buildApp({ db: broken });
    const res = await app.inject({ method: 'GET', url: '/health/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'unavailable' });
    expect(res.body).not.toMatch(/secret|password/);
    await app.close();
  });

  it('is never rate limited, so monitoring does not get locked out', async () => {
    const app = await buildApp({ db, rateLimitMax: 2 });
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await app.inject({ method: 'GET', url: '/health' })).statusCode);
    for (let i = 0; i < 6; i++) codes.push((await app.inject({ method: 'GET', url: '/health/ready' })).statusCode);
    expect(codes.every((c) => c === 200)).toBe(true);
    await app.close();
  });
});

describe('who the server believes a visitor is', () => {
  const { db, pool } = connectTestDb();
  afterAll(async () => {
    await pool.end();
  });

  const hit = (app: Awaited<ReturnType<typeof buildApp>>, forwarded: string, remote = '10.0.0.1') =>
    app.inject({ method: 'GET', url: '/api/v1/events', remoteAddress: remote, headers: { 'x-forwarded-for': forwarded } });

  it('cannot be tricked by a made-up address when one proxy is trusted', async () => {
    const app = await buildApp({ db, rateLimitMax: 2, trustProxyHops: 1 });
    // The platform's proxy adds the visitor's real address at the end. Faking the start of the list must not help.
    const codes = [];
    for (let i = 1; i <= 4; i++) codes.push((await hit(app, `fake-${i}, 9.9.9.9`)).statusCode);
    expect(codes).toEqual([200, 200, 429, 429]);
    await app.close();
  });

  it('still tells genuinely different visitors apart', async () => {
    const app = await buildApp({ db, rateLimitMax: 2, trustProxyHops: 1 });
    const codes = [];
    for (let i = 1; i <= 6; i++) codes.push((await hit(app, `fake, 8.8.8.${i}`)).statusCode);
    expect(codes.every((c) => c === 200)).toBe(true);
    await app.close();
  });

  it('counts two proxies when two sit in front of the server', async () => {
    const app = await buildApp({ db, rateLimitMax: 2, trustProxyHops: 2 });
    // chain: visitor (5.5.5.x), then the first proxy (6.6.6.6) added by the second; the start of the list is fake
    const apart = [];
    for (let i = 1; i <= 4; i++) apart.push((await hit(app, `fake, 5.5.5.${i}, 6.6.6.6`)).statusCode);
    expect(apart.every((c) => c === 200)).toBe(true);
    const same = [];
    for (let i = 1; i <= 4; i++) same.push((await hit(app, `fake-${i}, 5.5.5.9, 6.6.6.6`)).statusCode);
    expect(same).toEqual([200, 200, 429, 429]); // the same visitor, whatever the faked start of the list says
    await app.close();
  });

  it('ignores forwarding headers completely when no proxy is trusted', async () => {
    const app = await buildApp({ db, rateLimitMax: 2, trustProxyHops: 0 });
    const codes = [];
    for (let i = 1; i <= 4; i++) codes.push((await hit(app, `7.7.7.${i}`)).statusCode);
    expect(codes).toEqual([200, 200, 429, 429]);
    await app.close();
  });
});

describe('the address check for admins', () => {
  const { db, pool } = connectTestDb();
  afterAll(async () => {
    await pool.end();
  });

  it('reports the real visitor address, so the proxy setting can be checked after deploying', async () => {
    await clearAuth(db);
    const app = await buildApp({ db, trustProxyHops: 1, loginRateLimitMax: 1000 });
    const admin = await createUser(db, { role: 'admin' });
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: admin.email, password: admin.password },
      headers: { origin: ORIGIN },
      remoteAddress: '10.0.0.1',
    });
    const cookie = cookieFrom(login);
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/whoami',
      remoteAddress: '10.0.0.1',
      headers: { cookie, origin: ORIGIN, 'x-forwarded-for': 'fake, 41.58.1.1' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ip).toBe('41.58.1.1');

    const anonymous = await app.inject({ method: 'GET', url: '/api/v1/admin/whoami', headers: { origin: ORIGIN } });
    expect(anonymous.statusCode).toBe(401);
    await clearAuth(db);
    await app.close();
  });
});