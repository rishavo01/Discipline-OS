import fs from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { loadConfig } from './config.js';
import { createLogger } from './lib/logger.js';
import { PrismaDataStore } from './repositories/prismaStore.js';
import { createApp } from './app.js';

async function main() {
  const config = loadConfig();
  const logger = createLogger(config.LOG_LEVEL);

  await fs.mkdir(config.resolvedStorageDir, { recursive: true, mode: 0o700 });

  const prisma = new PrismaClient();
  await prisma.$connect();

  const store = new PrismaDataStore(prisma);
  const app = createApp(store, config);

  const server = app.listen(config.PORT, '0.0.0.0', () => {
    logger.info({ port: config.PORT, env: config.NODE_ENV }, 'Discipline OS API listening');
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down Discipline OS API');
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
