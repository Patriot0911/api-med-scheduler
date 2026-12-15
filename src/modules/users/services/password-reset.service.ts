import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Raw, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { UserEntity } from '../entities/user.entity';
import { PasswordResetTokenEntity } from '../entities/password-reset-token.entity';
import { PasswordService } from 'src/modules/auth/services/password.service';
import { IPasswordResetTokenModel } from '../models/password-reset-token.model';
import { UsersService } from './users.service';
import { AppBadRequestException } from 'src/shared/exceptions/app.exception';
import { ErrorCode } from 'src/shared/models/error-code.enum';

const TOKEN_SEPARATOR = '.';

@Injectable()
export class PasswordResetService {
  constructor(
    @InjectRepository(UserEntity)
    private usersRepository: Repository<UserEntity>,
    @InjectRepository(PasswordResetTokenEntity)
    private passwordResetTokensRepository: Repository<PasswordResetTokenEntity>,
    private readonly passwordService: PasswordService,
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {}

  async createResetToken(userId: string, actorId: string): Promise<IPasswordResetTokenModel> {
    await this.usersService.assertCanManageUser(actorId, userId);

    await this.passwordResetTokensRepository.delete({
      userId,
      usedAt: IsNull(),
    });

    const selector = randomBytes(16).toString('hex');
    const validator = randomBytes(32).toString('hex');
    const validatorHash = await this.passwordService.hash(validator);
    const ttlSeconds = this.configService.get<number>('auth.passwordReset.ttl') ?? 86400;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    const resetToken = this.passwordResetTokensRepository.create({
      userId,
      selector,
      validatorHash,
      expiresAt,
    });
    await this.passwordResetTokensRepository.save(resetToken);

    return {
      token: `${selector}${TOKEN_SEPARATOR}${validator}`,
      expiresAt,
    };
  }

  async resetPassword(token: string, newPassword: string): Promise<boolean> {
    const [selector, validator,] = token.split(TOKEN_SEPARATOR);
    if (!selector || !validator) {
      throw new AppBadRequestException(ErrorCode.ResetTokenInvalid, 'Invalid or expired token');
    }

    const resetToken = await this.passwordResetTokensRepository.findOne({
      where: { selector, },
    });
    if (!resetToken || resetToken.usedAt || resetToken.expiresAt.getTime() < Date.now()) {
      throw new AppBadRequestException(ErrorCode.ResetTokenInvalid, 'Invalid or expired token');
    }

    const isValidToken = await this.passwordService.verify(resetToken.validatorHash, validator);
    if (!isValidToken) {
      throw new AppBadRequestException(ErrorCode.ResetTokenInvalid, 'Invalid or expired token');
    }

    const hashedPassword = await this.passwordService.hash(newPassword);
    await this.passwordResetTokensRepository.manager.transaction(async (manager) => {
      // conditional update so that concurrent requests with the same token consume it only once
      const consumed = await manager.update(
        PasswordResetTokenEntity,
        { id: resetToken.id, usedAt: IsNull(), expiresAt: Raw((column) => `${column} > now()`), },
        { usedAt: () => 'now()', },
      );
      if (consumed.affected !== 1) {
        throw new AppBadRequestException(ErrorCode.ResetTokenInvalid, 'Invalid or expired token');
      }

      await manager.update(UserEntity, { id: resetToken.userId, }, { password: hashedPassword, refreshToken: null, });
    });

    return true;
  }
}
