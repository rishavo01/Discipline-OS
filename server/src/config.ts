import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.string().default('info'),
  APP_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().default('postgresql://discipline_os_user:dev@localhost:5435/discipline_os'),
  SESSION_SECRET: z.string().min(16).default('dev_only_replace_in_production_64_hex_chars_minimum'),
  SESSION_COOKIE_NAME: z.string().default('dos_session'),
  CSRF_COOKIE_NAME: z.string().default('dos_csrf'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  ALLOW_PUBLIC_REGISTRATION: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(7),
  LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  STORAGE_DIR: z.string().default('./storage'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(15),
  OWNER_EMAIL: z.string().email().optional(),
  DEFAULT_TIMEZONE: z.string().default('Asia/Kathmandu'),
});

export type AppConfig = z.infer<typeof envSchema> & {
  resolvedStorageDir: string;
  cookieSecureEffective: boolean;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  if (
    parsed.NODE_ENV === 'production' &&
    parsed.SESSION_SECRET.startsWith('dev_only_')
  ) {
    throw new Error('SESSION_SECRET must be set to a strong random secret in production');
  }
  return {
    ...parsed,
    resolvedStorageDir: path.resolve(parsed.STORAGE_DIR),
    cookieSecureEffective: parsed.NODE_ENV === 'production' ? true : Boolean(parsed.COOKIE_SECURE),
  };
}
