import { describe, expect, it } from 'vitest';
import { canonicalizeRow, normalizeRow } from '../src/domain/csv-import.js';

const base = {
  Title: 'Rooftop Jam',
  Type: 'Parties',
  City: 'Port Harcourt',
  Area: 'GRA',
  Venue: 'Sky Hall',
  Date: '20/12/2026',
  Time: '8pm',
  Price: '₦5,000',
  'Ticket Link': 'tix.africa/e/jam',
};
const row = (over: Record<string, string> = {}) => ({ ...base, ...over });

function ok(over: Record<string, string> = {}) {
  const r = normalizeRow(row(over));
  if (!r.ok) throw new Error('expected ok, got: ' + r.errors.join(' | '));
  return r.event;
}
function problems(over: Record<string, string> = {}) {
  const r = normalizeRow(row(over));
  if (r.ok) throw new Error('expected problems');
  return r.errors;
}

describe('columns', () => {
  it('understands different names for the same column', () => {
    expect(
      canonicalizeRow({ 'Event Name': 'A', 'EVENT TYPE': 'party', 'Ticket price': 'free', 'ticket_link': 'x.com', Neighbourhood: 'Yaba' }),
    ).toEqual({ title: 'A', category: 'party', price: 'free', ticketUrl: 'x.com', area: 'Yaba' });
  });

  it('ignores unknown columns, including ones with dangerous names', () => {
    const out = canonicalizeRow({ Title: 'A', Notes: 'private', constructor: 'x', __proto__: 'y', toString: 'z', hasOwnProperty: 'w' } as Record<string, string>);
    expect(out).toEqual({ title: 'A' });
    expect(Object.keys(out)).toEqual(['title']);
  });

  it('uses the first filled-in column when two mean the same thing', () => {
    expect(canonicalizeRow({ Title: '', Name: 'B', Event: 'C' })).toEqual({ title: 'B' });
  });

  it('trims spaces and skips empty cells', () => {
    expect(canonicalizeRow({ Title: '  A  ', Area: '   ' })).toEqual({ title: 'A' });
  });
});

describe('a normal row', () => {
  it('becomes an event, with Nigerian time and tidy values', () => {
    const e = ok();
    expect(e).toMatchObject({
      title: 'Rooftop Jam',
      category: 'party',
      city: 'port-harcourt',
      area: 'GRA',
      venue: 'Sky Hall',
      priceMin: 5000,
      ticketUrl: 'https://tix.africa/e/jam',
      featured: false,
    });
    expect(e.startsAt.toISOString()).toBe('2026-12-20T19:00:00.000Z'); // 8 PM in Lagos
    expect(e.priceMax).toBeUndefined();
  });
});

describe('dates and times', () => {
  it('reads the usual date styles, day first', () => {
    for (const date of ['20/12/2026', '20-12-2026', '20.12.2026', '2026-12-20', '2026-12-20']) {
      expect(ok({ Date: date }).startsAt.toISOString(), date).toBe('2026-12-20T19:00:00.000Z');
    }
    expect(ok({ Date: '5/1/2027' }).startsAt.toISOString()).toBe('2027-01-05T19:00:00.000Z');
  });

  it('reads the usual time styles', () => {
    const at = (time: string) => ok({ Time: time }).startsAt.toISOString().slice(11, 16);
    expect(at('20:00')).toBe('19:00');
    expect(at('8pm')).toBe('19:00');
    expect(at('8 PM')).toBe('19:00');
    expect(at('8:30pm')).toBe('19:30');
    expect(at('8.30 pm')).toBe('19:30');
    expect(at('12am')).toBe('23:00'); // midnight Lagos = 23:00 the day before in UTC
    expect(at('12pm')).toBe('11:00');
    expect(at('09:00')).toBe('08:00');
  });

  it('refuses dates and times that are not real, or are unclear', () => {
    expect(problems({ Date: '31/02/2026' })[0]).toMatch(/not a date/);
    expect(problems({ Date: '2026-13-01' })[0]).toMatch(/not a date/);
    expect(problems({ Date: 'next friday' })[0]).toMatch(/not a date/);
    expect(problems({ Date: '20/12/26' })[0]).toMatch(/not a date/);
    for (const time of ['8', '25:00', '13pm', '0am', '20:75', 'evening', '8pmm']) {
      expect(problems({ Time: time })[0], time).toMatch(/not a time/);
    }
  });

  it('works out an end time, rolling past midnight when needed', () => {
    expect(ok({ 'End Time': '23:30' }).endsAt!.toISOString()).toBe('2026-12-20T22:30:00.000Z');
    expect(ok({ 'End Time': '2am' }).endsAt!.toISOString()).toBe('2026-12-21T01:00:00.000Z'); // next morning
    expect(ok({ 'End Date': '21/12/2026', 'End Time': '4am' }).endsAt!.toISOString()).toBe('2026-12-21T03:00:00.000Z');
  });

  it('asks for an end time when only an end date is given, and refuses a nonsense end', () => {
    expect(problems({ 'End Date': '21/12/2026' })[0]).toMatch(/end time/);
    expect(problems({ 'End Time': 'late' })[0]).toMatch(/end time/);
    expect(problems({ 'End Date': '19/12/2026', 'End Time': '10pm' })[0]).toMatch(/End: The end must be after the start/);
  });
});

describe('prices', () => {
  const price = (text: string) => {
    const e = ok({ Price: text });
    return [e.priceMin, e.priceMax];
  };

  it('understands money written in many ways', () => {
    expect(price('5000')).toEqual([5000, undefined]);
    expect(price('₦5,000')).toEqual([5000, undefined]);
    expect(price('N 5,000')).toEqual([5000, undefined]);
    expect(price('free')).toEqual([0, undefined]);
    expect(price('FREE entry')).toEqual([0, undefined]);
    expect(price('0')).toEqual([0, undefined]);
    expect(price('5,000 - 15,000')).toEqual([5000, 15000]);
    expect(price('N 5,000 to 15,000')).toEqual([5000, 15000]);
    expect(price('15000-5000')).toEqual([5000, 15000]);
    expect(price('5000-5000')).toEqual([5000, undefined]);
  });

  it('uses separate lowest and highest columns when given', () => {
    const e = ok({ Price: '', 'Price Min': '2,000', 'Price Max': '8000' });
    expect([e.priceMin, e.priceMax]).toEqual([2000, 8000]);
  });

  it('never guesses a missing price as free', () => {
    expect(problems({ Price: '' })).toContain('Missing price (write free for free events)');
  });

  it('refuses prices it cannot read', () => {
    expect(problems({ Price: 'cheap' })[0]).toMatch(/Price should be/);
    expect(problems({ Price: '5000.50' })[0]).toMatch(/Price should be/);
    expect(problems({ Price: '99999999' })[0]).toMatch(/Price:/);
  });
});

describe('types, cities and links', () => {
  it('understands type and city names', () => {
    expect(ok({ Type: 'Food and drink' }).category).toBe('food');
    expect(ok({ Type: 'CONCERTS' }).category).toBe('concert');
    expect(ok({ Type: 'owambe' }).category).toBe('owambe');
    expect(ok({ City: 'PH' }).city).toBe('port-harcourt');
    expect(ok({ City: ' lagos ' }).city).toBe('lagos');
  });

  it('explains unknown types and cities', () => {
    expect(problems({ Type: 'rave' })[0]).toMatch(/"rave" is not a type we know/);
    expect(problems({ City: 'Kano' })[0]).toMatch(/"Kano" is not a city we cover yet/);
  });

  it('adds https:// to links that are missing it, but never makes an unsafe link safe', () => {
    expect(ok({ 'Ticket Link': 'tix.africa/e/jam' }).ticketUrl).toBe('https://tix.africa/e/jam');
    expect(ok({ 'Ticket Link': 'http://example.com/t' }).ticketUrl).toBe('http://example.com/t');
    for (const bad of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://example.com/x', 'file:///etc/passwd', 'buy it here']) {
      expect(problems({ 'Ticket Link': bad })[0], bad).toMatch(/Ticket link:/);
    }
    expect(problems({ 'Image Link': 'javascript:alert(1)' })[0]).toMatch(/Image link:/);
    expect(ok({ 'Image Link': 'cdn.example.com/f.jpg' }).flyerUrl).toBe('https://cdn.example.com/f.jpg');
  });
});

describe('required and optional fields', () => {
  it('lists everything that is missing', () => {
    const r = normalizeRow({});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      for (const word of ['title', 'type', 'city', 'area', 'venue', 'date', 'time', 'ticket link', 'price']) {
        expect(r.errors.some((e) => e.startsWith('Missing ' + word)), word).toBe(true);
      }
    }
  });

  it('reads the featured column loosely', () => {
    for (const yes of ['yes', 'Y', 'TRUE', '1', 'x']) expect(ok({ Featured: yes }).featured, yes).toBe(true);
    for (const no of ['no', 'false', '0', '']) expect(ok({ Featured: no }).featured, no).toBe(false);
  });

  it('keeps optional details', () => {
    const e = ok({ Description: 'Great night', Platform: 'Tix Africa', Address: '1 Road' });
    expect(e).toMatchObject({ description: 'Great night', ticketPlatform: 'Tix Africa', address: '1 Road' });
  });

  it('applies the same length rules as the add form', () => {
    expect(problems({ Title: 'x'.repeat(201) })[0]).toMatch(/^Title:/);
    expect(problems({ Title: 'ab' })[0]).toMatch(/^Title:/);
    expect(problems({ Description: 'x'.repeat(5001) })[0]).toMatch(/^Description:/);
  });

  it('keeps risky-looking text as plain text', () => {
    const e = ok({ Title: '=HYPERLINK("http://evil.example")', Description: '<script>alert(1)</script>' });
    expect(e.title).toBe('=HYPERLINK("http://evil.example")');
    expect(e.description).toBe('<script>alert(1)</script>');
  });
});