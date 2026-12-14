import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsObject, ValidateNested } from 'class-validator';
import { ICreateAdminLessonExportModel } from '../models/create-lesson-export.model';
import { LessonExportKind } from '../models/lesson-export-kind.enum';
import { LessonExportParamsRequestDto } from './lesson-export-params-request.dto';

export class CreateAdminLessonExportRequestDto implements ICreateAdminLessonExportModel {
  @ApiProperty({ enum: LessonExportKind, })
  @IsEnum(LessonExportKind)
  kind: LessonExportKind;

  @ApiProperty({ type: LessonExportParamsRequestDto, })
  @IsObject()
  @ValidateNested()
  @Type(() => LessonExportParamsRequestDto)
  params: LessonExportParamsRequestDto;
}
