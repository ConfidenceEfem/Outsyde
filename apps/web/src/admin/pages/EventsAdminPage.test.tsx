import { screen, waitFor, within } from '@testing-library/react';
import { ID, adminEvent, mockApi, signedIn, signedOut } from '../../test/mockApi';
import { renderAt } from '../../test/render';

afterEach(() => vi.unstubAllGlobals());

const live = adminEvent();
const waiting = adminEvent({ id: '22222222-2222-4222-8222-222222222222', title: 'Waiting Night', venue: 'Garden Hall', startsAt: '2026-12-20T15:00:00.000Z', status: 'pending', source: 'submission', priceMin: 0, priceMax: undefined });

describe('EventsAdminPage', () => {
  it('lists events with their status, date, venue and price', async () => {
    mockApi({ ...signedIn(), 'GET /api/v1/admin/events': { body: { events: [live, waiting], total: 2 } } });
    renderAt('/admin');

    expect(await screen.findByText('Owambe Nights Live')).toBeInTheDocument();
    expect(screen.getByText('Waiting Night')).toBeInTheDocument();
    const list = within(screen.getByRole('list'));
    expect(list.getByText('Live')).toBeInTheDocument();
    expect(list.getByText('Waiting')).toBeInTheDocument();
    expect(screen.getByText(/Sat, 19 Dec, 7 PM, Grand Pavilion Hall, Lagos/)).toBeInTheDocument();
    expect(screen.getByText(/Sun, 20 Dec, 4 PM, Garden Hall, Lagos/)).toBeInTheDocument();
    expect(screen.getByText(/From ₦25,000, added by manual/)).toBeInTheDocument();
    expect(screen.getByText(/Free, added by submission/)).toBeInTheDocument();
    expect(screen.getByText('Showing 1 to 2 of 2')).toBeInTheDocument();
  });

  it('only offers the actions that make sense for each event', async () => {
    mockApi({ ...signedIn(), 'GET /api/v1/admin/events': { body: { events: [live, waiting], total: 2 } } });
    renderAt('/admin');
    await screen.findByText('Owambe Nights Live');
    expect(screen.queryByRole('button', { name: 'Approve Owambe Nights Live' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reject Owambe Nights Live' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve Waiting Night' })).toBeInTheDocument();
  });

  it('filters by status and by search', async () => {
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': ({ query }) => ({
        body: { events: query.get('status') === 'pending' ? [waiting] : [live, waiting], total: query.get('status') === 'pending' ? 1 : 2 },
      }),
    });
    const { user } = renderAt('/admin');
    await screen.findByText('Owambe Nights Live');

    await user.click(screen.getByRole('button', { name: 'Waiting for approval' }));
    await waitFor(() => expect(screen.queryByText('Owambe Nights Live')).not.toBeInTheDocument());
    expect(api.calls.at(-1)!.query.get('status')).toBe('pending');
    expect(screen.getByRole('button', { name: 'Waiting for approval' })).toHaveAttribute('aria-pressed', 'true');

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), '  garden ');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(api.calls.at(-1)!.query.get('q')).toBe('garden'));
    expect(api.calls.at(-1)!.query.get('offset')).toBe('0');
  });

  it('approves an event and shows the change', async () => {
    let status = 'pending';
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': () => ({ body: { events: [{ ...waiting, status }], total: 1 } }),
      'PATCH /api/v1/admin/events/:id': ({ body }) => {
        status = body.status;
        return { body: { event: { ...waiting, status } } };
      },
    });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Approve Waiting Night' }));

    await waitFor(() => expect(within(screen.getByRole('list')).getByText('Live')).toBeInTheDocument());
    const patch = api.calls.find((c) => c.method === 'PATCH')!;
    expect(patch.pathname).toBe(`/api/v1/admin/events/${waiting.id}`);
    expect(patch.body).toEqual({ status: 'approved' });
  });

  it('rejects and features events', async () => {
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': { body: { events: [live], total: 1 } },
      'PATCH /api/v1/admin/events/:id': { body: { event: live } },
    });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Feature Owambe Nights Live' }));
    await waitFor(() => expect(api.calls.filter((c) => c.method === 'PATCH')).toHaveLength(1));
    expect(api.calls.find((c) => c.method === 'PATCH')!.body).toEqual({ featured: true });

    await user.click(await screen.findByRole('button', { name: 'Reject Owambe Nights Live' }));
    await waitFor(() => expect(api.calls.filter((c) => c.method === 'PATCH')).toHaveLength(2));
    expect(api.calls.filter((c) => c.method === 'PATCH')[1]!.body).toEqual({ status: 'rejected' });
  });

  it('asks before deleting, and only deletes after confirmation', async () => {
    let events = [live];
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': () => ({ body: { events, total: events.length } }),
      'DELETE /api/v1/admin/events/:id': () => {
        events = [];
        return { status: 204 };
      },
    });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Delete Owambe Nights Live' }));

    expect(screen.getByText('Delete this event for good?')).toBeInTheDocument();
    expect(api.countOf('DELETE', '/api/v1/admin')).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Delete this event for good?')).not.toBeInTheDocument();
    expect(api.countOf('DELETE', '/api/v1/admin')).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Delete Owambe Nights Live' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    expect(await screen.findByText('No events yet. Add the first one.')).toBeInTheDocument();
    expect(api.countOf('DELETE', `/api/v1/admin/events/${ID}`)).toBe(1);
  });

  it('shows the server message when an action fails, and keeps the list', async () => {
    mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': { body: { events: [live], total: 1 } },
      'PATCH /api/v1/admin/events/:id': { status: 404, body: { error: 'Event not found' } },
    });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Feature Owambe Nights Live' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Event not found');
    expect(screen.getByText('Owambe Nights Live')).toBeInTheDocument();
  });

  it('sends the admin to sign in again if the session ends mid-way', async () => {
    mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': { body: { events: [live], total: 1 } },
      'PATCH /api/v1/admin/events/:id': { status: 401, body: { error: 'Not signed in' } },
    });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Feature Owambe Nights Live' }));
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
  });

  it('explains a loading failure and lets you retry', async () => {
    let fail = true;
    mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': () => (fail ? { status: 500, body: { error: 'Internal server error' } } : { body: { events: [live], total: 1 } }),
    });
    const { user } = renderAt('/admin');
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load the events');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Owambe Nights Live')).toBeInTheDocument();
  });

  it('has different empty messages for no events and no matches', async () => {
    mockApi({ ...signedIn(), 'GET /api/v1/admin/events': { body: { events: [], total: 0 } } });
    const { user } = renderAt('/admin');
    expect(await screen.findByText('No events yet. Add the first one.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Live' }));
    expect(await screen.findByText('No events match this search.')).toBeInTheDocument();
  });

  it('pages through long lists', async () => {
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': ({ query }) => ({
        body: { events: [adminEvent({ title: `Page ${Number(query.get('offset')) / 20 + 1} event` })], total: 45 },
      }),
    });
    const { user } = renderAt('/admin');
    expect(await screen.findByText('Page 1 event')).toBeInTheDocument();
    expect(screen.getByText('Showing 1 to 20 of 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Page 2 event')).toBeInTheDocument();
    expect(api.calls.at(-1)!.query.get('offset')).toBe('20');
    expect(screen.getByText('Showing 21 to 40 of 45')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 3 event');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('steps back a page when the last event on a page is removed', async () => {
    const all = Array.from({ length: 21 }, (_, i) =>
      adminEvent({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, title: `Event ${i + 1}` }),
    );
    let items = [...all];
    const api = mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': ({ query }) => {
        const offset = Number(query.get('offset'));
        return { body: { events: items.slice(offset, offset + 20), total: items.length } };
      },
      'DELETE /api/v1/admin/events/:id': ({ pathname }) => {
        items = items.filter((e) => !pathname.endsWith(e.id as string));
        return { status: 204 };
      },
    });
    const { user } = renderAt('/admin');
    await screen.findByText('Event 1');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Event 21')).toBeInTheDocument();
    expect(screen.queryByText('Event 1')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete Event 21' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByText('Event 1')).toBeInTheDocument(); // back on the first page, not an empty one
    expect(screen.getByText('Showing 1 to 20 of 20')).toBeInTheDocument();
    const lastList = api.calls.filter((c) => c.method === 'GET' && c.pathname === '/api/v1/admin/events').at(-1)!;
    expect(lastList.query.get('offset')).toBe('0');
  });

  it('shows no confirmation banner unless something was just saved', async () => {
    mockApi({ ...signedIn(), 'GET /api/v1/admin/events': { body: { events: [live], total: 1 } } });
    const { container } = renderAt('/admin');
    await screen.findByText('Owambe Nights Live');
    expect(within(container).queryByRole('status')).not.toBeInTheDocument();
  });

  it('does not show any admin data to a signed-out visitor', async () => {
    const api = mockApi(signedOut());
    renderAt('/admin');
    await screen.findByRole('heading', { name: 'Admin sign in' });
    expect(api.countOf('GET', '/api/v1/admin')).toBe(0);
  });
  
  it('shows who submitted an event, so they can be contacted', async () => {
    mockApi({
      ...signedIn(),
      'GET /api/v1/admin/events': { body: { events: [adminEvent({ status: 'pending', source: 'submission', submitterEmail: 'organizer@example.com' })], total: 1 } },
    });
    renderAt('/admin');
    expect(await screen.findByText(/added by submission, organizer@example.com/)).toBeInTheDocument();
  });
});