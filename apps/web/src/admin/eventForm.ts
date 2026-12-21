import { isoToLagosInput, isValidLagosInput, lagosInputToIso } from '../lib/dates';
import type { AdminEvent, EventStatus } from './types';

export interface EventFormValues {
  title: string;
  category: string;
  city: string;
  area: string;
  venue: string;
  address: string;
  description: string;
  startsAt: string; // datetime-local, read as Nigerian time
  endsAt: string;
  priceMin: string;
  priceMax: string;
  ticketUrl: string;
  ticketPlatform: string;
  flyerUrl: string;
  featured: boolean;
  status: EventStatus;
}

export const EMPTY_FORM: EventFormValues = {
  title: '',
  category: '',
  city: '',
  area: '',
  venue: '',
  address: '',
  description: '',
  startsAt: '',
  endsAt: '',
  priceMin: '0',
  priceMax: '',
  ticketUrl: '',
  ticketPlatform: '',
  flyerUrl: '',
  featured: false,
  status: 'approved',
};

const MAX_PRICE = 10_000_000;

export function isWebUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function wholeNumber(value: string): number | null {
  return /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;
}

/** Mirrors the server's rules so mistakes are caught before sending. The server checks again. */
export function validateForm(v: EventFormValues): Record<string, string> {
  const e: Record<string, string> = {};
  const title = v.title.trim();
  if (title.length < 3) e.title = 'Enter at least 3 characters';
  else if (title.length > 200) e.title = 'Keep it under 200 characters';

  if (!v.category) e.category = 'Please choose a type';
  if (!v.city) e.city = 'Please choose a city';
  if (!v.area.trim()) e.area = 'Enter the area, like Lekki';
  else if (v.area.trim().length > 120) e.area = 'Keep it under 120 characters';
  if (!v.venue.trim()) e.venue = 'Enter the venue';
  else if (v.venue.trim().length > 200) e.venue = 'Keep it under 200 characters';
  if (v.address.trim().length > 300) e.address = 'Keep it under 300 characters';
  if (v.description.trim().length > 5000) e.description = 'Keep it under 5000 characters';
  if (v.ticketPlatform.trim().length > 60) e.ticketPlatform = 'Keep it under 60 characters';

  if (!v.startsAt) e.startsAt = 'Choose the start date and time';
  else if (!isValidLagosInput(v.startsAt)) e.startsAt = 'That is not a valid date and time';

  if (v.endsAt) {
    if (!isValidLagosInput(v.endsAt)) e.endsAt = 'That is not a valid date and time';
    else if (!e.startsAt && v.endsAt <= v.startsAt) e.endsAt = 'The end must be after the start';
  }

  const min = wholeNumber(v.priceMin === '' ? '0' : v.priceMin);
  if (min === null) e.priceMin = 'Enter a whole number, like 5000 (0 for free)';
  else if (min > MAX_PRICE) e.priceMin = 'That price is too high';

  if (v.priceMax.trim() !== '') {
    const max = wholeNumber(v.priceMax);
    if (max === null) e.priceMax = 'Enter a whole number';
    else if (max > MAX_PRICE) e.priceMax = 'That price is too high';
    else if (min !== null && max < min) e.priceMax = 'The highest price cannot be below the lowest';
  }

  const ticket = v.ticketUrl.trim();
  if (!ticket) e.ticketUrl = 'Enter the link where people buy tickets';
  else if (ticket.length > 2000 || !isWebUrl(ticket)) e.ticketUrl = 'Enter a full link starting with https://';

  const flyer = v.flyerUrl.trim();
  if (flyer && (flyer.length > 2000 || !isWebUrl(flyer))) e.flyerUrl = 'Enter a full link starting with https://';

  return e;
}

const optional = (s: string) => (s.trim() === '' ? undefined : s.trim());

/** What to send when adding a new event: optional fields are left out when empty */
export function toCreatePayload(v: EventFormValues) {
  return {
    title: v.title.trim(),
    category: v.category,
    city: v.city,
    area: v.area.trim(),
    venue: v.venue.trim(),
    startsAt: lagosInputToIso(v.startsAt),
    ticketUrl: v.ticketUrl.trim(),
    address: optional(v.address),
    description: optional(v.description),
    endsAt: v.endsAt ? lagosInputToIso(v.endsAt) : undefined,
    priceMin: Number(v.priceMin === '' ? '0' : v.priceMin.trim()),
    priceMax: optional(v.priceMax) === undefined ? undefined : Number(v.priceMax.trim()),
    ticketPlatform: optional(v.ticketPlatform),
    flyerUrl: optional(v.flyerUrl),
    featured: v.featured,
    status: v.status,
  };
}

const orNull = (s: string) => (s.trim() === '' ? null : s.trim());

/** What to send when editing: an emptied optional field becomes null, which clears it */
export function toPatchPayload(v: EventFormValues) {
  return {
    title: v.title.trim(),
    category: v.category,
    city: v.city,
    area: v.area.trim(),
    venue: v.venue.trim(),
    startsAt: lagosInputToIso(v.startsAt),
    ticketUrl: v.ticketUrl.trim(),
    address: orNull(v.address),
    description: orNull(v.description),
    endsAt: v.endsAt ? lagosInputToIso(v.endsAt) : null,
    priceMin: Number(v.priceMin === '' ? '0' : v.priceMin.trim()),
    priceMax: v.priceMax.trim() === '' ? null : Number(v.priceMax.trim()),
    ticketPlatform: orNull(v.ticketPlatform),
    flyerUrl: orNull(v.flyerUrl),
    featured: v.featured,
    status: v.status,
  };
}

export function eventToForm(e: AdminEvent): EventFormValues {
  return {
    title: e.title,
    category: e.category,
    city: e.city,
    area: e.area,
    venue: e.venue,
    address: e.address ?? '',
    description: e.description ?? '',
    startsAt: isoToLagosInput(e.startsAt),
    endsAt: e.endsAt ? isoToLagosInput(e.endsAt) : '',
    priceMin: String(e.priceMin),
    priceMax: e.priceMax === undefined ? '' : String(e.priceMax),
    ticketUrl: e.ticketUrl,
    ticketPlatform: e.ticketPlatform ?? '',
    flyerUrl: e.flyerUrl ?? '',
    featured: e.featured,
    status: e.status,
  };
}