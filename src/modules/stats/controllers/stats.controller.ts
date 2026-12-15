import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAccessGuard } from 'src/modules/auth/guards/access-refresh.guard';
import { LessonActor } from 'src/modules/lesson/decorators/lesson-actor.decorator';
import type { ILessonActorModel } from 'src/modules/lesson/models/lesson-actor.model';
import { GetOverviewStatsRequestDto } from '../dto/get-overview-stats-request.dto';
import { IOverviewStatsModel } from '../models/overview-stats.model';
import { StatsService } from '../services/stats.service';

@ApiTags('Stats')
@Controller('api/stats')
export class StatsController {
  constructor(
    private readonly statsService: StatsService,
  ) {}

  @Get('overview')
  @ApiBearerAuth()
  @UseGuards(JwtAccessGuard)
  async getOverview(
    @Query() query: GetOverviewStatsRequestDto,
    @LessonActor() actor: ILessonActorModel,
  ): Promise<IOverviewStatsModel> {
    return await this.statsService.getOverview(actor, query);
  }
}
