import { z } from 'zod';
import { ApiRequestError, createRequester, expectShape } from './api';
import { mockApi } from '../test/mockApi';

afterEach(() => vi.unstubAllGlobals());

describe('createRequester', () => {
  it('sends the session cookie along and asks for JSON', async () => {
    const api = mockApi({ 'GET /api/v1/things': { body: { ok: true } } });
    const result = await createRequester(() => {})('GET', '/things');
    expect(result).toEqual({ ok: true });
    const init = api.calls[0]!.init!;
    expect(init.credentials).toBe('include');
    expect(init.headers).toEqual({ Accept: 'application/json' });
    expect(init.body).toBeUndefined();
  });

  it('sends a body as JSON', async () => {
    const api = mockApi({ 'POST /api/v1/things': { status: 201, body: { id: 1 } } });
    await createRequester(() => {})('POST', '/things', { name: 'x' });
    expect(api.calls[0]!.init!.headers).toEqual({ Accept: 'application/json', 'Content-Type': 'application/json' });
    expect(api.calls[0]!.body).toEqual({ name: 'x' });
  });

  it('returns nothing for an empty answer', async () => {
    mockApi({ 'DELETE /api/v1/things/:id': { status: 204 } });
    expect(await createRequester(() => {})('DELETE', '/things/1')).toBeUndefined();
  });

  it('tells the app when the session has ended', async () => {
    mockApi({ 'GET /api/v1/things': { status: 401, body: { error: 'Not signed in' } } });
    const ended = vi.fn();
    await expect(createRequester(ended)('GET', '/things')).rejects.toMatchObject({ status: 401, message: 'Not signed in' });
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('does not treat other errors as a signed-out session', async () => {
    mockApi({ 'GET /api/v1/things': { status: 403, body: { error: 'Forbidden' } } });
    const ended = vi.fn();
    await expect(createRequester(ended)('GET', '/things')).rejects.toMatchObject({ status: 403 });
    expect(ended).not.toHaveBeenCalled();
  });

  it('passes on the details of a rejected form', async () => {
    mockApi({
      'POST /api/v1/things': {
        status: 400,
        body: { error: 'Invalid request', issues: [{ path: 'title', message: 'Too short' }, { nope: 1 }, 'junk'] },
      },
    });
    const err = await createRequester(() => {})('POST', '/things', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect((err as ApiRequestError).issues).toEqual([{ path: 'title', message: 'Too short' }]);
  });

  it('copes with an error that is not JSON', async () => {
    mockApi({ 'GET /api/v1/things': { status: 502 } });
    await expect(createRequester(() => {})('GET', '/things')).rejects.toMatchObject({
      status: 502,
      message: 'Something went wrong.',
    });
  });

  it('explains a network failure plainly', async () => {
    mockApi({ 'GET /api/v1/things': new TypeError('Failed to fetch') });
    await expect(createRequester(() => {})('GET', '/things')).rejects.toMatchObject({ status: 0 });
  });
});

describe('expectShape', () => {
  it('returns good data and refuses anything else', () => {
    const schema = z.object({ n: z.number() });
    expect(expectShape(schema, { n: 1 })).toEqual({ n: 1 });
    expect(() => expectShape(schema, { n: 'x' })).toThrow(/could not read/);
    expect(() => expectShape(schema, null)).toThrow(ApiRequestError);
  });
});