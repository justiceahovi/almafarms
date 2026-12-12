import {
  type KycCase,
  type KycOverview,
  type KycQueuePage,
  type NotificationList,
  contactDetailsSchema,
  documentKindSchema,
  incomeDetailsSchema,
  kycQueueQuerySchema,
  personalDetailsSchema,
  reviewKycSchema,
  submitKycSchema,
} from '@almafarms/shared';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  type RawBodyRequest,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { NotAudited } from '../audit/audit.interceptor.js';
import { CurrentSession, Public, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { unauthorized } from '../common/errors.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { DocumentService } from '../documents/document.service.js';
import { NotificationService } from '../notifications/notification.service.js';
import { KycReviewService } from './kyc-review.service.js';
import { KYC_SIGNATURE_HEADER, KycProvider } from './kyc-provider.js';
import { KycService } from './kyc.service.js';

@Roles('investor')
@Controller('me')
export class InvestorController {
  constructor(
    private readonly kyc: KycService,
    private readonly documents: DocumentService,
    private readonly notifications: NotificationService,
    private readonly limits: RateLimitService,
  ) {}

  @Get('kyc')
  overview(@CurrentSession() { user }: SignedIn): Promise<KycOverview> {
    return this.kyc.overview(user);
  }

  @HttpCode(200)
  @Post('profile/details')
  saveDetails(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(personalDetailsSchema)) body: z.output<typeof personalDetailsSchema>,
  ): Promise<KycOverview> {
    return this.kyc.saveDetails(user, body);
  }

  @HttpCode(200)
  @Post('profile/contact')
  saveContact(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(contactDetailsSchema)) body: z.output<typeof contactDetailsSchema>,
  ): Promise<KycOverview> {
    return this.kyc.saveContact(user, body);
  }

  @HttpCode(200)
  @Post('profile/income')
  saveIncome(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(incomeDetailsSchema)) body: z.output<typeof incomeDetailsSchema>,
  ): Promise<KycOverview> {
    return this.kyc.saveIncome(user, body);
  }

  /** The body is the file itself. It is read only after the sign-in check, up to the limit. */
  @HttpCode(200)
  @Post('documents/:kind')
  async upload(
    @CurrentSession() { user }: SignedIn,
    @Param('kind', new ZodPipe(documentKindSchema)) kind: z.output<typeof documentKindSchema>,
    @Req() request: Request,
  ): Promise<KycOverview> {
    await this.limits.hit(`upload:${user.id}`, 40, 60 * 60);
    await this.documents.upload(user, kind, request);
    return this.kyc.overview(user);
  }

  @HttpCode(200)
  @Post('kyc/submit')
  submit(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(submitKycSchema)) body: z.output<typeof submitKycSchema>,
  ): Promise<KycOverview> {
    return this.kyc.submit(user, body);
  }

  @Get('notifications')
  listNotifications(@CurrentSession() { user }: SignedIn): Promise<NotificationList> {
    return this.notifications.list(user.id);
  }

  @NotAudited('Only marks the person’s own messages as seen')
  @HttpCode(204)
  @Post('notifications/read')
  markRead(@CurrentSession() { user }: SignedIn): Promise<void> {
    return this.notifications.markRead(user.id);
  }
}

@Controller('kyc')
export class KycWebhookController {
  constructor(
    private readonly provider: KycProvider,
    private readonly reviews: KycReviewService,
  ) {}

  @Public()
  @NotAudited('A new result is logged. A repeated one changes nothing')
  @HttpCode(204)
  @Post('webhook')
  async result(
    @Req() request: RawBodyRequest<Request>,
    @Headers(KYC_SIGNATURE_HEADER) signature: string | undefined,
  ): Promise<void> {
    const body = request.rawBody?.toString('utf8') ?? '';
    const callback = this.provider.readCallback(body, signature);
    if (!callback) throw unauthorized('bad_signature', 'This result is not signed correctly');
    await this.reviews.recordResult(callback);
  }
}

@Roles('ops')
@Controller()
export class KycReviewController {
  constructor(
    private readonly reviews: KycReviewService,
    private readonly documents: DocumentService,
  ) {}

  @Get('admin/kyc')
  list(
    @Query(new ZodPipe(kycQueueQuerySchema)) query: z.output<typeof kycQueueQuerySchema>,
  ): Promise<KycQueuePage> {
    return this.reviews.list(query);
  }

  @Get('admin/kyc/:id')
  open(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<KycCase> {
    return this.reviews.open(user, id);
  }

  @HttpCode(204)
  @Post('admin/kyc/:id/review')
  review(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(reviewKycSchema)) body: z.output<typeof reviewKycSchema>,
  ): Promise<void> {
    return this.reviews.review(user, id, body);
  }

  // A link works only for the staff member it was made for, who had to be allowed to see the case.
  @Roles('ops', 'finance', 'super_admin')
  @Get('documents/:link')
  async document(
    @CurrentSession() { user }: SignedIn,
    @Param('link') link: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const { document, content } = await this.documents.open(link, user);
    response.set('Cache-Control', 'private, no-store');
    const pdf = document.contentType === 'application/pdf';
    return new StreamableFile(content, {
      type: document.contentType,
      length: content.length,
      disposition: pdf ? `attachment; filename="${document.kind}.pdf"` : 'inline',
    });
  }
}
