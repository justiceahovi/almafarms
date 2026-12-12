import { type AddressInfo, type Server, createServer } from 'node:net';
import { type Cycle, ghsToPesewas, today } from '@almafarms/shared';
import type { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/config/env.js';
import { CycleService } from '../src/funding/cycle.service.js';
import { PlanService } from '../src/funding/plan.service.js';
import { LimitService } from '../src/investing/limit.service.js';
import { DeliveryService } from '../src/notifications/delivery.service.js';
import { EmailService } from '../src/notifications/email.service.js';
import { NotificationService } from '../src/notifications/notification.service.js';
import { PushService } from '../src/notifications/push.service.js';
import { ReminderService } from '../src/notifications/reminder.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { type Person, actors, depositLine, startApp, unique } from './people.js';

const DAY_MS = 24 * 60 * 60 * 1000;

let app: NestExpressApplication;
let prisma: PrismaService;
let notifications: NotificationService;
let person: ReturnType<typeof actors>['person'];
let investor: ReturnType<typeof actors>['investor'];
let call: ReturnType<typeof actors>['call'];
let mailServer: Server;
let mails: string[] = [];

/** Writes down the mail it gets and refuses anyone called "gone". */
const startMailServer = (): Server =>
  createServer((socket) => {
    let mail: string | null = null;
    let pending = '';
    const answer = (line: string): void => {
      if (mail !== null) {
        if (line !== '.') {
          mail += `${line}\n`;
          return;
        }
        mails.push(mail);
        mail = null;
        socket.write('250 ok\r\n');
      } else if (line.startsWith('DATA')) {
        mail = '';
        socket.write('354 go on\r\n');
      } else if (line.startsWith('RCPT') && line.includes('gone')) {
        socket.write('550 no such person\r\n');
      } else {
        socket.write('250 ok\r\n');
      }
    };
    socket.on('error', () => undefined);
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      const lines = (pending + chunk.toString()).split('\r\n');
      pending = lines.pop() ?? '';
      lines.forEach(answer);
    });
  });

beforeAll(async () => {
  app = await startApp();
  ({ person, investor, call } = actors(app));
  prisma = app.get(PrismaService);
  notifications = app.get(NotificationService, { strict: false });
  mailServer = startMailServer();
  await new Promise<void>((resolve) => mailServer.listen(0, '127.0.0.1', resolve));
});
beforeEach(async () => {
  mails = [];
  await app.get(RedisService).client.flushdb();
  // What other tests left behind is not sent here.
  const now = new Date();
  await prisma.notification.updateMany({
    where: { OR: [{ pushedAt: null }, { emailedAt: null }] },
    data: { pushedAt: now, emailedAt: now },
  });
  await prisma.pushDevice.deleteMany();
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await app.close();
  mailServer.close();
});

function delivery(): DeliveryService {
  const { port } = mailServer.address() as AddressInfo;
  const settings: Partial<Env> = {
    PUSH_PROVIDER: 'expo',
    EMAIL_PROVIDER: 'smtp',
    SMTP_URL: `smtp://127.0.0.1:${port}`,
    EMAIL_FROM: 'Almafarms <hello@almafarms.test>',
  };
  const config = {
    get: (name: keyof Env) => settings[name],
  } as unknown as ConfigService<Env, true>;
  return new DeliveryService(prisma, new PushService(config), new EmailService(config));
}

type Answer = (body: unknown) => { status?: number; data?: unknown };
function pushServer(answer: Answer) {
  const requests: { path: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', (url: string, init: { body: string }) => {
    const body: unknown = JSON.parse(init.body);
    requests.push({ path: url.split('/').at(-1) ?? '', body });
    const { status = 200, data } = answer(body);
    return Promise.resolve(new Response(JSON.stringify({ data }), { status }));
  });
  return requests;
}
const allOk: Answer = (body) => ({
  data: (body as unknown[]).map(() => ({ status: 'ok', id: `ticket-${unique()}` })),
});

const newToken = () => `ExponentPushToken[${String(unique()).padStart(22, 'x')}]`;
async function phone(who: Person, token = newToken()): Promise<string> {
  await call(who, 'post', 'me/push-token', { token }, 204);
  return token;
}
const credited = (who: Person) =>
  notifications.add(prisma, who.user.id, 'deposit_credited', {
    amountPesewas: 2_000_000,
    balancePesewas: 2_500_000,
  });
const rows = (who: Person) =>
  prisma.notification.findMany({ where: { userId: who.user.id }, orderBy: { id: 'asc' } });

describe('sending messages', () => {
  it('reaches the phone and the inbox once, without amounts', async () => {
    const who = await investor();
    const token = await phone(who);
    const requests = pushServer(allOk);
    await credited(who);
    await delivery().run();
    await delivery().run();

    expect(requests).toHaveLength(1);
    expect(requests[0]?.body).toMatchObject([
      { to: token, title: 'Deposit credited', data: { kind: 'deposit_credited', subjectId: null } },
    ]);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toContain(`To: ${who.user.email}`);
    expect(mails[0]).toContain('Subject: Deposit credited');
    for (const sent of [JSON.stringify(requests), mails[0] ?? '']) {
      expect(sent).not.toMatch(/GHS|20,000|25,000/);
    }
  });

  it('tells many phones about a report in one request, and sends no email', async () => {
    const people: Person[] = [];
    const tokens: string[] = [];
    for (let count = 0; count < 25; count++) {
      const who = await person('investor');
      people.push(who);
      tokens.push(await phone(who));
    }
    const requests = pushServer(allOk);
    await notifications.addAll(
      prisma,
      people.map(({ user }) => user.id),
      'report_published',
      { subject: 'Rice harvest' },
    );
    await delivery().run();
    expect(requests).toHaveLength(1);
    const sent = requests[0]?.body as { to: string; body: string }[];
    expect(sent.map(({ to }) => to).sort()).toEqual([...tokens].sort());
    expect(sent[0]?.body).toBe('Rice harvest');
    expect(mails).toHaveLength(0);
  });

  it('tries again when the push service is down, while email goes on', async () => {
    const who = await person('investor');
    await phone(who);
    pushServer(() => ({ status: 503 }));
    await credited(who);
    await expect(delivery().run()).rejects.toThrow(/503/);
    expect(mails).toHaveLength(1);
    expect((await rows(who))[0]?.pushedAt).toBeNull();

    const requests = pushServer(allOk);
    await delivery().run();
    expect(requests).toHaveLength(1);
    expect(mails).toHaveLength(1);
  });

  it('gives up on old messages and on requests the service will never take', async () => {
    const who = await person('investor');
    await phone(who);
    const refused = pushServer(() => ({ status: 400 }));
    await credited(who);
    await delivery().run();
    expect(refused).toHaveLength(1);

    mails = [];
    const requests = pushServer(allOk);
    await prisma.notification.create({
      data: {
        userId: who.user.id,
        kind: 'kyc_approved',
        payload: {},
        createdAt: new Date(Date.now() - 2 * DAY_MS),
      },
    });
    await delivery().run();
    expect(requests).toHaveLength(0);
    expect(mails).toHaveLength(0);
    for (const { pushedAt, emailedAt } of await rows(who)) {
      expect(pushedAt).not.toBeNull();
      expect(emailedAt).not.toBeNull();
    }
  });

  it('forgets a phone where the app was removed, also when that shows later', async () => {
    const first = await person('investor');
    const second = await person('investor');
    const removed = await phone(first);
    const kept = await phone(second);
    const details = { error: 'DeviceNotRegistered' };
    pushServer((body) => ({
      data: (body as { to: string }[]).map(({ to }) =>
        to === removed
          ? { status: 'error', message: 'gone', details }
          : { status: 'ok', id: 'ticket-kept' },
      ),
    }));
    await credited(first);
    await credited(second);
    await delivery().run();
    expect((await prisma.pushDevice.findMany()).map(({ token }) => token)).toEqual([kept]);

    const requests = pushServer(() => ({
      data: { 'ticket-kept': { status: 'error', details } },
    }));
    await delivery().run();
    expect(requests).toHaveLength(0);
    await prisma.pushDevice.updateMany({ data: { ticketAt: new Date(Date.now() - 20 * 60_000) } });
    await delivery().run();
    expect(requests).toEqual([{ path: 'getReceipts', body: { ids: ['ticket-kept'] } }]);
    expect(await prisma.pushDevice.count()).toBe(0);
  });

  it('follows the newest sign-in on a phone and stops after signing out', async () => {
    const first = await person('investor');
    const second = await person('investor');
    const token = await phone(first);
    await phone(second, token);
    const requests = pushServer(allOk);
    await credited(first);
    await delivery().run();
    expect(requests).toHaveLength(0);

    await prisma.session.updateMany({
      where: { userId: second.user.id },
      data: { revokedAt: new Date() },
    });
    await credited(second);
    await delivery().run();
    expect(requests).toHaveLength(0);
    await call(first, 'post', 'me/push-token', { token: 'something else' }, 400);
  });

  it('goes on after an address that does not exist', async () => {
    const gone = await person('investor');
    await prisma.user.update({
      where: { id: gone.user.id },
      data: { email: `gone${unique()}@example.com` },
    });
    const who = await person('investor');
    pushServer(allOk);
    await credited(gone);
    await credited(who);
    await delivery().run();
    expect(mails).toHaveLength(1);
    expect((await rows(gone))[0]?.emailedAt).not.toBeNull();
  });
});

describe('reminders', () => {
  const dayFromNow = (days: number) => today(new Date(Date.now() + days * DAY_MS));
  /** Enough for the limit that the law sets. */
  const withIncome = { annualIncomePesewas: 200_000_000n };
  let admin: Person;
  let cycle: Cycle;

  beforeAll(async () => {
    admin = await person('super_admin');
    await prisma.plan.updateMany({ data: { active: true } });
    cycle = await call<Cycle>(
      admin,
      'post',
      'admin/cycles',
      {
        name: `Reminders ${unique()}`,
        opensOn: today(),
        closesOn: dayFromNow(60),
        targetPesewas: ghsToPesewas(6_300_000),
      },
      201,
    );
    await setStatus('open');
  });
  afterAll(() => setStatus('closed'));

  const setStatus = (status: string) =>
    call(admin, 'post', `admin/cycles/${cycle.id}/status`, { status });
  const setClosing = (days: number) =>
    prisma.cycle.update({
      where: { id: cycle.id },
      data: { closesOn: new Date(dayFromNow(days)) },
    });
  const remind = () =>
    new ReminderService(
      prisma,
      app.get(CycleService, { strict: false }),
      app.get(PlanService, { strict: false }),
      app.get(LimitService, { strict: false }),
      notifications,
    ).run();
  const deposit = async (who: Person, amountPesewas: number) => {
    const line = depositLine(who.user.id, { amountPesewas });
    const { id } = await call<{ id: string }>(
      await person('finance'),
      'post',
      'admin/deposits',
      line,
      201,
    );
    await call(await person('finance'), 'post', `admin/deposits/${id}/confirm`, {}, 204);
  };
  const reminders = async (who: Person) =>
    (await rows(who)).map(({ kind }) => kind).filter((kind) => kind !== 'deposit_credited');

  it('mention a balance that waits for days, once', async () => {
    const who = await investor(withIncome);
    const withLittle = await investor(withIncome);
    await deposit(who, 2_000_000);
    await deposit(withLittle, 100);
    await remind();
    expect(await reminders(who)).toEqual([]);

    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 4 * DAY_MS });
    try {
      await remind();
      await remind();
    } finally {
      vi.useRealTimers();
    }
    expect(await reminders(who)).toEqual(['balance_waiting']);
    expect(await reminders(withLittle)).toEqual([]);
  });

  it('say that the cycle closes soon, a week and a day before', async () => {
    const who = await investor(withIncome);
    const unchecked = await person('investor');
    const withoutIncome = await investor();
    await setClosing(6);
    await remind();
    await remind();
    expect(await reminders(who)).toEqual(['cycle_closing']);
    await setClosing(1);
    await remind();
    expect(await reminders(who)).toEqual(['cycle_closing', 'cycle_closing']);
    expect(await reminders(unchecked)).toEqual([]);
    // Nobody is asked to invest more than they may, or when there is no room left.
    expect(await reminders(withoutIncome)).toEqual([]);
    await prisma.cycle.update({ where: { id: cycle.id }, data: { targetPesewas: 1n } });
    const late = await investor(withIncome);
    await remind();
    expect(await reminders(late)).toEqual([]);
  });
});
