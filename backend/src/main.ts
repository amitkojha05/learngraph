import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { httpDuration } from './common/metrics';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({ origin: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.use((req: any, res: any, next: any) => {
    const end = httpDuration.startTimer();
    res.on('finish', () =>
      end({ method: req.method, route: req.path.split('?')[0], status: String(res.statusCode) }),
    );
    next();
  });
  const port = Number(process.env.PORT || 4000);
  await app.listen(port);
  Logger.log(`LearnGraph backend listening on :${port} (prefix /api)`, 'Bootstrap');
}
bootstrap();
