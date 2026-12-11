"use client";

import { useState } from "react";
import { friendlyError } from "@/lib/errors";
import type { Product } from "@/lib/types";
import { Dialog } from "./Dialog";

export function ConfirmDeleteDialog({
  product,
  onCancel,
  onConfirm,
}: {
  product: Product | null;
  onCancel: () => void;
  onConfirm: (product: Product) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    setError("");
    onCancel();
  }

  return (
    <Dialog
      open={product !== null}
      onClose={close}
      dismissible={!busy}
      eyebrow="CONFIRMAR ACCIÓN"
      title="¿Eliminar producto?"
      size="small"
      description={
        product && (
          <p>
            <strong>{product.name}</strong> se enviará a la papelera. Podrás restaurarlo desde el filtro
            «Papelera» o con el botón «Deshacer».
          </p>
        )
      }
    >
      {product && (
        <>
          {error && <p role="alert" className="form-alert">{error}</p>}
          <div className="dialog-actions">
            <button type="button" className="button-secondary" onClick={close} disabled={busy}>Cancelar</button>
            <button
              type="button"
              className="button-danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await onConfirm(product);
                } catch (cause) {
                  setError(friendlyError(cause, "No se pudo eliminar el producto."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Eliminando…" : "Sí, enviar a la papelera"}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
