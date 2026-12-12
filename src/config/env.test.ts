import { describe, it, expect } from 'vitest';
import { envSchema, validateEnv } from './env.js';

const base = {
  DISCORD_TOKEN: 'token',
  DISCORD_CLIENT_ID: '1234567890',
  DISCORD_GUILD_ID: '',
  DISCORD_CLIENT_SECRET: '',
  LAVALINK_HOST: '127.0.0.1',
  LAVALINK_PORT: '2333',
  LAVALINK_PASSWORD: 'pass',
  LAVALINK_SECURE: 'false',
  LAVALINK_NAME: 'node',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
  REDIS_HOST: '127.0.0.1',
  REDIS_PORT: '6379',
  REDIS_PASSWORD: '',
  REDIS_DB: '0',
  LOG_LEVEL: 'info',
  LOG_PRETTY: 'false',
  NODE_ENV: 'test',
};

describe('envSchema', () => {
  it('coerces numeric and boolean values', () => {
    const parsed = envSchema.parse(base);
    expect(parsed.LAVALINK_PORT).toBe(2333);
    expect(parsed.REDIS_PORT).toBe(6379);
    expect(parsed.LAVALINK_SECURE).toBe(false);
    expect(parsed.DEFAULT_VOLUME).toBe(100);
  });

  it('applies defaults for optional settings', () => {
    const parsed = envSchema.parse(base);
    expect(parsed.RATE_LIMIT_MAX).toBe(15);
    expect(parsed.MAX_QUEUE_SIZE).toBe(500);
  });

  it('rejects a missing token', () => {
    const rest: Record<string, string> = { ...base };
    delete rest.DISCORD_TOKEN;
    expect(() => validateEnv(rest)).toThrow(/DISCORD_TOKEN/);
  });

  it('rejects an invalid DATABASE_URL', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: 'not-a-url' })).toThrow(/DATABASE_URL/);
  });

  it('accepts a valid environment', () => {
    expect(() => validateEnv(base as NodeJS.ProcessEnv)).not.toThrow();
  });
});
