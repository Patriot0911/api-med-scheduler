import { Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerRequest } from '@nestjs/throttler';
import { PASSWORD_RESET_THROTTLER_NAME } from '../auth.constants';

/** Limits per client IP (`req.ip`, needs `trust proxy` behind a reverse proxy); applies only the `password-reset` throttler */
@Injectable()
export class PasswordResetThrottlerGuard extends ThrottlerGuard {
  protected handleRequest(requestProps: ThrottlerRequest): Promise<boolean> {
    if (requestProps.throttler.name !== PASSWORD_RESET_THROTTLER_NAME) {
      return Promise.resolve(true);
    }
    return super.handleRequest(requestProps);
  }
}
