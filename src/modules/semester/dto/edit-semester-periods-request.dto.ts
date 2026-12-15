import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { IEditSemesterPeriodsModel, ISemesterPeriodItemModel } from '../models/semester-period.model';
import { SemesterPeriodRequestDto } from './semester-period-request.dto';
import { SEMESTER_MAX_PERIODS } from '../semester.constants';

export class SemesterPeriodItemRequestDto extends SemesterPeriodRequestDto implements ISemesterPeriodItemModel {
  @ApiProperty()
  @IsUUID()
  id: string;
}

export class EditSemesterPeriodsRequestDto implements IEditSemesterPeriodsModel {
  @ApiProperty({ type: [SemesterPeriodItemRequestDto,], description: `1–${SEMESTER_MAX_PERIODS} semesters with unique ids, updated at once`, })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SEMESTER_MAX_PERIODS)
  @ArrayUnique((item: SemesterPeriodItemRequestDto) => item?.id)
  @ValidateNested({ each: true, })
  @Type(() => SemesterPeriodItemRequestDto)
  items: SemesterPeriodItemRequestDto[];
}
