import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ID, adminEvent, mockApi, signedIn } from '../../test/mockApi';
import { renderAt } from '../../test/render';

afterEach(() => vi.unstubAllGlobals());

const list = { 'GET /api/v1/admin/events': { body: { events: [adminEvent()], total: 1 } } };
type User = ReturnType<typeof renderAt>['user'];

async function fillValidForm(user: User, overrides: { ticketUrl?: string } = {}) {
  await user.type(await screen.findByLabelText('Event name'), '  Rooftop Jam  ');
  await user.selectOptions(screen.getByLabelText('Type'), 'party');
  await user.selectOptions(screen.getByLabelText('City'), 'lagos');
  await user.type(screen.getByLabelText('Venue'), 'Skyline Terrace');
  await user.type(screen.getByLabelText('Area'), 'Lekki');
  fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2026-12-20T20:00' } });
  await user.clear(screen.getByLabelText('Lowest ticket price (₦)'));
  await user.type(screen.getByLabelText('Lowest ticket price (₦)'), '5000');
  await user.type(screen.getByLabelText('Ticket link'), overrides.ticketUrl ?? 'https://example.com/tickets/jam');
}

describe('EventFormPage: adding', () => {
  it('adds an event and returns to the list with a confirmation', async () => {
    const api = mockApi({
      ...signedIn(),
      ...list,
      'POST /api/v1/admin/events': { status: 201, body: { event: adminEvent() } },
    });
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Add event' }));

    expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();
    expect(await screen.findByText('Event added.')).toBeInTheDocument();

    const post = api.calls.find((c) => c.method === 'POST')!;
    expect(post.body).toEqual({
      title: 'Rooftop Jam',
      category: 'party',
      city: 'lagos',
      area: 'Lekki',
      venue: 'Skyline Terrace',
      startsAt: '2026-12-20T20:00:00+01:00',
      ticketUrl: 'https://example.com/tickets/jam',
      priceMin: 5000,
      featured: false,
      status: 'approved',
    });
  });

  it('lets the admin keep an event hidden and feature it', async () => {
    const api = mockApi({ ...signedIn(), ...list, 'POST /api/v1/admin/events': { status: 201, body: { event: adminEvent() } } });
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    await user.selectOptions(screen.getByLabelText('Visibility'), 'pending');
    await user.click(screen.getByLabelText('Show in the featured slider'));
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    await screen.findByRole('heading', { name: 'Events' });
    expect(api.calls.find((c) => c.method === 'POST')!.body).toMatchObject({ status: 'pending', featured: true });
  });

  it('shows what is missing and does not contact the server', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/events/new');
    await user.click(await screen.findByRole('button', { name: 'Add event' }));

    expect(screen.getByText('Enter at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Please choose a type')).toBeInTheDocument();
    expect(screen.getByText('Please choose a city')).toBeInTheDocument();
    expect(screen.getByText('Choose the start date and time')).toBeInTheDocument();
    expect(screen.getByText('Enter the link where people buy tickets')).toBeInTheDocument();
    expect(screen.getByLabelText('Event name')).toHaveFocus();
    expect(screen.getByLabelText('Event name')).toHaveAttribute('aria-invalid', 'true');
    expect(api.countOf('POST', '/api/v1/admin/events')).toBe(0);
  });

  it('ties each error message to its field for screen readers', async () => {
    mockApi(signedIn());
    const { user } = renderAt('/admin/events/new');
    await user.click(await screen.findByRole('button', { name: 'Add event' }));
    const title = screen.getByLabelText('Event name');
    const note = document.getElementById(title.getAttribute('aria-describedby')!);
    expect(note).toHaveTextContent('Enter at least 3 characters');
  });

  it('refuses an unsafe ticket link before sending', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user, { ticketUrl: 'javascript:alert(1)' });
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    expect(screen.getByText('Enter a full link starting with https://')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/admin/events')).toBe(0);
  });

  it('refuses an end that is not after the start, and a highest price below the lowest', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    fireEvent.change(screen.getByLabelText('Ends (optional)'), { target: { value: '2026-12-20T19:00' } });
    await user.type(screen.getByLabelText('Highest ticket price (₦, optional)'), '1000');
    await user.click(screen.getByRole('button', { name: 'Add event' }));

    expect(screen.getByText('The end must be after the start')).toBeInTheDocument();
    expect(screen.getByText('The highest price cannot be below the lowest')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/admin/events')).toBe(0);
  });

  it('shows the server\'s complaints next to the right fields', async () => {
    mockApi({
      ...signedIn(),
      'POST /api/v1/admin/events': {
        status: 400,
        body: { error: 'Invalid request', issues: [{ path: 'ticketUrl', message: 'Must be an http or https link' }] },
      },
    });
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Add event' }));

    expect(await screen.findByText('Must be an http or https link')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Some details need fixing');
    expect(screen.getByLabelText('Ticket link')).toHaveFocus();
  });

  it('says so when the event already exists', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/admin/events': { status: 409, body: { error: 'This event already exists' } } });
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This event already exists');
  });

  it('keeps what was typed when saving fails', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/admin/events': new TypeError('offline') });
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
    expect(screen.getByLabelText('Event name')).toHaveValue('  Rooftop Jam  ');
  });

  it('cannot be submitted twice at once', async () => {
    let release: () => void = () => {};
    let posts = 0;
    const api = mockApi({ ...signedIn(), ...list });
    const original = api.fn.getMockImplementation()!;
    api.fn.mockImplementation(async (input: string, init?: RequestInit) => {
      if (init?.method === 'POST' && new URL(input, 'http://x').pathname.endsWith('/admin/events')) {
        posts += 1;
        await new Promise<void>((resolve) => (release = resolve));
        return { ok: true, status: 201, json: async () => ({ event: adminEvent() }) } as Response;
      }
      return original(input, init);
    });
    const { user } = renderAt('/admin/events/new');
    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    const saving = await screen.findByRole('button', { name: 'Saving…' });
    expect(saving).toBeDisabled();
    fireEvent.submit(saving.closest('form')!); // a second attempt while the first is running
    release();
    await screen.findByRole('heading', { name: 'Events' });
    expect(posts).toBe(1);
  });
});

describe('EventFormPage: editing', () => {
  const route = { [`GET /api/v1/admin/events/${ID}`]: { body: { event: adminEvent({ description: 'A big night' }) } } };

  it('fills the form with the event, showing Nigerian time', async () => {
    mockApi({ ...signedIn(), ...route });
    renderAt(`/admin/events/${ID}`);
    expect(await screen.findByRole('heading', { name: 'Edit event' })).toBeInTheDocument();
    expect(screen.getByLabelText('Event name')).toHaveValue('Owambe Nights Live');
    expect(screen.getByLabelText('Type')).toHaveValue('owambe');
    expect(screen.getByLabelText('City')).toHaveValue('lagos');
    expect(screen.getByLabelText('Starts')).toHaveValue('2026-12-19T19:00');
    expect(screen.getByLabelText('Lowest ticket price (₦)')).toHaveValue('25000');
    expect(screen.getByLabelText('Highest ticket price (₦, optional)')).toHaveValue('150000');
    expect(screen.getByLabelText('Description (optional)')).toHaveValue('A big night');
  });

  it('saves changes, clearing the fields that were emptied', async () => {
    const api = mockApi({
      ...signedIn(),
      ...list,
      ...route,
      [`PATCH /api/v1/admin/events/${ID}`]: { body: { event: adminEvent() } },
    });
    const { user } = renderAt(`/admin/events/${ID}`);
    const title = await screen.findByLabelText('Event name');
    await user.clear(title);
    await user.type(title, 'Owambe Nights Reloaded');
    await user.clear(screen.getByLabelText('Highest ticket price (₦, optional)'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Event saved.')).toBeInTheDocument();
    const patch = api.calls.find((c) => c.method === 'PATCH')!;
    expect(patch.pathname).toBe(`/api/v1/admin/events/${ID}`);
    expect(patch.body).toMatchObject({
      title: 'Owambe Nights Reloaded',
      startsAt: '2026-12-19T19:00:00+01:00',
      priceMin: 25000,
      priceMax: null,
      endsAt: null,
      flyerUrl: null,
      description: 'A big night',
    });
  });

  it('explains when the event does not exist', async () => {
    mockApi({ ...signedIn(), [`GET /api/v1/admin/events/${ID}`]: { status: 404, body: { error: 'Event not found' } } });
    renderAt(`/admin/events/${ID}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('That event could not be found');
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/admin');
  });

  it('explains when the event cannot be loaded', async () => {
    mockApi({ ...signedIn(), [`GET /api/v1/admin/events/${ID}`]: { status: 500, body: { error: 'Internal server error' } } });
    renderAt(`/admin/events/${ID}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this event');
  });

  it('goes back to the list when cancelled, without saving', async () => {
    const api = mockApi({ ...signedIn(), ...list, ...route });
    const { user } = renderAt(`/admin/events/${ID}`);
    await screen.findByRole('heading', { name: 'Edit event' });
    await user.click(screen.getByRole('link', { name: 'Cancel' }));
    expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();
    expect(api.calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('shows weird text exactly as typed instead of running it', async () => {
    mockApi({
      ...signedIn(),
      [`GET /api/v1/admin/events/${ID}`]: { body: { event: adminEvent({ title: '<img src=x onerror=alert(1)>' }) } },
    });
    const { container } = renderAt(`/admin/events/${ID}`);
    await waitFor(() => expect(screen.getByLabelText('Event name')).toHaveValue('<img src=x onerror=alert(1)>'));
    expect(container.querySelector('img')).toBeNull();
  });
});