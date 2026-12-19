import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { sessions, users } from '../src/db/schema.js';
import {
  ORIGIN,
  PASSWORD,
  clearAuth,
  connectTestDb,
  cookieFrom,
  createUser,
} from './helpers.js';

type App = Awaited<ReturnType<typeof buildApp>>;

describe('Authentication', () => {
  const { db, pool } = connectTestDb();
  let app: App;

  beforeAll(async () => {
    app = await buildApp({ db, loginRateLimitMax: 1000, rateLimitMax: 100_000 });
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await pool.end();
  });
  beforeEach(async () => {
    await clearAuth(db);
  });

  const post = (url: string, payload: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
    app.inject({ method: 'POST', url, payload: payload as object, headers });
  const login = (email: string, password: string) => post('/api/v1/auth/login', { email, password });
  const me = (cookie?: string) =>
    app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: cookie ? { cookie } : {} });

  describe('login', () => {
    it('signs in with the right details and sets a safe cookie', async () => {
      const u = await createUser(db);
      const res = await login(u.email, u.password);
      expect(res.statusCode).toBe(200);
      expect(res.json().user).toEqual({ id: u.id, email: u.email, role: 'admin' });

      const setCookie = String(res.headers['set-cookie']);
      expect(setCookie).toContain('outsyde_session=');
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).toContain('Path=/');
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('does not mind capital letters or spaces in the email', async () => {
      const u = await createUser(db, { email: 'boss@example.com' });
      const res = await login('  Boss@Example.COM ', u.password);
      expect(res.statusCode).toBe(200);
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      const u = await createUser(db);
      const wrongPassword = await login(u.email, 'not-the-password');
      const unknownEmail = await login('nobody@example.com', 'not-the-password');
      expect(wrongPassword.statusCode).toBe(401);
      expect(unknownEmail.statusCode).toBe(401);
      expect(wrongPassword.json()).toEqual(unknownEmail.json());
      expect(wrongPassword.json()).toEqual({ error: 'Invalid email or password' });
      expect(cookieFrom(wrongPassword)).toBe('');
    });

    it('rejects malformed requests', async () => {
      for (const body of [
        {},
        { email: 'a@b.com' },
        { password: 'x' },
        { email: 'a@b.com', password: '' },
        { email: 'a@b.com', password: 'x'.repeat(129) }, // too long to hash safely
        { email: 'x'.repeat(255), password: 'x' },
        { email: 'a@b.com', password: 'x', role: 'admin' }, // unknown field
        { email: ['a@b.com'], password: 'x' },
      ]) {
        const direct = await post('/api/v1/auth/login', body);
        expect(direct.statusCode, JSON.stringify(body).slice(0, 60)).toBe(400);
      }
    });

    it('never stores the session cookie value itself', async () => {
      const u = await createUser(db);
      const res = await login(u.email, u.password);
      const token = cookieFrom(res).split('=')[1]!;
      const [row] = await db.select().from(sessions);
      expect(row!.tokenHash).not.toBe(token);
      expect(row!.tokenHash).toHaveLength(64);
      expect(JSON.stringify(row)).not.toContain(token);
    });

    it('locks the account after 5 wrong passwords, even for the right one', async () => {
      const u = await createUser(db);
      for (let i = 0; i < 5; i++) {
        expect((await login(u.email, 'wrong-password-' + i)).statusCode).toBe(401);
      }
      const [locked] = await db.select().from(users).where(eq(users.id, u.id));
      expect(locked!.lockedUntil).not.toBeNull();

      const right = await login(u.email, u.password);
      expect(right.statusCode).toBe(401);
      expect(right.json()).toEqual({ error: 'Invalid email or password' });
    });

    it('lets the person in again once the lock has passed, and resets the counter', async () => {
      const u = await createUser(db);
      for (let i = 0; i < 5; i++) await login(u.email, 'wrong-' + i);
      await db.update(users).set({ lockedUntil: new Date(Date.now() - 1000) }).where(eq(users.id, u.id));

      expect((await login(u.email, u.password)).statusCode).toBe(200);
      const [after] = await db.select().from(users).where(eq(users.id, u.id));
      expect(after!.failedLogins).toBe(0);
      expect(after!.lockedUntil).toBeNull();
      expect(after!.lastLoginAt).not.toBeNull();
    });

    it('does not lock an account for a few slips followed by success', async () => {
      const u = await createUser(db);
      for (let i = 0; i < 3; i++) await login(u.email, 'wrong-' + i);
      expect((await login(u.email, u.password)).statusCode).toBe(200);
      for (let i = 0; i < 3; i++) await login(u.email, 'wrong-' + i);
      expect((await login(u.email, u.password)).statusCode).toBe(200);
    });

    it('limits how fast one address can try', async () => {
      const limited = await buildApp({ db, loginRateLimitMax: 3 });
      await limited.ready();
      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await limited.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { email: 'x@example.com', password: 'whatever' },
          headers: { origin: ORIGIN },
        });
        statuses.push(res.statusCode);
      }
      expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
      expect(statuses.slice(3)).toEqual([429, 429]);
      await limited.close();
    });

    it('refuses a sign-in that comes from another website', async () => {
      const u = await createUser(db);
      const evil = await post('/api/v1/auth/login', { email: u.email, password: u.password }, { origin: 'http://evil.example' });
      expect(evil.statusCode).toBe(403);
      const none = await post('/api/v1/auth/login', { email: u.email, password: u.password }, {});
      expect(none.statusCode).toBe(403);
      expect(cookieFrom(evil)).toBe('');
    });
  });

  describe('current user', () => {
    it('says who is signed in', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      const res = await me(cookie);
      expect(res.statusCode).toBe(200);
      expect(res.json().user).toEqual({ id: u.id, email: u.email, role: 'admin' });
      expect(JSON.stringify(res.json())).not.toContain('password');
    });

    it('says 401 with no cookie, a made-up cookie, or a tampered one', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      expect((await me()).statusCode).toBe(401);
      expect((await me('outsyde_session=not-a-real-session')).statusCode).toBe(401);
      expect((await me(cookie + 'x')).statusCode).toBe(401);
      expect((await me(cookie.slice(0, -2))).statusCode).toBe(401);
    });

    it('stops working when the session has expired', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
      expect((await me(cookie)).statusCode).toBe(401);
    });
  });

  describe('logout', () => {
    it('ends the session for good, even if the cookie is kept', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      const out = await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { origin: ORIGIN, cookie } });
      expect(out.statusCode).toBe(204);
      expect(String(out.headers['set-cookie'])).toContain('outsyde_session=;');
      expect((await me(cookie)).statusCode).toBe(401);
      expect(await db.select().from(sessions)).toHaveLength(0);
    });

    it('is fine when nobody is signed in', async () => {
      const res = await post('/api/v1/auth/logout', undefined);
      expect(res.statusCode).toBe(204);
    });

    it('cannot be triggered from another website', async () => {
      const res = await post('/api/v1/auth/logout', undefined, { origin: 'http://evil.example' });
      expect(res.statusCode).toBe(403);
    });
  });

  describe('change password', () => {
    const change = (cookie: string, body: unknown, origin = ORIGIN) =>
      app.inject({ method: 'POST', url: '/api/v1/auth/change-password', payload: body as object, headers: { origin, cookie } });

    it('changes the password, keeps this browser signed in, and signs out the others', async () => {
      const u = await createUser(db);
      const mine = cookieFrom(await login(u.email, u.password));
      const other = cookieFrom(await login(u.email, u.password));

      const res = await change(mine, { currentPassword: u.password, newPassword: 'a-brand-new-password-1' });
      expect(res.statusCode).toBe(204);

      expect((await me(mine)).statusCode).toBe(200);
      expect((await me(other)).statusCode).toBe(401);
      expect((await login(u.email, u.password)).statusCode).toBe(401);
      expect((await login(u.email, 'a-brand-new-password-1')).statusCode).toBe(200);
    });

    it('needs the current password', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      const res = await change(cookie, { currentPassword: 'wrong-current-pw', newPassword: 'a-brand-new-password-1' });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'Current password is incorrect' });
      expect((await login(u.email, u.password)).statusCode).toBe(200);
    });

    it('refuses weak, reused or oversized new passwords', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      for (const newPassword of ['short', 'x'.repeat(11), 'x'.repeat(129), u.password]) {
        const res = await change(cookie, { currentPassword: u.password, newPassword });
        expect(res.statusCode, newPassword.slice(0, 12)).toBe(400);
      }
    });

    it('requires being signed in and coming from our own site', async () => {
      const u = await createUser(db);
      const cookie = cookieFrom(await login(u.email, u.password));
      const body = { currentPassword: u.password, newPassword: 'a-brand-new-password-1' };
      expect((await change('', body)).statusCode).toBe(401);
      expect((await change(cookie, body, 'http://evil.example')).statusCode).toBe(403);
      expect((await login(u.email, u.password)).statusCode).toBe(200); // unchanged
    });
  });

  it('allows the website to send cookies, and nobody else', async () => {
    const ok = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/admin/events/00000000-0000-4000-8000-000000000000',
      headers: { origin: ORIGIN, 'access-control-request-method': 'PATCH' },
    });
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(ok.headers['access-control-allow-credentials']).toBe('true');
    expect(String(ok.headers['access-control-allow-methods'])).toContain('PATCH');

    const evil = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/admin/events',
      headers: { origin: 'http://evil.example', 'access-control-request-method': 'POST' },
    });
    expect(evil.headers['access-control-allow-origin']).not.toBe('http://evil.example');
  });

  it('keeps PASSWORD out of every response', async () => {
    const u = await createUser(db);
    const res = await login(u.email, u.password);
    expect(JSON.stringify(res.json())).not.toContain(PASSWORD);
    expect(JSON.stringify(res.json())).not.toContain('scrypt');
  });
});