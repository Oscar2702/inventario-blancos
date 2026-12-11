
import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const production = process.env.NODE_ENV === 'production';
  const configuredOrigins = process.env.FRONTEND_URL;
  if (production && !configuredOrigins) {
    throw new Error('FRONTEND_URL es obligatorio en producción');
  }

  const app = await NestFactory.create(AppModule);
  const trustProxyHops = Number(process.env.TRUST_PROXY ?? 0);
  if (trustProxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  }
  const frontendOrigins = (configuredOrigins ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (
    production &&
    frontendOrigins.some((origin) => {
      try {
        const parsed = new URL(origin);
        return (
          parsed.protocol !== 'https:' ||
          parsed.origin !== origin ||
          /localhost|127\.0\.0\.1/i.test(origin)
        );
      } catch {
        return true;
      }
    })
  ) {
    throw new Error(
      'FRONTEND_URL debe contener únicamente orígenes HTTPS válidos en producción',
    );
  }

  app.use(helmet());
  app.enableCors({ origin: frontendOrigins });
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  await app.listen(Number(process.env.PORT ?? 4000), '0.0.0.0');
}
bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar la API:', error);
  process.exitCode = 1;
});
