import { vi } from 'vitest';

export interface MockRequest {
  method: string;
  path: string; // with query string
  pathname: string;
  query: URLSearchParams;
  body: any;
  init?: RequestInit;
}
export type Reply = { status?: number; body?: unknown } | Error;
type Route = Reply | ((req: MockRequest) => Reply);

/** The tail end of the path, like ":id", matches anything */
function matches(pattern: string, actual: string) {
  const p = pattern.split('/');
  const a = actual.split('/');
  return p.length === a.length && p.every((seg, i) => seg.startsWith(':') || seg === a[i]);
}

/**
 * Replaces fetch with a fake API. Keys look like "GET /api/v1/admin/events/:id".
 * Anything the test did not plan for fails loudly.
 */
export function mockApi(routes: Record<string, Route>) {
  const calls: MockRequest[] = [];

  const fn = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const req: MockRequest = {
      method,
      path: url.pathname + url.search,
      pathname: url.pathname,
      query: url.searchParams,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      init,
    };
    calls.push(req);

    const key = Object.keys(routes).find((k) => {
      const [m, p] = k.split(' ') as [string, string];
      return m === method && matches(p, url.pathname);
    });
    if (!key) throw new Error(`Unplanned request: ${method} ${url.pathname}`);

    const route = routes[key]!;
    const reply = typeof route === 'function' ? route(req) : route;
    if (reply instanceof Error) throw reply;
    const status = reply.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (reply.body === undefined) throw new Error('no body');
        return reply.body;
      },
    } as Response;
  });

  vi.stubGlobal('fetch', fn);
  return { calls, fn, countOf: (method: string, pathPrefix: string) => calls.filter((c) => c.method === method && c.pathname.startsWith(pathPrefix)).length };
}

export const ID = '11111111-1111-4111-8111-111111111111';

export const adminEvent = (o: Record<string, unknown> = {}) => ({
  id: ID,
  title: 'Owambe Nights Live',
  category: 'owambe',
  city: 'lagos',
  area: 'Ikeja',
  venue: 'Grand Pavilion Hall',
  startsAt: '2026-12-19T18:00:00.000Z', // 7 PM in Lagos
  priceMin: 25000,
  priceMax: 150000,
  ticketUrl: 'https://example.com/t/1',
  featured: false,
  status: 'approved',
  source: 'manual',
  ...o,
});

export const ADMIN = { id: 'u1', email: 'boss@example.com', role: 'admin' };

/** The routes every signed-in admin screen needs */
export const signedIn = (role: 'admin' | 'user' = 'admin') => ({
  'GET /api/v1/auth/me': { body: { user: { ...ADMIN, role } } },
});
export const signedOut = () => ({
  'GET /api/v1/auth/me': { status: 401, body: { error: 'Not signed in' } },
});