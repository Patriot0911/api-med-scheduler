import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { FEATURE_KEY } from '../decorator/features.decorator';
import { AppForbiddenException } from '../exceptions/app.exception';
import { ErrorCode } from '../models/error-code.enum';

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private configService: ConfigService,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const feature = this.reflector.get<string>(
      FEATURE_KEY,
      ctx.getHandler(),
    );

    if (!feature) return true;

    const enabled = this.configService.get<boolean>(`features.${feature}`);

    if (!enabled) {
      throw new AppForbiddenException(ErrorCode.FeatureDisabled, `Feature "${feature}" is disabled`, { params: { feature, }, });
    }

    return true;
  }
}
