import { makeDedupeKey } from '../domain/dedupe.js';
import type { Database } from './client.js';
import { events, type NewEvent } from './schema.js';

type Seed = {
  title: string;
  category: NewEvent['category'];
  city: string;
  area: string;
  venue: string;
  startsAt: string;
  endsAt?: string;
  priceMin: number;
  priceMax?: number;
  featured?: boolean;
};

// SAMPLE DATA for development only. Fictional events, so nothing here can mislead anyone.
const samples: Seed[] = [
  { title: 'Soft Life Brunch', category: 'food', city: 'lagos', area: 'Lekki', venue: 'The Lagoon Deck', startsAt: '2026-12-12T12:00:00+01:00', priceMin: 15000 },
  { title: 'Pepper Soup Sundays', category: 'food', city: 'lagos', area: 'Surulere', venue: 'Mama Tobi Garden', startsAt: '2026-12-20T16:00:00+01:00', priceMin: 0 },
  { title: 'Owambe Nights Live', category: 'owambe', city: 'lagos', area: 'Ikeja', venue: 'Grand Pavilion Hall', startsAt: '2026-12-19T19:00:00+01:00', priceMin: 25000, priceMax: 150000, featured: true },
  { title: 'Sunset on the Lagoon', category: 'concert', city: 'lagos', area: 'Victoria Island', venue: 'Lagoon Amphitheatre', startsAt: '2026-12-23T17:00:00+01:00', endsAt: '2026-12-24T01:00:00+01:00', priceMin: 20000, priceMax: 120000, featured: true },
  { title: 'Zobo and Vinyl', category: 'party', city: 'lagos', area: 'Yaba', venue: 'Record Room', startsAt: '2026-12-18T21:00:00+01:00', priceMin: 5000 },
  { title: 'Harmattan Cookout', category: 'food', city: 'abuja', area: 'Wuse II', venue: 'Rooftop 21', startsAt: '2026-12-26T14:00:00+01:00', priceMin: 8000 },
  { title: 'Carnival Weekend', category: 'festival', city: 'calabar', area: 'Marina', venue: 'Carnival Grounds', startsAt: '2026-12-26T10:00:00+01:00', endsAt: '2026-12-28T23:00:00+01:00', priceMin: 0, featured: true },
  { title: 'Garden City Gala', category: 'party', city: 'port-harcourt', area: 'GRA', venue: 'Garden City Arena', startsAt: '2026-12-30T20:00:00+01:00', priceMin: 30000, priceMax: 200000, featured: true },
  { title: 'Countdown Praise Night', category: 'gospel', city: 'lagos', area: 'Ikeja', venue: 'Redemption Grounds', startsAt: '2026-12-31T21:00:00+01:00', endsAt: '2027-01-01T02:00:00+01:00', priceMin: 0 },
  { title: 'New Year Rooftop Jam', category: 'party', city: 'abuja', area: 'Maitama', venue: 'Skyline Terrace', startsAt: '2026-12-31T22:00:00+01:00', priceMin: 40000, featured: true },
  { title: 'Laugh Out Loud Lagos', category: 'comedy', city: 'lagos', area: 'Lekki', venue: 'Terrace Theatre', startsAt: '2027-01-17T18:00:00+01:00', priceMin: 10000, priceMax: 50000 },
  { title: 'Ibadan Highlife Evening', category: 'concert', city: 'ibadan', area: 'Bodija', venue: 'Cultural Centre', startsAt: '2027-01-23T18:00:00+01:00', priceMin: 5000 },
  { title: 'Valentine Dinner and Dance', category: 'owambe', city: 'abuja', area: 'Garki', venue: 'Palm Court', startsAt: '2027-02-13T19:00:00+01:00', priceMin: 50000, priceMax: 120000 },
  { title: 'Love Beats Festival', category: 'festival', city: 'lagos', area: 'Lekki', venue: 'Beachfront Park', startsAt: '2027-02-14T14:00:00+01:00', endsAt: '2027-02-14T23:59:00+01:00', priceMin: 12000 },
  { title: 'Easter Beach Carnival', category: 'festival', city: 'lagos', area: 'Eleko', venue: 'Eleko Beach', startsAt: '2027-03-28T11:00:00+01:00', endsAt: '2027-03-29T22:00:00+01:00', priceMin: 7500 },
  { title: 'Port Harcourt Comedy Night', category: 'comedy', city: 'port-harcourt', area: 'Old GRA', venue: 'Pearl Hall', startsAt: '2027-04-10T18:00:00+01:00', priceMin: 15000 },
];

export function sampleRows(): NewEvent[] {
  return samples.map((s, i) => {
    const startsAt = new Date(s.startsAt);
    return {
      title: s.title,
      category: s.category,
      city: s.city,
      area: s.area,
      venue: s.venue,
      startsAt,
      endsAt: s.endsAt ? new Date(s.endsAt) : null,
      priceMin: s.priceMin,
      priceMax: s.priceMax ?? null,
      ticketUrl: `https://example.com/tickets/s${String(i + 1).padStart(2, '0')}`,
      featured: s.featured ?? false,
      status: 'approved',
      source: 'manual',
      dedupeKey: makeDedupeKey({ title: s.title, startsAt, venue: s.venue }),
    };
  });
}

/** Adds the sample events. Running it twice adds nothing new. Returns how many were inserted. */
export async function seedEvents(db: Database): Promise<number> {
  const inserted = await db
    .insert(events)
    .values(sampleRows())
    .onConflictDoNothing({ target: events.dedupeKey })
    .returning({ id: events.id });
  return inserted.length;
}