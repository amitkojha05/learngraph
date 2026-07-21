import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ALL_ENTITIES } from './entities';
import { RedisModule } from './common/redis.service';
import { EventsModule } from './events/events.module';
import { EventsController } from './events/events.controller';
import { AiModule } from './ai/ai.module';
import { GraphModule } from './graph/graph.module';
import { AuthModule } from './auth/auth.module';
import { MasteryModule } from './mastery/mastery.module';
import { ContentModule } from './content/content.module';
import { QuizModule } from './quiz/quiz.module';
import { PathModule } from './path/path.module';
import { TutorModule } from './tutor/tutor.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { SystemController } from './common/system.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        type: 'postgres' as const,
        url: cfg.get('DATABASE_URL', 'postgresql://learngraph:learngraph@localhost:5432/learngraph'),
        entities: ALL_ENTITIES,
        synchronize: true, // dev convenience; switch to migrations for production
        logging: false,
      }),
    }),
    RedisModule,
    EventsModule,
    AiModule,
    GraphModule,
    AuthModule,
    MasteryModule,
    ContentModule,
    QuizModule,
    PathModule,
    TutorModule,
    AnalyticsModule,
  ],
  controllers: [SystemController, EventsController],
})
export class AppModule {}
