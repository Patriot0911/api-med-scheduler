import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsUUID } from 'class-validator';
import { IMaterialLinkModel } from '../models/material-link.model';
import { MaterialLinkType } from '../models/material-link-type.enum';

export class MaterialLinkRequestDto implements IMaterialLinkModel {
  @ApiProperty({ enum: MaterialLinkType, })
  @IsIn(Object.values(MaterialLinkType))
  type: MaterialLinkType;

  @ApiProperty({ format: 'uuid', description: 'Discipline, lesson or meeting id', })
  @IsUUID('all')
  targetId: string;
}

export class MaterialLinkParamsDto extends MaterialLinkRequestDto {
  @ApiProperty({ format: 'uuid', })
  @IsUUID('all')
  materialId: string;
}
