import { HttpStatus, Injectable } from '@nestjs/common';
import { RedisService } from '../queue/redis.service.js';
import { AppError } from './errors.js';

// INCR and EXPIRE in one step, so a crash between them cannot leave a counter that never ends.
const HIT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n`;

@Injectable()
export class RateLimitService {
  constructor(private readonly redis: RedisService) {}

  /**
   * Counts one attempt and refuses when there were more than `max` in the window.
   * If Redis is down this throws, so sign-in closes rather than becoming unlimited.
   */
  async hit(key: string, max: number, windowSeconds: number): Promise<void> {
    const count = Number(await this.redis.client.eval(HIT, 1, `limit:${key}`, windowSeconds));
    if (count > max) {
      throw new AppError(
        HttpStatus.TOO_MANY_REQUESTS,
        'too_many_attempts',
        'Too many attempts. Wait a few minutes and try again.',
      );
    }
  }

  async clear(key: string): Promise<void> {
    await this.redis.client.del(`limit:${key}`);
  }
}
