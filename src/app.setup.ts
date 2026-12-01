import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { TransformInterceptor } from './interceptor/transform/transform.interceptor.js';

export function configureApp(app: NestExpressApplication): void {
  const config = app.get(ConfigService);
  const corsOrigins = config
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.disable('x-powered-by');
  app.set('trust proxy', config.getOrThrow<number>('TRUST_PROXY_HOPS'));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new TransformInterceptor());
  app.enableCors({
    origin: corsOrigins,
    allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
  });
}
