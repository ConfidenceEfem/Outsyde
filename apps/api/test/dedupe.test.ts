import { describe, expect, it } from 'vitest';
import { makeDedupeKey } from '../src/domain/dedupe.js';

const base = { title: 'Zobo and Vinyl', startsAt: new Date('2026-12-18T21:00:00+01:00'), venue: 'Record Room' };

describe('makeDedupeKey', () => {
  it('ignores capitalization, punctuation and spacing', () => {
    const a = makeDedupeKey(base);
    const b = makeDedupeKey({ ...base, title: '  ZOBO  and  vinyl!! ', venue: 'record-room' });
    expect(b).toBe(a);
  });

  it('treats & and "and" the same', () => {
    expect(makeDedupeKey({ ...base, title: 'Zobo & Vinyl' })).toBe(makeDedupeKey(base));
  });

  it('ignores accents', () => {
    expect(makeDedupeKey({ ...base, venue: 'Récord Room' })).toBe(makeDedupeKey(base));
  });

  it('is the same for any time on the same Nigerian day', () => {
    const later = new Date('2026-12-18T23:45:00+01:00');
    expect(makeDedupeKey({ ...base, startsAt: later })).toBe(makeDedupeKey(base));
  });

  it('judges the day in Nigerian time, not UTC', () => {
    // 23:30 UTC on the 18th is already the 19th in Lagos
    const key = makeDedupeKey({ ...base, startsAt: new Date('2026-12-18T23:30:00Z') });
    expect(key).toContain('2026-12-19');
  });

  it('differs for another day, venue or title', () => {
    const a = makeDedupeKey(base);
    expect(makeDedupeKey({ ...base, startsAt: new Date('2026-12-19T21:00:00+01:00') })).not.toBe(a);
    expect(makeDedupeKey({ ...base, venue: 'Other Room' })).not.toBe(a);
    expect(makeDedupeKey({ ...base, title: 'Zobo and Jazz' })).not.toBe(a);
  });
});