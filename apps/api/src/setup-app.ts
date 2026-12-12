import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { requestContextMiddleware } from './common/request-context.js';
import type { Env } from './config/env.js';

/** Keeps the exact bytes of a request, which the identity provider's signature covers. */
export const APP_OPTIONS = { rawBody: true };

/** Shared by main.ts and the end-to-end tests, so both run the same app. */
export function setupApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  // One proxy (Caddy) sits in front, so client IPs in the audit log come from its header.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(requestContextMiddleware);
  app.setGlobalPrefix('v1');
  app.enableCors({ origin: config.get('CORS_ORIGINS', { infer: true }), credentials: true });
  app.enableShutdownHooks();
}
