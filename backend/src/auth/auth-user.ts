import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { UserRole } from './roles.decorator';

/** Usuario autenticado que hace la solicitud. */
export interface AuthUser {
  /** null solo cuando el login está desactivado en desarrollo. */
  id: number | null;
  username: string;
  role: UserRole;
}

/** Usuario usado cuando el login está desactivado (solo desarrollo). */
export const DEVELOPMENT_USER: AuthUser = {
  id: null,
  username: 'desarrollo',
  role: 'admin',
};

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser =>
    context.switchToHttp().getRequest<{ user: AuthUser }>().user,
);
