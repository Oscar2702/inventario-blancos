import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import type { UserRole } from '../auth/roles.decorator';
import { DatabaseService, isUniqueViolation } from '../database/database.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

export interface UserSummary {
  id: number;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

const userColumns = `
  id, username, role, active,
  created_at AS "createdAt", updated_at AS "updatedAt"
`;

@Injectable()
export class UsersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<UserSummary[]> {
    const result = await this.database.query<UserRow>(
      `SELECT ${userColumns} FROM users ORDER BY active DESC, username ASC`,
    );
    return result.rows.map(toUser);
  }

  async create(actor: AuthUser, dto: CreateUserDto): Promise<UserSummary> {
    const passwordHash = await hash(dto.password, 12);
    try {
      return await this.database.transaction(async (tx) => {
        const result = await tx.query<UserRow>(
          `INSERT INTO users (username, password_hash, role)
           VALUES ($1, $2, $3)
           RETURNING ${userColumns}`,
          [dto.username, passwordHash, dto.role],
        );
        const user = toUser(result.rows[0]);
        await this.audit.record(
          actor,
          'user.create',
          'user',
          user.id,
          { username: user.username, role: user.role },
          tx,
        );
        return user;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Ya existe un usuario con ese nombre');
      }
      throw error;
    }
  }

  async update(actor: AuthUser, id: number, dto: UpdateUserDto): Promise<UserSummary> {
    if (dto.role === undefined && dto.active === undefined && dto.password === undefined) {
      throw new BadRequestException('Envía al menos un cambio');
    }
    // Evita que un administrador se quede sin acceso por accidente.
    if (actor.id === id && (dto.role === 'employee' || dto.active === false)) {
      throw new BadRequestException(
        'No puedes quitarte el rol de administrador ni desactivar tu propia cuenta',
      );
    }

    const passwordHash = dto.password ? await hash(dto.password, 12) : null;

    return this.database.transaction(async (tx) => {
      const current = await tx.query<UserRow>(
        `SELECT ${userColumns} FROM users WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!current.rows[0]) {
        throw new NotFoundException('Usuario no encontrado');
      }

      // Contraseña nueva o cuenta desactivada: se cierran sus sesiones.
      const revokeSessions = passwordHash !== null || dto.active === false;
      const result = await tx.query<UserRow>(
        `UPDATE users SET
           role = COALESCE($2, role),
           active = COALESCE($3, active),
           password_hash = COALESCE($4, password_hash),
           token_version = token_version + $5,
           updated_at = NOW()
         WHERE id = $1
         RETURNING ${userColumns}`,
        [id, dto.role ?? null, dto.active ?? null, passwordHash, revokeSessions ? 1 : 0],
      );
      const user = toUser(result.rows[0]);

      const changes: Record<string, unknown> = {};
      if (dto.role !== undefined) changes.role = dto.role;
      if (dto.active !== undefined) changes.active = dto.active;
      if (Object.keys(changes).length > 0) {
        await this.audit.record(
          actor,
          'user.update',
          'user',
          id,
          { username: user.username, ...changes },
          tx,
        );
      }
      if (passwordHash) {
        await this.audit.record(
          actor,
          'user.password',
          'user',
          id,
          { username: user.username },
          tx,
        );
      }
      return user;
    });
  }
}

interface UserRow extends Record<string, unknown> {
  id: number;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

function toUser(row: UserRow): UserSummary {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    active: row.active,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}
