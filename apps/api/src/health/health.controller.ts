import type { Health } from '@almafarms/shared';
import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/access.js';
import { HealthService } from './health.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Dependencies included. Used by uptime monitoring and the deploy check. */
  @Get()
  async check(@Res({ passthrough: true }) response: Response): Promise<Health> {
    const health = await this.health.check();
    response.status(health.status === 'ok' ? 200 : 503).setHeader('Cache-Control', 'no-store');
    return health;
  }

  /** Process only. Used by Docker, so a database outage does not restart the API. */
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
