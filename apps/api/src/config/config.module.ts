import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './env.js';

export const AppConfigModule = ConfigModule.forRoot({ isGlobal: true, validate: validateEnv });
