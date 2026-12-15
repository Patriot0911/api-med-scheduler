import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { IEditSemesterModel } from '../models/edit-semester.model';
import { SemesterPeriodRequestDto } from './semester-period-request.dto';
import { AttachLessonsRequestDto } from './attach-lessons-request.dto';

export class EditSemesterRequestDto extends SemesterPeriodRequestDto implements IEditSemesterModel {
  @ApiProperty({ example: 'Перший навчальний семестр 2025-2026', })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    type: AttachLessonsRequestDto,
    description: 'Attach lessons without a semester whose day (SCHEDULE_TZ) is in the period, in the same transaction',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AttachLessonsRequestDto)
  attachLessons?: AttachLessonsRequestDto;
}
