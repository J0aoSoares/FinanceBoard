import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';

function parseOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export const TRUSTED_PROXY_HOPS = 1;

export function configureApp(app: INestApplication) {
  app.getHttpAdapter().getInstance().set('trust proxy', TRUSTED_PROXY_HOPS);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.use(helmet());

  const configService = app.get(ConfigService);
  const origins = parseOrigins(
    configService.getOrThrow<string>('CORS_ORIGINS'),
  );

  app.enableCors({
    origin: origins,
    credentials: false,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  return app;
}
