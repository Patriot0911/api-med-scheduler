import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IGetSemestersFiltersModel } from '../models/get-semesters-filters-model';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { IsCalendarDay } from 'src/shared/validation/calendar-day.validator';

export class GetSemestersRequestDto implements IGetSemestersFiltersModel {
  @ApiProperty({ required: false, default: 1, })
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page: number;

  @ApiProperty({ required: false, default: 10, })
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  pageSize: number;

  @IsOptional()
  @IsCalendarDay()
  @ApiPropertyOptional({ example: '2026-09-01', description: 'Semesters that end on or after this day', })
  dateFrom?: string;

  @IsOptional()
  @IsCalendarDay()
  @ApiPropertyOptional({ example: '2027-06-30', description: 'Semesters that start on or before this day', })
  dateTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({ type: 'string', maxLength: 100, description: 'Search string', })
  search?: string;
}
