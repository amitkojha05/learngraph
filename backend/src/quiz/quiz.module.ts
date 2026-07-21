import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attempt, Question } from '../entities';
import { ContentModule } from '../content/content.module';
import { QuizService } from './quiz.service';
import { QuizController } from './quiz.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Question, Attempt]), ContentModule],
  providers: [QuizService],
  controllers: [QuizController],
})
export class QuizModule {}
