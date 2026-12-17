import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trim, trimToNull } from 'src/shared/transforms/trim.transform';
import { IsSafeHttpsUrl, MAX_URL_LENGTH } from 'src/shared/validation/safe-https-url.validator';
import { IEditMaterialModel } from '../models/edit-material.model';

export class EditMaterialRequestDto implements IEditMaterialModel {
  @ApiProperty({ minLength: 1, maxLength: 200, })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'https://example.com/lecture-1', maxLength: MAX_URL_LENGTH, description: 'https only, without credentials; stored normalized', })
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_URL_LENGTH)
  @IsSafeHttpsUrl()
  url: string;

  @ApiPropertyOptional({ type: 'string', nullable: true, maxLength: 2000, description: 'Empty — null', })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}
