import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { ISetUserPasswordModel } from '../models/set-user-password.model';

export class SetUserPasswordRequestDto implements ISetUserPasswordModel {
  @ApiProperty({ example: 'new_password', })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
