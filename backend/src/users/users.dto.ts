import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { UserRole } from '../auth/roles.decorator';

const normalizeUsername = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const ROLES: UserRole[] = ['admin', 'employee'];

export class CreateUserDto {
  @Transform(normalizeUsername)
  @IsString()
  @MinLength(3, { message: 'El usuario debe tener al menos 3 caracteres' })
  @MaxLength(80)
  @Matches(/^[a-z0-9._-]+$/, {
    message: 'El usuario solo puede tener letras sin acento, números, punto, guion y guion bajo',
  })
  username!: string;

  @IsString()
  @MinLength(12, { message: 'La contraseña debe tener al menos 12 caracteres' })
  @MaxLength(200)
  password!: string;

  @IsIn(ROLES, { message: 'El rol debe ser admin o employee' })
  role!: UserRole;
}

export class UpdateUserDto {
  @IsOptional()
  @IsIn(ROLES, { message: 'El rol debe ser admin o employee' })
  role?: UserRole;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(12, { message: 'La contraseña debe tener al menos 12 caracteres' })
  @MaxLength(200)
  password?: string;
}
