"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import { formatDateTime, formatNumber, MOVEMENT_LABELS, pieces, variantLabel } from "@/lib/format";
import type { MovementType, Product, StockMovement } from "@/lib/types";
import { Dialog } from "./Dialog";

const TYPE_HELP: Record<MovementType, { label: string; hint: string; min: number }> = {
  venta: { label: "Piezas vendidas", hint: "Se restan de las existencias.", min: 1 },
  entrada: { label: "Piezas que llegan", hint: "Se suman a las existencias (compras, devoluciones).", min: 1 },
  ajuste: { label: "Existencias contadas", hint: "Reemplaza las existencias por lo que contaste en tienda.", min: 0 },
};

export function MovementDialog({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: (product: Product, message: string) => Promise<void>;
}) {
  return (
    <Dialog
      open={product !== null}
      onClose={onClose}
      eyebrow="MOVIMIENTO DE INVENTARIO"
      title={product ? product.name : ""}
      description={product ? <MovementSubtitle product={product} /> : undefined}
      size="medium"
    >
      {product && <MovementBody key={product.id} product={product} onSaved={onSaved} />}
    </Dialog>
  );
}

function MovementSubtitle({ product }: { product: Product }) {
  const variant = variantLabel(product);
  return (
    <p>
      {variant && <>{variant} · </>}Existencias actuales: <strong>{pieces(product.quantity)}</strong> (mínimo {formatNumber(product.minimumStock)})
    </p>
  );
}

function MovementBody({
  product,
  onSaved,
}: {
  product: Product;
  onSaved: (product: Product, message: string) => Promise<void>;
}) {
  const [type, setType] = useState<MovementType>("venta");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<StockMovement[] | null>(null);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .movements(product.id)
      .then((items) => active && setHistory(items))
      .catch((cause) => active && setHistoryError(friendlyError(cause, "No se pudo cargar el historial.")));
    return () => {
      active = false;
    };
  }, [product.id, product.quantity]);

  const help = TYPE_HELP[type];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved("");
    const amount = Number(quantity);
    if (quantity.trim() === "" || !Number.isInteger(amount) || amount < help.min) {
      setError(help.min === 1 ? "Escribe una cantidad entera de 1 o más." : "Escribe una cantidad entera de 0 o más.");
      return;
    }
    if (type === "venta" && amount > product.quantity) {
      setError(`Solo hay ${pieces(product.quantity)} en existencia.`);
      return;
    }
    setSaving(true);
    try {
      const result = await api.addMovement(product.id, { type, quantity: amount, note: note.trim() });
      setQuantity("");
      setNote("");
      const message = `${MOVEMENT_LABELS[type]} registrad${type === "ajuste" ? "o" : "a"}: “${result.product.name}” ahora tiene ${pieces(result.product.quantity)}.`;
      setSaved(message);
      await onSaved(result.product, message);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo registrar el movimiento."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form className="movement-form" onSubmit={submit} noValidate>
        <fieldset className="segmented" disabled={saving}>
          <legend className="form-label">Tipo de movimiento</legend>
          {(Object.keys(TYPE_HELP) as MovementType[]).map((option) => (
            <label key={option} className={`segment ${type === option ? "segment-active" : ""}`}>
              <input type="radio" name="movement-type" value={option} checked={type === option} onChange={() => { setType(option); setError(""); }} />
              {MOVEMENT_LABELS[option]}
            </label>
          ))}
        </fieldset>

        <label className="form-label" htmlFor="movement-quantity">{help.label}</label>
        <input
          id="movement-quantity"
          className={`field-input${error ? " field-invalid" : ""}`}
          type="number"
          inputMode="numeric"
          min={help.min}
          step="1"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          aria-describedby="movement-hint"
          aria-invalid={error ? true : undefined}
          autoFocus
          required
        />
        <p className="field-hint" id="movement-hint">{help.hint}</p>

        <label className="form-label" htmlFor="movement-note">Nota <span>(opcional)</span></label>
        <input id="movement-note" className="field-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={150} placeholder="Ej. ticket 1043, proveedor, merma…" />

        {error && <p role="alert" className="form-alert">{error}</p>}
        {saved && !error && <p role="status" className="form-note">{saved}</p>}

        <div className="dialog-actions">
          <button type="submit" className="button-primary" disabled={saving}>
            {saving ? "Registrando…" : `Registrar ${MOVEMENT_LABELS[type].toLowerCase()}`}
          </button>
        </div>
      </form>

      <section className="history" aria-labelledby="history-title">
        <h3 id="history-title">Últimos movimientos</h3>
        {historyError ? (
          <p className="muted-text">{historyError}</p>
        ) : history === null ? (
          <p className="muted-text">Cargando historial…</p>
        ) : history.length === 0 ? (
          <p className="muted-text">Todavía no hay movimientos.</p>
        ) : (
          <ul className="history-list">
            {history.map((movement) => (
              <li key={movement.id}>
                <span className={`movement-change ${movement.quantityChange > 0 ? "movement-in" : "movement-out"}`}>
                  {movement.quantityChange > 0 ? "+" : ""}{formatNumber(movement.quantityChange)}
                </span>
                <span className="history-main">
                  <strong>{MOVEMENT_LABELS[movement.type]}</strong> · quedan {formatNumber(movement.quantityAfter)}
                  {movement.note && <span className="history-note">{movement.note}</span>}
                </span>
                <span className="history-meta">{movement.username}<br />{formatDateTime(movement.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
