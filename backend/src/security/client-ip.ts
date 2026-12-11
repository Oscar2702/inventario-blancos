import { isIP } from 'node:net';

type HeaderValue = string | string[] | undefined;

export interface ClientIpRequest {
  ip?: string;
  socket?: { remoteAddress?: string };
  headers?: Record<string, HeaderValue>;
}

/** Cabeceras que suelen traer la IP del visitante detrás de un proxy. */
export const CLIENT_IP_DIAGNOSTIC_HEADERS = [
  'x-forwarded-for',
  'cf-connecting-ip',
  'true-client-ip',
  'x-real-ip',
] as const;

function firstHeaderValue(value: HeaderValue): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const first = raw?.split(',')[0]?.trim();
  return first && isIP(first) ? first : undefined;
}

/**
 * IP con la que se cuentan los límites de solicitudes.
 *
 * Si `CLIENT_IP_HEADER` está definida (por ejemplo `cf-connecting-ip`), se usa
 * esa cabecera. Solo debe configurarse cuando el proxy del proveedor la
 * reescribe siempre; de lo contrario un visitante podría inventar su IP.
 * Sin ella se usa `request.ip`, que respeta `TRUST_PROXY`.
 */
export function getClientIp(request: ClientIpRequest): string {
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
    chosen: getClientIp(request),
    headers,
  };
}
