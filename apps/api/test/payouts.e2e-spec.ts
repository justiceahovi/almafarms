import { rm } from 'node:fs/promises';
import type {
  AccountToCheck,
  ApiError,
  CodeSent,
  Cycle,
  Dashboard,
  DuePage,
  EarningRunDetail,
  EarningsOverview,
  Funding,
  Investing,
  InvestmentPage,
  MyPayouts,
  NotificationList,
  PayoutDetail,
  PayoutPage,
  Plan,
} from '@almafarms/shared';
import { ghsToPesewas, today } from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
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

beforeAll(async () => {
  app = await startApp();
  ({ person, investor, call } = actors(app));
  prisma = app.get(PrismaService);
  ops = await person('ops');
  finance = await person('finance');
  second = await person('finance');
  admin = await person('super_admin');
  await prisma.plan.updateMany({ data: { active: true } });
});
beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(async () => {
  // The other test files expect plans without a return.
  await setRate('Starter', null);
  await call(admin, 'post', 'admin/returns', { visible: false }, 204);
  await app.close();
  await rm(process.env.DOCUMENTS_DIR ?? '', { recursive: true, force: true });
});

const setStatus = (cycle: Cycle, status: string, expected = 200) =>
  call(admin, 'post', `admin/cycles/${cycle.id}/status`, { status }, expected);

async function openCycle(): Promise<Cycle> {
  const form = {
    name: `Harvest ${unique()}`,
    opensOn: today(),
    closesOn: '2099-12-31',
    targetPesewas: ghsToPesewas(1_000_000),
  };
  const cycle = await call<Cycle>(admin, 'post', 'admin/cycles', form, 201);
  await setStatus(cycle, 'open');
  return cycle;
}

async function setRate(name: string, returnBasisPoints: number | null, status = 201) {
  const plan = (await call<Plan[]>(admin, 'get', 'admin/plans')).find((item) => item.name === name);
  return call<Plan>(
    admin,
    'post',
    `admin/plans/${plan?.id}/versions`,
    {
      name,
      amountPesewas: plan?.amountPesewas,
      terms: plan?.terms,
      riskNotice: plan?.riskNotice,
      basedOn: plan?.version,
      returnBasisPoints,
    },
    status,
  );
}

async function funded(ghs: number) {
  const who = await investor({
    investorType: 'retail',
    annualIncomePesewas: BigInt(ghsToPesewas(2_000_000)),
    otherCrowdfundingPesewas: 0n,
  });
  const line = depositLine(who.user.id, { amountPesewas: ghsToPesewas(ghs) });
  const { id } = await call<{ id: string }>(finance, 'post', 'admin/deposits', line, 201);
  await call(second, 'post', `admin/deposits/${id}/confirm`, {}, 204);
  return who;
}

async function invest(who: Person, counts: Record<string, number>) {
  const { plans } = await call<Investing>(who, 'get', 'me/investing');
  const items = Object.entries(counts).map(([name, count]) => {
    const plan = plans.find((item) => item.name === name);
    return { planId: plan?.id, version: plan?.version, count };
  });
  const order = { items, signedName: who.user.name };
  const sent = await call<CodeSent>(who, 'post', 'me/investments/code', order);
  const proof = { challengeId: sent.challengeId, code: sent.devCode };
  return call<Investing>(who, 'post', 'me/investments', proof, 201);
}

const momo = (change: object = {}) => ({
  type: 'momo',
  provider: 'MTN MoMo',
  accountName: 'Ama Mensah',
  number: `024${String(unique()).padStart(7, '0')}`,
  ...change,
});
async function addAccount(who: Person, account: object = momo()) {
  const sent = await call<CodeSent>(who, 'post', 'me/payout-account/code', account);
  const proof = { challengeId: sent.challengeId, code: sent.devCode };
  return call<MyPayouts>(who, 'post', 'me/payout-account', proof, 201);
}
async function checkedAccount(who: Person, account?: object): Promise<string> {
  const id = (await addAccount(who, account)).next?.id ?? '';
  await call(finance, 'post', `admin/payout-accounts/${id}/verify`, {}, 204);
  return id;
}
const payment = (who: Person, accountId: string, ghs: number, change: object = {}) => ({
  investorId: who.user.id,
  accountId,
  amountPesewas: ghsToPesewas(ghs),
  paidOn: today(),
  reference: `mm ${unique()}`,
  ...change,
});

const funding = (who: Person) => call<Funding>(who, 'get', 'me/funding');
const inbox = async (who: Person) =>
  (await call<NotificationList>(who, 'get', 'me/notifications')).items;
const readyOf = async (cycle: Cycle) =>
  (await call<EarningsOverview>(finance, 'get', 'admin/earnings')).ready.find(
    ({ cycleId }) => cycleId === cycle.id,
  );
const calculate = <T = { id: string }>(cycle: Cycle, rates: object[], status = 201) =>
  call<T>(finance, 'post', 'admin/earnings', { cycleId: cycle.id, rates }, status);

describe('the end of a cycle', () => {
  it('pays every investment back with the rate of its own plan, and then pays it out', async () => {
    const cycle = await openCycle();
    const starter = await setRate('Starter', 1250);
    expect(starter.returnBasisPoints).toBe(1250);
    const ama = await funded(40_000);
    const kofi = await funded(25_000);
    await invest(ama, { Starter: 1, Growth: 1 });
    await invest(kofi, { Growth: 1 });

    // Not before the cycle is closed.
    expect((await calculate<ApiError>(cycle, [], 409)).code).toBe('cycle_not_closed');
    await setStatus(cycle, 'closed');
    const ready = await readyOf(cycle);
    expect(
      ready?.plans.map(({ planName, investments, amountPesewas, returnBasisPoints }) => [
        planName,
        investments,
        amountPesewas,
        returnBasisPoints,
      ]),
    ).toEqual([
      ['Starter', 1, 1_000_000, 1250],
      ['Growth', 2, 5_000_000, null],
    ]);

    // Growth was signed without a rate, so it has to be given. The signed one cannot be changed.
    const growth = { planVersionId: ready?.plans[1]?.planVersionId, returnBasisPoints: 1533 };
    const other = { planVersionId: ready?.plans[0]?.planVersionId, returnBasisPoints: 9000 };
    expect((await calculate<ApiError>(cycle, [], 400)).code).toBe('rates_missing');
    expect((await calculate<ApiError>(cycle, [growth, other], 400)).code).toBe('rates_missing');
    const { id } = await calculate(cycle, [growth]);
    expect((await calculate<ApiError>(cycle, [growth], 409)).code).toBe('already_calculated');

    // Nobody outside Finance sees anything yet.
    expect((await funding(ama)).balancePesewas).toBe(500_000);
    expect((await call<MyPayouts>(ama, 'get', 'me/payouts')).statements).toEqual([]);
    const dashboard = await call<Dashboard>(ops, 'get', 'admin/dashboard');
    expect(dashboard.waiting.earnings).toBeGreaterThan(0);

    const run = await call<EarningRunDetail>(second, 'get', `admin/earnings/${id}`);
    expect(run).toMatchObject({
      status: 'calculated',
      canApprove: true,
      investments: 3,
      investors: 2,
      capitalPesewas: 6_000_000,
      // 12.5% of 10,000 and twice 15.33% of 25,000.
      earningsPesewas: 125_000 + 2 * 383_250,
    });
    expect(run.plans.map(({ planName, rateSigned }) => [planName, rateSigned])).toEqual([
      ['Starter', true],
      ['Growth', false],
    ]);
    expect((await setStatus(cycle, 'open', 409)).code).toBe('cycle_ending');
    const refused = await call(finance, 'post', `admin/earnings/${id}/approve`, {}, 409);
    expect(refused.code).toBe('second_person');
    await call(second, 'post', `admin/earnings/${id}/approve`, { note: 'Checked' }, 204);
    await call(admin, 'post', `admin/earnings/${id}/approve`, {}, 409);

    const balance = 500_000 + 3_500_000 + 125_000 + 383_250;
    const money = await funding(ama);
    expect(money).toMatchObject({ balancePesewas: balance, investedPesewas: 0 });
    expect(money.history.map(({ totalPesewas }) => totalPesewas)).toEqual([4_000_000, balance]);
    const mine = await call<MyPayouts>(ama, 'get', 'me/payouts');
    expect(mine.statements).toMatchObject([
      { cycleName: cycle.name, capitalPesewas: 3_500_000, earningsPesewas: 508_250 },
    ]);
    expect(mine.statements[0]?.lines).toHaveLength(2);
    expect((await inbox(ama))[0]).toMatchObject({
      title: `${cycle.name} has ended`,
      body: 'You got back GHS 35,000.00 and earned GHS 5,082.50. Your balance is GHS 45,082.50.',
    });
    const { investments } = await call<Investing>(ama, 'get', 'me/investing');
    expect(investments.map(({ status }) => status)).toEqual(['matured', 'matured']);
    const list = await call<InvestmentPage>(
      ops,
      'get',
      `admin/investments?status=matured&cycleId=${cycle.id}`,
    );
    expect(list.total).toEqual({ count: 3, amountPesewas: 6_000_000 });
    const cycles = await call<Cycle[]>(admin, 'get', 'admin/cycles');
    expect(cycles.find((item) => item.id === cycle.id)?.status).toBe('settled');

    // And out of the app.
    const account = await checkedAccount(ama);
    const form = payment(ama, account, 45_082.5);
    const sent = await call<{ id: string }>(finance, 'post', 'admin/payouts', form, 201);
    await call(second, 'post', `admin/payouts/${sent.id}/approve`, {}, 204);
    expect((await funding(ama)).balancePesewas).toBe(0);
    expect((await funding(ama)).history.at(-1)?.totalPesewas).toBe(0);
  });

  it('waits for cancellations, and is calculated again when an investment was cancelled', async () => {
    const cycle = await openCycle();
    const who = await funded(50_000);
    const { investments } = await invest(who, { Growth: 2 });
    await setStatus(cycle, 'closed');
    const version = (await readyOf(cycle))?.plans[0]?.planVersionId;
    const rates = [{ planVersionId: version, returnBasisPoints: 1000 }];
    const { id } = await calculate(cycle, rates);

    const url = `admin/investments/${investments[0]?.id}/cancellation`;
    await call(ops, 'post', url, { reason: 'Signed by mistake' }, 204);
    const approve = (run: string, status: number) =>
      call(second, 'post', `admin/earnings/${run}/approve`, {}, status);
    expect((await approve(id, 409)).code).toBe('cancellations_waiting');
    await call(finance, 'post', `${url}/decision`, { approve: true }, 204);
    expect((await approve(id, 409)).code).toBe('investments_changed');

    await call(finance, 'post', `admin/earnings/${id}/reject`, { reason: 'One less' }, 204);
    const again = await calculate(cycle, rates);
    await approve(again.id, 204);
    expect((await funding(who)).balancePesewas).toBe(5_000_000 + 250_000);
    // The income limit still counts what was invested in the last 12 months.
    await openAndClose(async () => {
      const { limits } = await call<Investing>(who, 'get', 'me/investing');
      expect(limits?.income?.leftPesewas).toBe(20_000_000 - 2_500_000);
    });
  });

  it('is only for Finance to calculate', async () => {
    await call(ops, 'get', 'admin/earnings', undefined, 403);
    const form = { cycleId: crypto.randomUUID(), rates: [] };
    await call(admin, 'post', 'admin/earnings', form, 403);
    await call(await person('investor'), 'get', 'admin/earnings', undefined, 403);
  });
});

async function openAndClose(work: () => Promise<void>) {
  const cycle = await openCycle();
  await work();
  await setStatus(cycle, 'closed');
}

describe('the return of a plan', () => {
  it('stays hidden from investors until a super admin shows it', async () => {
    await setRate('Starter', 1250);
    const who = await investor();
    const seen = async () =>
      (await call<Investing>(who, 'get', 'me/investing')).plans.find(
        ({ name }) => name === 'Starter',
      )?.returnBasisPoints;
    expect(await seen()).toBeNull();
    await call(finance, 'post', 'admin/returns', { visible: true }, 403);
    await call(admin, 'post', 'admin/returns', { visible: true }, 204);
    expect(await seen()).toBe(1250);
    await call(admin, 'post', 'admin/returns', { visible: false }, 204);
    expect(await seen()).toBeNull();
    await setRate('Starter', 0, 400);
  });

  it('grows day by day for investors once it is shown and the cycle has an end date', async () => {
    const cycle = await openCycle();
    await setRate('Starter', 1000);
    const ama = await funded(35_000);
    await invest(ama, { Starter: 1, Growth: 1 });
    const growth = async () =>
      (await call<Investing>(ama, 'get', 'me/investing')).investments.map((item) => item.growth);
    await call(admin, 'post', 'admin/returns', { visible: true }, 204);
    // No end date yet.
    expect(await growth()).toEqual([null, null]);

    const dates = { name: cycle.name, opensOn: cycle.opensOn, closesOn: cycle.closesOn };
    const edit = (endsOn: string, status = 200) =>
      call(
        admin,
        'patch',
        `admin/cycles/${cycle.id}`,
        { ...dates, targetPesewas: cycle.targetPesewas, endsOn },
        status,
      );
    await edit(cycle.closesOn, 400);
    await edit('2100-06-30');
    // Newest first. Growth was signed without a rate, so it shows nothing until Finance enters one.
    expect(await growth()).toEqual([
      null,
      { rateBasisPoints: 1000, startsOn: today(), endsOn: '2100-06-30' },
    ]);
    await call(admin, 'post', 'admin/returns', { visible: false }, 204);
    expect(await growth()).toEqual([null, null]);
    await setStatus(cycle, 'closed');
  });
});

describe('payout accounts', () => {
  it('needs an approved identity, a code and a check by staff', async () => {
    const stranger = await person('investor');
    const refused = await call(stranger, 'post', 'me/payout-account/code', momo(), 409);
    expect(refused.code).toBe('not_verified');

    const who = await investor();
    await call(who, 'post', 'me/payout-account/code', momo({ number: '12345' }), 400);
    const added = await addAccount(who, momo({ number: '+233 24 123 4567' }));
    expect(added).toMatchObject({
      account: null,
      next: { number: '0241234567', status: 'pending' },
    });
    expect((await inbox(who))[0]?.title).toBe('New payout account');
    const pending = await call(who, 'post', 'me/payout-account/code', momo(), 409);
    expect(pending.code).toBe('account_pending');

    await call(ops, 'get', 'admin/payout-accounts', undefined, 403);
    const waiting = await call<AccountToCheck[]>(finance, 'get', 'admin/payout-accounts');
    const mine = waiting.find(({ investor: { id } }) => id === who.user.id);
    expect(mine).toMatchObject({ number: '0241234567', current: null });
    await call(finance, 'post', `admin/payout-accounts/${mine?.id}/verify`, {}, 204);
    await call(second, 'post', `admin/payout-accounts/${mine?.id}/verify`, {}, 409);

    // The old one stays in use until the new one is checked.
    const bank = { type: 'bank', provider: 'GCB Bank', accountName: 'Ama M', number: '1234567890' };
    const changed = await addAccount(who, bank);
    expect(changed).toMatchObject({
      account: { provider: 'MTN MoMo' },
      next: { provider: 'GCB Bank', status: 'pending' },
    });
    const reason = 'The name is not yours';
    const url = `admin/payout-accounts/${changed.next?.id}`;
    await call(finance, 'post', `${url}/reject`, { reason }, 204);
    expect(await call<MyPayouts>(who, 'get', 'me/payouts')).toMatchObject({
      account: { provider: 'MTN MoMo' },
      next: { status: 'rejected', reason },
    });
    await checkedAccount(who, { ...bank, accountName: 'Ama Mensah' });
    expect(await call<MyPayouts>(who, 'get', 'me/payouts')).toMatchObject({
      account: { provider: 'GCB Bank' },
      next: null,
    });
  });

  it('cannot be added with a code that was sent to someone else', async () => {
    const [one, other] = [await investor(), await investor()];
    const sent = await call<CodeSent>(one, 'post', 'me/payout-account/code', momo());
    const proof = { challengeId: sent.challengeId, code: sent.devCode };
    await call(other, 'post', 'me/payout-account', proof, 400);
  });
});

describe('payments to investors', () => {
  it('takes the money off at once and needs a second person', async () => {
    const who = await funded(1_000);
    const account = await checkedAccount(who);
    const due = await allDue();
    expect(due.find(({ investor: { id } }) => id === who.user.id)).toMatchObject({
      balancePesewas: 100_000,
      account: { id: account },
    });

    await call(admin, 'post', 'admin/payouts', payment(who, account, 400), 403);
    const tooMuch = await call(finance, 'post', 'admin/payouts', payment(who, account, 1_001), 409);
    expect(tooMuch.code).toBe('balance_too_low');
    const form = payment(who, account, 400);
    const { id } = await call<{ id: string }>(finance, 'post', 'admin/payouts', form, 201);
    const twice = await call(second, 'post', 'admin/payouts', form, 409);
    expect(twice.code).toBe('already_recorded');
    expect((await funding(who)).balancePesewas).toBe(60_000);
    const again = await call(finance, 'post', 'admin/payouts', payment(who, account, 601), 409);
    expect(again.code).toBe('balance_too_low');
    expect((await call<MyPayouts>(who, 'get', 'me/payouts')).payouts).toMatchObject([
      { amountPesewas: 40_000, status: 'recorded' },
    ]);

    const own = await call(finance, 'post', `admin/payouts/${id}/approve`, {}, 409);
    expect(own.code).toBe('second_person');
    const page = await call<PayoutPage>(second, 'get', 'admin/payouts');
    expect(page.items.find((item) => item.id === id)?.canApprove).toBe(true);
    await call(second, 'post', `admin/payouts/${id}/approve`, {}, 204);
    await call(admin, 'post', `admin/payouts/${id}/approve`, {}, 409);
    expect((await funding(who)).balancePesewas).toBe(60_000);
    expect(await call<PayoutDetail>(finance, 'get', `admin/payouts/${id}`)).toMatchObject({
      status: 'approved',
      balancePesewas: 60_000,
    });
    expect((await inbox(who))[0]).toMatchObject({ title: 'We have paid you' });
  });

  it('gives the money back when it is rejected, and only then can be recorded again', async () => {
    const who = await funded(500);
    const account = await checkedAccount(who);
    const form = payment(who, account, 500);
    const { id } = await call<{ id: string }>(finance, 'post', 'admin/payouts', form, 201);
    expect((await funding(who)).balancePesewas).toBe(0);
    await call(finance, 'post', `admin/payouts/${id}/reject`, { reason: 'Wrong amount' }, 204);
    expect((await funding(who)).balancePesewas).toBe(50_000);
    await call(finance, 'post', 'admin/payouts', form, 201);
  });

  it('does not let two payments at once take more than there is', async () => {
    const who = await funded(100);
    const account = await checkedAccount(who);
    const tries = await Promise.allSettled(
      [1, 2, 3].map(() => call(finance, 'post', 'admin/payouts', payment(who, account, 60), 201)),
    );
    expect(tries.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect((await funding(who)).balancePesewas).toBe(4_000);
  });

  it('goes only to the account that was on the screen', async () => {
    const who = await funded(100);
    const old = await checkedAccount(who);
    await checkedAccount(who);
    const refused = await call(finance, 'post', 'admin/payouts', payment(who, old, 50), 409);
    expect(refused.code).toBe('account_changed');
  });

  it('is guarded by the database too', async () => {
    const who = await funded(100);
    const payoutAccountId = await checkedAccount(who);
    const data = {
      investorId: who.user.id,
      payoutAccountId,
      amountPesewas: 5_000n,
      paidOn: new Date(today()),
      reference: `DB${unique()}`,
      recordedBy: finance.user.id,
    };
    const extra = { ...data, amountPesewas: 10_001n, reference: `DB${unique()}` };
    await expect(prisma.payout.create({ data: extra })).rejects.toThrow();
    const payout = await prisma.payout.create({ data });
    const where = { id: payout.id };
    await expect(prisma.payout.update({ where, data: { amountPesewas: 1n } })).rejects.toThrow();
    const decision = { status: 'approved' as const, decidedAt: new Date() };
    await expect(
      prisma.payout.update({ where, data: { ...decision, decidedBy: finance.user.id } }),
    ).rejects.toThrow();
    await expect(prisma.payout.delete({ where })).rejects.toThrow();
    // Not before it is approved.
    await expect(
      prisma.ledgerEntry.create({
        data: {
          investorId: who.user.id,
          type: 'payout',
          amountPesewas: -5_000n,
          payoutId: payout.id,
          createdBy: second.user.id,
        },
      }),
    ).rejects.toThrow();
  });
});

async function allDue() {
  const items: DuePage['items'] = [];
  let next: string | null = null;
  do {
    const url: string = `admin/payouts/due${next ? `?after=${next}` : ''}`;
    const page: DuePage = await call<DuePage>(finance, 'get', url);
    items.push(...page.items);
    ({ next } = page);
  } while (next);
  return items;
}
