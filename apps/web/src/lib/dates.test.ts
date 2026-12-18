import { addDays, formatStubDate, lagosDayKey, stampParts, weekday, weekendRange } from './dates';

describe('lagosDayKey', () => {
  it('uses Nigerian time, not UTC', () => {
    // 23:30 UTC on 14 Dec is already 00:30 on 15 Dec in Lagos
    expect(lagosDayKey(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15');
    expect(lagosDayKey(new Date('2026-12-14T22:30:00Z'))).toBe('2026-12-14');
  });
});

describe('date helpers', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
  it('finds the weekday', () => {
    expect(weekday('2026-12-20')).toBe(0); // Sunday
    expect(weekday('2026-12-16')).toBe(3); // Wednesday
  });
});

describe('weekendRange', () => {
  it('from midweek returns the coming Friday to Sunday', () => {
    expect(weekendRange('2026-12-16')).toEqual({ start: '2026-12-18', end: '2026-12-20' });
  });
  it('on Saturday starts today', () => {
    expect(weekendRange('2026-12-19')).toEqual({ start: '2026-12-19', end: '2026-12-20' });
  });
  it('on Sunday is just today', () => {
    expect(weekendRange('2026-12-20')).toEqual({ start: '2026-12-20', end: '2026-12-20' });
  });
  it('on Monday points to the next weekend', () => {
    expect(weekendRange('2026-12-21')).toEqual({ start: '2026-12-25', end: '2026-12-27' });
  });
});

describe('formatting', () => {
  it('formats the ticket stub date', () => {
    expect(formatStubDate('2026-12-20T20:00:00+01:00')).toBe('Sun, 20 Dec, 8 PM');
    expect(formatStubDate('2026-12-20T20:30:00+01:00')).toBe('Sun, 20 Dec, 8:30 PM');
  });
  it('shows Lagos time even if the input is in UTC', () => {
    expect(formatStubDate('2026-12-20T19:00:00Z')).toBe('Sun, 20 Dec, 8 PM');
  });
  it('gives the stamp day and month', () => {
    expect(stampParts('2027-01-05T18:00:00+01:00')).toEqual({ day: '5', month: 'Jan' });
  });
});