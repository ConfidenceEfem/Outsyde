import { buildHeadersFile, normalizeApiOrigin } from '../vite.headers';

describe('normalizeApiOrigin', () => {
  it('returns a clean address', () => {
    expect(normalizeApiOrigin('https://api.outsyde.example')).toBe('https://api.outsyde.example');
    expect(normalizeApiOrigin('https://api.outsyde.example/')).toBe('https://api.outsyde.example');
    expect(normalizeApiOrigin('  https://api.outsyde.example  ')).toBe('https://api.outsyde.example');
    expect(normalizeApiOrigin('https://api.outsyde.example:8443')).toBe('https://api.outsyde.example:8443');
  });

  it('means "the site talks only to itself" when nothing is set', () => {
    expect(normalizeApiOrigin(undefined)).toBeNull();
    expect(normalizeApiOrigin('')).toBeNull();
    expect(normalizeApiOrigin('   ')).toBeNull();
  });

  it('allows plain http only for a local test server', () => {
    expect(normalizeApiOrigin('http://localhost:4000')).toBe('http://localhost:4000');
    expect(normalizeApiOrigin('http://127.0.0.1:4000')).toBe('http://127.0.0.1:4000');
    expect(() => normalizeApiOrigin('http://api.outsyde.example')).toThrow(/https/);
  });

  it('refuses anything else', () => {
    expect(() => normalizeApiOrigin('api.outsyde.example')).toThrow(/not a web address/);
    expect(() => normalizeApiOrigin('https://api.outsyde.example/v1')).toThrow(/nothing after it/);
    expect(() => normalizeApiOrigin('https://api.outsyde.example?x=1')).toThrow(/nothing after it/);
    expect(() => normalizeApiOrigin('javascript:alert(1)')).toThrow(/https/);
    expect(() => normalizeApiOrigin('ftp://files.example')).toThrow(/https/);
  });
});

describe('buildHeadersFile', () => {
  const file = buildHeadersFile('https://api.outsyde.example');
  const csp = file.split('\n').find((l) => l.includes('Content-Security-Policy'))!;

  it('lets the site talk to its API and nobody else', () => {
    expect(csp).toContain("connect-src 'self' https://api.outsyde.example;");
    expect(csp).not.toContain('*');
  });

  it('talks only to itself when there is no separate API address', () => {
    const own = buildHeadersFile(null).split('\n').find((l) => l.includes('Content-Security-Policy'))!;
    expect(own).toContain("connect-src 'self';");
  });

  it('only runs scripts that come from the site itself', () => {
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toContain("script-src 'self' 'unsafe");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-eval/);
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('blocks framing, plugins and injected base tags', () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(file).toContain('X-Frame-Options: DENY');
  });

  it('allows event flyers from any https site but never plain http', () => {
    expect(csp).toContain("img-src 'self' data: https:;");
    expect(csp).not.toMatch(/img-src[^;]*\shttp:/);
  });

  it('adds the usual protective headers', () => {
    expect(file).toContain('X-Content-Type-Options: nosniff');
    expect(file).toContain('Referrer-Policy: strict-origin-when-cross-origin');
    expect(file).toContain('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
  });

  it('keeps search engines out of the admin area and caches built files for a year', () => {
    expect(file).toMatch(/\/admin\n  X-Robots-Tag: noindex, nofollow/);
    expect(file).toMatch(/\/admin\/\*\n  X-Robots-Tag: noindex, nofollow/);
    expect(file).toMatch(/\/assets\/\*\n  Cache-Control: public, max-age=31536000, immutable/);
  });

  it('follows the layout the hosting platform expects: a path line, then indented headers', () => {
    for (const line of file.split('\n').filter((l) => l.trim() !== '')) {
      expect(/^\/\S*$|^  [A-Za-z-]+: .+$/.test(line), line).toBe(true);
    }
  });
});