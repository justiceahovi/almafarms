import { type BankAccount, bankAccountSchema } from '@almafarms/shared';
import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const KEY = 'company_bank_account';

/** The company account that investors send their money to. */
@Injectable()
export class BankAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<BankAccount | null> {
    const setting = await this.prisma.setting.findUnique({ where: { key: KEY } });
    return setting ? bankAccountSchema.parse(setting.value) : null;
  }

  async set(account: BankAccount): Promise<BankAccount> {
    await this.prisma.$transaction(async (db) => {
      const before = await db.setting.findUnique({ where: { key: KEY } });
      await db.setting.upsert({
        where: { key: KEY },
        create: { key: KEY, value: account },
        update: { value: account },
      });
      await this.audit.record(db, {
        action: 'settings.bank_account_changed',
        entity: 'setting',
        entityId: 'Company bank account',
        ...(before && { before: bankAccountSchema.parse(before.value) }),
        after: account,
      });
    });
    return account;
  }
}
