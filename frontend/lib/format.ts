import type { AuditEntry, MovementType, StockStatus, UserRole } from "./types";

const currencyFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 2,
});
const numberFormatter = new Intl.NumberFormat("es-MX");
const dateTimeFormatter = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatCurrency = (value: number) => currencyFormatter.format(value);
export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatDateTime = (iso: string) => dateTimeFormatter.format(new Date(iso));

export function pieces(count: number): string {
  return `${formatNumber(count)} ${Math.abs(count) === 1 ? "pieza" : "piezas"}`;
}

export const STOCK_LABELS: Record<StockStatus, string> = {
  ok: "En existencia",
  low: "Reponer",
  out: "Agotado",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  employee: "Empleado",
};

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  entrada: "Entrada",
  venta: "Venta",
  ajuste: "Ajuste",
};

/** Texto que identifica una variante: "Matrimonial · Blanco". */
export function variantLabel(product: { size: string | null; color: string | null }): string {
  return [product.size, product.color].filter(Boolean).join(" · ");
}

/** Margen por pieza a partir del precio de venta y de costo. */
export function margin(price: number, costPrice: number | null): { amount: number; percent: number } | null {
  if (costPrice === null || !Number.isFinite(costPrice) || price <= 0) return null;
  const amount = price - costPrice;
  return { amount, percent: Math.round((amount / price) * 1000) / 10 };
}

function quoted(details: Record<string, unknown> | null, key: string): string {
  const value = details?.[key];
  return typeof value === "string" ? `“${value}”` : "";
}

const FIELD_LABELS: Record<string, string> = {
  name: "nombre",
  category: "categoría",
  price: "precio",
  costPrice: "costo",
  quantity: "existencias",
  minimumStock: "stock mínimo",
  description: "descripción",
  sku: "SKU",
  size: "medida",
  color: "color",
};

/** Describe en una frase una entrada de la bitácora. */
export function describeAudit(entry: AuditEntry): string {
  const details = entry.details;
  const product = quoted(details, "name") || "un producto";
  const user = quoted(details, "username") || "una cuenta";
  switch (entry.action) {
    case "product.create":
      return `Agregó ${product}`;
    case "product.update": {
      const changes = details?.changes;
      const fields =
        changes && typeof changes === "object"
          ? Object.keys(changes).map((field) => FIELD_LABELS[field] ?? field)
          : [];
      return fields.length > 0 ? `Editó ${product} (${fields.join(", ")})` : `Editó ${product}`;
    }
    case "product.delete":
      return `Envió ${product} a la papelera`;
    case "product.restore":
      return `Restauró ${product}`;
    case "stock.movement": {
      const type = details?.type as MovementType | undefined;
      const change = Number(details?.change ?? 0);
      const after = Number(details?.after ?? 0);
      const label = type ? MOVEMENT_LABELS[type] ?? "Movimiento" : "Movimiento";
      const sign = change > 0 ? "+" : "";
      const article = type === "ajuste" ? "un" : "una";
      return `Registró ${article} ${label.toLowerCase()} de ${product}: ${sign}${formatNumber(change)} (quedan ${formatNumber(after)})`;
    }
    case "user.create":
      return `Creó la cuenta ${user}`;
    case "user.update": {
      const parts: string[] = [];
      if (details?.active === false) parts.push("la desactivó");
      if (details?.active === true) parts.push("la activó");
      if (details?.role === "admin" || details?.role === "employee") {
        parts.push(`le asignó el rol ${ROLE_LABELS[details.role].toLowerCase()}`);
      }
      return `Actualizó la cuenta ${user}${parts.length ? `: ${parts.join(" y ")}` : ""}`;
    }
    case "user.password":
      return `Restableció la contraseña de ${user}`;
    case "auth.password":
      return "Cambió su contraseña";
    default:
      return entry.action;
  }
}
