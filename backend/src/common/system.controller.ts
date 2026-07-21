import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';
import { registry } from './metrics';
import { GraphService } from '../graph/graph.service';
import { RedisService } from './redis.service';
import { EventBusService } from '../events/event-bus.service';
import { AiService } from '../ai/ai.service';

@Controller()
export class SystemController {
  constructor(
    private graph: GraphService,
    private redis: RedisService,
    private bus: EventBusService,
    private ai: AiService,
  ) {}

  @Get('health')
  health() {
    return {
      ok: true,
      neo4j: this.graph.available,
      redis: this.redis.isHealthy(),
      eventsDriver: this.bus.driver,
      aiProvider: this.ai.provider,
    };
  }

  @Get('metrics')
  async metrics(@Res() res: Response) {
    res.set('Content-Type', registry.contentType);
    res.send(await registry.metrics());
  }
}
