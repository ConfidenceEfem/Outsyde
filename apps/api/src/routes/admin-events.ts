import type { FastifyInstance } from 'fastify';
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';
import { z } from 'zod';
import { authenticate, originGuard, requireRole } from '../auth/guards.js';
import type { Database } from '../db/client.js';
import { events, type EventRow, type NewEvent } from '../db/schema.js';
import { makeDedupeKey } from '../domain/dedupe.js';
import { adminListQuery, createEventSchema, orderingIssues, patchEventSchema } from '../domain/event-input.js';

const idParams = z.object({ id: z.string().uuid() }).strict();

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
}

/** The admin view: everything except the internal duplicate key */
function toAdminEvent(row: EventRow) {
  const { dedupeKey: _hidden, ...rest } = row;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rest)) {
    if (value === null || value === undefined) continue;
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}

const blankToNull = (v: string | null | undefined) => (v === undefined ? undefined : v === null || v === '' ? null : v);

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

export async function adminEventRoutes(app: FastifyInstance, opts: { db: Database; origin: string }) {
  const { db } = opts;

  // Every route here: from our own site, signed in, and an admin. In that order.
  app.addHook('preHandler', originGuard(opts.origin));
  app.addHook('preHandler', authenticate(db));
  app.addHook('preHandler', requireRole('admin'));
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
  });

  app.get('/events', async (req) => {
    const q = adminListQuery.parse(req.query);
    const where = and(
      q.status ? eq(events.status, q.status) : undefined,
      q.q
        ? or(ilike(events.title, `%${escapeLike(q.q)}%`), ilike(events.venue, `%${escapeLike(q.q)}%`))
        : undefined,
    );

    const [rows, [total]] = await Promise.all([
      db.select().from(events).where(where).orderBy(desc(events.createdAt), asc(events.id)).limit(q.limit).offset(q.offset),
      db.select({ n: count() }).from(events).where(where),
    ]);
    return { events: rows.map(toAdminEvent), total: total?.n ?? 0 };
  });

  app.get('/events/:id', async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const [row] = await db.select().from(events).where(eq(events.id, id)).limit(1);
    if (!row) return reply.code(404).send({ error: 'Event not found' });
    return { event: toAdminEvent(row) };
  });

  app.post('/events', async (req, reply) => {
    const input = createEventSchema.parse(req.body);
    const values: NewEvent = {
      title: input.title,
      category: input.category,
      city: input.city,
      area: input.area,
      venue: input.venue,
      startsAt: input.startsAt,
      ticketUrl: input.ticketUrl,
      description: blankToNull(input.description) ?? null,
      address: blankToNull(input.address) ?? null,
      endsAt: input.endsAt ?? null,
      priceMin: input.priceMin,
      priceMax: input.priceMax ?? null,
      ticketPlatform: blankToNull(input.ticketPlatform) ?? null,
      flyerUrl: input.flyerUrl ?? null,
      featured: input.featured,
      status: input.status,
      source: 'manual',
      dedupeKey: makeDedupeKey({ title: input.title, startsAt: input.startsAt, venue: input.venue }),
    };

    try {
      const [row] = await db.insert(events).values(values).returning();
      req.log.info({ admin: req.user!.id, eventId: row!.id }, 'event created');
      return reply.code(201).send({ event: toAdminEvent(row!) });
    } catch (err) {
      if (isUniqueViolation(err)) return reply.code(409).send({ error: 'This event already exists' });
      throw err;
    }
  });

  app.patch('/events/:id', async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const patch = patchEventSchema.parse(req.body);

    const [existing] = await db.select().from(events).where(eq(events.id, id)).limit(1);
    if (!existing) return reply.code(404).send({ error: 'Event not found' });

    // check the rules against the event as it will be after the change
    const merged = {
      startsAt: patch.startsAt ?? existing.startsAt,
      endsAt: patch.endsAt === undefined ? existing.endsAt : patch.endsAt,
      priceMin: patch.priceMin ?? existing.priceMin,
      priceMax: patch.priceMax === undefined ? existing.priceMax : patch.priceMax,
    };
    const issues = orderingIssues(merged);
    if (issues.length > 0) return reply.code(400).send({ error: 'Invalid request', issues });

    const changes: Partial<NewEvent> = {
      ...patch,
      description: blankToNull(patch.description),
      address: blankToNull(patch.address),
      ticketPlatform: blankToNull(patch.ticketPlatform),
    };
    if (patch.title !== undefined || patch.startsAt !== undefined || patch.venue !== undefined) {
      changes.dedupeKey = makeDedupeKey({
        title: patch.title ?? existing.title,
        startsAt: merged.startsAt,
        venue: patch.venue ?? existing.venue,
      });
    }

    try {
      const [row] = await db.update(events).set(changes).where(eq(events.id, id)).returning();
      req.log.info({ admin: req.user!.id, eventId: id, fields: Object.keys(patch) }, 'event updated');
      return { event: toAdminEvent(row!) };
    } catch (err) {
      if (isUniqueViolation(err)) return reply.code(409).send({ error: 'This event already exists' });
      throw err;
    }
  });

  app.delete('/events/:id', async (req, reply) => {
    const { id } = idParams.parse(req.params);
    const removed = await db.delete(events).where(eq(events.id, id)).returning({ id: events.id });
    if (removed.length === 0) return reply.code(404).send({ error: 'Event not found' });
    req.log.info({ admin: req.user!.id, eventId: id }, 'event deleted');
    return reply.code(204).send();
  });
};