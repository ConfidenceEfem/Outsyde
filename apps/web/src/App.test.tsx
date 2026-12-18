import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

const apiEvent = (id: string, title: string, startsAt: string) => ({
  id,
  title,
  category: 'party',
  city: 'lagos',
  area: 'Lekki',
  venue: 'Test Venue',
  startsAt,
  priceMin: 10000,
  ticketUrl: `https://example.com/t/${id}`,
});

const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

function stubFetch(...responses: Array<{ ok: boolean; status?: number; body?: unknown } | Error>) {
  const fn = vi.fn();
  for (const r of responses) {
    if (r instanceof Error) fn.mockRejectedValueOnce(r);
    else fn.mockResolvedValueOnce({ ok: r.ok, status: r.status ?? 200, json: async () => r.body });
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe('App', () => {
  it('shows placeholders, then the events from the API', async () => {
    stubFetch({ ok: true, body: { events: [apiEvent('1', 'Real Party', soon)] } });
    render(<App />);
    expect(screen.getByRole('status', { name: 'Loading events' })).toBeInTheDocument();
    expect(await screen.findByText('Real Party')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading events' })).not.toBeInTheDocument();
  });

  it('shows an error when the server is down, and recovers on retry', async () => {
    stubFetch(new TypeError('Failed to fetch'), { ok: true, body: { events: [apiEvent('1', 'Back Online', soon)] } });
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load the events');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Back Online')).toBeInTheDocument();
  });

  it('shows an error when the server answers with a failure', async () => {
    stubFetch({ ok: false, status: 503, body: {} });
    render(<App />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('does not show an event whose ticket link is unsafe', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    stubFetch({
      ok: true,
      body: {
        events: [
          apiEvent('1', 'Safe Event', soon),
          { ...apiEvent('2', 'Evil Event', soon), ticketUrl: 'javascript:alert(1)' },
        ],
      },
    });
    render(<App />);
    expect(await screen.findByText('Safe Event')).toBeInTheDocument();
    expect(screen.queryByText('Evil Event')).not.toBeInTheDocument();
  });
});