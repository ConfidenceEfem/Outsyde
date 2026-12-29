import dotenv from 'dotenv';
import { ZodError, z } from 'zod';

// Tests read .env.test so they can never touch your development data
dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env' });

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
    DATABASE_URL: z.string().url().optional(),
    /** How many servers sit in front of this one (hosting platforms usually add one) */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    const problem = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });

    if (!env.DATABASE_URL) problem('DATABASE_URL', 'is required in production');

    const origin = new URL(env.CORS_ORIGIN);
    if (origin.protocol !== 'https:') problem('CORS_ORIGIN', 'must start with https:// in production');
    if (['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
      problem('CORS_ORIGIN', 'must be your real website address, not localhost');
    }
    if (origin.pathname !== '/' || origin.search || origin.hash) {
      problem('CORS_ORIGIN', 'must be only the address, like https://yourdomain.com, with nothing after it');
    }
  })
  // "https://site.com/" and "https://site.com" are the same website, so use one form
  .transform((env) => ({ ...env, CORS_ORIGIN: new URL(env.CORS_ORIGIN).origin }));

export type Config = z.output<typeof schema>;

export function loadConfig(env: Record<string, string | undefined>): Config {
  return schema.parse(env);
}

function load(): Config {
  try {
    return loadConfig(process.env);
  } catch (err) {
    if (err instanceof ZodError) {
      const lines = err.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
      console.error(`The server cannot start because of a settings problem:\n${lines}`);
      process.exit(1);
    }
    throw err;
  }
}

// Stops the server at startup if the settings are wrong, instead of failing later
export const config = load();