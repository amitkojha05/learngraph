import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { TutorService } from './tutor.service';

class AskDto {
  @IsString() @MinLength(3) question: string;
}

@UseGuards(AuthGuard)
@Controller('tutor')
export class TutorController {
  constructor(private tutor: TutorService) {}

  @Post('ask')
  ask(@CurrentUser() user: JwtUser, @Body() dto: AskDto) {
    return this.tutor.ask(user.sub, dto.question);
  }
}
