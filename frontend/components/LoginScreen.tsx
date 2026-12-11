"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import type { SessionUser } from "@/lib/types";
import { BrandMark, LockIcon } from "./Icons";

export function LoginScreen({
  notice,
  onSignedIn,
}: {
  notice?: string;
  onSignedIn: (user: SessionUser) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { user } = await api.login(String(form.get("username") ?? ""), String(form.get("password") ?? ""));
      onSignedIn(user);
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo iniciar sesión."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-story" aria-label="Blancos y Confecciones">
        <BrandMark className="login-mark" />
        <p className="eyebrow login-eyebrow">Casa, descanso y detalle</p>
        <h1>Todo en orden.<br />Todo en su lugar.</h1>
        <p className="login-story-copy">Un espacio claro para cuidar cada pieza de tu inventario.</p>
        <div className="login-stitch" aria-hidden="true"><span /></div>
        <div className="login-story-footer">BLANCOS <span>·</span> CONFECCIONES <span>·</span> HOGAR</div>
        <div className="login-sun" aria-hidden="true" />
      </section>
      <section className="login-panel">
        <form onSubmit={signIn} className="login-card">
          <div className="login-mobile-brand"><BrandMark className="brand-mark-small" /><span>Blancos y Confecciones</span></div>
          <p className="eyebrow">Acceso seguro</p>
          <h2>Bienvenido de vuelta</h2>
          <p className="login-intro">Inicia sesión para administrar tu inventario.</p>
          {notice && !error && <p role="status" className="form-note">{notice}</p>}
          {error && <p role="alert" className="form-alert">{error}</p>}
          <label className="form-label" htmlFor="username">Usuario</label>
          <input className="field-input" id="username" name="username" autoComplete="username" required maxLength={80} placeholder="Tu usuario" autoFocus />
          <label className="form-label form-label-spaced" htmlFor="password">Contraseña</label>
          <input className="field-input" id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} placeholder="Tu contraseña" />
          <button className="button-primary login-submit" type="submit" disabled={busy}>
            {busy ? "Verificando acceso…" : "Entrar al inventario"}
            {!busy && <span aria-hidden="true">→</span>}
          </button>
          <p className="login-security"><LockIcon /> Por seguridad, la sesión se cierra tras 15 minutos con la página cerrada u oculta</p>
        </form>
      </section>
    </main>
  );
}
