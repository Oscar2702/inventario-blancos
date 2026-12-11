import { SetMetadata } from '@nestjs/common';

export type UserRole = 'admin' | 'employee';
export const ROLES_KEY = 'requiredRoles';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
