import pino from 'pino';
import type { Env } from '../config/env.js';

export function createLogger(env: Env): pino.Logger {
  return pino({
    level: env.LOG_LEVEL,
    ...(env.LOG_PRETTY
      ? {
          transport: {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
              singleLine: false,
            },
          },
        }
      : {}),
    base: {
      service: 'nox-music',
      env: env.NODE_ENV,
    },
    redact: {
      paths: [
        'DISCORD_TOKEN',
        'LAVALINK_PASSWORD',
        'DATABASE_URL',
        'REDIS_PASSWORD',
        'SPOTIFY_CLIENT_SECRET',
        'GENIUS_ACCESS_TOKEN',
        'token',
        'password',
        'authorization',
      ],
      censor: '[REDACTED]',
    },
  });
}

export type Logger = pino.Logger;
