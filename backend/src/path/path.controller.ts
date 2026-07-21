import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { PathService } from './path.service';

@UseGuards(AuthGuard)
@Controller('path')
export class PathController {
  constructor(private path: PathService) {}

  @Get()
  plan(@CurrentUser() user: JwtUser, @Query('target') target?: string) {
    if (!target) throw new BadRequestException('Pass ?target=<concept name>');
    return this.path.plan(user.sub, target);
  }
}
