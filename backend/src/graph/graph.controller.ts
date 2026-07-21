import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser, JwtUser } from '../common/auth.guard';
import { GraphService } from './graph.service';

@UseGuards(AuthGuard)
@Controller('graph')
export class GraphController {
  constructor(private graph: GraphService) {}

  @Get()
  getGraph(@CurrentUser() user: JwtUser) {
    return this.graph.getGraph(user.sub);
  }

  @Get('concepts')
  concepts(@CurrentUser() user: JwtUser) {
    return this.graph.listConceptNames(user.sub);
  }
}
