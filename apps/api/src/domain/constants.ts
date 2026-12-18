export const CITY_IDS = ['lagos', 'abuja', 'port-harcourt', 'ibadan', 'calabar'] as const;
export const CATEGORY_IDS = ['concert', 'party', 'owambe', 'festival', 'food', 'comedy', 'gospel'] as const;

export type CityId = (typeof CITY_IDS)[number];
export type CategoryId = (typeof CATEGORY_IDS)[number];

/** An event with no end time is treated as lasting this long */
export const DEFAULT_EVENT_LENGTH_MS = 6 * 60 * 60 * 1000;