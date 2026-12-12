import { validateEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { NoxMusicBot } from './bot.js';

// Load .env when present (Node >= 20.6 supports loadEnvFile)
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file; rely on process environment
}

async function main(): Promise<void> {
  const env = validateEnv(process.env);
  const logger = createLogger(env);

  const bot = new NoxMusicBot(env, logger);

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Received shutdown signal');
    await bot.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception');
    void bot.stop().finally(() => process.exit(1));
  });

  await bot.start();
}

main().catch((error) => {
  console.error('Fatal startup error:', error);
  process.exit(1);
});
