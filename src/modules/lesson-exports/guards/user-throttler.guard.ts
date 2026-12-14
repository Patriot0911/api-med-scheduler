import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { IAccessTokenPayload } from 'src/modules/auth/models/access-token-payload.model';

/**
 * Limits per user, not per IP; goes after JwtAccessGuard, which sets `user`.
 * One counter per user for every endpoint the guard is on.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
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
