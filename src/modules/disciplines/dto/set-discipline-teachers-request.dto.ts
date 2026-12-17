import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';
import { ISetDisciplineTeachersModel } from '../models/set-discipline-teachers.model';

export const MAX_DISCIPLINE_TEACHERS = 500;

export class SetDisciplineTeachersRequestDto implements ISetDisciplineTeachersModel {
  @ApiProperty({
    type: [String,],
    maxItems: MAX_DISCIPLINE_TEACHERS,
    description: 'Full list of the discipline teachers (teacher profile ids, any department); replaces the current one',
  })
  @IsArray()
  @ArrayMaxSize(MAX_DISCIPLINE_TEACHERS)
  @ArrayUnique()
  @IsUUID('all', { each: true, })
  teacherIds: string[];
}
