export type Category =
  | 'concert'
  | 'party'
  | 'owambe'
  | 'festival'
  | 'food'
  | 'comedy'
  | 'gospel';

export type CityId = 'lagos' | 'abuja' | 'port-harcourt' | 'ibadan' | 'calabar';

export interface OutsydeEvent {
  id: string;
  title: string;
  category: Category;
  city: CityId;
  area: string;
  venue: string;
  /** ISO string with offset, e.g. 2026-12-20T20:00:00+01:00 */
  startsAt: string;
  endsAt?: string;
  /** 0 means free. Naira. */
  priceMin: number;
  priceMax?: number;
  ticketUrl: string;
  flyerUrl?: string;
  featured?: boolean;

}

export const CITIES: { id: CityId; label: string }[] = [
  { id: 'lagos', label: 'Lagos' },
  { id: 'abuja', label: 'Abuja' },
  { id: 'port-harcourt', label: 'Port Harcourt' },
  { id: 'ibadan', label: 'Ibadan' },
  { id: 'calabar', label: 'Calabar' },
];

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'concert', label: 'Concerts' },
  { id: 'party', label: 'Parties' },
  { id: 'owambe', label: 'Owambe' },
  { id: 'festival', label: 'Festivals' },
  { id: 'food', label: 'Food and drink' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'gospel', label: 'Gospel' },
];