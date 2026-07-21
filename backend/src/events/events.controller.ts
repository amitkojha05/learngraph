import { BadRequestException, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { EventBusService, LearningEventType } from './event-bus.service';

const CLIENT_EVENTS: LearningEventType[] = ['SessionStarted', 'HintRequested'];

@UseGuards(AuthGuard)
@Controller('events')
export class EventsController {
  constructor(private bus: EventBusService) {}

  @Post(':type')
  async publish(@CurrentUser() user: JwtUser, @Param('type') type: string) {
    if (!CLIENT_EVENTS.includes(type as LearningEventType)) {
      throw new BadRequestException(`Client-publishable events: ${CLIENT_EVENTS.join(', ')}`);
    }
    return this.bus.publish(type as LearningEventType, user.sub);
  }
}
