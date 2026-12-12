import { z } from 'zod';

const keySchema = z
  .string()
  .refine((value) => Buffer.from(value, 'base64').length === 32, 'must be 32 bytes in base64');

/** An empty value in a .env file means that it is not set. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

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
    /** Staff need a code from an authenticator app. "off" skips it, for development. */
    STAFF_TWO_FACTOR: z.enum(['on', 'off']).default('on'),
    /** Folder for uploaded ID photos and proofs. Files in it are encrypted with ENCRYPTION_KEY. */
    DOCUMENTS_DIR: z.string().min(1).default('./data/documents'),
    /**
     * "test" makes up the identity result, for development. "none" turns off sending identity
     * checks, until a real provider is added.
     */
    KYC_PROVIDER: z.enum(['test', 'none']).default('none'),
    /** Where the identity provider sends its results. */
    KYC_CALLBACK_URL: z.url().default('http://localhost:4000/v1/kyc/webhook'),
    /** Shared with the identity provider, to prove a result came from it. */
    KYC_WEBHOOK_SECRET: z.string().min(32).optional(),
    /**
     * "expo" sends messages to phones, "console" prints them in the worker's log. With "none"
     * they are only shown in the app.
     */
    PUSH_PROVIDER: z.enum(['expo', 'console', 'none']).default('none'),
    /** Only when the Expo account asks for one to send push messages. */
    EXPO_ACCESS_TOKEN: optional(z.string()),
    /** The same choices for email. "smtp" works with any email provider. */
    EMAIL_PROVIDER: z.enum(['smtp', 'console', 'none']).default('none'),
    /** With the user name and password, such as smtps://user:password@mail.example.com */
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    /** Such as Almafarms <hello@example.com> */
    EMAIL_FROM: optional(z.string()),
  })
  .refine((env) => env.EMAIL_PROVIDER !== 'smtp' || (env.SMTP_URL && env.EMAIL_FROM), {
    path: ['EMAIL_PROVIDER'],
    message: '"smtp" needs SMTP_URL and EMAIL_FROM',
  })
  .refine((env) => env.KYC_PROVIDER === 'none' || env.KYC_WEBHOOK_SECRET !== undefined, {
    path: ['KYC_WEBHOOK_SECRET'],
    message: 'is needed when KYC_PROVIDER is set',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.STAFF_TWO_FACTOR === 'on', {
    path: ['STAFF_TWO_FACTOR'],
    message: '"off" lets staff in with a password alone and is refused in production',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.KYC_PROVIDER !== 'test', {
    path: ['KYC_PROVIDER'],
    message: '"test" makes up identity results and is refused in production',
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
