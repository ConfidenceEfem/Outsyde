import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const categoryEnum = pgEnum('category', [
  'concert',
  'party',
  'owambe',
  'festival',
  'food',
  'comedy',
  'gospel',
]);
export const eventStatusEnum = pgEnum('event_status', ['pending', 'approved', 'rejected']);
export const eventSourceEnum = pgEnum('event_source', ['manual', 'submission', 'csv', 'api']);

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    description: text('description'),
    category: categoryEnum('category').notNull(),
    city: text('city').notNull(),
    area: text('area').notNull(),
    venue: text('venue').notNull(),
    address: text('address'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    priceMin: integer('price_min').notNull().default(0),
    priceMax: integer('price_max'),
    ticketUrl: text('ticket_url').notNull(),
    ticketPlatform: text('ticket_platform'),
    flyerUrl: text('flyer_url'),
    featured: boolean('featured').notNull().default(false),
    status: eventStatusEnum('status').notNull().default('pending'),
    source: eventSourceEnum('source').notNull().default('manual'),
    /** Stops the same event being added twice: title + day + venue, normalized */
    dedupeKey: text('dedupe_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('events_dedupe_key_idx').on(t.dedupeKey),
    index('events_status_starts_idx').on(t.status, t.startsAt),
    index('events_city_idx').on(t.city),
    index('events_category_idx').on(t.category),
  ],
);

export type EventRow = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;