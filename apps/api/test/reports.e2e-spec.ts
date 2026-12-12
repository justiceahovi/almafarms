import { rm } from 'node:fs/promises';
import type {
  Cycle,
  NotificationList,
  Report,
  ReportDetail,
  StaffReportDetail,
  StaffReportPage,
} from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { RedisService } from '../src/queue/redis.service.js';
import { type Person, actors, startApp, unique } from './people.js';

const PDF = Buffer.from('%PDF-1.7\nA farm report\n%%EOF');

let app: NestExpressApplication;
let prisma: PrismaService;
let person: ReturnType<typeof actors>['person'];
let investor: ReturnType<typeof actors>['investor'];
let call: ReturnType<typeof actors>['call'];
let ops: Person;
let cycleId: string;

beforeAll(async () => {
  app = await startApp();
  ({ person, investor, call } = actors(app));
  prisma = app.get(PrismaService);
  ops = await person('ops');
  const admin = await person('super_admin');
  const cycle = await call<Cycle>(
    admin,
    'post',
    'admin/cycles',
    {
      name: `Reports ${unique()}`,
      opensOn: '2026-01-01',
      closesOn: '2026-06-30',
      targetPesewas: 100_000_000,
    },
    201,
  );
  cycleId = cycle.id;
});
beforeEach(() => app.get(RedisService).client.flushdb());
afterAll(async () => {
  await app.close();
  await rm(process.env.DOCUMENTS_DIR ?? '', { recursive: true, force: true });
});

const form = (change: object = {}) => ({
  cycleId,
  title: `Harvest ${unique()}`,
  body: 'The first field was harvested this week.',
  ...change,
});
async function draft(change: object = {}): Promise<string> {
  return (await call<{ id: string }>(ops, 'post', 'admin/reports', form(change), 201)).id;
}
const open = (id: string) => call<StaffReportDetail>(ops, 'get', `admin/reports/${id}`);
const publish = async (id: string) =>
  call(ops, 'post', `admin/reports/${id}/publish`, { revision: (await open(id)).revision }, 204);
const upload = (id: string, content: Buffer) =>
  request(app.getHttpServer())
    .post(`/v1/admin/reports/${id}/pdf`)
    .set('Authorization', `Bearer ${ops.token}`)
    .set('Content-Type', 'application/pdf')
    .send(content);

describe('farm reports', () => {
  it('reach every investor with a message once published, and nobody before', async () => {
    const approved = await investor();
    const unchecked = await person('investor');
    const suspended = await person('investor');
    await prisma.user.update({ where: { id: suspended.user.id }, data: { status: 'suspended' } });
    const id = await draft({ title: 'Rice harvest' });
    expect((await upload(id, PDF)).status).toBe(204);

    const before = await call<Report[]>(approved, 'get', 'me/reports');
    expect(before.map((report) => report.id)).not.toContain(id);
    await call(approved, 'get', `me/reports/${id}`, undefined, 404);
    await call(approved, 'get', `me/reports/${id}/pdf`, undefined, 404);

    await publish(id);
    for (const who of [approved, unchecked]) {
      const [latest] = await call<Report[]>(who, 'get', 'me/reports');
      expect(latest).toMatchObject({ id, title: 'Rice harvest', hasPdf: true });
      const { items } = await call<NotificationList>(who, 'get', 'me/notifications');
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        kind: 'report_published',
        subjectId: id,
        body: 'Rice harvest',
        read: false,
      });
    }
    expect(await prisma.notification.count({ where: { userId: suspended.user.id } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: ops.user.id } })).toBe(0);

    const report = await call<ReportDetail>(approved, 'get', `me/reports/${id}`);
    expect(report.body).toBe('The first field was harvested this week.');
    const { link } = await call<{ link: string }>(approved, 'get', `me/reports/${id}/pdf`);
    const file = await request(app.getHttpServer()).get(`/v1/files/${link}`);
    expect(file.status).toBe(200);
    expect(file.headers['content-disposition']).toContain('almafarms-report.pdf');
    expect(file.body).toEqual(PDF);

    const page = await call<StaffReportPage>(ops, 'get', 'admin/reports');
    expect(page.items[0]).toMatchObject({ id, status: 'published', publishedBy: ops.user.name });
    expect((await open(id)).investors).toBe(
      await prisma.notification.count({ where: { subjectId: id } }),
    );
  });

  it('are published as they were on the screen, once', async () => {
    const id = await draft();
    const { revision } = await open(id);
    const edited = form({ title: 'Second thoughts' });
    await call(ops, 'patch', `admin/reports/${id}`, { ...edited, revision }, 204);
    const stale = await call(ops, 'post', `admin/reports/${id}/publish`, { revision }, 409);
    expect(stale.code).toBe('report_changed');
    await call(ops, 'patch', `admin/reports/${id}`, { ...edited, revision }, 409);

    const now = (await open(id)).revision;
    const answers = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(`/v1/admin/reports/${id}/publish`)
          .set('Authorization', `Bearer ${ops.token}`)
          .send({ revision: now }),
      ),
    );
    expect(answers.map(({ status }) => status).sort()).toEqual([204, 409]);

    // Investors have read it, so it stays as it is.
    await call(ops, 'patch', `admin/reports/${id}`, { ...edited, revision: now }, 409);
    expect((await upload(id, PDF)).status).toBe(409);
    await expect(
      prisma.report.update({ where: { id }, data: { body: 'Something else' } }),
    ).rejects.toThrow(/cannot be edited/);
    await expect(prisma.report.delete({ where: { id } })).rejects.toThrow();
  });

  it('can be withdrawn, with the messages about them', async () => {
    const who = await investor();
    const id = await draft();
    await call(ops, 'post', `admin/reports/${id}/withdraw`, { reason: 'Too early' }, 409);
    await publish(id);
    await call(ops, 'post', `admin/reports/${id}/withdraw`, { reason: 'Wrong numbers' }, 204);

    await call(who, 'get', `me/reports/${id}`, undefined, 404);
    expect((await call<NotificationList>(who, 'get', 'me/notifications')).items).toEqual([]);
    expect(await open(id)).toMatchObject({ status: 'withdrawn', withdrawReason: 'Wrong numbers' });
    const actions = await prisma.auditLog.findMany({
      where: { entityId: id },
      orderBy: { id: 'asc' },
    });
    expect(actions.map(({ action }) => action)).toEqual([
      'report.created',
      'report.published',
      'report.withdrawn',
    ]);
  });

  it('take only a PDF, which can be replaced or removed while it is a draft', async () => {
    const id = await draft();
    expect((await upload(id, Buffer.from('<html>not a pdf</html>'))).status).toBe(400);
    expect((await upload(id, PDF)).status).toBe(204);
    const first = await open(id);
    expect((await upload(id, PDF)).status).toBe(204);
    const second = await open(id);
    expect(second.pdf?.id).not.toBe(first.pdf?.id);
    expect(second.revision).toBe(first.revision + 1);
    expect(await prisma.document.count({ where: { id: first.pdf!.id } })).toBe(0);
    await call(ops, 'post', `admin/reports/${id}/pdf/remove`, {}, 204);
    expect((await open(id)).pdf).toBeNull();
  });

  it('are written by Operations only, for a cycle that exists', async () => {
    for (const who of [await person('finance'), await investor()]) {
      await call(who, 'post', 'admin/reports', form(), 403);
      await call(who, 'get', 'admin/reports', undefined, 403);
    }
    await call(ops, 'get', 'me/reports', undefined, 403);
    const missing = form({ cycleId: '00000000-0000-4000-8000-000000000000' });
    expect((await call(ops, 'post', 'admin/reports', missing, 400)).code).toBe('no_such_cycle');
  });
});
