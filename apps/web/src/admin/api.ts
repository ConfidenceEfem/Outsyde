import type { z } from 'zod';

const API_BASE: string = import.meta.env.VITE_API_URL ?? '';

export interface FieldIssue {
  path: string;
  message: string;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly issues: FieldIssue[];
  constructor(message: string, status: number, issues: FieldIssue[] = []) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}

export type Requester = (method: string, path: string, body?: unknown) => Promise<unknown>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function readIssues(value: unknown): FieldIssue[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((i) =>
    isRecord(i) && typeof i.path === 'string' && typeof i.message === 'string'
      ? [{ path: i.path, message: i.message }]
      : [],
  );
}

/**
 * Talks to the API as the signed-in person. The browser attaches the session cookie by itself;
 * this code never sees or stores it. A 401 means the session ended, so the caller is told.
 */
export function createRequester(onSessionEnded: () => void): Requester {
  return async (method, path, body) => {
    let res: Response;
    try {
      res = await fetch(`${API_BASE}/api/v1${path}`, {
        method,
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiRequestError('Could not reach the server. Check your connection and try again.', 0);
    }

    if (res.status === 204) return undefined;

    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      if (res.status === 401) onSessionEnded();
      const message = isRecord(data) && typeof data.error === 'string' ? data.error : 'Something went wrong.';
      throw new ApiRequestError(message, res.status, isRecord(data) ? readIssues(data.issues) : []);
    }
    return data;
  };
}

/** Checks a response has the shape we expect before the screens use it */
export function expectShape<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new ApiRequestError('The server sent something we could not read.', 200);
  return result.data;
}