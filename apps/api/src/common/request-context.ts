import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
  actorId: string | null;
  /** How many audit rows this request wrote. */
  audited: number;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  storage.run(
    {
      ip: req.ip ?? null,
      userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
      actorId: null,
      audited: 0,
    },
    next,
  );
}

/** Undefined outside a request, for example in the worker or on the command line. */
export const requestContext = (): RequestContext | undefined => storage.getStore();
