import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';
import { APP_OPTIONS, setupApp } from './setup-app.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_OPTIONS);
setupApp(app);
await app.listen(app.get<ConfigService<Env, true>>(ConfigService).get('PORT', { infer: true }));
