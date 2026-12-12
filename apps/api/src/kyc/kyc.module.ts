import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts.module.js';
import { DocumentService } from '../documents/document.service.js';
import { DocumentStore } from '../documents/document-store.js';
import { FileController } from '../documents/file.controller.js';
import { NotificationController } from '../notifications/notification.controller.js';
import { NotificationService } from '../notifications/notification.service.js';
import { KycProvider } from './kyc-provider.js';
import { KycReviewService } from './kyc-review.service.js';
import { InvestorController, KycReviewController, KycWebhookController } from './kyc.controller.js';
import { KycService } from './kyc.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [
    InvestorController,
    KycWebhookController,
    KycReviewController,
    NotificationController,
    FileController,
  ],
  providers: [
    DocumentService,
    DocumentStore,
    KycProvider,
    KycReviewService,
    KycService,
    NotificationService,
  ],
  exports: [DocumentService, NotificationService],
})
export class KycModule {}
