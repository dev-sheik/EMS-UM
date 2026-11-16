import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { env } from './config/env.js';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  // The default 100 kB JSON limit is too small for the logos and signatures saved with institution settings.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  app.useBodyParser('json', { limit: '2mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '2mb' });
  // Believe X-Forwarded-For only from a proxy on this machine (the dev server or nginx),
  // so the sign-in address check sees the real client address.
  app.set('trust proxy', 'loopback');
  app.setGlobalPrefix('api');
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  app.enableShutdownHooks();
  // Listen on all interfaces so other machines on the local network can reach it.
  await app.listen(env.SERVER_PORT, '0.0.0.0');
  console.log(`EMS server listening on port ${env.SERVER_PORT}`);
}

void bootstrap();
