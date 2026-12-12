import { Redis } from 'ioredis';
import type { Env } from '../../config/env.js';

export interface RedisClient {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(...keys: string[]): Promise<number>;
  exists(key: string): Promise<boolean>;
  expire(key: string, seconds: number): Promise<number>;
  incr(key: string): Promise<number>;
  expireat(key: string, timestamp: number): Promise<number>;
  keys(pattern: string): Promise<string[]>;
}

export class MemoryService implements RedisClient {
  private client: Redis;
  private prefix: string;

  constructor(env: Env) {
    this.prefix = `nox:${env.NODE_ENV}:`;
    this.client = env.REDIS_URL
      ? new Redis(env.REDIS_URL)
      : new Redis({
          host: env.REDIS_HOST,
          port: env.REDIS_PORT,
          password: env.REDIS_PASSWORD || undefined,
          db: env.REDIS_DB,
          lazyConnect: false,
          maxRetriesPerRequest: 3,
          enableAutoPipelining: false,
        });

    this.client.on('connect', () => {
      // Logger would be injected, but keeping simple for now
    });

    this.client.on('error', (err: Error) => {
      console.error('[Redis Error]', err.message);
    });
  }

  private key(input: string): string {
    return `${this.prefix}${input}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const data = await this.client.get(this.key(key));
    if (!data) return null;
    try {
      return JSON.parse(data) as T;
    } catch {
      return data as unknown as T;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    if (ttlSeconds) {
      await this.client.setex(this.key(key), ttlSeconds, serialized);
    } else {
      await this.client.set(this.key(key), serialized);
    }
  }

  async del(...keys: string[]): Promise<number> {
    const prefixedKeys = keys.map((k) => this.key(k));
    return this.client.del(...prefixedKeys);
  }

  async exists(key: string): Promise<boolean> {
    const result = await this.client.exists(this.key(key));
    return result === 1;
  }

  async expire(key: string, seconds: number): Promise<number> {
    return this.client.expire(this.key(key), seconds);
  }

  async incr(key: string): Promise<number> {
    return this.client.incr(this.key(key));
  }

  async expireat(key: string, timestamp: number): Promise<number> {
    return this.client.expireat(this.key(key), timestamp);
  }

  async keys(pattern: string): Promise<string[]> {
    return this.client.keys(this.key(pattern));
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}
