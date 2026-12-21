import { screen } from '@testing-library/react';
import { ADMIN, adminEvent, mockApi, signedIn, signedOut } from '../test/mockApi';
import { renderAt } from '../test/render';

afterEach(() => vi.unstubAllGlobals());

const eventsList = { 'GET /api/v1/admin/events': { body: { events: [adminEvent()], total: 1 } } };

describe('routing and access', () => {
  it('shows the public site at the home address without any sign-in check', async () => {
    const api = mockApi({ 'GET /api/v1/events': { body: { events: [] } } });
    renderAt('/');
    expect(await screen.findByText('No events are listed yet')).toBeInTheDocument();
    expect(api.calls.some((c) => c.pathname.includes('/auth/'))).toBe(false);
  });

  it('sends a signed-out visitor from the admin area to the sign-in page', async () => {
    const api = mockApi(signedOut());
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
    expect(api.countOf('GET', '/api/v1/admin')).toBe(0); // never even asked for admin data
  });

  it('protects every admin page, not just the first one', async () => {
            for (const path of ['/admin/events/new', '/admin/password', '/admin/import', '/admin/events/anything']) {
      mockApi(signedOut());
      const { unmount } = renderAt(path);
      expect(await screen.findByRole('heading', { name: 'Admin sign in' }), path).toBeInTheDocument();
      unmount();
    }
  });

  it('shows a waiting message while the session is being checked', async () => {
    mockApi({ 'GET /api/v1/auth/me': () => new Promise(() => {}) as never });
    renderAt('/admin');
    expect(await screen.findByRole('status')).toHaveTextContent('Checking your session');
  });

  it('turns away a signed-in person who is not an admin, without loading any admin data', async () => {
    const api = mockApi({ ...signedIn('user'), ...eventsList });
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeInTheDocument();
    expect(api.countOf('GET', '/api/v1/admin')).toBe(0);
  });

  it('shows the admin menu to an admin, with their email', async () => {
    mockApi({ ...signedIn(), ...eventsList });
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Admin' });
    expect(nav).toHaveTextContent('Events');
    expect(nav).toHaveTextContent('Add event');
        expect(nav).toHaveTextContent('Import');
    expect(nav).toHaveTextContent('Password');
    expect(screen.getByText(ADMIN.email)).toBeInTheDocument();
  });

  it('signs out, then no longer lets the admin area open', async () => {
    const api = mockApi({ ...signedIn(), ...eventsList, 'POST /api/v1/auth/logout': { status: 204 } });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/auth/logout')).toBe(1);
  });

  it('signs out on this screen even if the server cannot be reached', async () => {
    mockApi({ ...signedIn(), ...eventsList, 'POST /api/v1/auth/logout': new TypeError('offline') });
    const { user } = renderAt('/admin');
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
  });

  it('shows a friendly page for addresses that do not exist', async () => {
    mockApi({ ...signedIn(), ...eventsList });
    for (const path of ['/nope', '/admin/nope']) {
      const { unmount } = renderAt(path);
      expect(await screen.findByRole('heading', { name: 'Nothing here' }), path).toBeInTheDocument();
      unmount();
    }
  });
});