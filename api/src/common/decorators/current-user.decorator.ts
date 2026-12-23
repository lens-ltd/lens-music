import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UUID } from '../../types/common.types';

export interface AuthUser {
  id: UUID;
  email: string;
  /** Read from the database for this request; never from the token. */
  permissions?: string[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  }
);
