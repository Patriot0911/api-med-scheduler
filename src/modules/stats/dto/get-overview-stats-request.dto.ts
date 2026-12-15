import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsTimeZone, MaxLength } from 'class-validator';
import { DEFAULT_SCHEDULE_TZ } from 'src/config/schedule.config';
import { IGetOverviewStatsModel } from '../models/get-overview-stats.model';

export class GetOverviewStatsRequestDto implements IGetOverviewStatsModel {
  @ApiPropertyOptional({ default: DEFAULT_SCHEDULE_TZ, description: 'IANA time zone for the week and day bounds; SCHEDULE_TZ by default', })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @IsTimeZone()
  tz?: string;
}
