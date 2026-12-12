import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import type {
  ApiError,
  KycCase,
  KycOverview,
  KycQueuePage,
  NotificationList,
} from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { SessionService } from '../src/auth/session.service.js';
import type { Role, User } from '../src/generated/prisma/client.js';
import { KYC_SIGNATURE_HEADER, KycProvider } from '../src/kyc/kyc-provider.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { APP_OPTIONS, setupApp } from '../src/setup-app.js';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('a photo')]);
const PDF = Buffer.from('%PDF-1.7 proof');
const DETAILS = {
  fullName: 'Ama Mensah',
  dateOfBirth: '1990-02-28',
  address: '12 Ring Road, Accra',
  occupation: 'Teacher',
  nextOfKinName: 'Kofi Mensah',
  nextOfKinRelationship: 'Brother',
  nextOfKinPhone: '024 555 0142',
};
const INCOME = {
  annualIncomePesewas: 12_000_000,
  otherCrowdfundingPesewas: 0,
  sourceOfFunds: 'salary',
  investorType: 'retail',
};

let app: NestExpressApplication;
let prisma: PrismaService;
let ops: Person;
let next = 1;

interface Person {
  user: User;
  token: string;
}

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ ...APP_OPTIONS, logger: ['error'] });
  setupApp(app);
  await app.init();
  prisma = app.get(PrismaService);
  ops = await person('ops');
});
beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(async () => {
  await app.close();
  await rm(process.env.DOCUMENTS_DIR ?? '', { recursive: true, force: true });
});

async function person(role: Role = 'investor'): Promise<Person> {
  const n = next++;
  const user = await prisma.user.create({
    data: {
      role,
      status: 'active',
      email: `kyc${n}@example.com`,
      passwordHash: 'unused',
      ...(role === 'investor'
        ? { phone: `+233247${String(n).padStart(6, '0')}` }
        : { name: `Staff ${n}`, totpSecret: 'unused' }),
    },
  });
  const tokens = await prisma.$transaction((db) => app.get(SessionService).create(db, user));
  return { user, token: tokens.accessToken };
}

async function call<T = ApiError>(
  who: Person,
  method: 'get' | 'post',
  url: string,
  body?: object,
  status = 200,
): Promise<T> {
  const response = await request(app.getHttpServer())
    [method](`/v1/${url}`)
    .set('Authorization', `Bearer ${who.token}`)
    .send(body);
  expect(response.status, `${url}: ${response.text}`).toBe(status);
  return response.body as T;
}

async function upload(who: Person, kind: string, file: Buffer, status = 200) {
  const response = await request(app.getHttpServer())
    .post(`/v1/me/documents/${kind}`)
    .set('Authorization', `Bearer ${who.token}`)
    .set('Content-Type', 'application/octet-stream')
    .send(file);
  expect(response.status, response.text).toBe(status);
  return response.body as KycOverview & ApiError;
}

async function fillIn(who: Person, income: object = INCOME) {
  await call(who, 'post', 'me/profile/details', DETAILS);
  await call(who, 'post', 'me/profile/income', income);
  for (const kind of ['ghana_card_front', 'ghana_card_back', 'selfie']) {
    await upload(who, kind, JPEG);
  }
}

const newCard = () => `GHA-${String(700_000_000 + next++)}-1`;
const submit = (who: Person, ghanaCardNumber = newCard(), status = 200) =>
  call<KycOverview & ApiError>(
    who,
    'post',
    'me/kyc/submit',
    { ghanaCardNumber, consent: true },
    status,
  );

const checkOf = (who: Person) =>
  prisma.kycCheck.findFirstOrThrow({ where: { userId: who.user.id }, orderBy: { id: 'desc' } });

async function sendResult(reference: string, passed: boolean, change: { signature?: string } = {}) {
  const body = JSON.stringify({
    reference,
    jobId: `job-${reference}`,
    passed,
    checks: { faceMatch: passed },
  });
  const signature = change.signature ?? app.get(KycProvider).sign(body);
  const response = await request(app.getHttpServer())
    .post('/v1/kyc/webhook')
    .set('Content-Type', 'application/json')
    .set(KYC_SIGNATURE_HEADER, signature)
    .send(body);
  return response.status;
}

async function submitted(passed = true, card = newCard()) {
  const who = await person();
  await fillIn(who);
  await submit(who, card);
  const { id } = await checkOf(who);
  expect(await sendResult(id, passed)).toBe(204);
  return { who, id, card };
}

const review = (id: string, body: object, status = 204, staff = ops) =>
  call(staff, 'post', `admin/kyc/${id}/review`, body, status);

describe('the whole way', () => {
  it('goes from an empty profile to an approved investor with a deposit reference', async () => {
    const who = await person();
    expect((await call<KycOverview>(who, 'get', 'me/kyc')).status).toBe('not_started');
    await fillIn(who);

    const sent = await submit(who, 'gha 712345678 1');
    expect(sent).toMatchObject({
      status: 'pending',
      ghanaCardMasked: 'GHA-*******78-1',
      depositReference: null,
      profile: {
        fullName: 'Ama Mensah',
        dateOfBirth: '1990-02-28',
        annualIncomePesewas: 12_000_000,
      },
    });
    const { id, ghanaCardNo } = await checkOf(who);
    expect(ghanaCardNo).not.toContain('712345678');

    expect(await sendResult(id, true)).toBe(204);
    const queue = await call<KycQueuePage>(ops, 'get', 'admin/kyc');
    expect(queue.items.find((item) => item.id === id)).toMatchObject({
      fullName: 'Ama Mensah',
      result: 'passed',
    });

    const open = await call<KycCase>(ops, 'get', `admin/kyc/${id}`);
    expect(open).toMatchObject({
      ghanaCardNumber: 'GHA-712345678-1',
      checks: { faceMatch: true },
      duplicateCard: false,
      latest: true,
    });
    expect(open.documents.map(({ kind }) => kind)).toEqual([
      'ghana_card_front',
      'ghana_card_back',
      'selfie',
    ]);

    await review(id, { decision: 'approve' });
    const done = await call<KycOverview>(who, 'get', 'me/kyc');
    expect(done.status).toBe('approved');
    expect(done.depositReference).toMatch(/^ALM-\d{6}$/);

    const inbox = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(inbox.unread).toBe(1);
    expect(inbox.items[0]?.body).toContain(done.depositReference);
    await call(who, 'post', 'me/notifications/read', {}, 204);
    expect((await call<NotificationList>(who, 'get', 'me/notifications')).unread).toBe(0);

    const log = await prisma.auditLog.findMany({ where: { entityId: who.user.id } });
    expect(log.map(({ action }) => action)).toEqual(
      expect.arrayContaining([
        'profile.updated',
        'kyc.document_uploaded',
        'kyc.submitted',
        'kyc.result_received',
        'kyc.case_viewed',
        'kyc.approved',
      ]),
    );
    const text = JSON.stringify(log, (_, value: unknown) =>
      typeof value === 'bigint' ? Number(value) : value,
    );
    expect(text).not.toMatch(/712345678|Ring Road|1990-02-28/);
  });
});

describe('filling in', () => {
  it('refuses to send until every step is done', async () => {
    const who = await person();
    expect((await submit(who, undefined, 409)).code).toBe('kyc_incomplete');
    await fillIn(who, { ...INCOME, investorType: 'qualified' });
    expect((await submit(who, undefined, 409)).code).toBe('kyc_incomplete');
    await upload(who, 'qualified_proof', PDF);
    expect((await submit(who)).status).toBe('pending');
  });

  it('needs agreement to the check', async () => {
    const who = await person();
    await fillIn(who);
    const body = { ghanaCardNumber: newCard(), consent: false };
    const error = await call(who, 'post', 'me/kyc/submit', body, 400);
    expect(error.fields).toHaveProperty('consent');
  });

  it('locks the details while they are checked, and the verified ones afterwards', async () => {
    const { who, id } = await submitted();
    await call(who, 'post', 'me/profile/details', DETAILS, 409);
    await call(who, 'post', 'me/profile/income', INCOME, 409);
    await upload(who, 'selfie', JPEG, 409);
    expect((await submit(who, undefined, 409)).code).toBe('kyc_pending');

    await review(id, { decision: 'approve' });
    await call(who, 'post', 'me/profile/income', INCOME, 409);
    const saved = await call<KycOverview>(who, 'post', 'me/profile/contact', {
      ...DETAILS,
      address: '5 Market Street, Tamale',
      fullName: 'Somebody Else',
    });
    expect(saved.profile).toMatchObject({
      address: '5 Market Street, Tamale',
      fullName: 'Ama Mensah',
    });
  });

  it('creates one check when the button is pressed twice at once', async () => {
    const who = await person();
    await fillIn(who);
    const body = { ghanaCardNumber: newCard(), consent: true };
    const replies = await Promise.all(
      [1, 2, 3].map(() =>
        request(app.getHttpServer())
          .post('/v1/me/kyc/submit')
          .set('Authorization', `Bearer ${who.token}`)
          .send(body),
      ),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409]);
    expect(await prisma.kycCheck.count({ where: { userId: who.user.id } })).toBe(1);
  });
});

describe('documents', () => {
  const fileOf = (key: string) => path.join(process.env.DOCUMENTS_DIR ?? '', key.slice(0, 2), key);

  it('encrypts files on disk and removes one that was replaced before sending', async () => {
    const who = await person();
    await upload(who, 'selfie', JPEG);
    const first = await prisma.document.findFirstOrThrow({ where: { ownerId: who.user.id } });
    const stored = await readFile(fileOf(first.storageKey));
    expect(stored.includes('a photo')).toBe(false);

    await upload(who, 'selfie', JPEG);
    expect(await prisma.document.count({ where: { ownerId: who.user.id } })).toBe(1);
    await expect(readFile(fileOf(first.storageKey))).rejects.toThrow(/ENOENT/);
  });

  it('refuses other file types, a PDF as a selfie, unknown kinds and big files', async () => {
    const who = await person();
    const html = Buffer.from('<script>alert(1)</script>');
    expect((await upload(who, 'selfie', html, 400)).code).toBe('unsupported_file');
    expect((await upload(who, 'selfie', PDF, 400)).code).toBe('unsupported_file');
    await upload(who, 'passport', JPEG, 400);
    const big = Buffer.concat([JPEG, Buffer.alloc(10 * 1024 * 1024)]);
    expect((await upload(who, 'selfie', big, 400)).code).toBe('file_too_large');
    expect(await prisma.document.count({ where: { ownerId: who.user.id } })).toBe(0);
  });

  it('opens only by a link, for the person it was made for, and logs it', async () => {
    const { who, id } = await submitted();
    const { documents } = await call<KycCase>(ops, 'get', `admin/kyc/${id}`);
    const link = documents[0]?.link ?? '';
    const open = (person: Person, value = link) =>
      request(app.getHttpServer())
        .get(`/v1/documents/${value}`)
        .set('Authorization', `Bearer ${person.token}`);

    const reply = await open(ops);
    expect(reply.status).toBe(200);
    expect(Buffer.compare(reply.body as Buffer, JPEG)).toBe(0);
    expect(reply.headers).toMatchObject({
      'content-type': 'image/jpeg',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    });
    expect((await open(await person('ops'))).status).toBe(404);
    expect((await open(who)).status).toBe(403);
    expect((await open(ops, documents[0]?.id)).status).toBe(404);
    const claims = { doc: documents[0]?.id, sub: ops.user.id };
    const old = await app.get(SessionService).sign(claims, 'document', -1);
    expect((await open(ops, old)).status).toBe(404);
    expect(
      await prisma.auditLog.count({
        where: { action: 'kyc.document_viewed', entityId: who.user.id, actorId: ops.user.id },
      }),
    ).toBe(1);
  });
});

describe('the provider’s result', () => {
  it('is refused when unsigned, changed, or old, and changes nothing when repeated', async () => {
    const who = await person();
    await fillIn(who);
    await submit(who);
    const { id } = await checkOf(who);
    expect(await sendResult(id, true, { signature: '' })).toBe(401);
    const provider = app.get(KycProvider);
    expect(await sendResult(id, true, { signature: provider.sign('another body') })).toBe(401);
    const old = Math.floor(Date.now() / 1000) - 600;
    expect(provider.readCallback('{}', provider.sign('{}', old))).toBeNull();
    expect((await checkOf(who)).result).toBe('waiting');

    expect(await sendResult(id, false)).toBe(204);
    expect(await sendResult(id, true)).toBe(204);
    expect((await checkOf(who)).result).toBe('failed');
  });

  it('must be a pass before staff can approve, in the API and in the database', async () => {
    const { who, id } = await submitted(false);
    const error = await review(id, { decision: 'approve' }, 409);
    expect(error.code).toBe('kyc_not_passed');
    await expect(
      prisma.kycCheck.update({
        where: { id },
        data: { status: 'approved', reviewedBy: ops.user.id },
      }),
    ).rejects.toThrow(/kyc_checks_review_shape/);
    expect((await call<KycOverview>(who, 'get', 'me/kyc')).depositReference).toBeNull();
  });
});

describe('staff decisions', () => {
  it('lets only operations staff in', async () => {
    const { who, id } = await submitted();
    for (const other of [who, await person('finance'), await person('super_admin')]) {
      await call(other, 'get', 'admin/kyc', undefined, 403);
      await call(other, 'get', `admin/kyc/${id}`, undefined, 403);
      await review(id, { decision: 'approve' }, 403, other);
    }
    await call(ops, 'get', 'me/kyc', undefined, 403);
  });

  it('tells the investor why, and lets them send again', async () => {
    const { who, id } = await submitted();
    const reason = 'The back of the card is blurred';
    await review(id, { decision: 'request_info' }, 400);
    await review(id, { decision: 'request_info', reason });
    expect(await call<KycOverview>(who, 'get', 'me/kyc')).toMatchObject({
      status: 'more_info',
      reason,
    });
    await review(id, { decision: 'approve' }, 409);

    await upload(who, 'ghana_card_back', JPEG);
    await submit(who);
    const second = await checkOf(who);
    await sendResult(second.id, true);
    expect((await call<KycCase>(ops, 'get', `admin/kyc/${id}`)).latest).toBe(false);
    const { documents } = await call<KycCase>(ops, 'get', `admin/kyc/${second.id}`);
    expect(documents).toHaveLength(3);
    // What was reviewed the first time is kept.
    expect(await prisma.document.count({ where: { ownerId: who.user.id } })).toBe(4);
    await review(second.id, { decision: 'approve' });
  });

  it('can reopen an approved person, who keeps the same deposit reference', async () => {
    const { who, id, card } = await submitted();
    await review(id, { decision: 'approve' });
    const { depositReference } = await call<KycOverview>(who, 'get', 'me/kyc');
    await review(id, { decision: 'reject', reason: 'Changed my mind' }, 409);
    await review(id, { decision: 'request_info', reason: 'Your card has expired' });
    expect((await call<KycOverview>(who, 'get', 'me/kyc')).depositReference).toBeNull();

    await submit(who, card);
    const again = await checkOf(who);
    await sendResult(again.id, true);
    await review(again.id, { decision: 'approve' });
    expect((await call<KycOverview>(who, 'get', 'me/kyc')).depositReference).toBe(depositReference);
  });

  it('approves one Ghana Card for one person only', async () => {
    const first = await submitted();
    const second = await submitted(true, first.card);
    await review(first.id, { decision: 'approve' });
    const open = await call<KycCase>(ops, 'get', `admin/kyc/${second.id}`);
    expect(open.duplicateCard).toBe(true);
    expect((await review(second.id, { decision: 'approve' }, 409)).code).toBe('duplicate_card');
    expect((await checkOf(second.who)).status).toBe('pending');
  });

  it('counts one decision when two people decide at once', async () => {
    const { who, id } = await submitted();
    const other = await person('ops');
    const replies = await Promise.all(
      [ops, other].map((staff) =>
        request(app.getHttpServer())
          .post(`/v1/admin/kyc/${id}/review`)
          .set('Authorization', `Bearer ${staff.token}`)
          .send({ decision: 'approve' }),
      ),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([204, 409]);
    expect(await prisma.notification.count({ where: { userId: who.user.id } })).toBe(1);
  });
});
