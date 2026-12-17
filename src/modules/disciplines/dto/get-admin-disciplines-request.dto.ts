import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { toArray } from 'src/shared/transforms/to-array.transform';
import { IGetAdminDisciplinesFiltersModel } from '../models/get-disciplines-filters.model';
import { GetDisciplinesRequestDto } from './get-disciplines-request.dto';

export class GetAdminDisciplinesRequestDto extends GetDisciplinesRequestDto implements IGetAdminDisciplinesFiltersModel {
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, })
  @ApiPropertyOptional({ type: [String,], maxItems: 100, description: 'Disciplines of any of these departments', })
  departmentIds?: string[];
}
