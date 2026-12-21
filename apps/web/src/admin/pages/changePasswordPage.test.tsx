import { screen } from '@testing-library/react';
import { mockApi, signedIn } from '../../test/mockApi';
import { renderAt } from '../../test/render';

afterEach(() => vi.unstubAllGlobals());

type User = ReturnType<typeof renderAt>['user'];

async function fill(user: User, current: string, next: string, again: string) {
  const currentBox = await screen.findByLabelText('Current password');
  if (current) await user.type(currentBox, current);
  if (next) await user.type(screen.getByLabelText('New password'), next);
  if (again) await user.type(screen.getByLabelText('New password again'), again);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('ChangePasswordPage', () => {
  it('changes the password and clears the boxes', async () => {
    const api = mockApi({ ...signedIn(), 'POST /api/v1/auth/change-password': { status: 204 } });
    const { user } = renderAt('/admin/password');
    await fill(user, 'old-password-123', 'a-much-better-password', 'a-much-better-password');

    expect(await screen.findByRole('status')).toHaveTextContent('Password changed');
    expect(api.calls.find((c) => c.method === 'POST')!.body).toEqual({
      currentPassword: 'old-password-123',
      newPassword: 'a-much-better-password',
    });
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
  });

  it('checks the new password before sending anything', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/password');
    await fill(user, 'old-password-123', 'short', 'different');
    expect(screen.getByText('Use at least 12 characters')).toBeInTheDocument();
    expect(screen.getByText('The two passwords do not match')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/auth')).toBe(0);
  });

  it('asks for the current password, and refuses reusing it', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/password');
    await fill(user, '', 'a-much-better-password', 'a-much-better-password');
    expect(screen.getByText('Enter your current password')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/auth')).toBe(0);
  });

  it('refuses a new password that matches the old one', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/password');
    await fill(user, 'same-password-123', 'same-password-123', 'same-password-123');
    expect(screen.getByText('Choose a different password')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/auth')).toBe(0);
  });

  it('points at the current-password box when it is wrong', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/auth/change-password': { status: 400, body: { error: 'Current password is incorrect' } } });
    const { user } = renderAt('/admin/password');
    await fill(user, 'wrong-password-1', 'a-much-better-password', 'a-much-better-password');
    expect(await screen.findByText('That is not your current password')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows other problems plainly', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/auth/change-password': new TypeError('offline') });
    const { user } = renderAt('/admin/password');
    await fill(user, 'old-password-123', 'a-much-better-password', 'a-much-better-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });

  it('hides what is typed', async () => {
    mockApi(signedIn());
    renderAt('/admin/password');
    for (const label of ['Current password', 'New password', 'New password again']) {
      expect(await screen.findByLabelText(label)).toHaveAttribute('type', 'password');
    }
  });
});