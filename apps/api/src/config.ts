import dotenv from 'dotenv';
import { z } from 'zod';

// Tests read .env.test so they can never touch your development data
dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env' });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().url().optional(),
});

// Crashes at startup if the environment is misconfigured
export const config = schema.parse(process.env);