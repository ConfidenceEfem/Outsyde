import { describe, expect, it } from 'vitest';
import { generatePassword, hashPassword, needsRehash, verifyPassword } from '../src/auth/password.js';
import { FAST_HASH } from './helpers.js';

describe('passwords', () => {
  it('accepts the right password and rejects a wrong one', async () => {
    const stored = await hashPassword('correct-horse-battery', FAST_HASH);
    expect(await verifyPassword('correct-horse-battery', stored)).toBe(true);
    expect(await verifyPassword('correct-horse-batterz', stored)).toBe(false);
    expect(await verifyPassword('', stored)).toBe(false);
  });

  it('never stores the password itself', async () => {
    const stored = await hashPassword('correct-horse-battery', FAST_HASH);
    expect(stored).not.toContain('correct-horse-battery');
    expect(stored.startsWith('scrypt$')).toBe(true);
  });

  it('gives the same password a different hash each time (random salt)', async () => {
    const a = await hashPassword('same-password-123', FAST_HASH);
    const b = await hashPassword('same-password-123', FAST_HASH);
    expect(a).not.toBe(b);
    expect(await verifyPassword('same-password-123', a)).toBe(true);
    expect(await verifyPassword('same-password-123', b)).toBe(true);
  });

  it('treats equivalent unicode spellings as the same password', async () => {
    const stored = await hashPassword('caf\u00e9-password-1', FAST_HASH);
    expect(await verifyPassword('cafe\u0301-password-1', stored)).toBe(true);
  });

  it('refuses damaged or hostile stored values instead of crashing', async () => {
    for (const bad of [
      '',
      'plaintext',
      'scrypt$1$2$3',
      'bcrypt$32768$8$3$AAAA$AAAA',
      'scrypt$999999999$8$3$AAAA$AAAA', // absurd memory cost
      'scrypt$32768$8$3$AAAA$AAAA', // wrong hash length
      'scrypt$1000$8$1$AAAA$AAAA', // not a power of two
    ]) {
      expect(await verifyPassword('anything', bad), bad).toBe(false);
    }
  });

  it('flags weaker settings for an upgrade', async () => {
    expect(needsRehash(await hashPassword('x-password-12345', FAST_HASH))).toBe(true);
    expect(needsRehash('garbage')).toBe(true);
  });

  it('generates long random passwords', () => {
    const a = generatePassword();
    expect(a.length).toBeGreaterThanOrEqual(20);
    expect(generatePassword()).not.toBe(a);
  });
});