import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { IResetPasswordModel } from 'src/modules/users/models/reset-password.model';

export class ResetPasswordDto implements IResetPasswordModel {
  @ApiProperty({ description: 'Password reset token', })
  @IsString()
  @MaxLength(256)
  token: string;

  @ApiProperty({ example: 'example_password', })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword: string;
}
