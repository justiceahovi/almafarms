import type { InviteDetails, SessionTokens } from '@almafarms/shared';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { setupApp } from '../src/setup-app.js';
import { CryptoService } from '../src/crypto/crypto.service.js';

const PASSWORD = 'yam harvest in kumasi';
const EMAIL = 'password-only@example.com';

async function start(twoFactor: 'on' | 'off'): Promise<NestExpressApplication> {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useFactory({
      factory: () => new ConfigService({ ...process.env, STAFF_TWO_FACTOR: twoFactor }),
    })
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  setupApp(app);
  await app.init();
  return app;
}

let off: NestExpressApplication;
let on: NestExpressApplication;

beforeAll(async () => {
  off = await start('off');
  on = await start('on');
  await off.get(RedisService).client.flushdb();
});
afterAll(() => Promise.all([off.close(), on.close()]));

const post = (app: NestExpressApplication, path: string, body: object) =>
  request(app.getHttpServer()).post(`/v1/auth/staff/${path}`).send(body);

it('sets up and signs in with a password alone when two-factor is turned off', async () => {
  const crypto = off.get(CryptoService);
  const prisma = off.get(PrismaService);
  const token = crypto.newToken();
  const user = await prisma.user.create({
    data: {
      name: 'Password Only',
      email: EMAIL,
      role: 'ops',
      status: 'invited',
      // Left from opening the link while two-factor was on.
      totpSecret: 'never saved',
      invites: {
        create: { tokenHash: crypto.hashToken(token), expiresAt: new Date(Date.now() + 60_000) },
      },
    },
  });

  const details = (await post(off, 'invite', { token })).body as InviteDetails;
  expect(details.twoFactor).toBeNull();
  const accepted = await post(off, 'invite/accept', { token, password: PASSWORD });
  expect(accepted.status, accepted.text).toBe(200);

  const credentials = { email: EMAIL, password: PASSWORD };
  const signedIn = await post(off, 'sign-in', credentials);
  expect((signedIn.body as SessionTokens).account.role).toBe('ops');
  expect((await post(off, 'sign-in', { ...credentials, password: 'wrong one' })).status).toBe(401);
  expect(
    await prisma.auditLog.count({ where: { action: 'auth.signed_in', entityId: user.id } }),
  ).toBe(1);

  // Turned on again, the password alone no longer opens the account.
  const refused = await post(on, 'sign-in', credentials);
  expect(refused.status).toBe(403);
  expect(refused.text).toContain('two_factor_missing');
});
