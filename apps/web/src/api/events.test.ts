import { fetchEvents } from './events';

const good = {
  id: 'a1',
  title: 'Owambe Nights Live',
  category: 'owambe',
  city: 'lagos',
  area: 'Ikeja',
  venue: 'Grand Pavilion Hall',
  startsAt: '2026-12-19T18:00:00.000Z',
  priceMin: 25000,
  priceMax: 150000,
  ticketUrl: 'https://example.com/tickets/a1',
  featured: true,
};

function respond(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  const fn = vi.fn().mockResolvedValue({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('fetchEvents', () => {
  it('loads and returns events from the API', async () => {
    const fn = respond({ events: [good] });
    const events = await fetchEvents();
    expect(events).toEqual([good]);
    expect(fn).toHaveBeenCalledWith('/api/v1/events', expect.objectContaining({ headers: { Accept: 'application/json' } }));
  });

  it('passes the abort signal on', async () => {
    const fn = respond({ events: [] });
    const controller = new AbortController();
    await fetchEvents(controller.signal);
    expect(fn.mock.calls[0]?.[1]).toMatchObject({ signal: controller.signal });
  });

  it('ignores extra fields the app does not use', async () => {
    respond({ events: [{ ...good, description: 'Fun', address: '1 Road', secret: 'x' }] });
    const [event] = await fetchEvents();
    expect(event).not.toHaveProperty('secret');
    expect(event).not.toHaveProperty('description');
  });

  it('skips unsafe or broken events but keeps the good ones', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    respond({
      events: [
        good,
        { ...good, id: 'x1', ticketUrl: 'javascript:alert(1)' },
        { ...good, id: 'x2', flyerUrl: 'data:text/html,<script>alert(1)</script>' },
        { ...good, id: 'x3', category: 'nonsense' },
        { ...good, id: 'x4', startsAt: 'next friday' },
        { ...good, id: 'x5', priceMin: -5 },
        { ...good, id: 'x6', title: '' },
        'not even an object',
        null,
      ],
    });
    const events = await fetchEvents();
    expect(events.map((e) => e.id)).toEqual(['a1']);
  });

  it('accepts http and https links only', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    respond({
      events: [
        { ...good, id: 'ok1', ticketUrl: 'http://example.com/t' },
        { ...good, id: 'ok2', ticketUrl: 'https://example.com/t', flyerUrl: 'https://example.com/f.jpg' },
        { ...good, id: 'bad1', ticketUrl: 'ftp://example.com/t' },
        { ...good, id: 'bad2', ticketUrl: 'file:///etc/passwd' },
      ],
    });
    expect((await fetchEvents()).map((e) => e.id)).toEqual(['ok1', 'ok2']);
  });

  it('fails when the server answers with an error', async () => {
    respond({}, { ok: false, status: 500 });
    await expect(fetchEvents()).rejects.toThrow(/500/);
  });

  it('fails when the response is not the expected shape', async () => {
    respond({ nope: true });
    await expect(fetchEvents()).rejects.toThrow(/could not read/);
    respond({ events: 'many' });
    await expect(fetchEvents()).rejects.toThrow(/could not read/);
  });

  it('fails when the response is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => { throw new Error('bad json'); } }));
    await expect(fetchEvents()).rejects.toThrow(/could not read/);
  });

  it('fails when the network is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchEvents()).rejects.toThrow();
  });
});