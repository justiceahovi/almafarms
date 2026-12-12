import { rm } from 'node:fs/promises';
import type {
  ApiError,
  CodeSent,
  Cycle,
  Dashboard,
  Funding,
  Investing,
  InvestmentDetail,
  InvestmentPage,
  NotificationList,
  Plan,
  PlanTerms,
} from '@almafarms/shared';
import { ghsToPesewas, today } from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { type Person, actors, depositLine, startApp, unique } from './people.js';

let app: NestExpressApplication;
let prisma: PrismaService;
let person: ReturnType<typeof actors>['person'];
let investor: ReturnType<typeof actors>['investor'];
let call: ReturnType<typeof actors>['call'];
let ops: Person;
let finance: Person;
let second: Person;
let admin: Person;
let cycle: Cycle;

beforeAll(async () => {
  app = await startApp();
  ({ person, investor, call } = actors(app));
  prisma = app.get(PrismaService);
  ops = await person('ops');
  finance = await person('finance');
  second = await person('finance');
  admin = await person('super_admin');
  await prisma.plan.updateMany({ data: { active: true } });
  cycle = await call<Cycle>(admin, 'post', 'admin/cycles', cycleForm(), 201);
  await setStatus('open');
});
beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(async () => {
  await setStatus('closed');
  await app.close();
  await rm(process.env.DOCUMENTS_DIR ?? '', { recursive: true, force: true });
});

const cycleForm = (change: object = {}) => ({
  name: `Investing ${unique()}`,
  opensOn: today(),
  closesOn: '2099-12-31',
  targetPesewas: ghsToPesewas(6_300_000),
  ...change,
});
const setStatus = (status: string) =>
  call(admin, 'post', `admin/cycles/${cycle.id}/status`, { status });
const setTarget = (targetPesewas: number, status = 200) =>
  call(
    admin,
    'patch',
    `admin/cycles/${cycle.id}`,
    cycleForm({ name: cycle.name, targetPesewas }),
    status,
  );

const overview = (who: Person) => call<Investing>(who, 'get', 'me/investing');

/** An approved investor with confirmed deposits. The income is high enough for the cap. */
async function funded(ghs: number, profile: Parameters<typeof investor>[0] = {}) {
  const who = await investor({
    investorType: 'retail',
    annualIncomePesewas: BigInt(ghsToPesewas(2_000_000)),
    otherCrowdfundingPesewas: 0n,
    ...profile,
  });
  const line = depositLine(who.user.id, { amountPesewas: ghsToPesewas(ghs) });
  const { id } = await call<{ id: string }>(finance, 'post', 'admin/deposits', line, 201);
  await call(second, 'post', `admin/deposits/${id}/confirm`, {}, 204);
  return who;
}

/** For example { Growth: 1, Starter: 2 }. */
async function order(who: Person, counts: Record<string, number>, change: object = {}) {
  const { plans } = await overview(who);
  return {
    items: Object.entries(counts).map(([name, count]) => {
      const plan = plans.find((item) => item.name === name);
      return { planId: plan?.id, version: plan?.version, count };
    }),
    signedName: who.user.name,
    ...change,
  };
}

const askCode = async <T = CodeSent>(
  who: Person,
  counts: Record<string, number>,
  status = 200,
  change: object = {},
) => call<T>(who, 'post', 'me/investments/code', await order(who, counts, change), status);
const refusal = async (who: Person, counts: Record<string, number>, change: object = {}) =>
  (await askCode<ApiError>(who, counts, 409, change)).code;

const sign = <T = Investing>(who: Person, sent: CodeSent, status = 201) =>
  call<T>(
    who,
    'post',
    'me/investments',
    { challengeId: sent.challengeId, code: sent.devCode },
    status,
  );
const invest = async (who: Person, counts: Record<string, number>) =>
  sign(who, await askCode(who, counts));

describe('investing', () => {
  it('turns a balance of GHS 50,000 into a Growth and two Starter plans', async () => {
    const before = await call<Dashboard>(ops, 'get', 'admin/dashboard');
    const who = await funded(50_000);
    expect(await overview(who)).toMatchObject({
      fullName: who.user.name,
      cycle: { name: cycle.name },
      limits: {
        balancePesewas: 5_000_000,
        cap: { pesewas: 10_000_000, leftPesewas: 10_000_000 },
        income: { percent: 10, pesewas: 20_000_000, leftPesewas: 20_000_000 },
      },
      investments: [],
    });

    const after = await invest(who, { Growth: 1, Starter: 2 });
    expect(
      after.investments
        .map(({ planName, amountPesewas, status }) => [planName, amountPesewas, status])
        .sort(),
    ).toEqual([
      ['Growth', 2_500_000, 'active'],
      ['Starter', 1_000_000, 'active'],
      ['Starter', 1_000_000, 'active'],
    ]);
    expect(after.limits).toMatchObject({
      balancePesewas: 500_000,
      cap: { leftPesewas: 5_500_000 },
      income: { leftPesewas: 15_500_000 },
    });

    // The money moved, so the total and its history stay as they were.
    const funding = await call<Funding>(who, 'get', 'me/funding');
    expect(funding).toMatchObject({ balancePesewas: 500_000, investedPesewas: 4_500_000 });
    expect(funding.history.map(({ totalPesewas }) => totalPesewas)).toEqual([5_000_000]);
    const inbox = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(inbox.items[0]).toMatchObject({
      title: 'Your 3 investments are active',
      body: 'You invested GHS 45,000.00. Your balance is GHS 5,000.00.',
    });

    const now = await call<Dashboard>(ops, 'get', 'admin/dashboard');
    const plan = (dashboard: Dashboard, name: string) =>
      dashboard.cycle?.plans.find((item) => item.name === name);
    expect(now.cycle).toMatchObject({
      name: cycle.name,
      raisedPesewas: (before.cycle?.raisedPesewas ?? 0) + 4_500_000,
      investors: (before.cycle?.investors ?? 0) + 1,
    });
    expect(plan(now, 'Starter')).toMatchObject({
      investors: (plan(before, 'Starter')?.investors ?? 0) + 1,
      investments: (plan(before, 'Starter')?.investments ?? 0) + 2,
      amountPesewas: (plan(before, 'Starter')?.amountPesewas ?? 0) + 2_000_000,
    });
    expect(now.uninvested.pesewas).toBe(before.uninvested.pesewas + 500_000);
  });

  it('is refused above the cap, also in a second order', async () => {
    const who = await funded(150_000);
    expect(await refusal(who, { Strategic: 1, Starter: 1 })).toBe('over_cap');
    await invest(who, { Executive: 1 });
    const { limits } = await overview(who);
    expect(limits?.cap.leftPesewas).toBe(2_500_000);
    expect(await refusal(who, { Growth: 1, Starter: 1 })).toBe('over_cap');
    await invest(who, { Growth: 1 });
    expect((await overview(who)).limits?.balancePesewas).toBe(5_000_000);
  });

  it('holds retail investors to a part of their income, and not qualified ones', async () => {
    const income = {
      annualIncomePesewas: BigInt(ghsToPesewas(300_000)),
      otherCrowdfundingPesewas: BigInt(ghsToPesewas(5_000)),
    };
    const who = await funded(50_000, income);
    expect((await overview(who)).limits?.income).toEqual({
      percent: 10,
      pesewas: 3_000_000,
      leftPesewas: 2_500_000,
    });
    expect(await refusal(who, { Growth: 1, Starter: 1 })).toBe('over_income_limit');
    await invest(who, { Growth: 1 });
    expect(await refusal(who, { Starter: 1 })).toBe('over_income_limit');

    const qualified = await funded(50_000, { ...income, investorType: 'qualified' });
    expect((await overview(qualified)).limits?.income).toBeNull();
    await invest(qualified, { Premium: 1 });
  });

  it('is refused without enough balance, approval or the right name', async () => {
    const who = await funded(10_000);
    expect(await refusal(who, { Growth: 1 })).toBe('balance_too_low');
    const wrong = await askCode<ApiError>(who, { Starter: 1 }, 400, { signedName: 'Someone Else' });
    expect(wrong.code).toBe('wrong_name');
    await askCode(who, { Starter: 1 }, 200, {
      signedName: ` ${who.user.name?.toUpperCase() ?? ''} `,
    });

    const stranger = await person('investor');
    expect(await overview(stranger)).toMatchObject({ fullName: null, limits: null });
    expect(await refusal(stranger, { Starter: 1 })).toBe('not_verified');
  });

  it('spends the balance once, however many orders arrive together', async () => {
    const who = await funded(25_000);
    const codes = [
      await askCode(who, { Growth: 1 }),
      await askCode(who, { Growth: 1 }),
      await askCode(who, { Growth: 1 }),
    ];
    const bodies = [...codes, codes[0]].map((sent) => ({
      challengeId: sent?.challengeId,
      code: sent?.devCode,
    }));
    const replies = await Promise.all(
      bodies.map((body) =>
        request(app.getHttpServer())
          .post('/v1/me/investments')
          .set('Authorization', `Bearer ${who.token}`)
          .send(body),
      ),
    );
    expect(replies.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(replies.filter(({ status }) => status >= 500)).toEqual([]);
    const after = await overview(who);
    expect(after.investments).toHaveLength(1);
    expect(after.limits?.balancePesewas).toBe(0);
    // No files are left behind by the orders that failed.
    expect(
      await prisma.document.count({
        where: { ownerId: who.user.id, kind: 'investment_agreement' },
      }),
    ).toBe(1);
  });

  it('needs the code of the same person, and the code works once', async () => {
    const who = await funded(20_000);
    const other = await funded(20_000);
    const sent = await askCode(who, { Starter: 1 });
    await sign(other, sent, 400);
    const wrong = {
      challengeId: sent.challengeId,
      code: sent.devCode === '000000' ? '1' : '000000',
    };
    await call(who, 'post', 'me/investments', wrong, 400);
    await sign(who, sent);
    await sign(who, sent, 400);
    expect((await overview(who)).investments).toHaveLength(1);
    expect((await overview(other)).investments).toHaveLength(0);
  });

  it('never goes past the target, and the target cannot drop below what is raised', async () => {
    const raised = (await overview(await investor())).cycle?.raisedPesewas ?? 0;
    const people = [await funded(10_000), await funded(10_000)];
    await setTarget(raised + 1_000_000);
    try {
      const codes = [
        await askCode(people[0]!, { Starter: 1 }),
        await askCode(people[1]!, { Starter: 1 }),
      ];
      const replies = await Promise.all(
        people.map((who, index) =>
          request(app.getHttpServer())
            .post('/v1/me/investments')
            .set('Authorization', `Bearer ${who.token}`)
            .send({ challengeId: codes[index]?.challengeId, code: codes[index]?.devCode }),
        ),
      );
      expect(replies.map(({ status }) => status).sort()).toEqual([201, 409]);
      expect((await setTarget(raised, 409)).code).toBe('target_too_low');
    } finally {
      await setTarget(cycle.targetPesewas);
    }
  });

  it('stops when the plan or the cycle changes before the code is entered', async () => {
    const who = await funded(200_000);
    const { plans } = await overview(who);
    const { id } = plans.find(({ name }) => name === 'Strategic')!;
    const sent = await askCode(who, { Strategic: 1 });
    const plan = (await call<Plan[]>(admin, 'get', 'admin/plans')).find((item) => item.id === id)!;
    const edit = { ...plan, terms: `${plan.terms} Changed.`, basedOn: plan.version };
    await call(admin, 'post', `admin/plans/${id}/versions`, edit, 201);
    expect((await sign<ApiError>(who, sent, 409)).code).toBe('plan_changed');
    const terms = await call<PlanTerms>(who, 'get', `me/plans/${id}`);
    expect(terms).toMatchObject({ version: plan.version + 1, terms: edit.terms });

    await call(admin, 'patch', `admin/plans/${id}`, { active: false });
    await call(who, 'get', `me/plans/${id}`, undefined, 404);
    expect((await overview(who)).plans.map(({ name }) => name)).not.toContain('Strategic');
    await call(admin, 'patch', `admin/plans/${id}`, { active: true });

    const late = await askCode(who, { Starter: 1 });
    await setStatus('closed');
    try {
      expect((await sign<ApiError>(who, late, 409)).code).toBe('no_open_cycle');
      expect(await overview(who)).toMatchObject({ cycle: null, limits: null });
    } finally {
      // Closed cycles stay closed, so the tests go on in a new one.
      cycle = await call<Cycle>(admin, 'post', 'admin/cycles', cycleForm(), 201);
      await setStatus('open');
    }
  });
});

describe('the agreement', () => {
  it('opens from a short link for its owner, and for staff with a record of it', async () => {
    const who = await funded(10_000);
    const [investment] = (await invest(who, { Starter: 1 })).investments;
    const url = `me/investments/${investment?.id ?? ''}/agreement`;
    const { link } = await call<{ link: string }>(who, 'get', url);
    const file = await request(app.getHttpServer()).get(`/v1/agreements/${link}`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect((file.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    await call(await investor(), 'get', url, undefined, 404);
    await request(app.getHttpServer()).get(`/v1/agreements/${link}x`).expect(404);

    const { agreement } = await call<InvestmentDetail>(
      ops,
      'get',
      `admin/investments/${investment?.id ?? ''}`,
    );
    // A link for staff needs the person it was made for.
    await request(app.getHttpServer()).get(`/v1/agreements/${agreement.link}`).expect(404);
    await request(app.getHttpServer())
      .get(`/v1/documents/${agreement.link}`)
      .set('Authorization', `Bearer ${ops.token}`)
      .expect(200);
    expect(
      await prisma.auditLog.count({
        where: { action: 'investment.agreement_viewed', entityId: who.user.id },
      }),
    ).toBe(1);
  });
});

describe('cancelling an investment', () => {
  const ask = (id: string, who = ops, status = 204) =>
    call(who, 'post', `admin/investments/${id}/cancellation`, { reason: 'Asked to' }, status);
  const decide = (id: string, approve: boolean, who: Person, status = 204) =>
    call(who, 'post', `admin/investments/${id}/cancellation/decision`, { approve }, status);
  const open = (id: string, who = second) =>
    call<InvestmentDetail>(who, 'get', `admin/investments/${id}`);

  it('takes two people, and gives the money and the limits back', async () => {
    const who = await funded(20_000);
    const id = (await invest(who, { Starter: 2 })).investments[0]!.id;
    await ask(id, finance);
    expect((await ask(id, ops, 409)).code).toBe('already_requested');
    const waiting = await call<InvestmentPage>(ops, 'get', 'admin/investments?status=cancelling');
    expect(waiting.items.map((item) => item.id)).toContain(id);

    expect((await open(id, finance)).cancellations[0]?.canApprove).toBe(false);
    expect((await open(id)).cancellations[0]?.canApprove).toBe(true);
    expect((await decide(id, true, finance, 409)).code).toBe('second_person');
    const replies = await Promise.all(
      [second, admin].map((staff) =>
        request(app.getHttpServer())
          .post(`/v1/admin/investments/${id}/cancellation/decision`)
          .set('Authorization', `Bearer ${staff.token}`)
          .send({ approve: true }),
      ),
    );
    expect(replies.map(({ status }) => status).sort()).toEqual([204, 409]);

    const after = await overview(who);
    expect(after.investments.map(({ status }) => status).sort()).toEqual(['active', 'cancelled']);
    expect(after.limits).toMatchObject({
      balancePesewas: 1_000_000,
      cap: { leftPesewas: 9_000_000 },
    });
    const inbox = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(inbox.items[0]?.body).toBe('GHS 10,000.00 is back in your balance. Reason: Asked to');
    await ask(id, ops, 409);
  });

  it('changes nothing when it is declined, and can be asked for again', async () => {
    const who = await funded(10_000);
    const id = (await invest(who, { Starter: 1 })).investments[0]!.id;
    await decide(id, false, admin, 409);
    await ask(id);
    await decide(id, false, admin);
    expect((await open(id)).cancellations).toMatchObject([
      { status: 'declined', requestedBy: ops.user.name, decidedBy: admin.user.name },
    ]);
    expect((await overview(who)).limits?.balancePesewas).toBe(0);
    await ask(id);
  });

  it('is for the right roles only', async () => {
    const who = await funded(10_000);
    const id = (await invest(who, { Starter: 1 })).investments[0]!.id;
    await ask(id, admin, 403);
    await ask(id, who, 403);
    await ask(id);
    await decide(id, true, ops, 403);
    await call(who, 'get', 'admin/investments', undefined, 403);
    await call(who, 'get', 'admin/dashboard', undefined, 403);
    await call(finance, 'get', 'me/investing', undefined, 403);
  });
});

describe('the list for staff', () => {
  it('filters by plan and investor, with the total', async () => {
    const who = await funded(45_000);
    await invest(who, { Growth: 1, Starter: 2 });
    const list = (query: string) =>
      call<InvestmentPage>(finance, 'get', `admin/investments?q=${who.reference}${query}`);
    const all = await list('');
    expect(all.total).toEqual({ count: 3, amountPesewas: 4_500_000 });
    const starter = all.plans.find(({ name }) => name === 'Starter')?.id ?? '';
    expect((await list(`&planId=${starter}`)).total).toEqual({
      count: 2,
      amountPesewas: 2_000_000,
    });
    expect((await list('&status=cancelled')).items).toEqual([]);
  });
});

describe('the database', () => {
  it('refuses investments that do not add up, whatever the application does', async () => {
    const who = await funded(20_000);
    const { id } = (await invest(who, { Starter: 1 })).investments[0]!;
    const row = await prisma.investment.findUniqueOrThrow({ where: { id } });
    await expect(
      prisma.investment.update({ where: { id }, data: { amountPesewas: 1n } }),
    ).rejects.toThrow(/cannot be edited/);
    await expect(
      prisma.investment.update({ where: { id }, data: { status: 'cancelled' } }),
    ).rejects.toThrow(/second person/);
    await expect(prisma.investment.delete({ where: { id } })).rejects.toThrow(/append-only/);

    const document = await prisma.document.create({
      data: {
        ownerId: who.user.id,
        kind: 'investment_agreement',
        storageKey: `none-${unique()}`,
        contentType: 'application/pdf',
        size: 1,
        sha256: '',
      },
    });
    const copy = {
      ...row,
      id: undefined,
      number: undefined,
      agreementDocumentId: document.id,
      amountPesewas: 5n,
    };
    await expect(prisma.investment.create({ data: copy })).rejects.toThrow(
      /does not match its plan/,
    );

    const entry = { investorId: who.user.id, investmentId: id, createdBy: who.user.id };
    await expect(
      prisma.ledgerEntry.create({
        data: { ...entry, type: 'refund', amountPesewas: row.amountPesewas },
      }),
    ).rejects.toThrow(/does not match an investment/);
    await expect(
      prisma.ledgerEntry.create({
        data: {
          investorId: who.user.id,
          type: 'adjustment',
          amountPesewas: -9_000_000n,
          createdBy: admin.user.id,
        },
      }),
    ).rejects.toThrow(/balance is too low/);

    const cancellation = await prisma.investmentCancellation.create({
      data: { investmentId: id, reason: 'x', requestedBy: ops.user.id },
    });
    await expect(
      prisma.investmentCancellation.update({
        where: { id: cancellation.id },
        data: { status: 'approved', decidedBy: ops.user.id, decidedAt: new Date() },
      }),
    ).rejects.toThrow(/investment_cancellations_shape/);
  });
});
