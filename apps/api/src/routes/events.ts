import type { FastifyInstance } from 'fastify';
import { and, asc, eq, gte, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../db/client.js';
import { events } from '../db/schema.js';
import { CATEGORY_IDS, CITY_IDS, DEFAULT_EVENT_LENGTH_MS } from '../domain/constants.js';

/** Only these columns ever leave the server. Status, source and internal keys stay private. */
const publicColumns = {
  id: events.id,
  title: events.title,
  description: events.description,
  category: events.category,
  city: events.city,
  area: events.area,
  venue: events.venue,
  address: events.address,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  priceMin: events.priceMin,
  priceMax: events.priceMax,
  ticketUrl: events.ticketUrl,
  ticketPlatform: events.ticketPlatform,
  flyerUrl: events.flyerUrl,
  featured: events.featured,
};

type PublicRow = {
  [K in keyof typeof publicColumns]: (typeof publicColumns)[K]['_']['data'] | null;
};

export function toPublicEvent(row: PublicRow) {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (value === null || value === undefined) continue; // leave out empty fields
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}

const listQuery = z
  .object({
    city: z.enum(CITY_IDS).optional(),
    category: z.enum(CATEGORY_IDS).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(500),
  })
  .strict();

const idParams = z.object({ id: z.string().uuid() }).strict();

export async function eventRoutes(app: FastifyInstance, opts: { db: Database }) {
  const { db } = opts;

  app.get('/events', async (req, reply) => {
    const q = listQuery.parse(req.query);
    const now = new Date();
    const lateStart = new Date(now.getTime() - DEFAULT_EVENT_LENGTH_MS);

    const rows = await db
      .select(publicColumns)
      .from(events)
      .where(
        and(
          eq(events.status, 'approved'),
          // not finished yet: has an end time in the future, or no end time and started recently
          or(gte(events.endsAt, now), and(isNull(events.endsAt), gte(events.startsAt, lateStart))),
          q.city ? eq(events.city, q.city) : undefined,
          q.category ? eq(events.category, q.category) : undefined,
        ),
      )
      .orderBy(asc(events.startsAt), asc(events.id))
      .limit(q.limit);

    reply.header('Cache-Control', 'public, max-age=60');
    return { events: rows.map(toPublicEvent) };
  });

  app.get('/events/:id', async (req, reply) => {
    const { id } = idParams.parse(req.params);

    const [row] = await db
      .select(publicColumns)
      .from(events)
      .where(and(eq(events.id, id), eq(events.status, 'approved')))
      .limit(1);

    if (!row) return reply.code(404).send({ error: 'Event not found' });

    reply.header('Cache-Control', 'public, max-age=60');
    return { event: toPublicEvent(row) };
  });
}