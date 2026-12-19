import type { FastifyInstance } from 'fastify';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { authenticate, originGuard } from '../auth/guards.js';
import { SESSION_COOKIE, SESSION_TTL_MS, cookieOptions } from '../auth/cookie.js';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  hashPassword,
  needsRehash,
  verifyPassword,
} from '../auth/password.js';
import { createSession, deleteExpiredSessions, findSession, revokeSession, revokeUserSessions } from '../auth/session.js';
import type { Database } from '../db/client.js';
import { users } from '../db/schema.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;

const loginBody = z
  .object({ email: z.string().min(1).max(254), password: z.string().min(1).max(MAX_PASSWORD_LENGTH) })
  .strict();

const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
    newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
  })
  .strict();

interface Options {
  db: Database;
  origin: string;
  loginRateLimitMax: number;
}

export async function authRoutes(app: FastifyInstance, opts: Options) {
  const { db } = opts;
  const sameOrigin = originGuard(opts.origin);
  const attemptLimit = { rateLimit: { max: opts.loginRateLimitMax, timeWindow: '15 minutes' } };

  // Checked when the email is unknown, so a wrong email takes as long as a wrong password
  const decoyHash = await hashPassword('decoy-password-for-equal-timing');

  // Sign-in details must never be cached anywhere
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.post('/auth/login', { preHandler: sameOrigin, config: attemptLimit }, async (req, reply) => {
    const body = loginBody.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const now = new Date();

    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const passwordOk = await verifyPassword(body.password, user?.passwordHash ?? decoyHash);
    const locked = Boolean(user?.lockedUntil && user.lockedUntil > now);

    // One answer for every failure, so nobody can tell which emails have accounts
    if (!user || locked || !passwordOk) {
      if (user && !locked) {
        const [updated] = await db
          .update(users)
          .set({ failedLogins: sql`${users.failedLogins} + 1` })
          .where(eq(users.id, user.id))
          .returning({ failed: users.failedLogins });
        if (updated && updated.failed >= MAX_FAILED_LOGINS) {
          await db
            .update(users)
            .set({ lockedUntil: new Date(now.getTime() + LOCK_MS), failedLogins: 0 })
            .where(eq(users.id, user.id));
        }
      }
      return reply.code(401).send({ error: 'Invalid email or password' });
    }

    await db
      .update(users)
      .set({
        failedLogins: 0,
        lockedUntil: null,
        lastLoginAt: now,
        ...(needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(body.password) } : {}),
      })
      .where(eq(users.id, user.id));
    await deleteExpiredSessions(db);

    const token = await createSession(db, user.id);
    reply.setCookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_TTL_MS / 1000 });
    return { user: { id: user.id, email: user.email, role: user.role } };
  });

  app.post('/auth/logout', { preHandler: sameOrigin }, async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    const found = token ? await findSession(db, token) : null;
    if (found) await revokeSession(db, found.sessionId);
    reply.clearCookie(SESSION_COOKIE, cookieOptions);
    return reply.code(204).send();
  });

  app.get('/auth/me', { preHandler: authenticate(db) }, async (req) => ({ user: req.user }));

  app.post(
    '/auth/change-password',
    { preHandler: [sameOrigin, authenticate(db)], config: attemptLimit },
    async (req, reply) => {
      const body = changePasswordBody.parse(req.body);
      const [user] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);

      if (!user || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
        return reply.code(400).send({ error: 'Current password is incorrect' });
      }
      if (body.newPassword === body.currentPassword) {
        return reply.code(400).send({ error: 'Choose a different password' });
      }

      await db.update(users).set({ passwordHash: await hashPassword(body.newPassword) }).where(eq(users.id, user.id));
      // everyone else using this account is signed out; this browser stays signed in
      await revokeUserSessions(db, user.id, req.sessionId ?? undefined);
      return reply.code(204).send();
    },
  );
}