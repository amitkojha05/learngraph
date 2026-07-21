import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { QuizService } from './quiz.service';

class GenerateDto {
  @IsString() @MinLength(1) concept: string;
  @IsOptional() @IsIn(['easy', 'medium', 'hard', 'application', 'interview']) difficulty?: string;
  @IsOptional() @IsInt() @Min(1) @Max(8) count?: number;
}
class AnswerDto {
  @IsInt() questionId: number;
  @IsInt() @Min(0) answerIndex: number;
  @IsOptional() @IsInt() @Min(0) timeMs?: number;
}

@UseGuards(AuthGuard)
@Controller('quiz')
export class QuizController {
  constructor(private quiz: QuizService) {}

  @Post('generate')
  generate(@CurrentUser() user: JwtUser, @Body() dto: GenerateDto) {
    return this.quiz.generate(user.sub, dto.concept, dto.difficulty || 'medium', dto.count || 3);
  }

  @Get('next')
  next(@CurrentUser() user: JwtUser, @Query('concept') concept?: string) {
    return this.quiz.next(user.sub, concept || undefined);
  }

  @Post('answer')
  answer(@CurrentUser() user: JwtUser, @Body() dto: AnswerDto) {
    return this.quiz.answer(user.sub, dto.questionId, dto.answerIndex, dto.timeMs || 0);
  }
}
