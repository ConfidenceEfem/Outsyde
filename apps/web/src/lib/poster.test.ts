import { plateTilt, posterBackground, seedOf } from './poster';
import type { Category } from '../types';

const categories: Category[] = ['concert', 'party', 'owambe', 'festival', 'food', 'comedy', 'gospel'];

describe('poster art', () => {
  it('is stable for the same event', () => {
    expect(posterBackground('concert', 'e04')).toEqual(posterBackground('concert', 'e04'));
    expect(seedOf('e04')).toBe(seedOf('e04'));
  });

  it('gives every category a background', () => {
    for (const c of categories) {
      expect(String(posterBackground(c, 'x1').background).length).toBeGreaterThan(10);
    }
  });

  it('looks different per category', () => {
    const all = new Set(categories.map((c) => String(posterBackground(c, 'x1').background)));
    expect(all.size).toBe(categories.length);
  });

  it('keeps the name plate tilt small', () => {
    for (const id of ['a', 'b', 'e01', 'e16', 'long-event-id-123']) {
      const t = plateTilt(id);
      expect(t).toBeGreaterThanOrEqual(-3);
      expect(t).toBeLessThanOrEqual(2);
    }
  });
});