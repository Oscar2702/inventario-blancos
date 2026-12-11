import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';
import { isAuthEnabled } from './auth-config';
import { DEVELOPMENT_USER, type AuthUser } from './auth-user';
import type { SessionPayload } from './auth.service';
import { IS_PUBLIC_KEY } from './public.decorator';
import type { UserRole } from './roles.decorator';
import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  SESSION_COOKIE,
  readCookie,
} from './session-cookie';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

interface AuthRequest {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  user?: AuthUser;
  sessionStartedAt?: number;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly database: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    if (!isAuthEnabled()) {
      request.user = DEVELOPMENT_USER;
      return true;
    }

    const { token, fromCookie } = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Inicia sesión para continuar');
    }

    // La cookie viaja sola en cada solicitud; para operaciones que cambian
    // datos se exige además una cabecera que un sitio ajeno no puede enviar.
    if (fromCookie && !SAFE_METHODS.has(request.method.toUpperCase())) {
      if (header(request, CSRF_HEADER) !== CSRF_HEADER_VALUE) {
        throw new ForbiddenException('Solicitud rechazada por seguridad');
      }
    }

    let payload: SessionPayload;
    try {
      payload = await this.jwt.verifyAsync<SessionPayload>(token);
    } catch {
      throw new UnauthorizedException('La sesión expiró o no es válida');
    }

    // Se consulta la cuenta en cada solicitud: si se desactivó, cambió su
    // contraseña o su rol, el cambio aplica de inmediato.
    const result = await this.database.query<{
      id: number;
      username: string;
      role: UserRole;
      active: boolean;
      tokenVersion: number;
    }>(
      `SELECT id, username, role, active, token_version AS "tokenVersion"
       FROM users WHERE id = $1`,
      [payload.sub],
    );
    const account = result.rows[0];
    if (!account || !account.active || account.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('La sesión expiró o no es válida');
    }

    request.user = { id: account.id, username: account.username, role: account.role };
    request.sessionStartedAt = payload.sst;
    return true;
  }

  private extractToken(request: AuthRequest): { token?: string; fromCookie: boolean } {
    const authorization = header(request, 'authorization');
    if (authorization) {
      const [scheme, token] = authorization.split(' ');
      if (scheme?.toLowerCase() === 'bearer' && token) {
        return { token, fromCookie: false };
      }
      return { fromCookie: false };
    }
    const cookie = readCookie(header(request, 'cookie'), SESSION_COOKIE);
    return { token: cookie || undefined, fromCookie: true };
  }
}

function header(request: AuthRequest, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}
