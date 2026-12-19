import type { CookieSerializeOptions } from '@fastify/cookie';
import { config } from '../config.js';

const production = config.NODE_ENV === 'production';

/** In production the __Host- prefix makes browsers refuse the cookie unless it is Secure and site-wide */
export const SESSION_COOKIE = production ? '__Host-outsyde_session' : 'outsyde_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const cookieOptions: CookieSerializeOptions = {
  httpOnly: true, // JavaScript on the page can never read it
  secure: production, // only sent over HTTPS in production
  sameSite: 'lax',
  path: '/',
};