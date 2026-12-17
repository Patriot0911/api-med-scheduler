import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { IEditDisciplineModel } from '../models/edit-discipline.model';

export class EditDisciplineRequestDto implements IEditDisciplineModel {
  @ApiProperty({ example: 'Анатомія людини', minLength: 2, maxLength: 150, })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;
}
