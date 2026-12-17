import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';
import { IsPeriodEnd } from 'src/shared/validation/period-end.validator';
import { IGetMyMeetingsFiltersModel } from '../models/get-meetings-filters.model';

export const MY_MEETINGS_MAX_PERIOD_DAYS = 62;

export class GetMyMeetingsRequestDto implements IGetMyMeetingsFiltersModel {
  @ApiProperty({ example: '2026-12-01T00:00:00.000Z', })
  @IsDateString()
  from: string;

  @ApiProperty({ example: '2027-01-01T00:00:00.000Z', description: `Exclusive; at most ${MY_MEETINGS_MAX_PERIOD_DAYS} days after from`, })
  @IsDateString()
  @IsPeriodEnd('from', MY_MEETINGS_MAX_PERIOD_DAYS)
  to: string;
}
