import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { MasteryService } from './mastery.service';

@UseGuards(AuthGuard)
@Controller('mastery')
export class MasteryController {
  constructor(private mastery: MasteryService) {}

  @Get()
  overview(@CurrentUser() user: JwtUser) {
    return this.mastery.overview(user.sub);
  }
}
