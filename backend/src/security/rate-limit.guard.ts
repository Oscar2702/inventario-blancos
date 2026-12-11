import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly requests = new Map<string, { count: number; resetAt: number }>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      ip?: string;
      socket?: { remoteAddress?: string };
      path?: string;
    }>();
    const now = Date.now();
    const isLogin = request.path === '/auth/login';
    const limit = isLogin ? 5 : 120;
    const key = `${request.ip ?? request.socket?.remoteAddress ?? 'unknown'}:${isLogin ? 'login' : 'global'}`;
    let entry = this.requests.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + 60_000 };
      this.requests.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > limit) {
      throw new HttpException(
        'Demasiadas solicitudes. Intenta de nuevo en un minuto.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (this.requests.size > 10_000) {
      for (const [requestKey, value] of this.requests) {
        if (value.resetAt <= now) this.requests.delete(requestKey);
      }
    }
    return true;
  }
}
