import { DEFAULT_FILTERS, filterEvents, upcomingMonths, type Filters } from './filters';
import type { OutsydeEvent } from '../types';

const base: OutsydeEvent = {
  id: 'x',
  title: 'Test Event',
  category: 'party',
  city: 'lagos',
  area: 'Lekki',
  venue: 'Test Venue',
  startsAt: '2026-12-20T20:00:00+01:00',
  priceMin: 10000,
  ticketUrl: 'https://example.com/x',
};
const ev = (o: Partial<OutsydeEvent>): OutsydeEvent => ({ ...base, ...o });
const f = (o: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...o });
const ids = (list: OutsydeEvent[]) => list.map((e) => e.id);

const NOW = new Date('2026-12-16T10:00:00Z'); // Wednesday

describe('filterEvents', () => {
  it('hides events that have finished', () => {
    const list = [ev({ id: 'past', startsAt: '2026-12-12T20:00:00+01:00' }), ev({ id: 'future' })];
    expect(ids(filterEvents(list, DEFAULT_FILTERS, NOW))).toEqual(['future']);
  });

  it('keeps a multi-day event that is still running', () => {
    const carnival = ev({
      id: 'carnival',
      startsAt: '2026-12-14T10:00:00+01:00',
      endsAt: '2026-12-18T23:00:00+01:00',
    });
    expect(ids(filterEvents([carnival], DEFAULT_FILTERS, NOW))).toEqual(['carnival']);
  });

  it('filters by city', () => {
    const list = [ev({ id: 'l' }), ev({ id: 'a', city: 'abuja' })];
    expect(ids(filterEvents(list, f({ city: 'abuja' }), NOW))).toEqual(['a']);
  });

  it('filters by category', () => {
    const list = [ev({ id: 'p' }), ev({ id: 'c', category: 'comedy' })];
    expect(ids(filterEvents(list, f({ category: 'comedy' }), NOW))).toEqual(['c']);
  });

  it('filters by budget', () => {
    const list = [
      ev({ id: 'free', priceMin: 0 }),
      ev({ id: 'cheap', priceMin: 5000 }),
      ev({ id: 'mid', priceMin: 25000 }),
      ev({ id: 'pricey', priceMin: 90000 }),
    ];
    expect(ids(filterEvents(list, f({ budget: 'free' }), NOW))).toEqual(['free']);
    expect(ids(filterEvents(list, f({ budget: 'u10k' }), NOW))).toEqual(['free', 'cheap']);
    expect(ids(filterEvents(list, f({ budget: 'u30k' }), NOW))).toEqual(['free', 'cheap', 'mid']);
    expect(ids(filterEvents(list, f({ budget: 'u100k' }), NOW)).length).toBe(4);
  });

  it('judges "tonight" by Nigerian time, not UTC', () => {
    const now = new Date('2026-12-14T22:30:00Z'); // 23:30 in Lagos on the 14th
    const list = [
      ev({ id: 'tonight', startsAt: '2026-12-14T23:45:00+01:00' }),
      // 23:30 UTC on the 14th, but already the 15th in Lagos
      ev({ id: 'tomorrow', startsAt: '2026-12-15T00:30:00+01:00' }),
    ];
    expect(ids(filterEvents(list, f({ when: { kind: 'tonight' } }), now))).toEqual(['tonight']);
  });

  it('finds this weekend (Friday to Sunday)', () => {
    const list = [
      ev({ id: 'thu', startsAt: '2026-12-17T20:00:00+01:00' }),
      ev({ id: 'fri', startsAt: '2026-12-18T21:00:00+01:00' }),
      ev({ id: 'sat', startsAt: '2026-12-19T19:00:00+01:00' }),
      ev({ id: 'sun', startsAt: '2026-12-20T16:00:00+01:00' }),
      ev({ id: 'mon', startsAt: '2026-12-21T20:00:00+01:00' }),
    ];
    expect(ids(filterEvents(list, f({ when: { kind: 'weekend' } }), NOW))).toEqual(['fri', 'sat', 'sun']);
  });

  it('filters by month, including events that run into the next month', () => {
    const long = ev({
      id: 'long',
      startsAt: '2027-01-30T10:00:00+01:00',
      endsAt: '2027-02-01T23:00:00+01:00',
    });
    const feb = ev({ id: 'feb', startsAt: '2027-02-13T19:00:00+01:00' });
    const jan = f({ when: { kind: 'month', month: '2027-01' } });
    const febFilter = f({ when: { kind: 'month', month: '2027-02' } });
    expect(ids(filterEvents([long, feb], jan, NOW))).toEqual(['long']);
    expect(ids(filterEvents([long, feb], febFilter, NOW))).toEqual(['long', 'feb']);
  });

  it('keeps a party that ends after midnight on the day it started', () => {
    const nye = ev({
      id: 'nye',
      startsAt: '2026-12-31T21:00:00+01:00',
      endsAt: '2027-01-01T02:00:00+01:00',
    });
    expect(ids(filterEvents([nye], f({ when: { kind: 'month', month: '2026-12' } }), NOW))).toEqual(['nye']);
    expect(ids(filterEvents([nye], f({ when: { kind: 'month', month: '2027-01' } }), NOW))).toEqual([]);
  });

  it('still counts a party as tonight after midnight, while it is running', () => {
    const now = new Date('2026-12-14T23:30:00Z'); // 00:30 on the 15th in Lagos
    const running = ev({
      id: 'running',
      startsAt: '2026-12-14T21:00:00+01:00',
      endsAt: '2026-12-15T02:00:00+01:00',
    });
    expect(ids(filterEvents([running], f({ when: { kind: 'tonight' } }), now))).toEqual(['running']);
  });

  it('searches title, venue and area without caring about case', () => {
    const list = [
      ev({ id: 't', title: 'Zobo and Vinyl' }),
      ev({ id: 'v', venue: 'Record Room' }),
      ev({ id: 'a', area: 'Surulere' }),
    ];
    expect(ids(filterEvents(list, f({ query: 'ZOBO' }), NOW))).toEqual(['t']);
    expect(ids(filterEvents(list, f({ query: 'record' }), NOW))).toEqual(['v']);
    expect(ids(filterEvents(list, f({ query: '  surulere ' }), NOW))).toEqual(['a']);
  });

  it('sorts by start time', () => {
    const list = [
      ev({ id: 'late', startsAt: '2027-01-10T20:00:00+01:00' }),
      ev({ id: 'soon', startsAt: '2026-12-18T20:00:00+01:00' }),
    ];
    expect(ids(filterEvents(list, DEFAULT_FILTERS, NOW))).toEqual(['soon', 'late']);
  });

  it('combines filters', () => {
    const list = [
      ev({ id: 'match', city: 'abuja', category: 'comedy', priceMin: 5000 }),
      ev({ id: 'wrong-city', category: 'comedy', priceMin: 5000 }),
      ev({ id: 'too-pricey', city: 'abuja', category: 'comedy', priceMin: 50000 }),
    ];
    const result = filterEvents(list, f({ city: 'abuja', category: 'comedy', budget: 'u10k' }), NOW);
    expect(ids(result)).toEqual(['match']);
  });
});

describe('upcomingMonths', () => {
  it('lists months from now and rolls over the year', () => {
    const months = upcomingMonths(NOW, 5);
    expect(months.map((m) => m.label)).toEqual(['Dec', 'Jan', 'Feb', 'Mar', 'Apr']);
    expect(months.map((m) => m.key)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
  });
});