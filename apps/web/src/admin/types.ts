import { z } from 'zod';
import { CATEGORIES, CITIES } from '../types';

export type EventStatus = 'pending' | 'approved' | 'rejected';

const dateTime = z.iso.datetime({ offset: true });

export const adminEventSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  category: z.string(),
  city: z.string(),
  area: z.string(),
  venue: z.string(),
  description: z.string().optional(),
  address: z.string().optional(),
  startsAt: dateTime,
  endsAt: dateTime.optional(),
  priceMin: z.number(),
  priceMax: z.number().optional(),
  ticketUrl: z.string(),
  ticketPlatform: z.string().optional(),
  flyerUrl: z.string().optional(),
  featured: z.boolean(),
  status: z.enum(['pending', 'approved', 'rejected']),
  source: z.string(),
  submitterEmail: z.string().optional(),
});

export type AdminEvent = z.infer<typeof adminEventSchema>;

export const adminListSchema = z.object({
  events: z.array(adminEventSchema),
  total: z.number().int().min(0),
});

export const adminSingleSchema = z.object({ event: adminEventSchema });

export const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.enum(['user', 'admin']),
});

export type AuthUser = z.infer<typeof userSchema>;

export const cityLabel = (id: string) => CITIES.find((c) => c.id === id)?.label ?? id;
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;