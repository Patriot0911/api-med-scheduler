import { ApiProperty } from '@nestjs/swagger';
import { IsCalendarDay } from 'src/shared/validation/calendar-day.validator';
import { IsPeriodEnd } from 'src/shared/validation/period-end.validator';
import { ISemesterPeriodModel } from '../models/semester-period.model';
import { SEMESTER_MAX_PERIOD_DAYS } from '../semester.constants';

export class SemesterPeriodRequestDto implements ISemesterPeriodModel {
  @ApiProperty({ example: '2026-09-01', })
  @IsCalendarDay()
  dateFrom: string;

  @ApiProperty({ example: '2026-12-31', description: `Inclusive; not before dateFrom and at most ${SEMESTER_MAX_PERIOD_DAYS} days after it`, })
  @IsCalendarDay()
  @IsPeriodEnd('dateFrom', SEMESTER_MAX_PERIOD_DAYS)
  dateTo: string;
}
