import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { IEditLessonTypeModel } from '../models/edit-lesson-type.model';

export class EditLessonTypeRequestDto implements IEditLessonTypeModel {
  @ApiProperty({ example: 'Лекція', minLength: 2, maxLength: 100, })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;
}
