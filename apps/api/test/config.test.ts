import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { loadConfig } from '../src/config.js';

const prod = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://user:pass@db.example.com/outsyde',
  CORS_ORIGIN: 'https://outsyde.example',
};

function problems(env: Record<string, string | undefined>) {
  try {
    loadConfig(env);
    return [];
  } catch (err) {
    if (err instanceof ZodError) return err.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw err;
  }
}

describe('configuration', () => {
  it('has safe defaults for development', () => {
    expect(loadConfig({})).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      CORS_ORIGIN: 'http://localhost:5173',
      TRUST_PROXY_HOPS: 1,
    });
  });

  it('accepts a complete production setup', () => {
    expect(loadConfig(prod)).toMatchObject({ NODE_ENV: 'production', CORS_ORIGIN: 'https://outsyde.example' });
  });

  it('reads the port and proxy count from the environment', () => {
    expect(loadConfig({ ...prod, PORT: '8080', TRUST_PROXY_HOPS: '2' })).toMatchObject({ PORT: 8080, TRUST_PROXY_HOPS: 2 });
  });

  it('treats a trailing slash on the website address as the same address', () => {
    expect(loadConfig({ ...prod, CORS_ORIGIN: 'https://outsyde.example/' }).CORS_ORIGIN).toBe('https://outsyde.example');
  });

  it('refuses to start in production without a database', () => {
    expect(problems({ ...prod, DATABASE_URL: undefined })).toEqual(['DATABASE_URL: is required in production']);
  });

  it('refuses a website address that is not https in production', () => {
    expect(problems({ ...prod, CORS_ORIGIN: 'http://outsyde.example' })[0]).toMatch(/must start with https/);
  });

  it('refuses localhost in production', () => {
    for (const host of ['https://localhost', 'https://127.0.0.1:5173', 'https://localhost:3000']) {
      expect(problems({ ...prod, CORS_ORIGIN: host }).join(' '), host).toMatch(/not localhost/);
    }
  });

  it('refuses a website address with a path after it', () => {
    for (const bad of ['https://outsyde.example/app', 'https://outsyde.example/?x=1', 'https://outsyde.example/#top']) {
      expect(problems({ ...prod, CORS_ORIGIN: bad }).join(' '), bad).toMatch(/nothing after it/);
    }
  });

  it('reports every problem at once', () => {
    expect(problems({ NODE_ENV: 'production', CORS_ORIGIN: 'http://localhost:5173' }).length).toBeGreaterThanOrEqual(3);
  });

  it('refuses nonsense values', () => {
    expect(problems({ PORT: 'abc' }).length).toBeGreaterThan(0);
    expect(problems({ PORT: '-1' }).length).toBeGreaterThan(0);
    expect(problems({ NODE_ENV: 'staging' }).length).toBeGreaterThan(0);
    expect(problems({ TRUST_PROXY_HOPS: '99' }).length).toBeGreaterThan(0);
    expect(problems({ CORS_ORIGIN: 'not a url' }).length).toBeGreaterThan(0);
  });

  it('does not apply the production rules in development', () => {
    expect(problems({ NODE_ENV: 'development', CORS_ORIGIN: 'http://localhost:5173' })).toEqual([]);
  });
});