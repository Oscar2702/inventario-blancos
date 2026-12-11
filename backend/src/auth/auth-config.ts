import { randomBytes } from 'node:crypto';

/**
 * El inicio de sesión está activo por defecto. Solo se puede desactivar fuera
 * de producción y de forma explícita con AUTH_ENABLED=false.
 */
export function isAuthEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  return process.env.AUTH_ENABLED?.trim().toLowerCase() !== 'false';
}

/**
 * Devuelve el secreto para firmar los JWT. En producción es obligatorio y debe
 * tener al menos 32 caracteres. Fuera de producción, si no se configura, se
 * genera uno aleatorio por proceso (las sesiones se invalidan al reiniciar).
 */
export function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres en producción');
  }

  if (secret) {
    console.warn(
      'JWT_SECRET tiene menos de 32 caracteres; se usará uno aleatorio temporal.',
    );
  }
  return randomBytes(48).toString('hex');
}
