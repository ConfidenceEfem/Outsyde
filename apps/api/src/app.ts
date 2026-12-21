import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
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
    db?: Database;
  } = {}) {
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
    trustProxy: config.NODE_ENV === 'production',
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

  app.get('/health', async () => ({ status: 'ok', service: 'outsyde-api' }));

  app.setNotFoundHandler((_req, reply) => {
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