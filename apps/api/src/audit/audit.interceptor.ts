import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { type Observable, concatMap } from 'rxjs';
import { requestContext } from '../common/request-context.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from './audit.service.js';

const NOT_AUDITED = 'not-audited';

/** For writes that change nothing worth keeping. Say why. */
export const NotAudited = (reason: string) => SetMetadata(NOT_AUDITED, reason);

/**
 * Safety net. Services write detailed entries themselves. If a write succeeds and nobody logged
 * it, this adds a plain entry, so a forgotten call leaves a trace instead of a gap.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler<unknown>): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const skip =
      ['GET', 'HEAD', 'OPTIONS'].includes(request.method) ||
      this.reflector.get<string | undefined>(NOT_AUDITED, context.getHandler()) !== undefined;
    if (skip) return next.handle();
    return next.handle().pipe(
      concatMap(async (result) => {
        if (requestContext()?.audited === 0) {
          await this.audit.record(this.prisma, {
            action: 'request.unlabelled',
            entity: 'request',
            entityId: `${request.method} ${request.path}`,
          });
        }
        return result;
      }),
    );
  }
}
