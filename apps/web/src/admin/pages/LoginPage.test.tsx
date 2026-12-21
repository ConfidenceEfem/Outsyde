import { screen, waitFor } from '@testing-library/react';
import { safeNext } from './LoginPage';
import { ADMIN, ID, adminEvent, mockApi, signedIn, signedOut } from '../../test/mockApi';
import { renderAt } from '../../test/render';

afterEach(() => vi.unstubAllGlobals());

const eventsList = { 'GET /api/v1/admin/events': { body: { events: [adminEvent()], total: 1 } } };

async function fillAndSubmit(user: ReturnType<typeof renderAt>['user'], email: string, password: string) {
  if (email) await user.type(await screen.findByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('LoginPage', () => {
  it('shows the form to someone who is signed out', async () => {
    mockApi(signedOut());
    renderAt('/admin/login');
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
  });

  it('signs in and opens the dashboard', async () => {
    const api = mockApi({
      ...signedOut(),
      'POST /api/v1/auth/login': { body: { user: ADMIN } },
      ...eventsList,
    });
    const { user } = renderAt('/admin/login');
    await fillAndSubmit(user, '  boss@example.com ', 'my-long-password-1');

    expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();
    const login = api.calls.find((c) => c.pathname === '/api/v1/auth/login')!;
    expect(login.body).toEqual({ email: 'boss@example.com', password: 'my-long-password-1' });
    expect(login.init?.credentials).toBe('include');
  });

  it('gives one vague message for a wrong email or password, and clears the password', async () => {
    mockApi({ ...signedOut(), 'POST /api/v1/auth/login': { status: 401, body: { error: 'Invalid email or password' } } });
    const { user } = renderAt('/admin/login');
    await fillAndSubmit(user, 'boss@example.com', 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('That email and password do not match.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByLabelText('Email')).toHaveValue('boss@example.com');
  });

  it('asks for both fields without contacting the server', async () => {
    const api = mockApi(signedOut());
    const { user } = renderAt('/admin/login');
    await fillAndSubmit(user, 'boss@example.com', '');
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email and password.');
    expect(api.countOf('POST', '/api/v1/auth/login')).toBe(0);
  });

  it('explains when there have been too many attempts', async () => {
    mockApi({ ...signedOut(), 'POST /api/v1/auth/login': { status: 429, body: { error: 'Rate limit exceeded' } } });
    const { user } = renderAt('/admin/login');
    await fillAndSubmit(user, 'boss@example.com', 'whatever-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  });

  it('explains a network problem', async () => {
    mockApi({ ...signedOut(), 'POST /api/v1/auth/login': new TypeError('Failed to fetch') });
    const { user } = renderAt('/admin/login');
    await fillAndSubmit(user, 'boss@example.com', 'whatever-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });

  it('does not allow a second submit while signing in', async () => {
    let release: () => void = () => {};
    const api = mockApi({
      ...signedOut(),
      'POST /api/v1/auth/login': () => {
        throw new Error('replaced below');
      },
    });
    api.fn.mockImplementation(async (input: string, init?: RequestInit) => {
      const url = new URL(input, 'http://localhost');
      if (url.pathname === '/api/v1/auth/me') return { ok: false, status: 401, json: async () => ({ error: 'x' }) } as Response;
      await new Promise<void>((resolve) => (release = resolve));
      return { ok: false, status: 401, json: async () => ({ error: 'x' }) } as Response;
    });
    const { user } = renderAt('/admin/login');
    await user.type(await screen.findByLabelText('Email'), 'boss@example.com');
    await user.type(screen.getByLabelText('Password'), 'whatever-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled();
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled());
  });

  it('sends someone who is already signed in straight to the dashboard', async () => {
    mockApi({ ...signedIn(), ...eventsList });
    renderAt('/admin/login');
    expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();
  });

  it('takes you back to the page you were heading to after signing in', async () => {
    mockApi({
      ...signedOut(),
      'POST /api/v1/auth/login': { body: { user: ADMIN } },
      ...eventsList,
      [`GET /api/v1/admin/events/${ID}`]: { body: { event: adminEvent() } },
    });
    const { user } = renderAt(`/admin/events/${ID}`);
    await fillAndSubmit(user, 'boss@example.com', 'my-long-password-1');
    expect(await screen.findByRole('heading', { name: 'Edit event' })).toBeInTheDocument();
  });
});

describe('safeNext', () => {
  it('only ever returns places inside the admin area', () => {
    expect(safeNext({ from: '/admin/events/new' })).toBe('/admin/events/new');
    expect(safeNext({ from: '/admin' })).toBe('/admin');
    for (const bad of [
      'https://evil.example',
      '//evil.example',
      '/admin//evil.example',
      '/admin\\evil',
      '/elsewhere',
      '/admin/login',
      '',
      42,
      null,
      undefined,
    ]) {
      expect(safeNext({ from: bad }), String(bad)).toBe('/admin');
    }
    expect(safeNext(null)).toBe('/admin');
    expect(safeNext(undefined)).toBe('/admin');
  });
});