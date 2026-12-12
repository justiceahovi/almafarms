import { rm } from 'node:fs/promises';
import type {
  ApiError,
  Cycle,
  DepositDetail,
  DepositPage,
  Funding,
  InvestorSummary,
  NotificationList,
  Plan,
  WaitingReceipt,
} from '@almafarms/shared';
import { today } from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { SessionService } from '../src/auth/session.service.js';
import type { Role, User } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { APP_OPTIONS, setupApp } from '../src/setup-app.js';

const PDF = Buffer.from('%PDF-1.7 receipt');

interface Person {
  user: User;
  token: string;
}

let app: NestExpressApplication;
let prisma: PrismaService;
let finance: Person;
let second: Person;
let admin: Person;
let next = 1;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ ...APP_OPTIONS, logger: false });
  setupApp(app);
  await app.init();
  prisma = app.get(PrismaService);
  [finance, second, admin] = [
    await person('finance'),
    await person('finance'),
    await person('super_admin'),
  ];
});
beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(async () => {
  await app.close();
  await rm(process.env.DOCUMENTS_DIR ?? '', { recursive: true, force: true });
});

async function person(role: Role): Promise<Person> {
  const n = next++;
  const user = await prisma.user.create({
    data: {
      role,
      status: 'active',
      email: `fund${n}@example.com`,
      passwordHash: 'unused',
      ...(role === 'investor'
        ? { phone: `+233208${String(n).padStart(6, '0')}`, name: `Investor ${n}` }
        : { name: `Staff ${n}` }),
    },
  });
  const tokens = await prisma.$transaction((db) => app.get(SessionService).create(db, user));
  return { user, token: tokens.accessToken };
}

/** Approved, with a deposit reference. */
async function investor(): Promise<Person & { reference: string }> {
  const who = await person('investor');
  const reference = `ALM-9${String(next).padStart(5, '0')}`;
  await prisma.investorProfile.create({
    data: { userId: who.user.id, fullName: who.user.name, depositReference: reference },
  });
  await prisma.kycCheck.create({
    data: {
      userId: who.user.id,
      provider: 'test',
      ghanaCardNo: 'unused',
      ghanaCardHash: `unused${next}`,
      consentedAt: new Date(),
      result: 'passed',
      status: 'approved',
      reviewedBy: admin.user.id,
    },
  });
  return { ...who, reference };
}

async function call<T = ApiError>(
  who: Person,
  method: 'get' | 'post' | 'patch',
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

async function sendFile<T>(who: Person, url: string, file: Buffer, status = 200) {
  const response = await request(app.getHttpServer())
    .post(`/v1/${url}`)
    .set('Authorization', `Bearer ${who.token}`)
    .set('Content-Type', 'application/octet-stream')
    .send(file);
  expect(response.status, response.text).toBe(status);
  return response.body as T & ApiError;
}

const line = (investorId: string | null, change: object = {}) => ({
  investorId,
  amountPesewas: 2_000_000,
  paidOn: today(),
  payerName: 'Ama Mensah',
  bankReference: `GCB-${next++}`,
  receiptId: null,
  ...change,
});
const record = async (investorId: string | null, change: object = {}, who = finance) =>
  (await call<{ id: string }>(who, 'post', 'admin/deposits', line(investorId, change), 201)).id;
const confirm = (id: string, who = second, status = 204) =>
  call(who, 'post', `admin/deposits/${id}/confirm`, {}, status);
const funding = (who: Person) => call<Funding>(who, 'get', 'me/funding');
const open = (id: string, who = second) => call<DepositDetail>(who, 'get', `admin/deposits/${id}`);

describe('a deposit', () => {
  it('becomes balance only after a second person confirms it', async () => {
    const who = await investor();
    expect(await funding(who)).toMatchObject({
      depositReference: who.reference,
      balancePesewas: 0,
      deposits: [],
    });

    const id = await record(who.user.id);
    expect(await funding(who)).toMatchObject({
      balancePesewas: 0,
      arrivingPesewas: 2_000_000,
      deposits: [{ amountPesewas: 2_000_000, status: 'recorded' }],
    });

    expect((await open(id, finance)).canConfirm).toBe(false);
    expect((await confirm(id, finance, 409)).code).toBe('second_person');
    expect((await funding(who)).balancePesewas).toBe(0);

    expect(await open(id)).toMatchObject({ canConfirm: true, balancePesewas: 0 });
    await confirm(id);
    const after = await funding(who);
    expect(after).toMatchObject({ balancePesewas: 2_000_000, arrivingPesewas: 0 });
    expect(after.history.map(({ balancePesewas }) => balancePesewas)).toEqual([2_000_000]);

    const inbox = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(inbox.items[0]).toMatchObject({
      title: 'Deposit credited',
      body: 'GHS 20,000.00 was added. Your balance is GHS 20,000.00.',
    });
    const log = await prisma.auditLog.findMany({
      where: { entityId: who.user.id },
      orderBy: { id: 'asc' },
    });
    expect(log.map(({ action, actorId }) => [action, actorId])).toEqual([
      ['deposit.recorded', finance.user.id],
      ['deposit.confirmed', second.user.id],
    ]);
  });

  it('is credited once when the button is pressed several times at once', async () => {
    const who = await investor();
    const id = await record(who.user.id);
    const replies = await Promise.all(
      [second, admin, second, admin].map((staff) =>
        request(app.getHttpServer())
          .post(`/v1/admin/deposits/${id}/confirm`)
          .set('Authorization', `Bearer ${staff.token}`)
          .send({}),
      ),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([204, 409, 409, 409]);
    expect((await funding(who)).balancePesewas).toBe(2_000_000);
  });

  it('adds up when several are confirmed at the same moment', async () => {
    const who = await investor();
    const ids = [await record(who.user.id), await record(who.user.id), await record(who.user.id)];
    await Promise.all(ids.map((id) => confirm(id)));
    expect((await funding(who)).balancePesewas).toBe(6_000_000);
    const inbox = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(new Set(inbox.items.map(({ body }) => body)).size).toBe(3);
  });

  it('cannot be recorded twice, unless the first one was rejected', async () => {
    const who = await investor();
    const bankReference = `GCB SAME ${next++}`;
    const id = await record(who.user.id, { bankReference });
    const again = line(who.user.id, { bankReference: bankReference.toLowerCase() });
    const error = await call(second, 'post', 'admin/deposits', again, 409);
    expect(error).toMatchObject({ code: 'already_recorded' });
    expect(error.message).toMatch(/DEP-\d{5}/);

    await call(finance, 'post', `admin/deposits/${id}/reject`, {}, 400);
    await call(finance, 'post', `admin/deposits/${id}/reject`, { reason: 'Wrong amount' }, 204);
    await confirm(id, second, 409);
    expect((await funding(who)).deposits).toEqual([]);
    await record(who.user.id, { bankReference });

    const race = line(who.user.id);
    const replies = await Promise.all(
      [finance, second].map((staff) =>
        request(app.getHttpServer())
          .post('/v1/admin/deposits')
          .set('Authorization', `Bearer ${staff.token}`)
          .send(race),
      ),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it('can only go to an approved investor', async () => {
    const stranger = await person('investor');
    await call(finance, 'post', 'admin/deposits', line(stranger.user.id), 404);
    await call(finance, 'post', 'admin/deposits', line(finance.user.id), 404);
  });
});

describe('an unmatched deposit', () => {
  it('waits for an investor, then for someone who neither recorded nor matched it', async () => {
    const who = await investor();
    const id = await record(null, { payerName: 'K. Mensah' });
    const queue = await call<DepositPage>(finance, 'get', 'admin/deposits?status=unmatched');
    expect(queue.items.find((item) => item.id === id)).toMatchObject({ investor: null });
    expect(queue.waiting.unmatched).toBeGreaterThan(0);
    await confirm(id, admin, 409);

    const found = await call<InvestorSummary[]>(
      second,
      'get',
      `admin/investors?q=${who.reference.toLowerCase()}`,
    );
    expect(found).toMatchObject([{ id: who.user.id, depositReference: who.reference }]);
    await call(second, 'post', `admin/deposits/${id}/match`, { investorId: who.user.id }, 204);
    await call(second, 'post', `admin/deposits/${id}/match`, { investorId: who.user.id }, 409);

    expect((await confirm(id, finance, 409)).code).toBe('second_person');
    expect((await confirm(id, second, 409)).code).toBe('second_person');
    await confirm(id, admin);
    expect((await funding(who)).balancePesewas).toBe(2_000_000);
  });

  it('finds investors by the ways people write a phone number', async () => {
    const who = await investor();
    const local = `0${who.user.phone?.slice(4) ?? ''}`;
    for (const q of [
      local,
      local.slice(0, 10),
      '020 8',
      who.user.phone ?? '',
      who.user.name ?? '',
    ]) {
      const found = await call<InvestorSummary[]>(
        finance,
        'get',
        `admin/investors?q=${encodeURIComponent(q)}`,
      );
      expect(found.map(({ id }) => id)).toContain(who.user.id);
    }
  });
});

describe('receipts', () => {
  it('go from the investor to the deposit, and only once', async () => {
    const who = await investor();
    const other = await investor();
    const sent = await sendFile<Funding>(who, 'me/receipts', PDF);
    expect(sent.receipts).toHaveLength(1);

    const waiting = await call<WaitingReceipt[]>(finance, 'get', 'admin/receipts');
    const receipt = waiting.find(({ investor }) => investor.id === who.user.id);
    const receiptId = receipt?.id ?? '';
    const wrong = line(other.user.id, { receiptId });
    expect((await call(finance, 'post', 'admin/deposits', wrong, 409)).code).toBe(
      'receipt_other_investor',
    );
    const id = await record(who.user.id, { receiptId });
    const twice = line(who.user.id, { receiptId });
    expect((await call(finance, 'post', 'admin/deposits', twice, 409)).code).toBe('receipt_used');
    expect((await funding(who)).receipts).toEqual([]);

    const { receipt: file } = await open(id);
    const reply = await request(app.getHttpServer())
      .get(`/v1/documents/${file?.link ?? ''}`)
      .set('Authorization', `Bearer ${second.token}`);
    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toBe('application/pdf');
    expect(
      await prisma.auditLog.count({
        where: { action: 'deposit.receipt_viewed', actorId: second.user.id },
      }),
    ).toBe(1);

    // After a rejection it can be used for the corrected entry.
    await call(finance, 'post', `admin/deposits/${id}/reject`, { reason: 'Wrong amount' }, 204);
    await record(who.user.id, { receiptId });
  });

  it('can be set aside, and the investor is told why', async () => {
    const who = await investor();
    const { receipts } = await sendFile<Funding>(who, 'me/receipts', PDF);
    const url = `admin/receipts/${receipts[0]?.id ?? ''}/set-aside`;
    const reason = 'This photo is not a receipt';
    await call(finance, 'post', url, { reason }, 204);
    await call(finance, 'post', url, { reason }, 404);
    expect((await funding(who)).receipts).toEqual([]);
    const inbox = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(inbox.items[0]?.body).toBe(reason);
  });

  it('are refused before approval, and when they are not a photo or PDF', async () => {
    const stranger = await person('investor');
    expect((await sendFile(stranger, 'me/receipts', PDF, 409)).code).toBe('not_verified');
    expect((await funding(stranger)).depositReference).toBeNull();
    const who = await investor();
    expect((await sendFile(who, 'me/receipts', Buffer.from('<html>'), 400)).code).toBe(
      'unsupported_file',
    );
  });

  it('uploaded by staff can go with any investor, but not through a colleague', async () => {
    const who = await investor();
    const { id: receiptId } = await sendFile<{ id: string }>(finance, 'admin/receipts', PDF, 201);
    await call(second, 'post', 'admin/deposits', line(who.user.id, { receiptId }), 403);
    await record(who.user.id, { receiptId });
    expect((await funding(who)).receipts).toEqual([]);
  });
});

describe('the database', () => {
  it('refuses to change or invent money, whatever the application does', async () => {
    const who = await investor();
    const id = await record(who.user.id);
    const decided = { decidedBy: finance.user.id, decidedAt: new Date() };
    await expect(
      prisma.deposit.update({ where: { id }, data: { status: 'confirmed', ...decided } }),
    ).rejects.toThrow(/deposits_shape/);
    await expect(
      prisma.deposit.update({ where: { id }, data: { amountPesewas: 9_000_000n } }),
    ).rejects.toThrow(/cannot be edited/);
    const credit = {
      investorId: who.user.id,
      type: 'deposit',
      amountPesewas: 2_000_000n,
      depositId: id,
      createdBy: second.user.id,
    } as const;
    await expect(prisma.ledgerEntry.create({ data: credit })).rejects.toThrow(/does not match/);

    await confirm(id);
    await expect(
      prisma.deposit.update({ where: { id }, data: { note: 'changed' } }),
    ).rejects.toThrow(/cannot change/);
    await expect(prisma.deposit.delete({ where: { id } })).rejects.toThrow(/append-only/);
    await expect(prisma.ledgerEntry.updateMany({ data: { amountPesewas: 1n } })).rejects.toThrow(
      /append-only/,
    );
    await expect(prisma.ledgerEntry.deleteMany()).rejects.toThrow(/append-only/);
  });
});

describe('cycles, plans and the bank account', () => {
  const cycle = (change: object = {}) => ({
    name: `Cycle ${next++}`,
    opensOn: today(),
    closesOn: '2099-12-31',
    targetPesewas: 630_000_000,
    ...change,
  });
  const create = (body = cycle()) => call<Cycle>(admin, 'post', 'admin/cycles', body, 201);
  const setStatus = (id: string, status: string, code = 200) =>
    call<Cycle & ApiError>(admin, 'post', `admin/cycles/${id}/status`, { status }, code);

  it('keeps one cycle open at a time and shows it to investors', async () => {
    const who = await investor();
    const [first, other] = [await create(), await create()];
    expect(first.status).toBe('draft');
    expect((await funding(who)).cycle).toBeNull();
    await setStatus(first.id, 'open');
    expect((await funding(who)).cycle).toMatchObject({ name: first.name });
    expect((await setStatus(other.id, 'open', 409)).message).toContain(first.name);

    const url = `admin/cycles/${first.id}`;
    await call(admin, 'patch', url, cycle({ opensOn: '2099-01-01', name: first.name }));
    expect((await funding(who)).cycle).toBeNull();

    await setStatus(first.id, 'closed');
    await setStatus(other.id, 'open');
    await setStatus(other.id, 'closed');
    await call(admin, 'post', 'admin/cycles', cycle({ name: first.name }), 409);
    const past = await create(cycle({ opensOn: '2020-01-01', closesOn: '2020-12-31' }));
    expect((await setStatus(past.id, 'open', 409)).code).toBe('cycle_over');
  });

  it('keeps every version of a plan', async () => {
    const plans = await call<Plan[]>(admin, 'get', 'admin/plans');
    expect(plans.map(({ name, amountPesewas }) => [name, amountPesewas / 100])).toEqual([
      ['Starter', 10_000],
      ['Growth', 25_000],
      ['Premium', 50_000],
      ['Executive', 75_000],
      ['Strategic', 100_000],
    ]);
    const [starter] = plans;
    const url = `admin/plans/${starter?.id ?? ''}`;
    const edit = { ...starter, terms: 'The new terms of this plan', basedOn: 1 };
    const saved = await call<Plan>(admin, 'post', `${url}/versions`, edit, 201);
    expect(saved).toMatchObject({ version: 2, terms: edit.terms, updatedBy: admin.user.name });
    expect((await call(admin, 'post', `${url}/versions`, edit, 409)).code).toBe('plan_changed');
    expect(await prisma.planVersion.count({ where: { planId: saved.id } })).toBe(2);
    await expect(prisma.planVersion.deleteMany()).rejects.toThrow(/append-only/);
    expect((await call<Plan>(admin, 'patch', url, { active: false })).active).toBe(false);
  });

  it('shows the bank account to approved investors once it is set', async () => {
    const who = await investor();
    expect((await funding(who)).bankAccount).toBeNull();
    const account = {
      bankName: 'Test Bank',
      branch: 'Accra',
      accountName: 'AlmaCarmen',
      accountNumber: '1234 5678 9012',
    };
    await call(admin, 'post', 'admin/bank-account', account);
    expect((await funding(who)).bankAccount?.accountNumber).toBe('123456789012');
    expect((await funding(await person('investor'))).bankAccount).toBeNull();
    const log = await prisma.auditLog.findFirst({
      where: { action: 'settings.bank_account_changed' },
    });
    expect(log?.actorId).toBe(admin.user.id);
  });

  it('keeps everyone to their own role', async () => {
    const who = await investor();
    const ops = await person('ops');
    for (const other of [who, ops, finance]) {
      await call(other, 'get', 'admin/cycles', undefined, 403);
      await call(other, 'get', 'admin/plans', undefined, 403);
      await call(other, 'post', 'admin/bank-account', {}, 403);
    }
    for (const other of [who, ops]) {
      await call(other, 'get', 'admin/deposits', undefined, 403);
      await call(other, 'get', 'admin/receipts', undefined, 403);
      await call(other, 'get', 'admin/investors?q=Investor', undefined, 403);
    }
    // A super admin is the second person, never the first.
    await call(admin, 'post', 'admin/deposits', line(who.user.id), 403);
    await call(finance, 'get', 'me/funding', undefined, 403);
  });
});
