"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import { Dialog } from "./Dialog";

export function PasswordDialog({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const current = String(form.get("current") ?? "");
    const next = String(form.get("next") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    setError("");
    if (next.length < 12) return setError("La contraseña nueva debe tener al menos 12 caracteres.");
    if (next !== confirm) return setError("Las contraseñas nuevas no coinciden.");
    if (next === current) return setError("La contraseña nueva debe ser distinta de la actual.");

    setBusy(true);
    try {
      await api.changePassword(current, next);
      onChanged();
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo cambiar la contraseña."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => { setError(""); onClose(); }}
      dismissible={!busy}
      eyebrow="TU CUENTA"
      title="Cambiar contraseña"
      size="small"
      description={<p>Al cambiarla se cierran tus sesiones en otros dispositivos.</p>}
    >
      <form className="stacked-form" onSubmit={submit} noValidate>
        <label className="form-label" htmlFor="password-current">Contraseña actual</label>
        <input className="field-input" id="password-current" name="current" type="password" autoComplete="current-password" required maxLength={200} autoFocus />
        <label className="form-label" htmlFor="password-next">Contraseña nueva</label>
        <input className="field-input" id="password-next" name="next" type="password" autoComplete="new-password" required minLength={12} maxLength={200} aria-describedby="password-rule" />
        <p className="field-hint" id="password-rule">Mínimo 12 caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.</p>
        <label className="form-label" htmlFor="password-confirm">Repite la contraseña nueva</label>
        <input className="field-input" id="password-confirm" name="confirm" type="password" autoComplete="new-password" required maxLength={200} />
        {error && <p role="alert" className="form-alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="button-primary" disabled={busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>
        </div>
      </form>
    </Dialog>
  );
}
