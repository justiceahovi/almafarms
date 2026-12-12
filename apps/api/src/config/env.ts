import { z } from 'zod';

const keySchema = z
  .string()
  .refine((value) => Buffer.from(value, 'base64').length === 32, 'must be 32 bytes in base64');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    APP_VERSION: z.string().default('dev'),
    /** Signs access tokens and one-time code hashes. Changing it signs everyone out. */
    AUTH_SECRET: keySchema,
    /** Encrypts two-factor secrets in the database. Losing it means resetting all staff access. */
    ENCRYPTION_KEY: keySchema,
    /**
     * "console" prints codes in the API log and returns them to the app, for development.
     * "none" turns off everything that needs an SMS, until a real provider is added.
     */
    SMS_PROVIDER: z.enum(['console', 'none']).default('none'),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.SMS_PROVIDER !== 'console', {
    path: ['SMS_PROVIDER'],
    message: '"console" reveals one-time codes and is refused in production',
  });

export type Env = z.infer<typeof envSchema>;

/** Stops the process at start-up when a setting is missing. Reports names only, never values. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n  ${problems.join('\n  ')}`);
  }
  return result.data;
}
