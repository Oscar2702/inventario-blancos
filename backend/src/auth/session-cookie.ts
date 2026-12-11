import type { CookieOptions } from 'express';

export const SESSION_COOKIE = 'inventario_session';

/** Duración de cada token de sesión. El frontend lo renueva mientras se usa. */
export const SESSION_TTL_SECONDS = 15 * 60;

/** Tiempo máximo de una sesión aunque se siga renovando. */
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;

/** Cabecera que el frontend envía en cada solicitud (protección CSRF). */
export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'inventario';

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure:
      process.env.NODE_ENV === 'production' ||
      process.env.COOKIE_SECURE === 'true',
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000,
  };
}

/** Lee una cookie de la cabecera `Cookie` sin depender de cookie-parser. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}
