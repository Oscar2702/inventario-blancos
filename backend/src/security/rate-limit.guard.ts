import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RATE_LIMIT_KEY, type RateLimitOptions } from './rate-limit.decorator';

const GLOBAL_LIMIT: RateLimitOptions = {
  bucket: 'global',
  limit: 120,
  windowMs: 60_000,
};

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly requests = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // El límite se decide por la ruta que Nest resolvió (no por el texto de la
    // URL), así que variantes como "/auth/login/" o "/AUTH/LOGIN" cuentan igual.
    const options =
      this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? GLOBAL_LIMIT;

    const request = context.switchToHttp().getRequest<{
      ip?: string;
      socket?: { remoteAddress?: string };
    }>();
    const now = Date.now();
    const client = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    const key = `${client}:${options.bucket}`;
    let entry = this.requests.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + options.windowMs };
      this.requests.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > options.limit) {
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
