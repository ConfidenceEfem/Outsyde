import type { FastifyInstance } from 'fastify';
import { and, count, eq } from 'drizzle-orm';
import { originGuard } from '../auth/guards.js';
import type { Database } from '../db/client.js';
import { events } from '../db/schema.js';
import { makeDedupeKey } from '../domain/dedupe.js';
import { submissionSchema } from '../domain/event-input.js';

const MAX_WAITING_PER_PERSON = 5;

interface Options {
  db: Database;
  origin: string;
  /** Submissions allowed per hour from one address */
  rateLimitMax: number;
  /** Stops the review queue being flooded from many addresses at once */
  maxWaiting: number;
}

const THANKS = { message: 'Thank you. We will review your event before it appears on the site.' };

export async function submissionRoutes(app: FastifyInstance, opts: Options) {
  const { db } = opts;

  app.addHook('onSend', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.post(
    '/submissions',
    {
      preHandler: originGuard(opts.origin),
      config: { rateLimit: { max: opts.rateLimitMax, timeWindow: '1 hour' } },
    },
    async (req, reply) => {
      const input = submissionSchema.parse(req.body);

      // Real people never see this box. A bot that filled it in is told "thanks" and ignored.
      if (input.website) return reply.code(202).send(THANKS);

      const [mine] = await db
        .select({ n: count() })
        .from(events)
        .where(and(eq(events.submitterEmail, input.submitterEmail), eq(events.status, 'pending')));
      if ((mine?.n ?? 0) >= MAX_WAITING_PER_PERSON) {
        return reply.code(429).send({
          error: 'You already have several events waiting for review. Please wait until they have been reviewed.',
        });
      }

      const [queue] = await db.select({ n: count() }).from(events).where(eq(events.status, 'pending'));
      if ((queue?.n ?? 0) >= opts.maxWaiting) {
        return reply.code(503).send({ error: 'We are catching up on reviews. Please try again in a few days.' });
      }

      await db
        .insert(events)
        .values({
          title: input.title,
          category: input.category,
          city: input.city,
          area: input.area,
          venue: input.venue,
          startsAt: input.startsAt,
          ticketUrl: input.ticketUrl,
          description: input.description || null,
          address: input.address || null,
          endsAt: input.endsAt ?? null,
          priceMin: input.priceMin,
          priceMax: input.priceMax ?? null,
          ticketPlatform: input.ticketPlatform || null,
          flyerUrl: input.flyerUrl ?? null,
          submitterEmail: input.submitterEmail,
          // always waiting for a human to approve, never featured, always marked as a submission
          status: 'pending',
          featured: false,
          source: 'submission',
          dedupeKey: makeDedupeKey({ title: input.title, startsAt: input.startsAt, venue: input.venue }),
        })
        // An event that is already listed gets the same friendly answer, so nobody can probe what exists
        .onConflictDoNothing({ target: events.dedupeKey });

      req.log.info({ city: input.city }, 'event submitted');
      return reply.code(202).send(THANKS);
    },
  );
}