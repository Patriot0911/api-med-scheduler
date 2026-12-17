import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { IGetMaterialsFiltersModel } from '../models/get-materials-filters.model';
import { MaterialLinkType } from '../models/material-link-type.enum';
import { MaterialScope } from '../models/material-scope.enum';
import { MaterialsFiltersRequestDto } from './materials-filters-request.dto';

export class GetMaterialsRequestDto extends MaterialsFiltersRequestDto implements IGetMaterialsFiltersModel {
  @ApiPropertyOptional({ enum: MaterialScope, default: MaterialScope.ALL, })
  @IsOptional()
  @IsIn(Object.values(MaterialScope))
  scope?: MaterialScope = MaterialScope.ALL;

  @ApiPropertyOptional({ enum: MaterialLinkType, description: 'Together with notLinkedToId: materials not linked to this target', })
  @ValidateIf((filters: GetMaterialsRequestDto) => filters.notLinkedToType !== undefined || filters.notLinkedToId !== undefined)
  @IsIn(Object.values(MaterialLinkType))
  notLinkedToType?: MaterialLinkType;

  @ApiPropertyOptional({ format: 'uuid', description: 'Together with notLinkedToType', })
  @ValidateIf((filters: GetMaterialsRequestDto) => filters.notLinkedToType !== undefined || filters.notLinkedToId !== undefined)
  @IsUUID('all')
  notLinkedToId?: string;
}
