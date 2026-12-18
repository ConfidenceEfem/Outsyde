import { describe, expect, it } from 'vitest';
import { assertTestDatabase } from './helpers.js';

describe('test database guard', () => {
  it('accepts a database whose name ends in _test', () => {
    const url = 'postgresql://u:p@localhost:5432/outsyde_test';
    expect(assertTestDatabase(url)).toBe(url);
  });

  it('refuses a development or production database', () => {
    expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/outsyde_dev')).toThrow(/_test/);
    expect(() => assertTestDatabase('postgresql://u:p@host/neondb?sslmode=require')).toThrow(/_test/);
  });

  it('refuses to run with no database configured', () => {
    expect(() => assertTestDatabase(undefined)).toThrow(/DATABASE_URL/);
  });
});