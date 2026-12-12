import {
  type InvestorTicketDetail,
  type InvestorTicketPage,
  type Ticket,
  type TicketDetail,
  type TicketQuery,
  answerTicketSchema,
  closeTicketSchema,
  newTicketSchema,
  ticketMessageSchema,
  ticketQuerySchema,
} from '@almafarms/shared';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { CurrentSession, Roles } from '../auth/access.js';
import type { SignedIn } from '../auth/session.service.js';
import { RateLimitService } from '../common/rate-limit.service.js';
import { ZodPipe } from '../common/zod-pipe.js';
import { SupportService } from './support.service.js';

const HOUR = 60 * 60;

/** Open to every investor, also before their identity is checked. */
@Roles('investor')
@Controller('me/support')
export class SupportController {
  constructor(
    private readonly support: SupportService,
    private readonly limits: RateLimitService,
  ) {}

  @Get()
  list(@CurrentSession() { user }: SignedIn): Promise<Ticket[]> {
    return this.support.mine(user);
  }

  @Get(':id')
  read(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TicketDetail> {
    return this.support.read(user, id);
  }

  @Post()
  async ask(
    @CurrentSession() { user }: SignedIn,
    @Body(new ZodPipe(newTicketSchema)) body: z.output<typeof newTicketSchema>,
  ): Promise<TicketDetail> {
    await this.limits.hit(`support-ask:${user.id}`, 10, HOUR);
    return this.support.ask(user, body);
  }

  @Post(':id/messages')
  async write(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(ticketMessageSchema)) body: z.output<typeof ticketMessageSchema>,
  ): Promise<TicketDetail> {
    await this.limits.hit(`support-write:${user.id}`, 60, HOUR);
    return this.support.write(user, id, body);
  }
}

@Roles('ops')
@Controller('admin/support')
export class StaffSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@Query(new ZodPipe(ticketQuerySchema)) query: TicketQuery): Promise<InvestorTicketPage> {
    return this.support.list(query);
  }

  @Get(':id')
  open(@Param('id', ParseUUIDPipe) id: string): Promise<InvestorTicketDetail> {
    return this.support.open(id);
  }

  @HttpCode(204)
  @Post(':id/answer')
  answer(
    @CurrentSession() { user }: SignedIn,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(answerTicketSchema)) body: z.output<typeof answerTicketSchema>,
  ): Promise<void> {
    return this.support.answer(user, id, body);
  }

  @HttpCode(204)
  @Post(':id/close')
  close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(closeTicketSchema)) body: z.output<typeof closeTicketSchema>,
  ): Promise<void> {
    return this.support.close(id, body);
  }
}
