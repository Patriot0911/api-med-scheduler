import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsUUID } from 'class-validator';
import { ICreateDisciplineModel } from '../models/create-discipline.model';
import { EditDisciplineRequestDto } from './edit-discipline-request.dto';
import { MAX_DISCIPLINE_TEACHERS } from './set-discipline-teachers-request.dto';

export class CreateDisciplineRequestDto extends EditDisciplineRequestDto implements ICreateDisciplineModel {
  @ApiPropertyOptional({ type: [String,], maxItems: MAX_DISCIPLINE_TEACHERS, description: 'Teacher profile ids; absent — no teachers', })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_DISCIPLINE_TEACHERS)
  @ArrayUnique()
  @IsUUID('all', { each: true, })
  teacherIds?: string[];
}
