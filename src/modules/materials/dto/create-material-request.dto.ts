import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ICreateMaterialModel } from '../models/create-material.model';
import { EditMaterialRequestDto } from './edit-material-request.dto';
import { MaterialLinkRequestDto } from './material-link-request.dto';

export class CreateMaterialRequestDto extends EditMaterialRequestDto implements ICreateMaterialModel {
  @ApiPropertyOptional({ type: MaterialLinkRequestDto, description: 'Linked atomically on creation, by the same rules as POST /:id/links', })
  @IsOptional()
  @ValidateNested()
  @Type(() => MaterialLinkRequestDto)
  link?: MaterialLinkRequestDto | null;
}
