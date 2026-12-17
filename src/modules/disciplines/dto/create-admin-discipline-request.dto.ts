import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { ICreateAdminDisciplineModel } from '../models/create-discipline.model';
import { CreateDisciplineRequestDto } from './create-discipline-request.dto';

export class CreateAdminDisciplineRequestDto extends CreateDisciplineRequestDto implements ICreateAdminDisciplineModel {
  @ApiProperty({ description: 'Owner department; cannot be changed later', })
  @IsUUID()
  departmentId: string;
}
