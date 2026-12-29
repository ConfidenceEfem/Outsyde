import type { Plugin } from 'vite';

/**
 * Turns VITE_API_URL into a plain address like "https://api.yourdomain.com".
 * Anything that is not https (except a local test server) is refused, so a typo
 * can never quietly weaken the security rules.
 */
export function normalizeApiOrigin(value: string | undefined): string | null {
  const text = (value ?? '').trim();
  if (text === '') return null;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error(`VITE_API_URL is not a web address: "${text}"`);
  }
  const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal)) {
    throw new Error('VITE_API_URL must start with https:// (plain http is only allowed for localhost)');
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('VITE_API_URL must be only the address, like https://api.yourdomain.com, with nothing after it');
  }
  return url.origin;
}

/** The security headers file read by Cloudflare Pages and Netlify */
export function buildHeadersFile(apiOrigin: string | null): string {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "style-src-attr 'unsafe-inline'", // lets the page set styles on elements (poster colours, slider position)
    "img-src 'self' data: https:", // event flyers come from anywhere on the web, over https
    "font-src 'self'",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');

  return `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Cross-Origin-Opener-Policy: same-origin

/admin
  X-Robots-Tag: noindex, nofollow

/admin/*
  X-Robots-Tag: noindex, nofollow

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;
}

/** Adds the headers file to the finished website, built from the same API address the site uses */
export function headersPlugin(apiUrl: string | undefined, contactEmail: string | undefined): Plugin {
  const apiOrigin = normalizeApiOrigin(apiUrl);
  return {
    name: 'outsyde-security-headers',
    apply: 'build',
    buildStart() {
      if (!apiOrigin) this.warn('VITE_API_URL is not set. The website will only be able to talk to itself.');
      if (!contactEmail) this.warn('VITE_CONTACT_EMAIL is not set. The privacy and terms pages will have no contact address.');
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: buildHeadersFile(apiOrigin) });
    },
  };
}