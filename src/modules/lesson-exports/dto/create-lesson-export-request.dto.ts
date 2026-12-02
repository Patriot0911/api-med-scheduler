import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { ICreateLessonExportModel } from '../models/create-lesson-export.model';
import { LessonExportScope } from '../models/lesson-export-scope.enum';
import { CreateAdminLessonExportRequestDto } from './create-admin-lesson-export-request.dto';

export class CreateLessonExportRequestDto extends CreateAdminLessonExportRequestDto implements ICreateLessonExportModel {
  @ApiProperty({ enum: LessonExportScope, })
  @IsEnum(LessonExportScope)
  scope: LessonExportScope;
}
