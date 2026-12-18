import type { Category, CityId, OutsydeEvent } from '../types';
import { addDays, lagosDayKey, weekendRange } from './dates';

export type When =
  | { kind: 'any' }
  | { kind: 'tonight' }
  | { kind: 'weekend' }
  | { kind: 'month'; month: string }; // "2027-01"

export type Budget = 'any' | 'free' | 'u10k' | 'u30k' | 'u100k';

export interface Filters {
  city: CityId | 'all';
  when: When;
  category: Category | 'all';
  budget: Budget;
  query: string;
}

export const DEFAULT_FILTERS: Filters = {
  city: 'all',
  when: { kind: 'any' },
  category: 'all',
  budget: 'any',
  query: '',
};

export const BUDGET_LIMITS: Record<Exclude<Budget, 'any'>, number> = {
  free: 0,
  u10k: 10_000,
  u30k: 30_000,
  u100k: 100_000,
};

const HOUR = 60 * 60 * 1000;
const DEFAULT_LENGTH = 6 * HOUR;
/** A party that finishes before 6 AM still belongs to the day it started */
const NIGHT_GRACE = 6 * HOUR;

function endOf(e: OutsydeEvent): Date {
  return e.endsAt ? new Date(e.endsAt) : new Date(new Date(e.startsAt).getTime() + DEFAULT_LENGTH);
}

/** Events that have not finished yet */
export function isUpcoming(e: OutsydeEvent, now: Date): boolean {
  return endOf(e) >= now;
}

function firstDay(e: OutsydeEvent): string {
  return lagosDayKey(new Date(e.startsAt));
}

function lastDay(e: OutsydeEvent): string {
  if (!e.endsAt) return firstDay(e);
  const last = lagosDayKey(new Date(new Date(e.endsAt).getTime() - NIGHT_GRACE));
  return last < firstDay(e) ? firstDay(e) : last;
}

function overlaps(e: OutsydeEvent, fromKey: string, toKey: string): boolean {
  return firstDay(e) <= toKey && lastDay(e) >= fromKey;
}

function isHappeningNow(e: OutsydeEvent, now: Date): boolean {
  return new Date(e.startsAt) <= now && endOf(e) >= now;
}

export function isTonight(e: OutsydeEvent, now: Date): boolean {
  const today = lagosDayKey(now);
  return overlaps(e, today, today) || isHappeningNow(e, now);
}

function matchesWhen(e: OutsydeEvent, when: When, now: Date): boolean {
  const today = lagosDayKey(now);
  switch (when.kind) {
    case 'any':
      return true;
    case 'tonight':
      return isTonight(e, now);
    case 'weekend': {
      const { start, end } = weekendRange(today);
      return overlaps(e, start, end);
    }
    case 'month':
      return overlaps(e, `${when.month}-01`, `${when.month}-31`);
  }
}

export function filterEvents(
  events: OutsydeEvent[],
  filters: Filters,
  now: Date = new Date(),
): OutsydeEvent[] {
  const q = filters.query.trim().toLowerCase();

  return events
    .filter((e) => isUpcoming(e, now))
    .filter((e) => filters.city === 'all' || e.city === filters.city)
    .filter((e) => filters.category === 'all' || e.category === filters.category)
    .filter(
      (e) => filters.budget === 'any' || e.priceMin <= BUDGET_LIMITS[filters.budget],
    )
    .filter((e) => matchesWhen(e, filters.when, now))
    .filter(
      (e) =>
        q === '' ||
        [e.title, e.venue, e.area].some((field) => field.toLowerCase().includes(q)),
    )
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** "2027-01" becomes "January 2027" */
export function monthTitle(key: string): string {
  const [y, m] = key.split('-').map(Number) as [number, number];
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** The next `count` calendar months, starting with the current one */
export function upcomingMonths(now: Date, count: number): { key: string; label: string }[] {
  const [y, m] = lagosDayKey(now).split('-').map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const idx = m - 1 + i;
    const year = y + Math.floor(idx / 12);
    const month = (idx % 12) + 1;
    const key = `${year}-${String(month).padStart(2, '0')}`;
    return { key, label: monthTitle(key) };
  });
}

/** The "When" dropdown stores its choice as a plain string */
export function whenToValue(w: When): string {
  return w.kind === 'month' ? `month:${w.month}` : w.kind;
}

export function valueToWhen(v: string): When {
  if (v === 'tonight') return { kind: 'tonight' };
  if (v === 'weekend') return { kind: 'weekend' };
  if (v.startsWith('month:')) return { kind: 'month', month: v.slice(6) };
  return { kind: 'any' };
}

export interface MonthGroup {
  key: string;
  title: string;
  events: OutsydeEvent[];
}

/** Groups already-sorted events under their month. Events already running sit under the current month. */
export function groupByMonth(events: OutsydeEvent[], now: Date): MonthGroup[] {
  const today = lagosDayKey(now);
  const groups = new Map<string, OutsydeEvent[]>();
  for (const e of events) {
    const start = lagosDayKey(new Date(e.startsAt));
    const key = (start < today ? today : start).slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.entries()].map(([key, list]) => ({ key, title: monthTitle(key), events: list }));
}

/** Upcoming events marked as featured, soonest first, for the billboard slider */
export function featuredEvents(
  events: OutsydeEvent[],
  city: CityId | 'all',
  now: Date,
  limit = 5,
): OutsydeEvent[] {
  return events
    .filter((e) => e.featured && isUpcoming(e, now))
    .filter((e) => city === 'all' || e.city === city)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .slice(0, limit);
}

export { addDays };