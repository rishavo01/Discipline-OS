import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';
import { DEFAULT_TIMEZONE } from '@discipline-os/shared';

// Load workspace-local .env first, then monorepo root .env as fallback (without overriding existing env)
dotenv.config();
dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });

const csvList = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.string().default('info'),
  APP_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z
    .string()
    .default('postgresql://discipline_os_user:dev@localhost:5435/discipline_os'),
  CLERK_PUBLISHABLE_KEY: z.string().default(''),
  CLERK_SECRET_KEY: z.string().default(''),
  CLERK_AUTHORIZED_PARTIES: csvList,
  ALLOWED_CLERK_USER_IDS: csvList,
  ALLOWED_OWNER_EMAILS: csvList,
  STORAGE_DIR: z.string().default('./storage'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(15),
  DEFAULT_TIMEZONE: z.string().default(DEFAULT_TIMEZONE),
});

export type AppConfig = z.infer<typeof envSchema> & {
  resolvedStorageDir: string;
  authorizedParties: string[];
  allowedClerkUserIds: string[];
  allowedOwnerEmails: string[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);

  if (parsed.NODE_ENV === 'production') {
    if (!parsed.CLERK_PUBLISHABLE_KEY || !parsed.CLERK_SECRET_KEY) {
      throw new Error(
        'CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY are required in production'
      );
    }
    if (
      parsed.ALLOWED_CLERK_USER_IDS.length === 0 &&
      parsed.ALLOWED_OWNER_EMAILS.length === 0
    ) {
      throw new Error(
        'At least one of ALLOWED_CLERK_USER_IDS or ALLOWED_OWNER_EMAILS must be configured in production to enforce personal account access'
      );
    }
  }

  const authorizedParties =
    parsed.CLERK_AUTHORIZED_PARTIES.length > 0
      ? parsed.CLERK_AUTHORIZED_PARTIES
      : [parsed.APP_URL];

  return {
    ...parsed,
    resolvedStorageDir: path.resolve(parsed.STORAGE_DIR),
    authorizedParties,
    allowedClerkUserIds: parsed.ALLOWED_CLERK_USER_IDS,
    allowedOwnerEmails: parsed.ALLOWED_OWNER_EMAILS.map((e) => e.toLowerCase()),
  };
}
