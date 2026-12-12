import {
  type Cycle,
  type Report,
  type ReportDetail,
  type StaffReportDetail,
  type StaffReportPage,
  refuseSchema,
  reportEditSchema,
  reportQuerySchema,
  reportRevisionSchema,
  reportSchema,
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
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { CycleService } from '../funding/cycle.service.js';
import { ReportService } from './report.service.js';

@Roles('investor')
@Controller('me/reports')
export class ReportController {
  constructor(private readonly reports: ReportService) {}

  @Get()
  list(): Promise<Report[]> {
    return this.reports.published();
  }

  @Get(':id')
  read(@Param('id', ParseUUIDPipe) id: string): Promise<ReportDetail> {
    return this.reports.read(id);
  }

  @Get(':id/pdf')
  pdf(@Param('id', ParseUUIDPipe) id: string): Promise<{ link: string }> {
    return this.reports.pdfLink(id);
  }
}

@Roles('ops')
@Controller('admin/reports')
export class StaffReportController {
  constructor(
    private readonly reports: ReportService,
    private readonly cycles: CycleService,
    private readonly limits: RateLimitService,
  ) {}

  @Get()
  list(
    @Query(new ZodPipe(reportQuerySchema)) query: z.output<typeof reportQuerySchema>,
  ): Promise<StaffReportPage> {
    return this.reports.list(query);
  }

  /** To choose one for a report. */
  @Get('cycles')
  async listCycles(): Promise<Pick<Cycle, 'id' | 'name'>[]> {
    return (await this.cycles.list()).map(({ id, name }) => ({ id, name }));
  }

  @Get(':id')
  open(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StaffReportDetail> {
    return this.reports.open(user, id);
  }

  @Post()
  create(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(reportSchema)) body: z.output<typeof reportSchema>,
  ): Promise<{ id: string }> {
    return this.reports.create(user, body);
  }

  @HttpCode(204)
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(reportEditSchema)) body: z.output<typeof reportEditSchema>,
  ): Promise<void> {
    return this.reports.update(id, body);
  }

  /** The body is the file itself. */
  @HttpCode(204)
  @Post(':id/pdf')
  async setPdf(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ): Promise<void> {
    await this.limits.hit(`upload:${user.id}`, 200, 60 * 60);
    await this.reports.setPdf(user, id, request);
  }

  @HttpCode(204)
  @Post(':id/pdf/remove')
  removePdf(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.reports.removePdf(id);
  }

  @HttpCode(204)
  @Post(':id/publish')
  publish(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(reportRevisionSchema)) body: z.output<typeof reportRevisionSchema>,
  ): Promise<void> {
    return this.reports.publish(user, id, body);
  }

  @HttpCode(204)
  @Post(':id/withdraw')
  withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: z.output<typeof refuseSchema>,
  ): Promise<void> {
    return this.reports.withdraw(id, body);
  }
}
