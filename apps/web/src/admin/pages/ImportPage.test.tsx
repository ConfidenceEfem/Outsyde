import { fireEvent, screen } from '@testing-library/react';
import { mockApi, signedIn, signedOut, type MockRequest } from '../../test/mockApi';
import { renderAt } from '../../test/render';

afterEach(() => vi.unstubAllGlobals());

type User = ReturnType<typeof renderAt>['user'];

const HEAD = 'Title\tType\tCity\tArea\tVenue\tDate\tTime\tPrice\tTicket Link';
const SHEET = [
  HEAD,
  'Good One\tparty\tLagos\tLekki\tHall A\t20/12/2099\t8pm\t5000\thttps://example.com/1',
  'Bad Night\tparty\tKano\tLekki\tHall B\t20/12/2099\t8pm\t5000\thttps://example.com/2',
  'Fine Two\tfood\tAbuja\tWuse\tHall C\t21/12/2099\t7pm\tfree\thttps://example.com/3',
].join('\n');

const result = (dryRun: boolean, inserted?: number) => ({
  dryRun,
  summary: { total: 3, ready: 2, duplicate: 0, past: 0, invalid: 1, ...(inserted !== undefined ? { inserted } : {}) },
  rows: [
    { row: 1, status: 'ready', title: 'Good One' },
    { row: 2, status: 'invalid', title: 'Bad Night', errors: ['"Kano" is not a city we cover yet'] },
    { row: 3, status: 'ready', title: 'Fine Two' },
  ],
});

const importRoute = (req: MockRequest) => ({ body: req.body.dryRun ? result(true) : result(false, 2) });

async function paste(user: User, text: string) {
  const box = await screen.findByLabelText('Your spreadsheet');
  await user.click(box);
  await user.paste(text);
}

describe('ImportPage', () => {
  it('is only for admins', async () => {
    const api = mockApi(signedOut());
    renderAt('/admin/import');
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
    expect(api.countOf('POST', '/api/v1/admin')).toBe(0);
  });

  it('checks a pasted spreadsheet and shows what is ready and what needs fixing', async () => {
    const api = mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': importRoute });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));

    expect(await screen.findByRole('heading', { name: '2 of 3 events are ready' })).toBeInTheDocument();
    expect(screen.getByText('1 with problems')).toBeInTheDocument();
    // the bad row is the 3rd row of the sheet (the heading is row 1)
    expect(screen.getByText('Row 3: Bad Night')).toBeInTheDocument();
    expect(screen.getByText('"Kano" is not a city we cover yet')).toBeInTheDocument();

    const check = api.calls.find((c) => c.pathname.endsWith('/events/import'))!;
    expect(check.body.dryRun).toBe(true);
    expect(check.body.rows).toHaveLength(3);
    expect(check.body.rows[0]).toMatchObject({ Title: 'Good One', City: 'Lagos', Price: '5000' });
    expect(api.calls.filter((c) => c.method === 'POST' && c.body?.dryRun === false)).toHaveLength(0); // nothing saved yet
  });

  it('imports after checking, and tells you what happened', async () => {
    const api = mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': importRoute });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    await user.click(await screen.findByRole('button', { name: 'Import 2 events' }));

    expect(await screen.findByText('Imported 2 events')).toBeInTheDocument();
    expect(screen.getByText(/Skipped 0 already listed, 0 already past and 1 with problems/)).toBeInTheDocument();
    const save = api.calls.filter((c) => c.pathname.endsWith('/events/import')).at(-1)!;
    expect(save.body).toMatchObject({ dryRun: false, publish: true });
    expect(screen.getByLabelText('Your spreadsheet')).toHaveValue('');
    expect(screen.queryByRole('button', { name: /Import \d+ events/ })).not.toBeInTheDocument();
  });

  it('can keep the imported events waiting for approval', async () => {
    const api = mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': importRoute });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    await user.click(await screen.findByLabelText('Put them on the site straight away'));
    expect(screen.getByText(/wait in your Waiting list/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Import 2 events' }));
    await screen.findByText('Imported 2 events');
    expect(api.calls.filter((c) => c.pathname.endsWith('/events/import')).at(-1)!.body.publish).toBe(false);
  });

  it('forgets the check when the text is edited, so only what was checked can be imported', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': importRoute });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    await screen.findByRole('button', { name: 'Import 2 events' });

    await user.type(screen.getByLabelText('Your spreadsheet'), ' extra');
    expect(screen.queryByRole('button', { name: 'Import 2 events' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '2 of 3 events are ready' })).not.toBeInTheDocument();
  });

  it('numbers problem rows by their place in the sheet, even with blank rows between', async () => {
    mockApi({
      ...signedIn(),
      'POST /api/v1/admin/events/import': {
        body: { dryRun: true, summary: { total: 1, ready: 0, duplicate: 0, past: 0, invalid: 1 }, rows: [{ row: 1, status: 'invalid', title: 'Far Down', errors: ['Missing city'] }] },
      },
    });
    const { user } = renderAt('/admin/import');
    await paste(user, `${HEAD}\n\n\n\nFar Down\tparty\t\tLekki\tHall\t20/12/2099\t8pm\t5000\thttps://example.com/x`);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    expect(await screen.findByText('Row 5: Far Down')).toBeInTheDocument();
    expect(screen.getByText(/nothing to import yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Import \d+ events/ })).not.toBeInTheDocument();
  });

  it('explains unusable text without contacting the server', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/import');
    const button = await screen.findByRole('button', { name: 'Check spreadsheet' });
    expect(button).toBeDisabled(); // nothing pasted yet

    await paste(user, 'Title\tDate');
    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the heading row was found');
    expect(api.countOf('POST', '/api/v1/admin')).toBe(0);
  });

  it('reads a chosen file', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': importRoute });
    const { user } = renderAt('/admin/import');
    const input = (await screen.findByLabelText('Choose a file')) as HTMLInputElement;
    await user.upload(input, new File([SHEET], 'events.csv', { type: 'text/csv' }));
    expect(await screen.findByDisplayValue(/Good One/)).toBeInTheDocument();
  });

  it('refuses a file that is far too big', async () => {
    const api = mockApi(signedIn());
    const { user } = renderAt('/admin/import');
    const input = (await screen.findByLabelText('Choose a file')) as HTMLInputElement;
    await user.upload(input, new File(['x'.repeat(1_000_001)], 'huge.csv', { type: 'text/csv' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('too big');
    expect(screen.getByLabelText('Your spreadsheet')).toHaveValue('');
    expect(api.countOf('POST', '/api/v1/admin')).toBe(0);
  });

  it('shows a server problem plainly', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': { status: 500, body: { error: 'Internal server error' } } });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Internal server error');
    expect(screen.queryByRole('button', { name: /Import \d+ events/ })).not.toBeInTheDocument();
  });

  it('sends the admin to sign in again if the session ends', async () => {
    mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': { status: 401, body: { error: 'Not signed in' } } });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    expect(await screen.findByRole('heading', { name: 'Admin sign in' })).toBeInTheDocument();
  });

  it('cannot import twice at once', async () => {
    let release: () => void = () => {};
    let saves = 0;
    const api = mockApi({ ...signedIn(), 'POST /api/v1/admin/events/import': importRoute });
    const original = api.fn.getMockImplementation()!;
    api.fn.mockImplementation(async (input: string, init?: RequestInit) => {
      if (init?.body && JSON.parse(String(init.body)).dryRun === false) {
        saves += 1;
        await new Promise<void>((resolve) => (release = resolve));
        return { ok: true, status: 200, json: async () => result(false, 2) } as Response;
      }
      return original(input, init);
    });
    const { user } = renderAt('/admin/import');
    await paste(user, SHEET);
    await user.click(screen.getByRole('button', { name: 'Check spreadsheet' }));
    await user.click(await screen.findByRole('button', { name: 'Import 2 events' }));
    const importing = await screen.findByRole('button', { name: 'Importing…' });
    expect(importing).toBeDisabled();
    fireEvent.click(importing);
    release();
    await screen.findByText('Imported 2 events');
    expect(saves).toBe(1);
  });

  it('lists the columns it understands', async () => {
    mockApi(signedIn());
    renderAt('/admin/import');
    expect(await screen.findByText(/Title, Type, City, Area, Venue, Date, Time, Price, Ticket Link/)).toBeInTheDocument();
  });
});