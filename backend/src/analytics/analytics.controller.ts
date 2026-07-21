import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { AnalyticsService } from './analytics.service';

@UseGuards(AuthGuard)
@Controller('analytics')
export class AnalyticsController {
  constructor(private analytics: AnalyticsService) {}

  @Get('overview')
  overview(@CurrentUser() user: JwtUser) {
    return this.analytics.overview(user.sub);
  }
}
