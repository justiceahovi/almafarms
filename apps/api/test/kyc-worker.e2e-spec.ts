import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { CryptoService } from '../src/crypto/crypto.service.js';
import { AppModule } from '../src/app.module.js';
import { cardContext } from '../src/kyc/kyc.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { APP_OPTIONS, setupApp } from '../src/setup-app.js';
import { WorkerModule } from '../src/worker.module.js';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { KYC_QUEUE, KYC_SEND_JOB, KYC_SWEEP_JOB } from '../src/queue/queue.constants.js';

let app: NestExpressApplication;
let worker: INestApplicationContext;
let prisma: PrismaService;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({ ...APP_OPTIONS, logger: ['error'] });
  setupApp(app);
  // The port in KYC_CALLBACK_URL, see env.ts.
  await app.listen(4999);
  worker = await Test.createTestingModule({ imports: [WorkerModule] }).compile();
  await worker.init();
  prisma = app.get(PrismaService);
});
afterAll(async () => {
  await worker.close();
  await app.close();
});

async function waitingCheck(card: string, createdAt = new Date()) {
  const id = randomUUID();
  const user = await prisma.user.create({
    data: {
      role: 'investor',
      status: 'active',
      email: `${id}@example.com`,
      phone: `+23320${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`,
      passwordHash: 'unused',
    },
  });
  const crypto = app.get(CryptoService);
  return prisma.kycCheck.create({
    data: {
      userId: user.id,
      provider: 'test',
      ghanaCardNo: crypto.encrypt(card, cardContext(user.id)),
      ghanaCardHash: crypto.lookupHash(card),
      consentedAt: createdAt,
      createdAt,
    },
  });
}

const resultOf = async (id: string) =>
  (await prisma.kycCheck.findUniqueOrThrow({ where: { id } })).result;

it(
  'sends a check to the provider and takes the answer from its webhook',
  { timeout: 15_000 },
  async () => {
    const queue = app.get<Queue>(getQueueToken(KYC_QUEUE));
    const [good, bad] = await Promise.all([
      waitingCheck('GHA-811111111-1'),
      waitingCheck('GHA-811111111-9'),
    ]);
    for (const { id } of [good, bad]) await queue.add(KYC_SEND_JOB, { checkId: id });
    await vi.waitFor(
      async () => {
        expect(await resultOf(good.id)).toBe('passed');
        expect(await resultOf(bad.id)).toBe('failed');
      },
      { timeout: 10_000, interval: 100 },
    );
  },
);

it('finds a check whose job was lost', { timeout: 15_000 }, async () => {
  const lost = await waitingCheck('GHA-822222222-1', new Date(Date.now() - 5 * 60_000));
  await app.get<Queue>(getQueueToken(KYC_QUEUE)).add(KYC_SWEEP_JOB, {});
  await vi.waitFor(async () => expect(await resultOf(lost.id)).toBe('passed'), {
    timeout: 10_000,
    interval: 100,
  });
});
