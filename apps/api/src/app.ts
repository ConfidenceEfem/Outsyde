import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import { ZodError } from 'zod';
import { config } from './config.js';
import type { Database } from './db/client.js';
import { eventRoutes } from './routes/events.js';
import { authRoutes } from './routes/auth.js';
import { adminEventRoutes } from './routes/admin-events.js';
import { submissionRoutes } from './routes/submissions.js';

export async function buildApp(options: {
    rateLimitMax?: number;
    loginRateLimitMax?: number;
    submissionRateLimitMax?: number;
    maxWaitingSubmissions?: number;
    /** Overrides how many proxies to trust. Normally set with TRUST_PROXY_HOPS. */
    trustProxyHops?: number;
    db?: Database;
  } = {}) {
  const hops = options.trustProxyHops ?? (config.NODE_ENV === 'production' ? config.TRUST_PROXY_HOPS : 0);
  const app = Fastify({
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: 'info',
            // never write credentials into logs
            redact: ['req.headers.authorization', 'req.headers.cookie'],
          },
    bodyLimit: 1_000_000, // 1 MB max JSON body
    // Trust only as many proxies as really sit in front of us (hop 0 is the server directly
    // connected to us). Trusting more lets anyone fake their address with a header and slip past
    // the rate limits. Trusting fewer makes every visitor look like the hosting proxy.
    trustProxy: hops > 0 ? (_address: string, hop: number) => hop < hops : false,
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: config.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    max: options.rateLimitMax ?? 100,
    timeWindow: '1 minute',
  });

  // Filled in by the sign-in check on routes that need it
  app.decorateRequest('user', null);
  app.decorateRequest('sessionId', null);

  // Monitoring and the hosting platform check these often, so they are never rate limited
  const noLimit = { config: { rateLimit: false as const } };

  /** Is the server running? */
  app.get('/health', noLimit, async () => ({ status: 'ok', service: 'outsyde-api' }));

  /** Is the server running AND able to reach its database? Gives no details to outsiders. */
  app.get('/health/ready', noLimit, async (_req, reply) => {
    if (!options.db) return { status: 'ok' };
    try {
      await options.db.execute(sql`select 1`);
      return { status: 'ok' };
    } catch {
      return reply.code(503).send({ status: 'unavailable' });
    }
  });

  // Made-up addresses count towards the rate limit too, so scanners cannot probe without limit
  app.setNotFoundHandler({ preHandler: app.rateLimit() }, (_req, reply) => {
    reply.code(404).send({ error: 'Not found' });
  });

  // Never leak internal error details to clients
  app.setErrorHandler((err: { statusCode?: number; message: string }, req, reply) => {
    if ((err as unknown) instanceof ZodError) {
      const issues = (err as unknown as ZodError).issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return reply.code(400).send({ error: 'Invalid request', issues });
    }
    req.log.error(err);
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    reply
      .code(status)
      .send({ error: status === 500 ? 'Internal server error' : err.message });
  });

  // Registered after the handlers above, because a plugin copies the handlers that exist when it loads
  if (options.db) {
    await app.register(eventRoutes, { db: options.db, prefix: '/api/v1' });
    await app.register(authRoutes, {
      db: options.db,
      origin: config.CORS_ORIGIN,
      loginRateLimitMax: options.loginRateLimitMax ?? 10,
      prefix: '/api/v1',
    });
    await app.register(submissionRoutes, {
      db: options.db,
      origin: config.CORS_ORIGIN,
      rateLimitMax: options.submissionRateLimitMax ?? 5,
      maxWaiting: options.maxWaitingSubmissions ?? 1000,
      prefix: '/api/v1',
    });
    await app.register(adminEventRoutes, { db: options.db, origin: config.CORS_ORIGIN, prefix: '/api/v1/admin' });
  }

  return app;
}