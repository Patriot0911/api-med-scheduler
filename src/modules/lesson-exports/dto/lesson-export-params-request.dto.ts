import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { LessonVisibility } from 'src/modules/lesson/models/lesson-visibility.enum';
import { ILessonExportParamsModel } from '../models/lesson-export-params.model';
import { LessonExportColumn } from '../models/lesson-export-column.enum';
import { EXPORT_LOCALES } from '../models/export-locale.model';
import type { TExportLocale } from '../models/export-locale.model';
import { EXPORT_DEFAULT_LOCALE, EXPORT_MAX_PERIOD_DAYS } from '../lesson-exports.constants';
import { IsPeriodEnd } from 'src/shared/validation/period-end.validator';
import { DEFAULT_SCHEDULE_TZ } from 'src/config/schedule.config';

const MAX_IDS = 100;

export class LessonExportParamsRequestDto implements ILessonExportParamsModel {
  @ApiProperty()
  @IsDateString()
  dateFrom: string;

  @ApiProperty({ description: `Not before dateFrom and at most ${EXPORT_MAX_PERIOD_DAYS} days after it`, })
  @IsDateString()
  @IsPeriodEnd('dateFrom', EXPORT_MAX_PERIOD_DAYS)
  dateTo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({ type: [String,], description: 'teachers.id', })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  teacherIds?: string[];

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  studentGroupIds?: string[];

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  groupTagIds?: string[];

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  departmentIds?: string[];

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  lessonGroupIds?: string[];

  @ApiPropertyOptional({ type: Boolean, })
  @IsOptional()
  @IsBoolean()
  withoutLessonGroup?: boolean;

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  semesterIds?: string[];

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  lessonTypeIds?: string[];

  @ApiPropertyOptional({ type: [String,], })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID('all', { each: true, })
  disciplineIds?: string[];

  @ApiPropertyOptional({ enum: LessonVisibility, })
  @IsOptional()
  @IsEnum(LessonVisibility)
  visibility?: LessonVisibility;

  @ApiPropertyOptional({
    enum: LessonExportColumn,
    isArray: true,
    description: 'File columns in this order; by default all but visibility',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(LessonExportColumn, { each: true, })
  columns?: LessonExportColumn[];

  @ApiPropertyOptional({ default: DEFAULT_SCHEDULE_TZ, description: 'IANA time zone the dates and times are written in; SCHEDULE_TZ by default', })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @IsTimeZone()
  tz?: string;

  @ApiPropertyOptional({ enum: EXPORT_LOCALES, default: EXPORT_DEFAULT_LOCALE, })
  @IsOptional()
  @IsIn(EXPORT_LOCALES)
  locale?: TExportLocale;
}
