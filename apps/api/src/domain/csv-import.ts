import type { z } from 'zod';
import { createEventSchema } from './event-input.js';

export const MAX_IMPORT_ROWS = 500;

export type ParsedEvent = z.output<typeof createEventSchema>;

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Different people name their columns differently. All of these are understood. */
const COLUMNS = new Map<string, string>([
  ...['title', 'name', 'event', 'eventname', 'eventtitle'].map((k) => [k, 'title'] as const),
  ...['category', 'type', 'eventtype'].map((k) => [k, 'category'] as const),
  ...['city', 'town'].map((k) => [k, 'city'] as const),
  ...['area', 'neighbourhood', 'neighborhood', 'district'].map((k) => [k, 'area'] as const),
  ...['venue', 'place'].map((k) => [k, 'venue'] as const),
  ...['address', 'streetaddress'].map((k) => [k, 'address'] as const),
  ...['date', 'startdate', 'day'].map((k) => [k, 'date'] as const),
  ...['time', 'starttime'].map((k) => [k, 'time'] as const),
  ...['enddate'].map((k) => [k, 'endDate'] as const),
  ...['endtime'].map((k) => [k, 'endTime'] as const),
  ...['price', 'prices', 'ticketprice', 'cost'].map((k) => [k, 'price'] as const),
  ...['pricemin', 'minprice', 'lowestprice', 'minimumprice'].map((k) => [k, 'priceMin'] as const),
  ...['pricemax', 'maxprice', 'highestprice', 'maximumprice'].map((k) => [k, 'priceMax'] as const),
  ...['ticketlink', 'ticketurl', 'tickets', 'ticketslink', 'link', 'url', 'buylink'].map((k) => [k, 'ticketUrl'] as const),
  ...['imagelink', 'image', 'imageurl', 'flyer', 'flyerurl', 'flyerlink', 'poster'].map((k) => [k, 'flyerUrl'] as const),
  ...['platform', 'ticketplatform', 'ticketsite'].map((k) => [k, 'ticketPlatform'] as const),
  ...['description', 'details', 'about'].map((k) => [k, 'description'] as const),
  ...['featured', 'feature'].map((k) => [k, 'featured'] as const),
]);

const CATEGORIES = new Map<string, string>([
  ['concert', 'concert'], ['concerts', 'concert'], ['music', 'concert'],
  ['party', 'party'], ['parties', 'party'], ['clubnight', 'party'],
  ['owambe', 'owambe'],
  ['festival', 'festival'], ['festivals', 'festival'],
  ['food', 'food'], ['foodanddrink', 'food'], ['fooddrink', 'food'], ['foodandbeverage', 'food'],
  ['comedy', 'comedy'],
  ['gospel', 'gospel'], ['faith', 'gospel'],
]);

const CITIES = new Map<string, string>([
  ['lagos', 'lagos'], ['abuja', 'abuja'], ['portharcourt', 'port-harcourt'], ['ph', 'port-harcourt'],
  ['ibadan', 'ibadan'], ['calabar', 'calabar'],
]);

/** Turns a spreadsheet row's headers into our standard column names. Unknown columns are ignored. */
export function canonicalizeRow(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [header, value] of Object.entries(raw)) {
    const name = COLUMNS.get(squash(header));
    if (!name) continue;
    const text = String(value).trim();
    if (text !== '' && out[name] === undefined) out[name] = text;
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

function parseDate(text: string): { y: number; m: number; d: number } | null {
  let y: number, m: number, d: number;
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dayFirst = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // Nigerian order: day, month, year
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dayFirst) [d, m, y] = [Number(dayFirst[1]), Number(dayFirst[2]), Number(dayFirst[3])];
  else return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  const real = check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
  return real ? { y, m, d } : null;
}

function parseTime(text: string): { h: number; min: number } | null {
  const match = text.trim().toLowerCase().match(/^(\d{1,2})(?:([:.])(\d{2}))?\s*(am|pm)?$/);
  if (!match) return null;
  let h = Number(match[1]);
  const min = match[3] ? Number(match[3]) : 0;
  const meridiem = match[4];
  // a bare "8" could mean morning or evening, so it must be written clearly
  if (!match[2] && !meridiem) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    if (meridiem === 'pm' && h !== 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
  } else if (h > 23) return null;
  if (min > 59) return null;
  return { h, min };
}

const nigeria = (date: { y: number; m: number; d: number }, time: { h: number; min: number }) =>
  new Date(`${date.y}-${pad(date.m)}-${pad(date.d)}T${pad(time.h)}:${pad(time.min)}:00+01:00`);

/** "₦5,000", "5000", "free", "5,000 - 15,000", "N 5,000 to 15,000" */
function parseMoney(text: string): number[] | null {
  if (/\d\.\d/.test(text)) return null; // kobo are not supported
  if (/free/i.test(text) && !/\d/.test(text)) return [0];
  const numbers = text.match(/\d[\d,]*/g)?.map((n) => Number(n.replace(/,/g, '')));
  return numbers && numbers.length > 0 ? numbers : null;
}

function withScheme(url: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  return /^[\w-]+(\.[\w-]+)+/.test(url) ? `https://${url}` : url;
}

const FIELD_NAMES: Record<string, string> = {
  title: 'Title', category: 'Type', city: 'City', area: 'Area', venue: 'Venue', address: 'Address',
  startsAt: 'Start', endsAt: 'End', priceMin: 'Price', priceMax: 'Price', ticketUrl: 'Ticket link',
  flyerUrl: 'Image link', ticketPlatform: 'Platform', description: 'Description',
};

export type RowOutcome = { ok: true; event: ParsedEvent } | { ok: false; errors: string[] };

/** Checks one spreadsheet row and turns it into an event, or explains in plain words what is wrong */
export function normalizeRow(raw: Record<string, string>): RowOutcome {
  const c = canonicalizeRow(raw);
  const errors: string[] = [];

  for (const [key, label] of [
    ['title', 'title'], ['category', 'type'], ['city', 'city'], ['area', 'area'], ['venue', 'venue'],
    ['date', 'date'], ['time', 'time'], ['ticketUrl', 'ticket link'],
  ] as const) {
    if (!c[key]) errors.push(`Missing ${label}`);
  }

  const category = c.category ? CATEGORIES.get(squash(c.category)) : undefined;
  if (c.category && !category) errors.push(`"${c.category}" is not a type we know (use concert, party, owambe, festival, food, comedy or gospel)`);
  const city = c.city ? CITIES.get(squash(c.city)) : undefined;
  if (c.city && !city) errors.push(`"${c.city}" is not a city we cover yet`);

  // start and end
  let startsAt: Date | undefined;
  let endsAt: Date | undefined;
  const date = c.date ? parseDate(c.date) : null;
  const time = c.time ? parseTime(c.time) : null;
  if (c.date && !date) errors.push(`"${c.date}" is not a date (write it like 20/12/2026 or 2026-12-20)`);
  if (c.time && !time) errors.push(`"${c.time}" is not a time (write it like 20:00 or 8pm)`);
  if (date && time) {
    startsAt = nigeria(date, time);
    if (c.endDate || c.endTime) {
      const endTime = c.endTime ? parseTime(c.endTime) : null;
      const endDate = c.endDate ? parseDate(c.endDate) : date;
      if (c.endTime && !endTime) errors.push(`"${c.endTime}" is not an end time`);
      else if (c.endDate && !endDate) errors.push(`"${c.endDate}" is not an end date`);
      else if (!endTime) errors.push('Add an end time as well as the end date');
      else if (endDate) {
        endsAt = nigeria(endDate, endTime);
        // a party that ends "at 2am" with no end date finishes the next morning
        if (!c.endDate && endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 24 * 60 * 60 * 1000);
      }
    }
  }

  // price
  let priceMin: number | undefined;
  let priceMax: number | undefined;
  if (c.priceMin || c.priceMax) {
    const low = c.priceMin ? parseMoney(c.priceMin) : [0];
    const high = c.priceMax ? parseMoney(c.priceMax) : null;
    if (!low || (c.priceMax && !high)) errors.push('Prices should be whole naira like 5000, or free');
    else {
      priceMin = low[0];
      priceMax = high?.[0];
    }
  } else if (c.price) {
    const nums = parseMoney(c.price);
    if (!nums) errors.push('Price should be a number like 5000, a range like 5000-15000, or free');
    else {
      priceMin = Math.min(...nums.slice(0, 2));
      const top = nums.length > 1 ? Math.max(...nums.slice(0, 2)) : undefined;
      priceMax = top !== undefined && top !== priceMin ? top : undefined;
    }
  } else {
    errors.push('Missing price (write free for free events)');
  }

  if (errors.length > 0) return { ok: false, errors };

  const parsed = createEventSchema.safeParse({
    title: c.title,
    category,
    city,
    area: c.area,
    venue: c.venue,
    startsAt: startsAt!.toISOString(),
    endsAt: endsAt?.toISOString(),
    ticketUrl: c.ticketUrl ? withScheme(c.ticketUrl) : undefined,
    flyerUrl: c.flyerUrl ? withScheme(c.flyerUrl) : undefined,
    ticketPlatform: c.ticketPlatform,
    description: c.description,
    address: c.address,
    priceMin,
    priceMax,
    featured: c.featured ? /^(y|yes|true|1|x)$/i.test(c.featured) : false,
  });

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => {
        const field = String(i.path[0] ?? '');
        return `${FIELD_NAMES[field] ?? 'Row'}: ${i.message}`;
      }),
    };
  }
  return { ok: true, event: parsed.data };
}