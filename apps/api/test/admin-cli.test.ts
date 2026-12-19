import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { AdminError, createAdmin, resetAdminPassword } from '../src/auth/admin.js';
import { verifyPassword } from '../src/auth/password.js';
import { createSession } from '../src/auth/session.js';
import { sessions, users } from '../src/db/schema.js';
import { FAST_HASH, clearAuth, connectTestDb, createUser } from './helpers.js';

describe('creating admins from the command line', () => {
  const { db, pool } = connectTestDb();

  beforeEach(async () => {
    await clearAuth(db);
  });
  afterAll(async () => {
    await pool.end();
  });

  it('creates an admin with a strong random password that works', async () => {
    const { email, password } = await createAdmin(db, 'Boss@Example.com ', FAST_HASH);
    expect(email).toBe('boss@example.com');
    expect(password.length).toBeGreaterThanOrEqual(20);

    const [row] = await db.select().from(users).where(eq(users.email, email));
    expect(row!.role).toBe('admin');
    expect(row!.passwordHash).not.toContain(password);
    expect(await verifyPassword(password, row!.passwordHash)).toBe(true);
  });

  it('gives each admin a different password', async () => {
    const a = await createAdmin(db, 'a@example.com', FAST_HASH);
    const b = await createAdmin(db, 'b@example.com', FAST_HASH);
    expect(a.password).not.toBe(b.password);
  });

  it('refuses a duplicate or invalid email', async () => {
    await createAdmin(db, 'boss@example.com', FAST_HASH);
    await expect(createAdmin(db, 'BOSS@example.com', FAST_HASH)).rejects.toBeInstanceOf(AdminError);
    await expect(createAdmin(db, 'not-an-email', FAST_HASH)).rejects.toBeInstanceOf(AdminError);
    await expect(createAdmin(db, '', FAST_HASH)).rejects.toBeInstanceOf(AdminError);
  });

  it('resets a password, unlocks the account and signs out every session', async () => {
    const { email, password: oldPassword } = await createAdmin(db, 'boss@example.com', FAST_HASH);
    const [user] = await db.select().from(users).where(eq(users.email, email));
    await createSession(db, user!.id);
    await db.update(users).set({ failedLogins: 3, lockedUntil: new Date(Date.now() + 60_000) }).where(eq(users.id, user!.id));

    const { password: newPassword } = await resetAdminPassword(db, email, FAST_HASH);
    expect(newPassword).not.toBe(oldPassword);

    const [after] = await db.select().from(users).where(eq(users.id, user!.id));
    expect(await verifyPassword(newPassword, after!.passwordHash)).toBe(true);
    expect(await verifyPassword(oldPassword, after!.passwordHash)).toBe(false);
    expect(after!.lockedUntil).toBeNull();
    expect(after!.failedLogins).toBe(0);
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it('will not reset an unknown account or a non-admin', async () => {
    const regular = await createUser(db, { role: 'user' });
    await expect(resetAdminPassword(db, 'nobody@example.com', FAST_HASH)).rejects.toBeInstanceOf(AdminError);
    await expect(resetAdminPassword(db, regular.email, FAST_HASH)).rejects.toBeInstanceOf(AdminError);
  });
});