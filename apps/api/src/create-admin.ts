// Creates the first super admin and prints their invite link:
//   pnpm --filter @almafarms/api create-admin "Ama Mensah" ama@example.com
// In Docker: docker compose exec api node dist/create-admin.js "Ama Mensah" ama@example.com
import { inviteStaffSchema } from '@almafarms/shared';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AccountsModule } from './accounts.module.js';
import { AppConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { QueueModule } from './queue/queue.module.js';
import { StaffService } from './staff/staff.service.js';

@Module({ imports: [AppConfigModule, PrismaModule, QueueModule, AccountsModule] })
class CommandModule {}

const [name, email] = process.argv.slice(2);
const input = inviteStaffSchema.safeParse({ name, email, role: 'super_admin' });
if (!input.success) {
  console.error('Usage: create-admin "Full Name" email@example.com');
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(CommandModule, { logger: ['error'] });
try {
  const invite = await app.get(StaffService).inviteFirstAdmin(input.data.name, input.data.email);
  const site = process.env.ADMIN_URL ?? 'http://localhost:3000';
  console.log(`Open this link within 72 hours. It works once:\n${site}/invite#${invite.token}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await app.close();
}
