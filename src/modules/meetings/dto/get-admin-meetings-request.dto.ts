import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { toArray } from 'src/shared/transforms/to-array.transform';
import { IGetAdminMeetingsFiltersModel } from '../models/get-meetings-filters.model';
import { GetMeetingsRequestDto } from './get-meetings-request.dto';

export class GetAdminMeetingsRequestDto extends GetMeetingsRequestDto implements IGetAdminMeetingsFiltersModel {
  @IsOptional()
  @Transform(toArray)
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true, })
  @ApiPropertyOptional({ type: [String,], maxItems: 100, description: 'Meetings with any of these departments among participants', })
  departmentIds?: string[];
}
