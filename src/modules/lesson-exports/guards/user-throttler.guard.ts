import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerRequest } from '@nestjs/throttler';
import { IAccessTokenPayload } from 'src/modules/auth/models/access-token-payload.model';
import { EXPORT_THROTTLER_NAME } from '../lesson-exports.constants';

/**
 * Limits per user, not per IP; goes after JwtAccessGuard, which sets `user`.
 * One counter per user for every endpoint the guard is on.
 * Applies only the `lesson-exports` throttler, other named throttlers are skipped.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected handleRequest(requestProps: ThrottlerRequest): Promise<boolean> {
    if (requestProps.throttler.name !== EXPORT_THROTTLER_NAME) {
      return Promise.resolve(true);
    }
    return super.handleRequest(requestProps);
  }

  protected getTracker(request: { user?: IAccessTokenPayload }): Promise<string> {
    const userId = request.user?.sub;
    if (!userId) {
      throw new UnauthorizedException();
    }
    return Promise.resolve(userId);
  }

  protected generateKey(_context: ExecutionContext, tracker: string, throttlerName: string): string {
    return `${throttlerName}:${tracker}`;
  }
}
