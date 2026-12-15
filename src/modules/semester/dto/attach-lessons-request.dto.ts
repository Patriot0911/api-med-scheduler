import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsUUID, ValidateIf } from 'class-validator';
import { ATTACH_LESSONS_MODES, IAttachLessonsModel } from '../models/attach-lessons.model';
import type { TAttachLessonsMode } from '../models/attach-lessons.model';
import { SEMESTER_MAX_ATTACH_LESSONS } from '../semester.constants';

export class AttachLessonsRequestDto implements IAttachLessonsModel {
  @ApiProperty({ enum: ATTACH_LESSONS_MODES, })
  @IsIn(ATTACH_LESSONS_MODES)
  mode: TAttachLessonsMode;

  @ApiPropertyOptional({ type: [String,], description: `Only for selected, 1–${SEMESTER_MAX_ATTACH_LESSONS}; ignored for all`, })
  @ValidateIf((dto: AttachLessonsRequestDto) => dto.mode === 'selected')
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SEMESTER_MAX_ATTACH_LESSONS)
  @ArrayUnique()
  @IsUUID('all', { each: true, })
  lessonIds?: string[];
}
