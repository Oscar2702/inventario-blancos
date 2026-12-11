import type { Product } from "./types";

export type ProductFormValues = {
  name: string;
  category: string;
  sku: string;
  size: string;
  color: string;
  price: string;
  costPrice: string;
  quantity: string;
  minimumStock: string;
  description: string;
};

export type ProductFormErrors = Partial<Record<keyof ProductFormValues, string>>;

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  name: "",
  category: "",
  sku: "",
  size: "",
  color: "",
  price: "",
  costPrice: "",
  quantity: "",
  minimumStock: "2",
  description: "",
};

export const LIMITS = {
  name: 80,
  category: 80,
  sku: 40,
  size: 40,
  color: 40,
  description: 150,
  maxPrice: 9_999_999_999.99,
  maxInteger: 2_147_483_647,
} as const;

export const DEFAULT_CATEGORIES = [
  "Sábanas",
  "Cobertores y edredones",
  "Colchas y cubrecamas",
  "Cobijas y frazadas",
  "Almohadas y fundas",
  "Toallas y baño",
  "Cortinas",
  "Manteles y mantelería",
  "Protectores de colchón",
  "Telas y confección",
  "Accesorios para el hogar",
  "Otros",
];

export const SIZE_SUGGESTIONS = ["Individual", "Matrimonial", "Queen", "King", "Cuna", "Estándar", "Chica", "Mediana", "Grande"];
export const COLOR_SUGGESTIONS = ["Blanco", "Crema", "Beige", "Gris", "Azul", "Rosa", "Verde", "Negro", "Estampado"];

export function formFromProduct(product: Product): ProductFormValues {
  return {
    name: product.name,
    category: product.category,
    sku: product.sku ?? "",
    size: product.size ?? "",
    color: product.color ?? "",
    price: String(product.price),
    costPrice: product.costPrice === null ? "" : String(product.costPrice),
    quantity: String(product.quantity),
    minimumStock: String(product.minimumStock),
    description: product.description ?? "",
  };
}

const MONEY = /^\d+(\.\d{1,2})?$/;
const INTEGER = /^\d+$/;
const SKU = /^[A-Za-z0-9._-]*$/;

/**
 * Valida el formulario con las mismas reglas que la API, para avisar antes de
 * enviar. `editing` omite las existencias, que se cambian con movimientos.
 */
export function validateProductForm(values: ProductFormValues, editing: boolean): ProductFormErrors {
  const errors: ProductFormErrors = {};
  const name = values.name.trim();
  const category = values.category.trim();

  if (!name) errors.name = "Escribe el nombre del producto.";
  else if (name.length > LIMITS.name) errors.name = `Máximo ${LIMITS.name} caracteres.`;

  if (!category) errors.category = "Elige o escribe una categoría.";
  else if (category.length > LIMITS.category) errors.category = `Máximo ${LIMITS.category} caracteres.`;

  const sku = values.sku.trim();
  if (sku.length > LIMITS.sku) errors.sku = `Máximo ${LIMITS.sku} caracteres.`;
  else if (!SKU.test(sku)) errors.sku = "Usa solo letras sin acento, números, punto o guiones.";

  if (values.size.trim().length > LIMITS.size) errors.size = `Máximo ${LIMITS.size} caracteres.`;
  if (values.color.trim().length > LIMITS.color) errors.color = `Máximo ${LIMITS.color} caracteres.`;

  const price = values.price.trim();
  if (!price) errors.price = "Escribe el precio de venta.";
  else if (!MONEY.test(price)) errors.price = "Usa un número positivo con hasta 2 decimales.";
  else if (Number(price) > LIMITS.maxPrice) errors.price = "El precio es demasiado alto.";

  const cost = values.costPrice.trim();
  if (cost && !MONEY.test(cost)) errors.costPrice = "Usa un número positivo con hasta 2 decimales.";
  else if (cost && Number(cost) > LIMITS.maxPrice) errors.costPrice = "El costo es demasiado alto.";

  if (!editing) {
    const quantity = values.quantity.trim();
    if (!quantity) errors.quantity = "Escribe cuántas piezas hay (puede ser 0).";
    else if (!INTEGER.test(quantity)) errors.quantity = "Usa un número entero de 0 o más.";
    else if (Number(quantity) > LIMITS.maxInteger) errors.quantity = "La cantidad es demasiado alta.";
  }

  const minimum = values.minimumStock.trim();
  if (!minimum) errors.minimumStock = "Escribe el stock mínimo (puede ser 0).";
  else if (!INTEGER.test(minimum)) errors.minimumStock = "Usa un número entero de 0 o más.";
  else if (Number(minimum) > LIMITS.maxInteger) errors.minimumStock = "La cantidad es demasiado alta.";

  if (values.description.trim().length > LIMITS.description) {
    errors.description = `Máximo ${LIMITS.description} caracteres.`;
  }
  return errors;
}

/** Datos listos para la API. Al editar no se envían las existencias. */
export function productPayload(values: ProductFormValues, editing: boolean) {
  const cost = values.costPrice.trim();
  return {
    name: values.name.trim(),
    category: values.category.trim(),
    sku: values.sku.trim(),
    size: values.size.trim(),
    color: values.color.trim(),
    price: Number(values.price),
    costPrice: cost ? Number(cost) : null,
    minimumStock: Number(values.minimumStock),
    description: values.description.trim(),
    ...(editing ? {} : { quantity: Number(values.quantity) }),
  };
}
