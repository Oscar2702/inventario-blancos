/** Error de una llamada a la API, con el código HTTP (0 = sin conexión). */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Extrae el mensaje que manda NestJS (texto o lista de validaciones). */
export function messageFromPayload(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const message = (payload as { message?: unknown }).message;
  if (Array.isArray(message)) {
    return message.filter((item) => typeof item === "string").join(". ");
  }
  return typeof message === "string" ? message : "";
}

/**
 * Convierte cualquier error en un mensaje claro para la persona usuaria.
 * Los mensajes de validación del servidor se muestran tal cual; los errores
 * técnicos se reemplazan por una explicación y qué hacer.
 */
export function friendlyError(error: unknown, fallback = "No se pudo completar la acción."): string {
  if (!(error instanceof ApiError)) {
    return fallback;
  }
  switch (true) {
    case error.status === 0:
      return "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
    case error.status === 401:
      return error.message || "Tu sesión expiró. Vuelve a iniciar sesión.";
    case error.status === 403:
      return "Tu cuenta no tiene permiso para hacer esto.";
    case error.status === 429:
      return "Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.";
    case error.status >= 500:
      return "Ocurrió un problema en el servidor. Inténtalo de nuevo en unos minutos.";
    default:
      return error.message || fallback;
  }
}
