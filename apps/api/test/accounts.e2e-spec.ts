import type {
  AuditPage,
  CodeSent,
  InviteDetails,
  SessionTokens,
  StaffInvite,
  StaffMember,
  StaffTicket,
} from '@almafarms/shared';
import { Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { Roles } from '../src/auth/access.js';
import { totpCode, totpStep } from '../src/crypto/totp.js';
import { SessionService } from '../src/auth/session.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { setupApp } from '../src/setup-app.js';
import { SmsService } from '../src/sms/sms.service.js';
import { StaffService } from '../src/staff/staff.service.js';

@Controller('probe')
class ProbeController {
  @Get('unmarked')
  unmarked() {
    return 'should never be reachable';
  }

  @Roles('finance')
  @Post('forgetful')
  forgetful() {
    return 'changed something and forgot to log it';
  }
}

const PASSWORD = 'yam harvest in kumasi';
const NEW_PASSWORD = 'soybeans after the rain';

let app: NestExpressApplication;
let prisma: PrismaService;
let next = 1;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  }).compile();
  app = module.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  setupApp(app);
  await app.init();
  prisma = app.get(PrismaService);
});

beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(() => app.close());

async function post<T>(path: string, body: object, status = 200, token?: string): Promise<T> {
  const call = request(app.getHttpServer()).post(`/v1/${path}`).send(body);
  if (token) call.set('Authorization', `Bearer ${token}`);
  const response = await call;
  expect(response.status, `${path}: ${response.text}`).toBe(status);
  return response.body as T;
}

async function get<T>(path: string, token?: string, status = 200): Promise<T> {
  const call = request(app.getHttpServer()).get(`/v1/${path}`);
  if (token) call.set('Authorization', `Bearer ${token}`);
  const response = await call;
  expect(response.status, `${path}: ${response.text}`).toBe(status);
  return response.body as T;
}

function newPerson() {
  const n = next++;
  return {
    phone: `0245${String(n).padStart(6, '0')}`,
    email: `investor${n}@example.com`,
    password: PASSWORD,
  };
}

async function register(person = newPerson()) {
  const sent = await post<CodeSent>('auth/sign-up', person);
  const tokens = await post<SessionTokens>('auth/sign-up/verify', {
    challengeId: sent.challengeId,
    code: sent.devCode,
  });
  return { person, tokens };
}

const wrong = (code: string | undefined) => (code === '000000' ? '111111' : '000000');
const actions = async (entityId: string) =>
  (await prisma.auditLog.findMany({ where: { entityId }, orderBy: { id: 'asc' } })).map(
    (row) => row.action,
  );

describe('investor accounts', () => {
  it('registers with a code, and both the person and the log agree', async () => {
    const { tokens } = await register({ ...newPerson(), phone: '+233 24 999 0001' });
    expect(tokens.account).toMatchObject({ role: 'investor', phone: '+233249990001' });
    expect(await get('me', tokens.accessToken)).toEqual(tokens.account);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: tokens.account.id } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.termsVersion).toBe('draft-1');
    expect(user.termsAcceptedAt).toBeInstanceOf(Date);
    const entry = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id } });
    expect(entry).toMatchObject({ action: 'auth.signed_up', actorId: user.id });
    expect(entry.after).toMatchObject({ termsVersion: 'draft-1', termsAcceptance: 'continuation' });
    expect(entry.ip).toBeTruthy();
    expect(await prisma.codeChallenge.count({ where: { NOT: { consumedAt: null } } })).toBe(1);
    const challenge = await prisma.codeChallenge.findFirstOrThrow();
    expect(challenge.payload).toBeNull();
  });

  it('keeps explicit acceptance distinct for clients with a checkbox', async () => {
    const person = { ...newPerson(), acceptTerms: true };
    const { tokens } = await register(person);
    const entry = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: tokens.account.id },
    });
    expect(entry.after).toMatchObject({ termsAcceptance: 'explicit' });
  });

  it('refuses bad details and says which field', async () => {
    const error = await post<{ code: string; fields: Record<string, string> }>(
      'auth/sign-up',
      { phone: '123', email: 'nope', password: 'short', acceptTerms: false },
      400,
    );
    expect(error.code).toBe('invalid_input');
    expect(Object.keys(error.fields).sort()).toEqual(['acceptTerms', 'email', 'password', 'phone']);
  });

  it('stops after five wrong codes, even when the sixth is right', async () => {
    const sent = await post<CodeSent>('auth/sign-up', newPerson());
    const tries = { challengeId: sent.challengeId, code: wrong(sent.devCode) };
    for (let i = 0; i < 5; i++) await post('auth/sign-up/verify', tries, 400);
    await post('auth/sign-up/verify', { ...tries, code: sent.devCode }, 400);
  });

  it('accepts a code once, even when sent twice at the same moment', async () => {
    const sent = await post<CodeSent>('auth/sign-up', newPerson());
    const body = { challengeId: sent.challengeId, code: sent.devCode };
    const responses = await Promise.all(
      [1, 2, 3].map(() => request(app.getHttpServer()).post('/v1/auth/sign-up/verify').send(body)),
    );
    expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it('does not accept a sign-up code for a password reset', async () => {
    const { person } = await register();
    const sent = await post<CodeSent>('auth/sign-up', person);
    await post(
      'auth/password-reset/confirm',
      { challengeId: sent.challengeId, code: sent.devCode, password: NEW_PASSWORD },
      400,
    );
  });

  it('refuses a second account for a phone or an email', async () => {
    const { person } = await register();
    for (const copy of [
      { ...newPerson(), phone: person.phone },
      { ...newPerson(), email: person.email.toUpperCase() },
    ]) {
      const sent = await post<CodeSent>('auth/sign-up', copy);
      const body = { challengeId: sent.challengeId, code: sent.devCode };
      const error = await post<{ code: string }>('auth/sign-up/verify', body, 409);
      expect(error.code).toBe('account_exists');
    }
  });

  it('normalizes email and answers the same for a wrong password and an unknown email', async () => {
    const { person, tokens } = await register();
    const session = await post<SessionTokens>('auth/sign-in', {
      email: ` ${person.email.toUpperCase()} `,
      password: PASSWORD,
    });
    expect(session.account.id).toBe(tokens.account.id);
    const bad = await post('auth/sign-in', { email: person.email, password: 'x' }, 401);
    const unknown = await post(
      'auth/sign-in',
      { email: 'unknown@example.com', password: 'x' },
      401,
    );
    expect(bad).toEqual(unknown);
    expect(await actions(tokens.account.id)).toEqual([
      'auth.signed_up',
      'auth.signed_in',
      'auth.sign_in_failed',
    ]);
  });

  it('requires an email for sign-in', async () => {
    const { person } = await register();
    await post('auth/sign-in', { phone: person.phone, password: PASSWORD }, 400);
  });

  it('limits sign-in by email and verification codes by phone', async () => {
    const { person } = await register();
    const guess = { email: person.email, password: 'x' };
    for (let i = 0; i < 10; i++) await post('auth/sign-in', guess, 401);
    await post('auth/sign-in', { email: person.email.toUpperCase(), password: PASSWORD }, 429);
    const reset = await post<CodeSent>('auth/password-reset', { phone: person.phone });
    await post(
      'auth/password-reset/confirm',
      {
        challengeId: reset.challengeId,
        code: reset.devCode,
        password: NEW_PASSWORD,
      },
      204,
    );
    await post('auth/sign-in', { email: person.email, password: NEW_PASSWORD });

    const other = newPerson();
    for (let i = 0; i < 4; i++) await post('auth/sign-up', other);
    await post('auth/sign-up', other, 429);
  });

  it('resets a password, ends every session and hides whether the phone is known', async () => {
    const { person, tokens } = await register();
    const sent = await post<CodeSent>('auth/password-reset', { phone: person.phone });
    const unknown = await post<CodeSent>('auth/password-reset', { phone: '0200000001' });
    expect(unknown.challengeId).toBeTruthy();
    expect(unknown.devCode).toBeUndefined();

    await post(
      'auth/password-reset/confirm',
      { challengeId: sent.challengeId, code: sent.devCode, password: NEW_PASSWORD },
      204,
    );
    await get('me', tokens.accessToken, 401);
    await post('auth/refresh', { refreshToken: tokens.refreshToken }, 401);
    await post('auth/sign-in', person, 401);
    await post('auth/sign-in', { ...person, password: NEW_PASSWORD });
  });

  it('changes a password and keeps only this device signed in', async () => {
    const { person, tokens } = await register();
    const other = await post<SessionTokens>('auth/sign-in', person);
    const change = { currentPassword: 'wrong one', newPassword: NEW_PASSWORD };
    await post('auth/password', change, 400, tokens.accessToken);
    await post('auth/password', { ...change, currentPassword: PASSWORD }, 204, tokens.accessToken);
    await get('me', tokens.accessToken);
    await get('me', other.accessToken, 401);
  });

  it('signs out one device, or all of them', async () => {
    const { person, tokens: first } = await register();
    const second = await post<SessionTokens>('auth/sign-in', person);
    const third = await post<SessionTokens>('auth/sign-in', person);
    await post('auth/sign-out', {}, 204, first.accessToken);
    await get('me', first.accessToken, 401);
    await get('me', second.accessToken);
    await post('auth/sign-out-everywhere', {}, 204, second.accessToken);
    await get('me', third.accessToken, 401);
    await post('auth/refresh', { refreshToken: third.refreshToken }, 401);
  });
});

describe('refresh tokens', () => {
  it('rotates, and forgives a retry after a lost reply', async () => {
    const { tokens } = await register();
    const body = { refreshToken: tokens.refreshToken };
    const second = await post<SessionTokens>('auth/refresh', body);
    expect(second.refreshToken).not.toBe(tokens.refreshToken);
    await get('me', second.accessToken);
    await post('auth/refresh', body);
  });

  it('ends the session when an old token comes back later', async () => {
    const { tokens } = await register();
    const body = { refreshToken: tokens.refreshToken };
    const second = await post<SessionTokens>('auth/refresh', body);
    await prisma.refreshToken.updateMany({
      where: { session: { userId: tokens.account.id }, NOT: { usedAt: null } },
      data: { usedAt: new Date(Date.now() - 60_000) },
    });
    await post('auth/refresh', body, 401);
    await get('me', second.accessToken, 401);
    await post('auth/refresh', { refreshToken: second.refreshToken }, 401);
    expect(await actions(tokens.account.id)).toContain('auth.refresh_token_reused');
  });
});

describe('staff', () => {
  let root: SessionTokens;

  /** `spentCode` is the one just used. `nextCode` is 30 seconds ahead, which is allowed. */
  async function accept(invite: StaffInvite) {
    const details = await post<InviteDetails>('auth/staff/invite', { token: invite.token });
    const step = totpStep();
    const { secret } = details.twoFactor!;
    const spentCode = totpCode(secret, step);
    const body = { token: invite.token, password: PASSWORD, code: spentCode };
    const tokens = await post<SessionTokens>('auth/staff/invite/accept', body);
    return { details, tokens, spentCode, nextCode: totpCode(secret, step + 1) };
  }

  const invite = (role: string) =>
    post<StaffInvite>(
      'admin/staff',
      { name: `Staff ${next}`, email: `staff${next++}@example.com`, role },
      201,
      root.accessToken,
    );

  beforeAll(async () => {
    const first = await app.get(StaffService).inviteFirstAdmin('Ama Mensah', 'ama@example.com');
    root = (await accept(first)).tokens;
  });

  it('creates the first super admin only once', async () => {
    expect(root.account.role).toBe('super_admin');
    await expect(
      app.get(StaffService).inviteFirstAdmin('Someone', 'else@example.com'),
    ).rejects.toThrow(/already/);
  });

  it('keeps staff accounts out of investor sign-in', async () => {
    await post('auth/sign-in', { email: root.account.email, password: PASSWORD }, 401);
  });

  it('signs in with a password and a code, and never with one alone', async () => {
    const invited = await invite('finance');
    const { details, tokens, spentCode, nextCode } = await accept(invited);
    expect(tokens.account.role).toBe('finance');

    const credentials = { email: details.email, password: PASSWORD };
    const { ticket } = await post<StaffTicket>('auth/staff/sign-in', credentials);
    await get('me', ticket, 401);
    // The code that accepted the invite is spent.
    await post('auth/staff/two-factor', { ticket, code: spentCode }, 400);
    await post('auth/staff/two-factor', { ticket, code: wrong(nextCode) }, 400);
    const signedIn = await post<SessionTokens>('auth/staff/two-factor', {
      ticket,
      code: nextCode,
    });
    await get('me', signedIn.accessToken);
    expect(await actions(tokens.account.id)).toEqual([
      'staff.invited',
      'staff.invite_accepted',
      'auth.two_factor_failed',
      'auth.two_factor_failed',
      'auth.signed_in',
    ]);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: tokens.account.id } });
    expect(stored.totpSecret).not.toContain(details.twoFactor!.secret);
  });

  it('refuses an invite without a code', async () => {
    const { token } = await invite('ops');
    await post('auth/staff/invite', { token });
    await post('auth/staff/invite/accept', { token, password: PASSWORD }, 400);
  });

  it('limits two-factor guesses', async () => {
    const { details, nextCode } = await accept(await invite('ops'));
    await app.get(RedisService).client.flushdb();
    const { ticket } = await post<StaffTicket>('auth/staff/sign-in', {
      email: details.email,
      password: PASSWORD,
    });
    const bad = { ticket, code: wrong(nextCode) };
    for (let i = 0; i < 5; i++) await post('auth/staff/two-factor', bad, 400);
    await post('auth/staff/two-factor', { ticket, code: nextCode }, 429);
  });

  it('uses an invite once and refuses an expired one', async () => {
    const used = await invite('ops');
    await accept(used);
    await post('auth/staff/invite', { token: used.token }, 400);

    const old = await invite('ops');
    await prisma.staffInvite.updateMany({
      where: { userId: old.member.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await post('auth/staff/invite', { token: old.token }, 400);
  });

  it('keeps everyone except super admins out of staff and audit pages', async () => {
    const { tokens: investor } = await register();
    const { tokens: finance } = await accept(await invite('finance'));
    const { tokens: ops } = await accept(await invite('ops'));
    for (const path of ['admin/staff', 'admin/audit-log']) {
      await get(path, undefined, 401);
      for (const { accessToken } of [investor, finance, ops]) await get(path, accessToken, 403);
      await get(path, root.accessToken);
    }
    const self = { name: 'Me', email: 'me@example.com', role: 'super_admin' };
    await post('admin/staff', self, 403, finance.accessToken);
  });

  it('keeps investors and staff on their own sign-in', async () => {
    const { person } = await register();
    await post('auth/staff/sign-in', person, 401);
  });

  it('changes a role, suspends at once and logs before and after', async () => {
    const { tokens } = await accept(await invite('ops'));
    const { id } = tokens.account;
    const patch = (body: object) =>
      request(app.getHttpServer())
        .patch(`/v1/admin/staff/${id}`)
        .set('Authorization', `Bearer ${root.accessToken}`)
        .send(body);
    expect(((await patch({ role: 'finance' }).expect(200)).body as StaffMember).role).toBe(
      'finance',
    );
    await patch({ role: 'investor' }).expect(400);
    await patch({ status: 'suspended' }).expect(200);
    await get('me', tokens.accessToken, 401);

    const page = await get<AuditPage>(`admin/audit-log?entityId=${id}&limit=2`, root.accessToken);
    expect(page.entries[0]).toMatchObject({
      action: 'staff.updated',
      actor: { email: 'ama@example.com' },
      before: { role: 'finance', status: 'active' },
      after: { role: 'finance', status: 'suspended' },
    });
    expect(page.next).not.toBeNull();
    const older = await get<AuditPage>(
      `admin/audit-log?entityId=${id}&before=${page.next ?? ''}`,
      root.accessToken,
    );
    expect(older.entries.map((entry) => entry.action)).toEqual([
      'staff.invite_accepted',
      'staff.invited',
    ]);
  });

  it('resets access for a lost phone and ends the old sessions', async () => {
    const { details, tokens } = await accept(await invite('ops'));
    const path = `admin/staff/${tokens.account.id}/reset-access`;
    const fresh = await post<StaffInvite>(path, {}, 200, root.accessToken);
    await get('me', tokens.accessToken, 401);
    await post('auth/staff/sign-in', { email: details.email, password: PASSWORD }, 401);
    const again = await accept(fresh);
    expect(again.details.twoFactor!.secret).not.toBe(details.twoFactor!.secret);
  });

  it('refuses to change your own account, and survives two admins demoting each other', async () => {
    await post(`admin/staff/${root.account.id}/reset-access`, {}, 409, root.accessToken);
    const { tokens: second } = await accept(await invite('super_admin'));
    const demote = (target: SessionTokens, by: SessionTokens) =>
      request(app.getHttpServer())
        .patch(`/v1/admin/staff/${target.account.id}`)
        .set('Authorization', `Bearer ${by.accessToken}`)
        .send({ role: 'ops' });
    const results = await Promise.all([demote(second, root), demote(root, second)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 403]);
    expect(await prisma.user.count({ where: { role: 'super_admin', status: 'active' } })).toBe(1);
    if (results[1].status === 200) root = second;
  });
});

describe('safety nets', () => {
  it('refuses an endpoint nobody marked, to everyone', async () => {
    const { tokens } = await register();
    await get('probe/unmarked', undefined, 401);
    await get('probe/unmarked', tokens.accessToken, 403);
  });

  it('logs a change whose author forgot to log it', async () => {
    const user = await prisma.user.findFirstOrThrow({
      where: { role: 'finance', status: 'active' },
    });
    const tokens = await prisma.$transaction((db) => app.get(SessionService).create(db, user));
    await post('probe/forgetful', {}, 201, tokens.accessToken);
    const entry = await prisma.auditLog.findFirstOrThrow({ orderBy: { id: 'desc' } });
    expect(entry).toMatchObject({
      action: 'request.unlabelled',
      entityId: 'POST /v1/probe/forgetful',
      actorId: user.id,
    });
  });

  it('cannot change or empty the audit log, even with direct database access', async () => {
    await expect(prisma.auditLog.updateMany({ data: { action: 'x' } })).rejects.toThrow(
      /append-only/,
    );
    await expect(prisma.auditLog.deleteMany()).rejects.toThrow(/append-only/);
    await expect(prisma.$executeRaw`TRUNCATE audit_log`).rejects.toThrow(/append-only/);
  });

  it('turns sign-up off when no SMS provider is set', async () => {
    const sms = app.get(SmsService);
    const original = Reflect.get(sms, 'provider') as string;
    Reflect.set(sms, 'provider', 'none');
    await post('auth/sign-up', newPerson(), 503);
    Reflect.set(sms, 'provider', original);
  });
});
