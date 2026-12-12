import { ROLES, type Role } from '@almafarms/shared';
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { forbidden, unauthorized } from '../common/errors.js';
import { requestContext } from '../common/request-context.js';
import { SessionService, type SignedIn } from './session.service.js';

const ACCESS = 'access';

/** No sign-in needed. */
export const Public = () => SetMetadata(ACCESS, 'public');
/** Signed in with one of these roles. */
export const Roles = (...roles: [Role, ...Role[]]) => SetMetadata(ACCESS, roles);
/** Signed in with any role. */
export const AnyRole = () => SetMetadata(ACCESS, [...ROLES]);

type AuthedRequest = Request & { signedIn?: SignedIn };

/** Applied to every endpoint. One without Public, Roles or AnyRole is refused to everybody. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<'public' | Role[] | undefined>(ACCESS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (access === 'public') return true;

    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = /^Bearer (\S+)$/.exec(request.get('authorization') ?? '')?.[1];
    if (!token) throw unauthorized('session_expired', 'Sign in to continue');
    const signedIn = await this.sessions.authenticate(token);
    if (!access?.includes(signedIn.user.role)) throw forbidden();

    request.signedIn = signedIn;
    const current = requestContext();
    if (current) current.actorId = signedIn.user.id;
    return true;
  }
}

export const CurrentSession = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { signedIn } = context.switchToHttp().getRequest<AuthedRequest>();
  if (!signedIn) throw unauthorized('session_expired', 'Sign in to continue');
  return signedIn;
});
