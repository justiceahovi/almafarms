import type {
  Dashboard,
  InvestorTicketDetail,
  InvestorTicketPage,
  NotificationList,
  Ticket,
  TicketDetail,
} from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { type Person, actors, startApp } from './people.js';

let app: NestExpressApplication;
let prisma: PrismaService;
let person: ReturnType<typeof actors>['person'];
let investor: ReturnType<typeof actors>['investor'];
let call: ReturnType<typeof actors>['call'];
let ops: Person;

beforeAll(async () => {
  app = await startApp();
  ({ person, investor, call } = actors(app));
  prisma = app.get(PrismaService);
  ops = await person('ops');
});
beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(() => app.close());

const complaint = { kind: 'complaint', subject: 'My deposit', body: 'I paid on Monday.' };
const ask = (who: Person, change: object = {}) =>
  call<TicketDetail>(who, 'post', 'me/support', { ...complaint, ...change }, 201);
const open = (id: string) => call<InvestorTicketDetail>(ops, 'get', `admin/support/${id}`);
const newest = async (id: string) => (await open(id)).messages.at(-1)?.id;

describe('support', () => {
  it('takes a complaint from the investor to our answer and back', async () => {
    const who = await investor({ fullName: 'Ama Mensah' });
    const ticket = await ask(who);
    expect(ticket).toMatchObject({ kind: 'complaint', status: 'open' });
    expect(ticket.messages).toMatchObject([{ fromStaff: false, body: 'I paid on Monday.' }]);

    const waiting = await call<InvestorTicketPage>(ops, 'get', 'admin/support?kind=complaint');
    expect(waiting.items.find(({ id }) => id === ticket.id)).toMatchObject({
      investor: { fullName: 'Ama Mensah', depositReference: who.reference },
    });
    const dashboard = await call<Dashboard>(ops, 'get', 'admin/dashboard');
    expect(dashboard.waiting.tickets).toBe(waiting.open);

    await call(
      ops,
      'post',
      `admin/support/${ticket.id}/answer`,
      { body: 'It is credited now.', seen: await newest(ticket.id) },
      204,
    );
    const { items } = await call<NotificationList>(who, 'get', 'me/notifications');
    expect(items[0]).toMatchObject({
      kind: 'support_reply',
      subjectId: ticket.id,
      body: 'About: My deposit',
    });
    const answered = await call<TicketDetail>(who, 'get', `me/support/${ticket.id}`);
    expect(answered.status).toBe('answered');
    expect(answered.messages[1]).toMatchObject({ fromStaff: true, body: 'It is credited now.' });
    // Investors do not see who of the team wrote it.
    expect(JSON.stringify(answered)).not.toContain(ops.user.name);
    expect((await open(ticket.id)).messages[1]?.author).toBe(ops.user.name);

    const again = await call<TicketDetail>(
      who,
      'post',
      `me/support/${ticket.id}/messages`,
      { body: 'Thank you, I see it.' },
      201,
    );
    expect(again.status).toBe('open');
    expect((await call<Ticket[]>(who, 'get', 'me/support'))[0]?.status).toBe('open');
  });

  it('does not let staff answer or close past a message they have not read', async () => {
    const who = await person('investor');
    const { id } = await ask(who, { kind: 'question' });
    const seen = await newest(id);
    const early = await call(ops, 'post', `admin/support/${id}/close`, { seen }, 409);
    expect(early.code).toBe('not_answered');
    await call(who, 'post', `me/support/${id}/messages`, { body: 'One more thing' }, 201);
    const stale = { body: 'Done', seen };
    expect((await call(ops, 'post', `admin/support/${id}/answer`, stale, 409)).code).toBe(
      'new_message',
    );

    const answer = { body: 'Done', seen: await newest(id), close: true };
    await call(ops, 'post', `admin/support/${id}/answer`, answer, 204);
    expect((await open(id)).status).toBe('closed');
    await call(who, 'post', `me/support/${id}/messages`, { body: 'Not quite' }, 201);
    expect((await open(id)).status).toBe('open');
  });

  it('keeps questions private and every word of them', async () => {
    const who = await person('investor');
    const { id, messages } = await ask(who);
    const other = await person('investor');
    await call(other, 'get', `me/support/${id}`, undefined, 404);
    await call(other, 'post', `me/support/${id}/messages`, { body: 'Hello' }, 404);
    expect(await call<Ticket[]>(other, 'get', 'me/support')).toEqual([]);
    await call(await person('finance'), 'get', `admin/support/${id}`, undefined, 403);
    await call(who, 'get', 'admin/support', undefined, 403);

    const where = { id: messages[0]?.id ?? '' };
    await expect(
      prisma.supportMessage.update({ where, data: { body: 'Changed' } }),
    ).rejects.toThrow();
    await expect(prisma.supportMessage.delete({ where })).rejects.toThrow();
  });

  it('limits how many questions one person can send', async () => {
    const who = await person('investor');
    for (let count = 0; count < 10; count++) await ask(who);
    await call(who, 'post', 'me/support', complaint, 429);
  });
});
