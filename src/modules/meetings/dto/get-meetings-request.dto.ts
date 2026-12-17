import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { IGetMeetingsFiltersModel } from '../models/get-meetings-filters.model';

export class GetMeetingsRequestDto implements IGetMeetingsFiltersModel {
  @ApiPropertyOptional({ default: 1, })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  pageSize: number = 20;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({ type: 'string', maxLength: 100, description: 'Search by title', })
  search?: string;

  @ApiPropertyOptional({ description: 'Meetings starting at or after this moment', })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'Meetings starting at or before this moment', })
  @IsOptional()
  @IsDateString()
  dateTo?: string;
}
