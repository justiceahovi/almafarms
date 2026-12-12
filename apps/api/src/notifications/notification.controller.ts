import { type NotificationList, pushTokenSchema } from '@almafarms/shared';
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { z } from 'zod';
import { NotAudited } from '../audit/audit.interceptor.js';
import { CurrentSession, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { NotificationService } from './notification.service.js';

@Roles('investor')
@Controller('me')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get('notifications')
  list(@CurrentSession() { user }: SignedIn): Promise<NotificationList> {
    return this.notifications.list(user.id);
  }

  @NotAudited('Only marks the person’s own messages as seen')
  @HttpCode(204)
  @Post('notifications/read')
  markRead(@CurrentSession() { user }: SignedIn): Promise<void> {
    return this.notifications.markRead(user.id);
  }

  @NotAudited('The app sends this each time it opens')
  @HttpCode(204)
  @Post('push-token')
  registerPhone(
    @CurrentSession() { sessionId }: SignedIn,
    @Body(new ZodPipe(pushTokenSchema)) { token }: z.output<typeof pushTokenSchema>,
  ): Promise<void> {
    return this.notifications.registerPhone(sessionId, token);
  }
}
