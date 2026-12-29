import { fireEvent, screen } from '@testing-library/react';
import { mockApi } from '../test/mockApi';
import { renderAt } from '../test/render';

afterEach(() => vi.unstubAllGlobals());

type User = ReturnType<typeof renderAt>['user'];
const ACCEPTED = { status: 202, body: { message: 'Thank you. We will review your event before it appears on the site.' } };

async function fillValid(user: User, over: { ticketUrl?: string; startsAt?: string } = {}) {
  await user.type(await screen.findByLabelText('Event name'), '  Community Cookout ');
  await user.selectOptions(screen.getByLabelText('Type'), 'food');
  await user.selectOptions(screen.getByLabelText('City'), 'abuja');
  await user.type(screen.getByLabelText('Venue'), 'Rooftop 21');
  await user.type(screen.getByLabelText('Area'), 'Wuse II');
  fireEvent.change(screen.getByLabelText('Starts'), { target: { value: over.startsAt ?? '2099-12-20T20:00' } });
  await user.clear(screen.getByLabelText('Lowest ticket price (₦)'));
  await user.type(screen.getByLabelText('Lowest ticket price (₦)'), '8000');
  await user.type(screen.getByLabelText('Ticket link'), over.ticketUrl ?? 'https://example.com/tickets/cookout');
  await user.type(screen.getByLabelText('Your email'), ' organizer@example.com ');
  await user.click(screen.getByLabelText(/I agree that OutSyde can use these details/));
}

describe('SubmitEventPage', () => {
  it('sends the event for review and thanks the organizer', async () => {
    const api = mockApi({ 'POST /api/v1/submissions': ACCEPTED });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));

    expect(await screen.findByRole('heading', { name: 'Thank you' })).toBeInTheDocument();
    expect(screen.getByText(/We will review your event/)).toBeInTheDocument();
    expect(api.calls.find((c) => c.method === 'POST')!.body).toEqual({
      title: 'Community Cookout',
      category: 'food',
      city: 'abuja',
      area: 'Wuse II',
      venue: 'Rooftop 21',
      startsAt: '2099-12-20T20:00:00+01:00',
      ticketUrl: 'https://example.com/tickets/cookout',
      priceMin: 8000,
      submitterEmail: 'organizer@example.com',
      consent: true,
    });
  });

  it('never sends a status or featured choice, and offers none', async () => {
    const api = mockApi({ 'POST /api/v1/submissions': ACCEPTED });
    const { user } = renderAt('/submit');
    await fillValid(user);
    expect(screen.queryByLabelText('Visibility')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Show in the featured slider')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    await screen.findByRole('heading', { name: 'Thank you' });
    const body = api.calls.find((c) => c.method === 'POST')!.body;
    for (const forbidden of ['status', 'featured', 'source', 'id', 'website']) expect(body).not.toHaveProperty(forbidden);
  });

  it('does not ask the server who is signed in, since it is public', async () => {
    const api = mockApi({ 'POST /api/v1/submissions': ACCEPTED });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(api.calls.some((c) => c.pathname.includes('/auth/'))).toBe(false);
  });

  it('lets the organizer submit another event with an empty form', async () => {
    mockApi({ 'POST /api/v1/submissions': ACCEPTED });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    await user.click(await screen.findByRole('button', { name: 'Submit another event' }));
    expect(screen.getByLabelText('Event name')).toHaveValue('');
    expect(screen.getByLabelText('Your email')).toHaveValue('');
    expect(screen.getByLabelText(/I agree that OutSyde can use these details/)).not.toBeChecked();
  });

  it('shows what is missing and sends nothing', async () => {
    const api = mockApi({});
    const { user } = renderAt('/submit');
    await user.click(await screen.findByRole('button', { name: 'Submit event' }));
    expect(screen.getByText('Enter at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Please tick the box to continue')).toBeInTheDocument();
    expect(screen.getByLabelText('Event name')).toHaveFocus();
    expect(api.countOf('POST', '/api/v1/submissions')).toBe(0);
  });

  it('refuses an event that is not in the future', async () => {
    const api = mockApi({});
    const { user } = renderAt('/submit');
    await fillValid(user, { startsAt: '2020-01-01T20:00' });
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    expect(screen.getByText('The event must be in the future')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/submissions')).toBe(0);
  });

  it('refuses a bad email, a missing tick, and an unsafe ticket link', async () => {
    const api = mockApi({});
    const { user } = renderAt('/submit');
    await fillValid(user, { ticketUrl: 'javascript:alert(1)' });
    await user.clear(screen.getByLabelText('Your email'));
    await user.type(screen.getByLabelText('Your email'), 'not-an-email');
    await user.click(screen.getByLabelText(/I agree that OutSyde can use these details/));
    await user.click(screen.getByRole('button', { name: 'Submit event' }));

    expect(screen.getByText('Enter a full link starting with https://')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Please tick the box to continue')).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/submissions')).toBe(0);
  });

  it('has a hidden trap box that people and screen readers never meet', async () => {
    mockApi({});
    renderAt('/submit');
    await screen.findByLabelText('Event name');
    const trap = document.querySelector('input[name="website"]') as HTMLInputElement;
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(trap).toHaveAttribute('tabindex', '-1');
    expect(trap).toHaveAttribute('autocomplete', 'off');
  });

  it('passes on whatever a bot typed into the trap, so the server can ignore it', async () => {
    const api = mockApi({ 'POST /api/v1/submissions': ACCEPTED });
    const { user } = renderAt('/submit');
    await fillValid(user);
    const trap = document.querySelector('input[name="website"]') as HTMLInputElement;
    fireEvent.change(trap, { target: { value: 'http://spam.example' } });
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(api.calls.find((c) => c.method === 'POST')!.body.website).toBe('http://spam.example');
  });

  it('shows the server\'s complaints next to the right fields', async () => {
    mockApi({
      'POST /api/v1/submissions': {
        status: 400,
        body: { error: 'Invalid request', issues: [{ path: 'startsAt', message: 'That is too far ahead' }] },
      },
    });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    expect(await screen.findByText('That is too far ahead')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Some details need fixing');
  });

  it('shows plain messages when there are too many submissions or the queue is full', async () => {
    mockApi({
      'POST /api/v1/submissions': { status: 429, body: { error: 'You already have several events waiting for review. Please wait until they have been reviewed.' } },
    });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already have several events waiting');
    // and what was typed is still there
    expect(screen.getByLabelText('Event name')).toHaveValue('  Community Cookout ');
  });

  it('explains a network problem', async () => {
    mockApi({ 'POST /api/v1/submissions': new TypeError('offline') });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });

  it('cannot be sent twice at once', async () => {
    let release: () => void = () => {};
    let posts = 0;
    const api = mockApi({});
    api.fn.mockImplementation(async () => {
      posts += 1;
      await new Promise<void>((resolve) => (release = resolve));
      return { ok: true, status: 202, json: async () => ACCEPTED.body } as Response;
    });
    const { user } = renderAt('/submit');
    await fillValid(user);
    await user.click(screen.getByRole('button', { name: 'Submit event' }));
    const sending = await screen.findByRole('button', { name: 'Sending…' });
    expect(sending).toBeDisabled();
    fireEvent.submit(sending.closest('form')!);
    release();
    await screen.findByRole('heading', { name: 'Thank you' });
    expect(posts).toBe(1);
  });
  
  it('links to the privacy policy next to the consent box', async () => {
    mockApi({});
    renderAt('/submit');
    expect(await screen.findByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy');
  });
});