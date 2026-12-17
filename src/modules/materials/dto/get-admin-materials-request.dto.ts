import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { toArray } from 'src/shared/transforms/to-array.transform';
import { toBoolean } from 'src/shared/transforms/to-boolean.transform';
import { IGetAdminMaterialsFiltersModel } from '../models/get-materials-filters.model';
import { MaterialsFiltersRequestDto } from './materials-filters-request.dto';

export class GetAdminMaterialsRequestDto extends MaterialsFiltersRequestDto implements IGetAdminMaterialsFiltersModel {
  @ApiPropertyOptional({ type: [String,], maxItems: 100, description: 'Authors (teachers.id)', })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, })
  authorIds?: string[];

  @ApiPropertyOptional({ type: [String,], maxItems: 100, description: 'Department of the author', })
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, })
  departmentIds?: string[];

  @ApiPropertyOptional({ type: Boolean, description: 'Only materials without an author', })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  withoutAuthor?: boolean;
}
