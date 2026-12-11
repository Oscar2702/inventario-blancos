import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { compare, hash, hashSync } from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../database/database.service';
import type { AuthUser } from './auth-user';
import { ChangePasswordDto, LoginDto } from './login.dto';
import type { UserRole } from './roles.decorator';
import { SESSION_MAX_AGE_SECONDS, SESSION_TTL_SECONDS } from './session-cookie';

/** Contenido del token de sesión. */
export interface SessionPayload {
  sub: number;
  username: string;
  role: UserRole;
  /** Versión de credenciales; si cambia en la base, el token deja de valer. */
  tv: number;
  /** Inicio de la sesión (segundos), para limitar su duración total. */
  sst: number;
}

export interface SessionResult {
  token: string;
  user: AuthUser;
  expiresIn: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(dto: LoginDto): Promise<SessionResult> {
    const username = dto.username.trim().toLowerCase();
    const result = await this.database.query<UserRow>(
      `SELECT id, username, password_hash AS "passwordHash", role, active,
              token_version AS "tokenVersion"
       FROM users WHERE username = $1`,
      [username],
    );
    const user = result.rows[0];
    // Se compara siempre contra un hash para que el tiempo de respuesta no
    // revele si el usuario existe.
    const passwordMatches = await compare(
      dto.password,
      user?.passwordHash ?? getDummyHash(),
    );
    if (!user || !passwordMatches || !user.active) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }

    return this.issue(user, nowSeconds());
  }

  /** Emite un token nuevo para la misma sesión, si no superó su duración máxima. */
  async refresh(user: AuthUser, sessionStartedAt: number): Promise<SessionResult> {
    if (user.id === null) {
      throw new BadRequestException('El login está desactivado en este entorno');
    }
    if (nowSeconds() - sessionStartedAt > SESSION_MAX_AGE_SECONDS) {
      throw new UnauthorizedException('La sesión expiró. Inicia sesión de nuevo.');
    }
    const row = await this.findUser(user.id);
    if (!row || !row.active) {
      throw new UnauthorizedException('La sesión expiró o no es válida');
    }
    return this.issue(row, sessionStartedAt);
  }

  async changePassword(actor: AuthUser, dto: ChangePasswordDto): Promise<SessionResult> {
    if (actor.id === null) {
      throw new BadRequestException('El login está desactivado en este entorno');
    }
    const row = await this.findUser(actor.id);
    if (!row || !(await compare(dto.currentPassword, row.passwordHash))) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('La contraseña nueva debe ser distinta de la actual');
    }

    const newHash = await hash(dto.newPassword, 12);
    const updated = await this.database.transaction(async (tx) => {
      const result = await tx.query<UserRow>(
        `UPDATE users
         SET password_hash = $1, token_version = token_version + 1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, username, password_hash AS "passwordHash", role, active,
                   token_version AS "tokenVersion"`,
        [newHash, actor.id],
      );
      await this.audit.record(actor, 'auth.password', 'user', actor.id, undefined, tx);
      return result.rows[0];
    });

    // El cambio cierra las demás sesiones; esta continúa con un token nuevo.
    return this.issue(updated, nowSeconds());
  }

  private async findUser(id: number): Promise<UserRow | undefined> {
    const result = await this.database.query<UserRow>(
      `SELECT id, username, password_hash AS "passwordHash", role, active,
              token_version AS "tokenVersion"
       FROM users WHERE id = $1`,
      [id],
    );
    return result.rows[0];
  }

  private async issue(user: UserRow, sessionStartedAt: number): Promise<SessionResult> {
    const payload: SessionPayload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      tv: user.tokenVersion,
      sst: sessionStartedAt,
    };
    const token = await this.jwt.signAsync(payload, {
      expiresIn: SESSION_TTL_SECONDS,
    });
    return {
      token,
      user: { id: user.id, username: user.username, role: user.role },
      expiresIn: SESSION_TTL_SECONDS,
    };
  }
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

let dummyHash: string | undefined;
function getDummyHash(): string {
  // Mismo costo (12) que los hashes reales de usuarios.
  dummyHash ??= hashSync(randomBytes(16).toString('hex'), 12);
  return dummyHash;
}

interface UserRow extends Record<string, unknown> {
  id: number;
  username: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  tokenVersion: number;
}
