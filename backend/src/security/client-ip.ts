import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

type HeaderValue = string | string[] | undefined;

export interface ClientIpRequest {
  ip?: string;
  socket?: { remoteAddress?: string };
  headers?: Record<string, HeaderValue>;
}

/** Cabeceras con las que el frontend (proxy de Next.js) pasa la IP real. */
export const PROXY_CLIENT_IP_HEADER = 'x-inventario-client-ip';
export const PROXY_SECRET_HEADER = 'x-inventario-proxy-secret';

/** Cabeceras que suelen traer la IP del visitante detrás de un proxy. */
export const CLIENT_IP_DIAGNOSTIC_HEADERS = [
  'x-forwarded-for',
  'cf-connecting-ip',
  'true-client-ip',
  'x-real-ip',
  PROXY_CLIENT_IP_HEADER,
] as const;

function firstHeaderValue(value: HeaderValue): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const first = raw?.split(',')[0]?.trim();
  return first && isIP(first) ? first : undefined;
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** ¿La solicitud viene del frontend con el secreto compartido correcto? */
function isTrustedProxy(request: ClientIpRequest): boolean {
  const expected = process.env.PROXY_SHARED_SECRET;
  const received = request.headers?.[PROXY_SECRET_HEADER];
  if (!expected || typeof received !== 'string' || !received) return false;
  return timingSafeEqual(digest(received), digest(expected));
}

/**
 * IP con la que se cuentan los límites de solicitudes, en este orden:
 *
 * 1. `x-inventario-client-ip`, solo si llega junto con `PROXY_SHARED_SECRET`
 *    (la pone el proxy del frontend con la IP que le da su plataforma).
 * 2. La cabecera de `CLIENT_IP_HEADER` (por ejemplo `cf-connecting-ip`). Solo
 *    debe configurarse si el proxy del proveedor la reescribe siempre.
 * 3. `request.ip`, que respeta `TRUST_PROXY`.
 */
export function getClientIp(request: ClientIpRequest): string {
  if (isTrustedProxy(request)) {
    const fromFrontend = firstHeaderValue(
      request.headers?.[PROXY_CLIENT_IP_HEADER],
    );
    if (fromFrontend) return fromFrontend;
  }

  const headerName = process.env.CLIENT_IP_HEADER?.trim().toLowerCase();
  if (headerName) {
    const fromHeader = firstHeaderValue(request.headers?.[headerName]);
    if (fromHeader) return fromHeader;
  }
  return request.ip ?? request.socket?.remoteAddress ?? 'unknown';
}

/** Datos para comprobar en los registros qué cabecera trae la IP real. */
export function describeClientIp(request: ClientIpRequest) {
  const headers: Record<string, HeaderValue> = {};
  for (const name of CLIENT_IP_DIAGNOSTIC_HEADERS) {
    headers[name] = request.headers?.[name];
  }
  return {
    ip: request.ip,
    remoteAddress: request.socket?.remoteAddress,
    trustedProxy: isTrustedProxy(request),
    chosen: getClientIp(request),
    headers,
  };
}
