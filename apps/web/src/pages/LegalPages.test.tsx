import { screen } from '@testing-library/react';
import { mockApi } from '../test/mockApi';
import { renderAt } from '../test/render';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Privacy Policy', () => {
  it('opens at /privacy without asking the server anything', async () => {
    const api = mockApi({});
    renderAt('/privacy');
    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('says what is collected, and promises only what the app really does', async () => {
    mockApi({});
    renderAt('/privacy');
    await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' });
    expect(screen.getByText(/Your email address is never shown\./)).toBeInTheDocument();
    expect(screen.getByText(/do not use advertising or tracking cookies/)).toBeInTheDocument();
    expect(screen.getByText(/ask us to\s+delete it at any time/)).toBeInTheDocument();
    for (const section of ['What we collect', 'Why we use it', 'Who else handles it', 'How long we keep it', 'Your choices']) {
      expect(screen.getByRole('heading', { level: 2, name: section })).toBeInTheDocument();
    }
    expect(screen.getByText(/Nigeria Data Protection Commission/)).toBeInTheDocument();
  });

  it('shows the contact email when it is configured', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', 'hello@outsyde.example');
    mockApi({});
    renderAt('/privacy');
    const link = await screen.findByRole('link', { name: 'hello@outsyde.example' });
    expect(link).toHaveAttribute('href', 'mailto:hello@outsyde.example');
  });

  it('does not show a broken email link when none is configured', async () => {
    vi.stubEnv('VITE_CONTACT_EMAIL', '');
    mockApi({});
    renderAt('/privacy');
    await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' });
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(screen.getByText(/contact address we are adding/)).toBeInTheDocument();
  });

  it('links onward to the other pages', async () => {
    mockApi({});
    renderAt('/privacy');
    const nav = await screen.findByRole('navigation', { name: 'Legal' });
    expect(nav).toHaveTextContent('Back to events');
    expect(screen.getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/');
  });
});

describe('Terms of use', () => {
  it('opens at /terms and covers the essentials', async () => {
    const api = mockApi({});
    renderAt('/terms');
    expect(await screen.findByRole('heading', { level: 1, name: 'Terms of use' })).toBeInTheDocument();
    for (const section of ['What OutSyde is', 'Event details can change', 'If you submit an event', 'Our responsibility']) {
      expect(screen.getByRole('heading', { level: 2, name: section })).toBeInTheDocument();
    }
    expect(screen.getByText(/We do not sell tickets/)).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('links to the privacy policy', async () => {
    mockApi({});
    renderAt('/terms');
    expect(await screen.findByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
  });
});