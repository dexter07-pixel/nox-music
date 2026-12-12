import type { MemoryService } from './memory/index.js';
import type { Logger } from '../config/logger.js';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

/**
 * Fixed-window rate limiter backed by Redis. Fails open when Redis is
 * unavailable so the bot keeps working during cache outages.
 */
export class RateLimiter {
  constructor(
    private memory: MemoryService,
    private logger: Logger,
    private max: number,
    private windowMs: number,
  ) {}

  async consume(key: string): Promise<RateLimitResult> {
    const window = Math.floor(Date.now() / this.windowMs);
    const redisKey = `ratelimit:${key}:${window}`;

    try {
      const count = await this.memory.incr(redisKey);
      if (count === 1) {
        await this.memory.expire(redisKey, Math.ceil(this.windowMs / 1000));
      }

      if (count > this.max) {
        const retryAfterMs = this.windowMs - (Date.now() % this.windowMs);
        return { allowed: false, remaining: 0, retryAfterMs };
      }

      return { allowed: true, remaining: this.max - count, retryAfterMs: 0 };
    } catch (err) {
      this.logger.warn({ err }, 'Rate limiter unavailable, allowing request');
      return { allowed: true, remaining: this.max, retryAfterMs: 0 };
    }
  }
}
