import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpErrorFilter } from './common/filters/http-error.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TrimStringsPipe } from './common/pipes/trim-strings.pipe';

export function configureApp(app: import('@nestjs/common').INestApplication, serviceName: string) {
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()) ?? true });
  // PIPES (global): trim strings, then validate every DTO (unknown fields rejected, types converted).
  app.useGlobalPipes(
    new TrimStringsPipe(),
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  // INTERCEPTOR (global): logs method, path, status and duration.
  app.useGlobalInterceptors(new LoggingInterceptor(serviceName));
  // Team-wide error shape { statusCode, code, message, path, timestamp }
  app.useGlobalFilters(new HttpErrorFilter());
}

async function bootstrap() {
  const serviceName = process.env.SERVICE_NAME ?? 'exhibitor-service';
  // rawBody: true → the GitHub webhook can verify its HMAC signature over the exact bytes GitHub sent.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app, serviceName);

  const swagger = new DocumentBuilder()
    .setTitle(serviceName)
    .setDescription('Orquestra · Package 5 – Exhibitions: exhibitor profiles, project submissions, review → publish, GitHub webhook')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));

  const port = Number(process.env.PORT ?? 4009);
  await app.listen(port, '0.0.0.0');
  console.log(`${serviceName} listening on :${port} (Swagger at /docs)`);
}

if (require.main === module) void bootstrap();
