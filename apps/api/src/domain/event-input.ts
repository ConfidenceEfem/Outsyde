import { z } from 'zod';
import { CATEGORY_IDS, CITY_IDS } from './constants.js';

/** Only http(s) links are accepted. Anything else (like javascript:) is refused. */
export const webUrl = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((u) => {
    try {
      const protocol = new URL(u).protocol;
      return protocol === 'https:' || protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Must be an http or https link');

const dateTime = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
const money = z.number().int().min(0).max(10_000_000);
const statusSchema = z.enum(['pending', 'approved', 'rejected']);

const title = z.string().trim().min(3).max(200);
const area = z.string().trim().min(1).max(120);
const venue = z.string().trim().min(1).max(200);
const description = z.string().trim().max(5000);
const address = z.string().trim().max(300);
const platform = z.string().trim().max(60);

export interface OrderingInput {
  startsAt: Date;
  endsAt?: Date | null;
  priceMin: number;
  priceMax?: number | null;
}

/** Rules that depend on two fields at once */
export function orderingIssues(e: OrderingInput): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (e.endsAt && e.endsAt <= e.startsAt) {
    issues.push({ path: 'endsAt', message: 'The end must be after the start' });
  }
  if (e.priceMax != null && e.priceMax < e.priceMin) {
    issues.push({ path: 'priceMax', message: 'The highest price cannot be below the lowest' });
  }
  return issues;
}

export const createEventSchema = z
  .object({
    title,
    category: z.enum(CATEGORY_IDS),
    city: z.enum(CITY_IDS),
    area,
    venue,
    startsAt: dateTime,
    ticketUrl: webUrl,
    description: description.optional(),
    address: address.optional(),
    endsAt: dateTime.optional(),
    priceMin: money.default(0),
    priceMax: money.optional(),
    ticketPlatform: platform.optional(),
    flyerUrl: webUrl.optional(),
    featured: z.boolean().default(false),
    status: statusSchema.default('approved'),
  })
  .strict()
  .superRefine((e, ctx) => {
    for (const issue of orderingIssues(e)) {
      ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
    }
  });

/** For editing: send only what changes. A null clears an optional field. */
export const patchEventSchema = z
  .object({
    title: title.optional(),
    category: z.enum(CATEGORY_IDS).optional(),
    city: z.enum(CITY_IDS).optional(),
    area: area.optional(),
    venue: venue.optional(),
    startsAt: dateTime.optional(),
    ticketUrl: webUrl.optional(),
    description: description.nullable().optional(),
    address: address.nullable().optional(),
    endsAt: dateTime.nullable().optional(),
    priceMin: money.optional(),
    priceMax: money.nullable().optional(),
    ticketPlatform: platform.nullable().optional(),
    flyerUrl: webUrl.nullable().optional(),
    featured: z.boolean().optional(),
    status: statusSchema.optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: 'Nothing to change' });

export const adminListQuery = z
  .object({
    status: statusSchema.optional(),
    q: z.string().trim().min(1).max(100).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

  
const MAX_DAYS_AHEAD = 548; // about 18 months

/**
 * What a stranger may send when suggesting an event. Notice what is missing:
 * they cannot choose the status, feature the event, or set the source.
 */
export const submissionSchema = z
  .object({
    title,
    category: z.enum(CATEGORY_IDS),
    city: z.enum(CITY_IDS),
    area,
    venue,
    startsAt: dateTime,
    ticketUrl: webUrl,
    description: description.optional(),
    address: address.optional(),
    endsAt: dateTime.optional(),
    priceMin: money.default(0),
    priceMax: money.optional(),
    ticketPlatform: platform.optional(),
    flyerUrl: webUrl.optional(),
    submitterEmail: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    consent: z.literal(true),
    /** A hidden box that people never see. Bots fill it in. */
    website: z.string().max(200).optional(),
  })
  .strict()
  .superRefine((e, ctx) => {
    for (const issue of orderingIssues(e)) {
      ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
    }
    const now = Date.now();
    if (e.startsAt.getTime() <= now) {
      ctx.addIssue({ code: 'custom', path: ['startsAt'], message: 'The event must be in the future' });
    } else if (e.startsAt.getTime() > now + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000) {
      ctx.addIssue({ code: 'custom', path: ['startsAt'], message: 'That is too far ahead' });
    }
  });