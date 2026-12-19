import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';
import { generatePassword, hashPassword, type ScryptParams, DEFAULT_PARAMS } from './password.js';
import { revokeUserSessions } from './session.js';

const emailSchema = z.email().max(254);

export class AdminError extends Error {}

function cleanEmail(email: string): string {
  const parsed = emailSchema.safeParse(email.trim().toLowerCase());
  if (!parsed.success) throw new AdminError('That is not a valid email address.');
  return parsed.data;
}

/** Creates an admin with a strong random password. The password is returned once and never stored in plain text. */
export async function createAdmin(db: Database, email: string, params: ScryptParams = DEFAULT_PARAMS) {
  const address = cleanEmail(email);
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, address)).limit(1);
  if (existing) throw new AdminError('An account with that email already exists. Use --reset to set a new password.');

  const password = generatePassword();
  await db.insert(users).values({ email: address, passwordHash: await hashPassword(password, params), role: 'admin' });
  return { email: address, password };
}

/** Sets a new random password for an existing admin and signs them out everywhere */
export async function resetAdminPassword(db: Database, email: string, params: ScryptParams = DEFAULT_PARAMS) {
  const address = cleanEmail(email);
  const [user] = await db.select().from(users).where(eq(users.email, address)).limit(1);
  if (!user || user.role !== 'admin') throw new AdminError('No admin account with that email.');

  const password = generatePassword();
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password, params), failedLogins: 0, lockedUntil: null })
    .where(eq(users.id, user.id));
  await revokeUserSessions(db, user.id);
  return { email: address, password };
}