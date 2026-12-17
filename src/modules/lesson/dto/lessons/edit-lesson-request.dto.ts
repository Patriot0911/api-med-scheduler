import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsUUID, ValidateIf } from 'class-validator';
import { IEditLessonModel } from '../../models/lessons/edit-lesson.model';
import { CreateLessonRequestDto } from './create-lesson-request.dto';

export class EditLessonRequestDto extends PartialType(OmitType(CreateLessonRequestDto, ['lessonTypeId',] as const)) implements IEditLessonModel {
  // optional but not nullable: a lesson always has a type
  @ApiPropertyOptional({ description: 'Lesson type; absent keeps the current one, null is rejected', })
  @ValidateIf((_, value) => value !== undefined)
  @IsUUID()
  lessonTypeId?: string;
}
