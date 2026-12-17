import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { IGetLessonTypesFiltersModel } from '../models/get-lesson-types-filters.model';

export class GetLessonTypesRequestDto implements IGetLessonTypesFiltersModel {
  @ApiPropertyOptional({ default: 1, })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 10, })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  pageSize: number = 10;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @ApiPropertyOptional({ type: 'string', maxLength: 100, description: 'Search string', })
  search?: string;
}
