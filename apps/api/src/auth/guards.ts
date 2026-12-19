import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../db/client.js';
import { SESSION_COOKIE } from './cookie.js';
import { findSession, type AuthUser } from './session.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: AuthUser | null;
    sessionId: string | null;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Blocks cross-site request forgery: any request that changes data must come
 * from our own website. Browsers always say where a request came from.
 */
export function originGuard(allowedOrigin: string) {
  const allowed = new URL(allowedOrigin).origin;
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (SAFE_METHODS.has(req.method)) return;
    if (req.headers.origin !== allowed) return reply.code(403).send({ error: 'Forbidden' });
  };
}

/** Finds who is signed in from their session cookie */
export function authenticate(db: Database) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const token = req.cookies[SESSION_COOKIE];
    const found = token ? await findSession(db, token) : null;
    if (!found) return reply.code(401).send({ error: 'Not signed in' });
    req.user = found.user;
    req.sessionId = found.sessionId;
  };
}

export function requireRole(role: AuthUser['role']) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (req.user?.role !== role) return reply.code(403).send({ error: 'Forbidden' });
  };
}