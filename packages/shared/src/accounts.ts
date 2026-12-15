import { z } from 'zod';

export const ROLES = ['investor', 'ops', 'finance', 'super_admin'] as const;
export const STAFF_ROLES = ['ops', 'finance', 'super_admin'] as const;
export const roleSchema = z.enum(ROLES);
export const staffRoleSchema = z.enum(STAFF_ROLES);
export type Role = z.infer<typeof roleSchema>;
export type StaffRole = z.infer<typeof staffRoleSchema>;

export const ROLE_LABELS: Record<Role, string> = {
  investor: 'Investor',
  ops: 'Operations',
  finance: 'Finance',
  super_admin: 'Super admin',
};

export const userStatusSchema = z.enum(['invited', 'active', 'suspended']);
export type UserStatus = z.infer<typeof userStatusSchema>;

/**
 * Turns the ways people write a Ghana mobile number (024 555 0142, +233 24 555 0142,
 * 233245550142) into +233245550142. Returns null for anything else.
 */
export function normalizeGhanaPhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, '');
  const match = /^(?:\+?233|00233|0)([25]\d{8})$/.exec(digits);
  return match ? `+233${match[1]}` : null;
}

export const phoneSchema = z.string().transform((value, context) => {
  const phone = normalizeGhanaPhone(value);
  if (!phone) {
    context.addIssue({ code: 'custom', message: 'Enter a Ghana mobile number' });
    return z.NEVER;
  }
  return phone;
});

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address'));

const COMMON_PASSWORDS = new Set([
  'password12',
  'password123',
  'password1234',
  '1234567890',
  '12345678910',
  '0123456789',
  'qwertyuiop',
  'qwerty12345',
  'iloveyou12',
  'almacarmen',
  'almafarms1',
  'almafarms123',
]);

/** Length over symbol rules: long passwords are stronger and easier to remember. */
export const newPasswordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters')
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()), 'This password is too common')
  .refine((value) => new Set(value).size >= 4, 'This password is too simple');

const existingPasswordSchema = z.string().min(1, 'Enter your password').max(128);
const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code');
const opaqueTokenSchema = z.string().min(20).max(512);

export const signUpSchema = z.object({
  phone: phoneSchema,
  email: emailSchema,
  password: newPasswordSchema,
  // New clients show the notice at submission. Still reject an explicit refusal from older clients.
  acceptTerms: z.literal(true, 'Accept the terms to continue').optional(),
});
export const verifyCodeSchema = z.object({ challengeId: z.uuid(), code: codeSchema });
export const investorSignInSchema = z.object({
  email: emailSchema,
  password: existingPasswordSchema,
});
export const refreshSchema = z.object({ refreshToken: opaqueTokenSchema });
export const passwordResetRequestSchema = z.object({ phone: phoneSchema });
export const passwordResetSchema = verifyCodeSchema.extend({ password: newPasswordSchema });
export const passwordChangeSchema = z.object({
  currentPassword: existingPasswordSchema,
  newPassword: newPasswordSchema,
});

export const staffSignInSchema = z.object({
  email: emailSchema,
  password: existingPasswordSchema,
});
export const staffTwoFactorSchema = z.object({ ticket: z.string().max(2048), code: codeSchema });
export const inviteTokenSchema = z.object({ token: opaqueTokenSchema });
export const acceptInviteSchema = inviteTokenSchema.extend({
  password: newPasswordSchema,
  /** Not needed when the API runs with two-factor sign-in turned off. */
  code: codeSchema.optional(),
});

export const inviteStaffSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name').max(100),
  email: emailSchema,
  role: staffRoleSchema,
});
export const updateStaffSchema = z
  .object({ role: staffRoleSchema, status: z.enum(['active', 'suspended']) })
  .partial()
  .refine((value) => value.role !== undefined || value.status !== undefined, 'Nothing to change');

export const auditQuerySchema = z.object({
  action: z.string().max(100).optional(),
  actorId: z.uuid().optional(),
  entityId: z.string().max(100).optional(),
  before: z
    .string()
    .regex(/^\d{1,18}$/)
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/** `devCode` is only ever present when the API runs in development, where no SMS is sent. */
export interface CodeSent {
  challengeId: string;
  expiresInSeconds: number;
  devCode?: string;
}

export interface Account {
  id: string;
  role: Role;
  name: string | null;
  email: string;
  phone: string | null;
}

export interface SessionTokens {
  accessToken: string;
  accessExpiresInSeconds: number;
  refreshToken: string;
  refreshExpiresAt: string;
  account: Account;
}

export interface StaffTicket {
  ticket: string;
}

/** The session comes straight away when two-factor sign-in is turned off, in development. */
export type StaffSignIn = StaffTicket | SessionTokens;

export interface InviteDetails {
  name: string;
  email: string;
  role: StaffRole;
  /** Null when two-factor sign-in is turned off. The secret is for apps that cannot scan. */
  twoFactor: { secret: string; uri: string } | null;
}

export interface StaffMember {
  id: string;
  name: string | null;
  email: string;
  role: StaffRole;
  status: UserStatus;
  lastSignInAt: string | null;
  createdAt: string;
}

/** The token is shown once. Only its hash is stored. */
export interface StaffInvite {
  member: StaffMember;
  token: string;
  expiresAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: { id: string; name: string | null; email: string; role: Role } | null;
  action: string;
  entity: string;
  entityId: string | null;
  /** The person's name, when the entry is about a user. */
  entityName: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
}

export interface AuditPage {
  entries: AuditEntry[];
  /** Pass as `before` to get the next page. */
  next: string | null;
}

export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
