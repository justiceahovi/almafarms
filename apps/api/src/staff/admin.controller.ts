import {
  type AuditPage,
  type StaffInvite,
  type StaffMember,
  auditQuerySchema,
  inviteStaffSchema,
  updateStaffSchema,
} from '@almafarms/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSession, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { StaffService } from './staff.service.js';

@Roles('super_admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly staff: StaffService,
    private readonly audit: AuditService,
  ) {}

  @Get('staff')
  list(): Promise<StaffMember[]> {
    return this.staff.list();
  }

  @Post('staff')
  invite(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(inviteStaffSchema)) body: z.output<typeof inviteStaffSchema>,
  ): Promise<StaffInvite> {
    return this.staff.invite(user, body);
  }

  @Patch('staff/:id')
  update(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateStaffSchema)) body: z.output<typeof updateStaffSchema>,
  ): Promise<StaffMember> {
    return this.staff.update(user, id, body);
  }

  @HttpCode(200)
  @Post('staff/:id/reset-access')
  resetAccess(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffInvite> {
    return this.staff.resetAccess(user, id);
  }

  @Get('audit-log')
  auditLog(
    @Query(new ZodPipe(auditQuerySchema)) query: z.output<typeof auditQuerySchema>,
  ): Promise<AuditPage> {
    return this.audit.list(query);
  }
}
