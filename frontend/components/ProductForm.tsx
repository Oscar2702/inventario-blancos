"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import { formatCurrency, margin } from "@/lib/format";
import {
  COLOR_SUGGESTIONS,
  DEFAULT_CATEGORIES,
  EMPTY_PRODUCT_FORM,
  formFromProduct,
  LIMITS,
  productPayload,
  SIZE_SUGGESTIONS,
  validateProductForm,
  type ProductFormErrors,
  type ProductFormValues,
} from "@/lib/product-form";
import type { Product } from "@/lib/types";
import { EditIcon, PlusIcon } from "./Icons";

const CUSTOM_CATEGORY = "__new_category__";
/** El borrador de un producto nuevo sobrevive a recargas o a un cierre de sesión. */
const DRAFT_KEY = "inventario-product-draft";

function readDraft(): ProductFormValues | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY_PRODUCT_FORM, ...(JSON.parse(raw) as Partial<ProductFormValues>) } : null;
  } catch {
    return null;
  }
}

export function ProductForm({
  editing,
  categories,
  onCancel,
  onSaved,
}: {
  editing: Product | null;
  categories: string[];
  onCancel: () => void;
  onSaved: (product: Product, created: boolean) => Promise<void>;
}) {
  const isEditing = editing !== null;
  const [values, setValues] = useState<ProductFormValues>(
    () => (editing ? formFromProduct(editing) : readDraft() ?? EMPTY_PRODUCT_FORM),
  );
  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const categoryOptions = useMemo(
    () => [...new Set([...DEFAULT_CATEGORIES, ...categories])].sort((a, b) => a.localeCompare(b, "es-MX")),
    [categories],
  );
  const [customCategory, setCustomCategory] = useState(
    () => values.category !== "" && !categoryOptions.includes(values.category),
  );

  useEffect(() => {
    if (isEditing) return;
    const isEmpty = JSON.stringify(values) === JSON.stringify(EMPTY_PRODUCT_FORM);
    if (isEmpty) window.sessionStorage.removeItem(DRAFT_KEY);
    else window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(values));
  }, [values, isEditing]);

  function update(field: keyof ProductFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function reset() {
    setValues(EMPTY_PRODUCT_FORM);
    setErrors({});
    setServerError("");
    setCustomCategory(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError("");
    const found = validateProductForm(values, isEditing);
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(`product-${firstInvalid}`)?.focus();
      return;
    }

    setSaving(true);
    try {
      const payload = productPayload(values, isEditing);
      const product = isEditing
        ? await api.updateProduct(editing.id, payload)
        : await api.createProduct(payload);
      if (!isEditing) {
        window.sessionStorage.removeItem(DRAFT_KEY);
        reset();
      }
      await onSaved(product, !isEditing);
    } catch (error) {
      setServerError(friendlyError(error, "No se pudo guardar el producto."));
    } finally {
      setSaving(false);
    }
  }

  const priceNumber = Number(values.price);
  const costNumber = values.costPrice.trim() === "" ? null : Number(values.costPrice);
  const productMargin = Number.isFinite(priceNumber) ? margin(priceNumber, costNumber) : null;

  const field = (name: keyof ProductFormValues) => ({
    id: `product-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `product-${name}-error` : undefined,
    className: `field-input${errors[name] ? " field-invalid" : ""}`,
  });
  const fieldError = (name: keyof ProductFormValues) =>
    errors[name] ? <p className="field-error" id={`product-${name}-error`}>{errors[name]}</p> : null;

  return (
    <form id="product-form" className="product-form-card" onSubmit={submit} noValidate>
      <div className="form-card-heading">
        <div className="form-heading-mark">{isEditing ? <EditIcon /> : <PlusIcon />}</div>
        <div>
          <p className="eyebrow">{isEditing ? "EDITAR PRODUCTO" : "NUEVO PRODUCTO"}</p>
          <h2>{isEditing ? "Actualizar producto" : "Agregar al catálogo"}</h2>
        </div>
      </div>

      {serverError && <p role="alert" className="form-alert">{serverError}</p>}

      <div className="form-fields">
        <label className="form-label" htmlFor="product-name">Nombre del producto</label>
        <input {...field("name")} value={values.name} onChange={(e) => update("name", e.target.value)} placeholder="Ej. Juego de sábanas" maxLength={LIMITS.name} autoComplete="off" required />
        {fieldError("name")}

        <label className="form-label" htmlFor="product-category">Categoría</label>
        <select
          {...field("category")}
          value={customCategory ? CUSTOM_CATEGORY : values.category}
          onChange={(e) => {
            const isCustom = e.target.value === CUSTOM_CATEGORY;
            setCustomCategory(isCustom);
            update("category", isCustom ? "" : e.target.value);
          }}
        >
          <option value="" disabled>Elige una categoría</option>
          {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
          <option value={CUSTOM_CATEGORY}>＋ Crear otra categoría</option>
        </select>
        {customCategory && (
          <input
            className="field-input custom-category-input"
            value={values.category}
            onChange={(e) => update("category", e.target.value)}
            placeholder="Escribe la nueva categoría"
            maxLength={LIMITS.category}
            aria-label="Nombre de la nueva categoría"
            autoFocus
          />
        )}
        {fieldError("category")}

        <div className="field-pair">
          <div>
            <label className="form-label" htmlFor="product-size">Medida <span>(opcional)</span></label>
            <input {...field("size")} list="size-suggestions" value={values.size} onChange={(e) => update("size", e.target.value)} placeholder="Matrimonial" maxLength={LIMITS.size} autoComplete="off" />
            {fieldError("size")}
          </div>
          <div>
            <label className="form-label" htmlFor="product-color">Color <span>(opcional)</span></label>
            <input {...field("color")} list="color-suggestions" value={values.color} onChange={(e) => update("color", e.target.value)} placeholder="Blanco" maxLength={LIMITS.color} autoComplete="off" />
            {fieldError("color")}
          </div>
        </div>
        <datalist id="size-suggestions">{SIZE_SUGGESTIONS.map((size) => <option key={size} value={size} />)}</datalist>
        <datalist id="color-suggestions">{COLOR_SUGGESTIONS.map((color) => <option key={color} value={color} />)}</datalist>

        <label className="form-label" htmlFor="product-sku">SKU o código <span>(opcional)</span></label>
        <input {...field("sku")} value={values.sku} onChange={(e) => update("sku", e.target.value.toUpperCase())} placeholder="SAB-MAT-BCO" maxLength={LIMITS.sku} autoComplete="off" spellCheck={false} />
        {fieldError("sku")}

        <div className="field-pair">
          <div>
            <label className="form-label" htmlFor="product-price">Precio de venta</label>
            <div className="input-prefix-wrap"><span aria-hidden="true">$</span><input {...field("price")} className={`${field("price").className} with-prefix`} type="number" inputMode="decimal" min="0" max={LIMITS.maxPrice} step="0.01" value={values.price} onChange={(e) => update("price", e.target.value)} placeholder="0.00" required /></div>
            {fieldError("price")}
          </div>
          <div>
            <label className="form-label" htmlFor="product-costPrice">Costo <span>(opcional)</span></label>
            <div className="input-prefix-wrap"><span aria-hidden="true">$</span><input {...field("costPrice")} className={`${field("costPrice").className} with-prefix`} type="number" inputMode="decimal" min="0" max={LIMITS.maxPrice} step="0.01" value={values.costPrice} onChange={(e) => update("costPrice", e.target.value)} placeholder="0.00" /></div>
            {fieldError("costPrice")}
          </div>
        </div>
        {productMargin && (
          <p className={`field-hint ${productMargin.amount < 0 ? "field-hint-warning" : ""}`}>
            {productMargin.amount < 0 ? "Pérdida" : "Ganancia"} por pieza: {formatCurrency(productMargin.amount)} ({productMargin.percent}%)
          </p>
        )}

        <div className="field-pair">
          <div>
            <label className="form-label" htmlFor="product-quantity">{isEditing ? "Existencias" : "Existencias iniciales"}</label>
            {isEditing ? (
              <input className="field-input" id="product-quantity" value={values.quantity} readOnly aria-describedby="quantity-hint" />
            ) : (
              <input {...field("quantity")} type="number" inputMode="numeric" min="0" max={LIMITS.maxInteger} step="1" value={values.quantity} onChange={(e) => update("quantity", e.target.value)} placeholder="0" required />
            )}
            {fieldError("quantity")}
          </div>
          <div>
            <label className="form-label" htmlFor="product-minimumStock">Stock mínimo</label>
            <input {...field("minimumStock")} type="number" inputMode="numeric" min="0" max={LIMITS.maxInteger} step="1" value={values.minimumStock} onChange={(e) => update("minimumStock", e.target.value)} required />
            {fieldError("minimumStock")}
          </div>
        </div>
        <p className="field-hint" id="quantity-hint">
          {isEditing
            ? "Para cambiar las existencias registra una venta, entrada o ajuste con el botón de movimientos."
            : "Se marcará para reponer cuando las existencias lleguen al stock mínimo o menos."}
        </p>

        <label className="form-label" htmlFor="product-description">Descripción <span>(opcional)</span></label>
        <textarea {...field("description")} className={`${field("description").className} description-input`} value={values.description} onChange={(e) => update("description", e.target.value)} placeholder="Material, tejido, número de piezas…" maxLength={LIMITS.description} />
        <p className="description-counter" aria-live="polite">{values.description.length}/{LIMITS.description}</p>
        {fieldError("description")}
      </div>

      <div className="form-actions">
        {isEditing ? (
          <button type="button" onClick={onCancel} className="button-secondary" disabled={saving}>Cancelar</button>
        ) : (
          JSON.stringify(values) !== JSON.stringify(EMPTY_PRODUCT_FORM) && (
            <button type="button" onClick={reset} className="button-secondary" disabled={saving}>Limpiar</button>
          )
        )}
        <button className="button-primary submit-button" type="submit" disabled={saving}>
          {saving ? "Guardando…" : isEditing ? "Guardar cambios" : "Agregar producto"}
          {!saving && <span aria-hidden="true">→</span>}
        </button>
      </div>
    </form>
  );
}
