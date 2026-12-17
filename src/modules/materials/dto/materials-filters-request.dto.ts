import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { toArray } from 'src/shared/transforms/to-array.transform';
import { toBoolean } from 'src/shared/transforms/to-boolean.transform';
import { IMaterialsFiltersModel } from '../models/get-materials-filters.model';

export class MaterialsFiltersRequestDto implements IMaterialsFiltersModel {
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

  @ApiPropertyOptional({ type: 'string', maxLength: 100, description: 'Search by title and description', })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ type: [String,], maxItems: 100, description: 'Materials linked to any of these disciplines', })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, })
  disciplineIds?: string[];

  @ApiPropertyOptional({ type: Boolean, description: 'Only materials without any link', })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  unlinked?: boolean;
}
