import type { ApiError } from '@almafarms/shared';
import { today } from '@almafarms/shared';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { expect } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { SessionService } from '../src/auth/session.service.js';
import type { InvestorProfile, Role, User } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { APP_OPTIONS, setupApp } from '../src/setup-app.js';

export interface Person {
  user: User;
  token: string;
}

// The test files share one database, one after the other.
let next = Math.floor(Math.random() * 900_000);
export const unique = (): number => next++;

export async function startApp(): Promise<NestExpressApplication> {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    ...APP_OPTIONS,
    logger: false,
  });
  setupApp(app);
  return app.init();
}

/** Makes people and acts as them. */
export function actors(app: NestExpressApplication) {
  const prisma = app.get(PrismaService);

  async function person(role: Role): Promise<Person> {
    const n = unique();
    const user = await prisma.user.create({
      data: {
        role,
        status: 'active',
        email: `person${n}@example.com`,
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
  async function investor(
    profile: Partial<InvestorProfile> = {},
  ): Promise<Person & { reference: string }> {
    const who = await person('investor');
    const reviewer = await person('ops');
    const reference = `ALM-${String(unique()).padStart(6, '0')}`;
    await prisma.investorProfile.create({
      data: {
        userId: who.user.id,
        fullName: who.user.name,
        depositReference: reference,
        ...profile,
      },
    });
    await prisma.kycCheck.create({
      data: {
        userId: who.user.id,
        provider: 'test',
        ghanaCardNo: 'unused',
        ghanaCardHash: `unused${unique()}`,
        consentedAt: new Date(),
        result: 'passed',
        status: 'approved',
        reviewedBy: reviewer.user.id,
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

  return { person, investor, call };
}

/** What Finance types in from the bank statement. */
export const depositLine = (investorId: string | null, change: object = {}) => ({
  investorId,
  amountPesewas: 2_000_000,
  paidOn: today(),
  payerName: 'Ama Mensah',
  bankReference: `GCB-${unique()}`,
  receiptId: null,
  ...change,
});
