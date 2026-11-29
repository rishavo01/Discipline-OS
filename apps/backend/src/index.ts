import fs from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { loadConfig } from './config.js';
import { createLogger } from './lib/logger.js';
import type { DataStore } from './repositories/store.js';
import { MemoryDataStore } from './repositories/memoryStore.js';
import { PrismaDataStore } from './repositories/prismaStore.js';
import { createApp } from './app.js';

async function main() {
  const config = loadConfig();
  const logger = createLogger(config.LOG_LEVEL);

  await fs.mkdir(config.resolvedStorageDir, { recursive: true, mode: 0o700 });

  let prisma: PrismaClient | null = null;
  let store: DataStore;

  if (config.NODE_ENV === 'development' && process.env.USE_MEMORY_STORE === 'true') {
    logger.warn('USE_MEMORY_STORE=true — running development API with in-memory store');
    store = new MemoryDataStore();
  } else {
    try {
      prisma = new PrismaClient();
      await prisma.$connect();
      store = new PrismaDataStore(prisma);
    } catch (err) {
      if (config.NODE_ENV !== 'development') {
        throw err;
      }
      if (prisma) {
        await prisma.$disconnect().catch(() => {});
        prisma = null;
      }
      logger.warn(
        { err },
        'PostgreSQL unavailable in development — falling back to in-memory DataStore (production always requires PostgreSQL)'
      );
      store = new MemoryDataStore();
    }
  }

  const app = createApp(store, config);

  const server = app.listen(config.PORT, '0.0.0.0', () => {
    logger.info(
      { port: config.PORT, env: config.NODE_ENV, store: prisma ? 'postgres' : 'memory-dev' },
      'Discipline OS API listening'
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down Discipline OS API');
    server.close(async () => {
      if (prisma) {
        await prisma.$disconnect();
      }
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
