import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsDate, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { trim, trimToNull } from 'src/shared/transforms/trim.transform';
import { IsSafeHttpsUrl, MAX_URL_LENGTH } from 'src/shared/validation/safe-https-url.validator';
import { IsWithinYears } from 'src/shared/validation/date-within-years.validator';
import { IEditMeetingModel } from '../models/edit-meeting.model';

export const MEETING_DATE_MAX_YEARS = 5;
export const MAX_MEETING_DURATION = 1440;

export class EditMeetingRequestDto implements IEditMeetingModel {
  @ApiProperty({ minLength: 1, maxLength: 200, })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @ApiProperty({ type: Date, description: `Start; within ${MEETING_DATE_MAX_YEARS} years from now`, })
  @Type(() => Date)
  @IsDate()
  @IsWithinYears(MEETING_DATE_MAX_YEARS)
  date: Date;

  @ApiProperty({ minimum: 5, maximum: MAX_MEETING_DURATION, description: 'Minutes', })
  @IsInt()
  @Min(5)
  @Max(MAX_MEETING_DURATION)
  duration: number;

  @ApiPropertyOptional({ type: 'string', nullable: true, maxLength: MAX_URL_LENGTH, description: 'https only, without credentials; stored normalized; empty — null', })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_URL_LENGTH)
  @IsSafeHttpsUrl()
  meetingUrl?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true, maxLength: 10000, description: 'Empty — null', })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  notes?: string | null;

  @ApiPropertyOptional({ type: [String,], maxItems: 100, default: [], description: 'Participant departments; the full list replaces the current one', })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true, })
  departmentIds?: string[] | null = [];

  @ApiPropertyOptional({ type: [String,], maxItems: 500, default: [], description: 'Participant teachers (teachers.id); the full list replaces the current one', })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('all', { each: true, })
  teacherIds?: string[] | null = [];

  @ApiPropertyOptional({ type: [String,], maxItems: 100, default: [], description: 'Materials approved at the meeting; the full list replaces the current one', })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true, })
  materialIds?: string[] | null = [];
}
