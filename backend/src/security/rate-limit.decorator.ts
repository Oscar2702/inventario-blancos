import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rateLimit';

export interface RateLimitOptions {
  /** Nombre del contador; las rutas con el mismo nombre comparten límite. */
  bucket: string;
  /** Solicitudes permitidas por ventana. */
  limit: number;
  /** Duración de la ventana en milisegundos. */
  windowMs: number;
}

/** Aplica un límite propio a una ruta, en lugar del límite global. */
export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);
