import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { ISemesterPreviewRequestModel } from '../models/semester-preview.model';
import { SemesterPeriodRequestDto } from './semester-period-request.dto';

export class PreviewSemesterRequestDto extends SemesterPeriodRequestDto implements ISemesterPreviewRequestModel {
  @ApiPropertyOptional({ description: 'The semester being edited: excluded from overlaps, its lessons outside the period are listed', })
  @IsOptional()
  @IsUUID()
  semesterId?: string;
}
