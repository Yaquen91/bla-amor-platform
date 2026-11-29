import 'reflect-metadata';
import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApiOkResponse, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { foundationRoute, type FoundationStatus } from '@bla-amor/contracts';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createDatabase } from './database.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
const db = process.env.DATABASE_URL
  ? createDatabase(process.env.DATABASE_URL)
  : undefined;

@Controller()
class FoundationController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      if (!db) throw new Error('DATABASE_URL missing');
      await db.foundationCounter.count();
      return { status: 'ready' };
    } catch {
      throw new ServiceUnavailableException('Database not ready');
    }
  }

  @Get(foundationRoute)
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['service', 'stage'],
      properties: {
        service: { type: 'string', enum: ['bla-amor-api'] },
        stage: { type: 'string', enum: ['foundation'] },
      },
    },
  })
  status(): FoundationStatus {
    return { service: 'bla-amor-api', stage: 'foundation' };
  }
}

@Module({ controllers: [FoundationController] })
class FoundationModule {}

async function bootstrap() {
  const app = await NestFactory.create(FoundationModule);
  const defaults =
    'http://localhost:3000,http://localhost:5173,http://localhost:5174,http://127.0.0.1:3000,http://127.0.0.1:5173,http://127.0.0.1:5174';
  app.enableCors({
    origin: (process.env.WEB_ORIGINS || defaults)
      .split(',')
      .map((value) => value.trim()),
  });
  const swagger = new DocumentBuilder()
    .setTitle('Bla+Amor Platform')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));
  await app.listen(Number(process.env.API_PORT || 3001), '127.0.0.1');
}

void bootstrap();
