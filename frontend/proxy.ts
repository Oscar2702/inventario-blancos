import { NextResponse, type NextRequest } from "next/server";
import { isIP } from "node:net";

/** Cabeceras con las que la página le pasa a la API la IP real del visitante. */
const CLIENT_IP_HEADER = "x-inventario-client-ip";
const PROXY_SECRET_HEADER = "x-inventario-proxy-secret";

function firstIp(value: string | null): string | undefined {
  const first = value?.split(",")[0]?.trim();
  return first && isIP(first) ? first : undefined;
}

/**
 * Las solicitudes a /api pasan por aquí antes de reenviarse a la API.
 * En Vercel, `x-real-ip` la escribe la propia plataforma, así que no la puede
 * inventar el visitante. La API solo cree esa IP si también llega el secreto
 * compartido (PROXY_SHARED_SECRET), que nunca sale hacia el navegador.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // Nunca se reenvía lo que el visitante haya mandado con estos nombres.
  headers.delete(CLIENT_IP_HEADER);
  headers.delete(PROXY_SECRET_HEADER);

  const secret = process.env.PROXY_SHARED_SECRET;
  const clientIp = firstIp(request.headers.get("x-real-ip"));
  if (secret && clientIp) {
    headers.set(CLIENT_IP_HEADER, clientIp);
    headers.set(PROXY_SECRET_HEADER, secret);
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: "/api/:path*",
};
