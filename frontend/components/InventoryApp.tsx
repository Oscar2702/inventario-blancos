"use client";

import { useCallback, useEffect, useState } from "react";
import { api, onUnauthorized } from "@/lib/api";
import { ApiError, friendlyError } from "@/lib/errors";
import type { SessionUser } from "@/lib/types";
import { Dashboard } from "./Dashboard";
import { LoginScreen } from "./LoginScreen";

/** Renueva la sesión antes de que venza el token de 15 minutos. */
const REFRESH_EVERY_MS = 5 * 60_000;

type SessionState =
  | { status: "loading" }
  | { status: "offline"; message: string }
  | { status: "signed-out"; notice?: string }
  | { status: "signed-in"; user: SessionUser; authEnabled: boolean };

export default function InventoryApp() {
  const [session, setSession] = useState<SessionState>({ status: "loading" });

  const checkSession = useCallback(async () => {
    try {
      const { user, authEnabled } = await api.me();
      setSession({ status: "signed-in", user, authEnabled });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setSession({ status: "signed-out" });
      } else {
        setSession({ status: "offline", message: friendlyError(error) });
      }
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void checkSession(), 0);
    return () => window.clearTimeout(initial);
  }, [checkSession]);

  // Cualquier 401 de la API devuelve al login con un aviso.
  useEffect(() => {
    onUnauthorized(() =>
      setSession({ status: "signed-out", notice: "Tu sesión expiró. Vuelve a iniciar sesión para continuar." }),
    );
    return () => onUnauthorized(null);
  }, []);

  const signedInWithAuth = session.status === "signed-in" && session.authEnabled;
  useEffect(() => {
    if (!signedInWithAuth) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void api.refresh().catch(() => undefined);
    };
    const timer = window.setInterval(refreshIfVisible, REFRESH_EVERY_MS);
    // Al volver a la pestaña se renueva o, si ya venció, se vuelve al login.
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [signedInWithAuth]);

  async function signOut() {
    await api.logout().catch(() => undefined);
    setSession({ status: "signed-out", notice: "Cerraste sesión." });
  }

  switch (session.status) {
    case "loading":
      return (
        <main className="center-screen" aria-busy="true">
          <span className="loading-ring" />
          <p>Cargando…</p>
        </main>
      );
    case "offline":
      return (
        <main className="center-screen">
          <p role="alert">{session.message}</p>
          <button type="button" className="button-primary" onClick={() => { setSession({ status: "loading" }); void checkSession(); }}>
            Reintentar
          </button>
        </main>
      );
    case "signed-out":
      return (
        <LoginScreen
          notice={session.notice}
          onSignedIn={(user) => setSession({ status: "signed-in", user, authEnabled: true })}
        />
      );
    case "signed-in":
      return <Dashboard user={session.user} authEnabled={session.authEnabled} onSignOut={signOut} />;
  }
}
