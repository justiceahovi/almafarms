import {
  type CodeSent,
  type Dashboard,
  type Investing,
  type InvestmentDetail,
  type InvestmentPage,
  type InvestmentQuery,
  type PlanTerms,
  decideCancellationSchema,
  investmentQuerySchema,
  orderSchema,
  refuseSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { NotAudited } from '../audit/audit.interceptor.js';
import { CurrentSession, Public, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { DocumentService } from '../documents/document.service.js';
import { DashboardService } from './dashboard.service.js';
import { InvestingService } from './investing.service.js';
import { InvestmentService } from './investment.service.js';

@Roles('investor')
@Controller('me')
export class InvestingController {
  constructor(private readonly investing: InvestingService) {}

  @Get('investing')
  overview(@CurrentSession() { user }: SignedIn): Promise<Investing> {
    return this.investing.overview(user);
  }

  @Get('plans/:id')
  terms(@Param('id', ParseUUIDPipe) id: string): Promise<PlanTerms> {
    return this.investing.terms(id);
  }

  @NotAudited('Nothing changes until the code is entered')
  @HttpCode(200)
  @Post('investments/code')
  requestCode(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(orderSchema)) body: z.output<typeof orderSchema>,
  ): Promise<CodeSent> {
    return this.investing.requestCode(user, body);
  }

  @Post('investments')
  sign(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(verifyCodeSchema)) body: z.output<typeof verifyCodeSchema>,
  ): Promise<Investing> {
    return this.investing.sign(user, body);
  }

  @Get('investments/:id/agreement')
  agreement(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ link: string }> {
    return this.investing.agreementLink(user, id);
  }
}

@Controller('agreements')
export class AgreementController {
  constructor(private readonly documents: DocumentService) {}

  /** The link is the permission. Only the owner can get one, and it works for a few minutes. */
  @Public()
  @Get(':link')
  async open(
    @Param('link') link: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { content, document } = await this.documents.openOwn(link);
    response.set('Cache-Control', 'private, no-store');
    return new StreamableFile(content, {
      type: document.contentType,
      length: content.length,
      disposition: 'inline; filename="almafarms-agreement.pdf"',
    });
  }
}

/** Operations or Finance asks for a cancellation. Finance or a super admin approves it. */
@Roles('ops', 'finance', 'super_admin')
@Controller('admin')
export class InvestmentController {
  constructor(
    private readonly investments: InvestmentService,
    private readonly dashboards: DashboardService,
  ) {}

  @Get('dashboard')
  dashboard(): Promise<Dashboard> {
    return this.dashboards.overview();
  }

  @Get('investments')
  list(@Query(new ZodPipe(investmentQuerySchema)) query: InvestmentQuery): Promise<InvestmentPage> {
    return this.investments.list(query);
  }

  @Get('investments/:id')
  open(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<InvestmentDetail> {
    return this.investments.open(user, id);
  }

  @Roles('ops', 'finance')
  @HttpCode(204)
  @Post('investments/:id/cancellation')
  requestCancellation(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refuseSchema)) body: z.output<typeof refuseSchema>,
  ): Promise<void> {
    return this.investments.requestCancellation(user, id, body);
  }

  @Roles('finance', 'super_admin')
  @HttpCode(204)
  @Post('investments/:id/cancellation/decision')
  decideCancellation(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(decideCancellationSchema)) body: z.output<typeof decideCancellationSchema>,
  ): Promise<void> {
    return this.investments.decideCancellation(user, id, body);
  }
}
