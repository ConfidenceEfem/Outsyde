import { z } from 'zod';
import type { OutsydeEvent } from '../types';

const API_BASE: string = import.meta.env.VITE_API_URL ?? '';

/** Only http(s) links are allowed. Anything else (like javascript:) is refused. */
const webUrl = z
  .string()
  .url()
  .refine((u) => {
    try {
      const protocol = new URL(u).protocol;
      return protocol === 'https:' || protocol === 'http:';
    } catch {
      return false;
    }
  }, 'must be an http(s) link');

const dateTime = z.iso.datetime({ offset: true });

// Keep these lists in step with the API (a shared package will replace this later)
const eventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  category: z.enum(['concert', 'party', 'owambe', 'festival', 'food', 'comedy', 'gospel']),
  city: z.enum(['lagos', 'abuja', 'port-harcourt', 'ibadan', 'calabar']),
  area: z.string().min(1).max(120),
  venue: z.string().min(1).max(200),
  startsAt: dateTime,
  endsAt: dateTime.optional(),
  priceMin: z.number().int().min(0),
  priceMax: z.number().int().min(0).optional(),
  ticketUrl: webUrl,
  flyerUrl: webUrl.optional(),
  featured: z.boolean().optional(),
});

const envelope = z.object({ events: z.array(z.unknown()) });

export class ApiError extends Error {}

/**
 * Loads upcoming events. The response is checked before the app trusts it:
 * a broken or unsafe event is skipped instead of breaking the whole page.
 */
export async function fetchEvents(signal?: AbortSignal): Promise<OutsydeEvent[]> {
  const res = await fetch(`${API_BASE}/api/v1/events`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new ApiError(`The server answered with an error (${res.status}).`);

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiError('The server sent something we could not read.');
  }

  const parsed = envelope.safeParse(body);
  if (!parsed.success) throw new ApiError('The server sent something we could not read.');

  const good: OutsydeEvent[] = [];
  for (const item of parsed.data.events) {
    const result = eventSchema.safeParse(item);
    if (result.success) good.push(result.data);
    else console.warn('Skipped an event that failed validation', result.error.issues[0]?.path);
  }
  return good;
}