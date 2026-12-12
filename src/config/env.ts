import { z } from 'zod';

/**
 * Boolean coercion that treats "false"/"0"/"no"/"off" as false.
 * (z.coerce.boolean() would turn the string "false" into true.)
 */
const booleanFromString = z.preprocess((value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'off', ''].includes(normalized)) return false;
  }
  return value;
}, z.boolean());

export const envSchema = z.object({
  // Discord
  DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN is required'),
  DISCORD_CLIENT_ID: z.string().min(1, 'DISCORD_CLIENT_ID is required'),
  DISCORD_CLIENT_SECRET: z.string().optional(),
  DISCORD_GUILD_ID: z.string().optional(),

  // Lavalink
  LAVALINK_HOST: z.string().default('127.0.0.1'),
  LAVALINK_PORT: z.coerce.number().default(2333),
  LAVALINK_PASSWORD: z.string().min(1, 'LAVALINK_PASSWORD is required'),
  LAVALINK_SECURE: booleanFromString.default(false),
  LAVALINK_NAME: z.string().default('nox-node-1'),

  // Database
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL URL'),

  // Redis
  REDIS_URL: z.string().optional(),
  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().default(''),
  REDIS_DB: z.coerce.number().default(0),

  // Logging
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  LOG_PRETTY: booleanFromString.default(true),

  // Node Environment
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Optional integrations
  SPOTIFY_CLIENT_ID: z.string().optional(),
  SPOTIFY_CLIENT_SECRET: z.string().optional(),
  GENIUS_ACCESS_TOKEN: z.string().optional(),

  // Bot behavior
  DEFAULT_VOLUME: z.coerce.number().int().min(1).max(1000).default(100),
  MAX_PLAYLIST_SIZE: z.coerce.number().int().min(1).max(2000).default(500),
  MAX_QUEUE_SIZE: z.coerce.number().int().min(1).max(2000).default(500),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(15),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(10000),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(rawEnv: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const missing = Object.keys(result.error.flatten().fieldErrors);
    const details = Object.entries(result.error.flatten().fieldErrors)
      .map(([key, errors]) => `  - ${key}: ${errors.join(', ')}`)
      .join('\n');

    throw new Error(
      `Environment validation failed:\n${details}\n\nMissing or invalid variables: ${missing.join(', ')}\n\n` +
        'Please check your .env file or environment variables.',
    );
  }

  return result.data;
}
