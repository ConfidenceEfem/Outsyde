import {
  EMPTY_FORM,
  eventToForm,
  isWebUrl,
  toCreatePayload,
  toPatchPayload,
  validateForm,
  type EventFormValues,
} from './eventForm';
import { adminEvent } from '../test/mockApi';
import type { AdminEvent } from './types';

const good: EventFormValues = {
  ...EMPTY_FORM,
  title: 'Test Night',
  category: 'party',
  city: 'lagos',
  area: 'Lekki',
  venue: 'Test Venue',
  startsAt: '2026-12-20T20:00',
  ticketUrl: 'https://example.com/t',
};
const withValue = (o: Partial<EventFormValues>) => ({ ...good, ...o });

describe('validateForm', () => {
  it('accepts a complete form', () => {
    expect(validateForm(good)).toEqual({});
  });

  it('asks for the required fields', () => {
    const errors = validateForm(EMPTY_FORM);
    for (const field of ['title', 'category', 'city', 'area', 'venue', 'startsAt', 'ticketUrl']) {
      expect(errors, field).toHaveProperty(field);
    }
  });

  it('checks each rule', () => {
    const cases: Array<[Partial<EventFormValues>, string]> = [
      [{ title: 'ab' }, 'title'],
      [{ title: 'x'.repeat(201) }, 'title'],
      [{ area: 'x'.repeat(121) }, 'area'],
      [{ venue: '   ' }, 'venue'],
      [{ startsAt: '2026-13-45T99:00' }, 'startsAt'],
      [{ endsAt: '2026-12-20T20:00' }, 'endsAt'], // same as start
      [{ endsAt: '2026-12-20T19:00' }, 'endsAt'], // before start
      [{ endsAt: 'soon' }, 'endsAt'],
      [{ priceMin: '-5' }, 'priceMin'],
      [{ priceMin: '10.5' }, 'priceMin'],
      [{ priceMin: 'free' }, 'priceMin'],
      [{ priceMin: '99999999' }, 'priceMin'],
      [{ priceMin: '5000', priceMax: '1000' }, 'priceMax'],
      [{ priceMax: 'lots' }, 'priceMax'],
      [{ ticketUrl: 'javascript:alert(1)' }, 'ticketUrl'],
      [{ ticketUrl: 'buy here' }, 'ticketUrl'],
      [{ ticketUrl: 'ftp://example.com' }, 'ticketUrl'],
      [{ flyerUrl: 'data:text/html,<b>x</b>' }, 'flyerUrl'],
      [{ ticketPlatform: 'x'.repeat(61) }, 'ticketPlatform'],
      [{ description: 'x'.repeat(5001) }, 'description'],
      [{ address: 'x'.repeat(301) }, 'address'],
    ];
    for (const [change, field] of cases) {
      expect(validateForm(withValue(change)), JSON.stringify(change).slice(0, 50)).toHaveProperty(field);
    }
  });

  it('accepts valid optional values', () => {
    expect(
      validateForm(withValue({ endsAt: '2026-12-21T02:00', priceMin: '0', priceMax: '5000', flyerUrl: 'https://example.com/f.jpg' })),
    ).toEqual({});
  });

  it('treats an empty lowest price as free', () => {
    expect(validateForm(withValue({ priceMin: '' }))).toEqual({});
  });
});

describe('isWebUrl', () => {
  it('allows only http and https', () => {
    expect(isWebUrl('https://example.com')).toBe(true);
    expect(isWebUrl('http://example.com/a?b=1')).toBe(true);
    for (const bad of ['javascript:alert(1)', 'data:text/plain,hi', 'file:///etc/passwd', 'ftp://x.com', 'example.com', '']) {
      expect(isWebUrl(bad), bad).toBe(false);
    }
  });
});

describe('payloads', () => {
  it('sends the start as Nigerian time and leaves out empty optional fields', () => {
    const payload = toCreatePayload(withValue({ title: '  Test Night  ', priceMin: '5000', featured: true }));
    expect(payload).toMatchObject({
      title: 'Test Night',
      startsAt: '2026-12-20T20:00:00+01:00',
      priceMin: 5000,
      featured: true,
      status: 'approved',
    });
    const json = JSON.parse(JSON.stringify(payload));
    for (const absent of ['address', 'description', 'endsAt', 'priceMax', 'ticketPlatform', 'flyerUrl']) {
      expect(json, absent).not.toHaveProperty(absent);
    }
  });

  it('sends optional fields when they are filled in', () => {
    const payload = toCreatePayload(
      withValue({ endsAt: '2026-12-21T02:00', priceMax: '9000', description: ' Fun ', flyerUrl: 'https://example.com/f.jpg' }),
    );
    expect(payload).toMatchObject({
      endsAt: '2026-12-21T02:00:00+01:00',
      priceMax: 9000,
      description: 'Fun',
      flyerUrl: 'https://example.com/f.jpg',
    });
  });

  it('clears emptied optional fields when editing, using null', () => {
    const payload = toPatchPayload(withValue({}));
    expect(payload).toMatchObject({
      address: null,
      description: null,
      endsAt: null,
      priceMax: null,
      ticketPlatform: null,
      flyerUrl: null,
    });
  });
});

describe('eventToForm', () => {
  it('fills the form from an event, showing Nigerian time', () => {
    const form = eventToForm(adminEvent({ endsAt: '2026-12-19T22:30:00.000Z', description: 'A night' }) as AdminEvent);
    expect(form).toMatchObject({
      title: 'Owambe Nights Live',
      category: 'owambe',
      city: 'lagos',
      startsAt: '2026-12-19T19:00',
      endsAt: '2026-12-19T23:30',
      priceMin: '25000',
      priceMax: '150000',
      description: 'A night',
      address: '',
      featured: false,
      status: 'approved',
    });
  });

  it('does not change anything when saved straight back', () => {
    const event = adminEvent({ endsAt: '2026-12-19T22:30:00.000Z' }) as AdminEvent;
    const patch = toPatchPayload(eventToForm(event));
    expect(new Date(patch.startsAt).toISOString()).toBe(event.startsAt);
    expect(new Date(patch.endsAt as string).toISOString()).toBe(event.endsAt);
    expect(patch.priceMin).toBe(event.priceMin);
    expect(patch.priceMax).toBe(event.priceMax);
  });
});