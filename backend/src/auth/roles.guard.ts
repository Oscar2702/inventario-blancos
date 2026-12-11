import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, type UserRole } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const authDisabled =
      process.env.NODE_ENV !== 'production' &&
      process.env.AUTH_ENABLED !== 'true';
    if (authDisabled) return true;

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles?.length) return true;

    const request = context.switchToHttp().getRequest<{
      user?: { role?: string };
    }>();
    if (!request.user?.role || !requiredRoles.includes(request.user.role as UserRole)) {
      throw new ForbiddenException('Tu cuenta no tiene permiso para esta operación');
    }
    return true;
  }
}
