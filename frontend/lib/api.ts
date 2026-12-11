import { ApiError, messageFromPayload } from "./errors";
import type {
  AuditEntry,
  InventorySummary,
  ManagedUser,
  MovementType,
  Page,
  Product,
  ProductQuery,
  SessionUser,
  StockMovement,
  UserRole,
} from "./types";

/**
 * La API se usa siempre por el mismo dominio (/api); Next.js la reenvía al
 * backend. Así la cookie de sesión es del mismo sitio y puede ser HttpOnly.
 */
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/$/, "");
const TIMEOUT_MS = 12_000;

let unauthorizedHandler: (() => void) | null = null;

/** Se llama cuando el servidor responde 401 fuera del login. */
export function onUnauthorized(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        // El backend exige esta cabecera en cambios hechos con la cookie.
        "X-Requested-With": "inventario",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "");
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && path !== "/auth/login" && path !== "/auth/me") {
      unauthorizedHandler?.();
    }
    throw new ApiError(response.status, messageFromPayload(payload));
  }
  return payload as T;
}

function toQueryString(query: ProductQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    order: query.order,
    status: query.status,
  });
  if (query.search.trim()) params.set("search", query.search.trim());
  if (query.category) params.set("category", query.category);
  return params.toString();
}

export type ProductPayload = {
  name: string;
  category: string;
  price: number;
  costPrice: number | null;
  quantity?: number;
  minimumStock: number;
  description: string;
  sku: string;
  size: string;
  color: string;
};

export const api = {
  me: () => request<{ user: SessionUser; authEnabled: boolean }>("/auth/me"),
  login: (username: string, password: string) =>
    request<{ user: SessionUser; expiresIn: number }>("/auth/login", {
      method: "POST",
      body: { username, password },
    }),
  refresh: () => request<{ user: SessionUser; expiresIn: number }>("/auth/refresh", { method: "POST" }),
  logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ message: string }>("/auth/password", {
      method: "POST",
      body: { currentPassword, newPassword },
    }),

  products: (query: ProductQuery) => request<Page<Product>>(`/products?${toQueryString(query)}`),
  summary: () => request<InventorySummary>("/products/summary"),
  createProduct: (body: ProductPayload) => request<Product>("/products", { method: "POST", body }),
  updateProduct: (id: number, body: ProductPayload) =>
    request<Product>(`/products/${id}`, { method: "PATCH", body }),
  deleteProduct: (id: number) => request<{ message: string }>(`/products/${id}`, { method: "DELETE" }),
  restoreProduct: (id: number) => request<Product>(`/products/${id}/restore`, { method: "POST" }),
  movements: (id: number) => request<StockMovement[]>(`/products/${id}/movements`),
  addMovement: (id: number, body: { type: MovementType; quantity: number; note: string }) =>
    request<{ product: Product; movement: StockMovement }>(`/products/${id}/movements`, {
      method: "POST",
      body,
    }),

  users: () => request<ManagedUser[]>("/users"),
  createUser: (body: { username: string; password: string; role: UserRole }) =>
    request<ManagedUser>("/users", { method: "POST", body }),
  updateUser: (id: number, body: { role?: UserRole; active?: boolean; password?: string }) =>
    request<ManagedUser>(`/users/${id}`, { method: "PATCH", body }),

  audit: (page: number) => request<Page<AuditEntry>>(`/audit?page=${page}&pageSize=20`),
};
