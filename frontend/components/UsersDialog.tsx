"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import { formatDateTime, ROLE_LABELS } from "@/lib/format";
import type { ManagedUser, SessionUser, UserRole } from "@/lib/types";
import { Dialog } from "./Dialog";

export function UsersDialog({
  open,
  currentUser,
  onClose,
}: {
  open: boolean;
  currentUser: SessionUser;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow="ADMINISTRACIÓN"
      title="Usuarios"
      size="large"
      description={<p>Los empleados pueden consultar y registrar ventas, entradas y ajustes. Los administradores además editan productos y cuentas.</p>}
    >
      {open && <UsersBody currentUser={currentUser} />}
    </Dialog>
  );
}

function UsersBody({ currentUser }: { currentUser: SessionUser }) {
  const [users, setUsers] = useState<ManagedUser[] | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | "new" | null>(null);
  const [resetFor, setResetFor] = useState<ManagedUser | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await api.users());
    } catch (error) {
      setMessage({ kind: "error", text: friendlyError(error, "No se pudieron cargar los usuarios.") });
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function change(user: ManagedUser, body: { role?: UserRole; active?: boolean; password?: string }, success: string) {
    setBusyId(user.id);
    setMessage(null);
    try {
      await api.updateUser(user.id, body);
      setMessage({ kind: "success", text: success });
      setResetFor(null);
      await load();
    } catch (error) {
      setMessage({ kind: "error", text: friendlyError(error, "No se pudo actualizar la cuenta.") });
    } finally {
      setBusyId(null);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const username = String(form.get("username") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    const role = String(form.get("role") ?? "employee") as UserRole;
    setMessage(null);
    if (username.length < 3 || !/^[a-z0-9._-]+$/.test(username)) {
      return setMessage({ kind: "error", text: "El usuario debe tener 3 o más caracteres: letras sin acento, números, punto o guiones." });
    }
    if (password.length < 12) {
      return setMessage({ kind: "error", text: "La contraseña debe tener al menos 12 caracteres." });
    }
    setBusyId("new");
    try {
      await api.createUser({ username, password, role });
      formElement.reset();
      setMessage({ kind: "success", text: `Cuenta “${username}” creada. Comparte la contraseña en persona, no por chat.` });
      await load();
    } catch (error) {
      setMessage({ kind: "error", text: friendlyError(error, "No se pudo crear la cuenta.") });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="users-panel">
      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "form-alert" : "form-note"}>
          {message.text}
        </p>
      )}

      {users === null ? (
        <p className="muted-text">Cargando usuarios…</p>
      ) : (
        <div className="table-scroll">
          <table className="simple-table">
            <caption className="sr-only">Cuentas de usuario</caption>
            <thead>
              <tr><th scope="col">Usuario</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col"><span className="sr-only">Acciones</span></th></tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const isSelf = user.id === currentUser.id;
                const busy = busyId === user.id;
                return (
                  <tr key={user.id} className={user.active ? "" : "row-inactive"}>
                    <td>
                      <strong>{user.username}</strong>{isSelf && <span className="you-tag"> (tú)</span>}
                      <small className="minimum-caption">Desde {formatDateTime(user.createdAt)}</small>
                    </td>
                    <td>
                      <select
                        className="field-input compact-select"
                        value={user.role}
                        disabled={isSelf || busy}
                        aria-label={`Rol de ${user.username}`}
                        onChange={(e) => {
                          const role = e.target.value as UserRole;
                          void change(user, { role }, `${user.username} ahora es ${ROLE_LABELS[role].toLowerCase()}.`);
                        }}
                      >
                        <option value="employee">{ROLE_LABELS.employee}</option>
                        <option value="admin">{ROLE_LABELS.admin}</option>
                      </select>
                    </td>
                    <td>{user.active ? "Activa" : "Desactivada"}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="text-button" disabled={busy} onClick={() => setResetFor(user)}>
                          Nueva contraseña
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            className="text-button"
                            disabled={busy}
                            onClick={() =>
                              change(
                                user,
                                { active: !user.active },
                                user.active ? `${user.username} ya no puede iniciar sesión.` : `${user.username} puede volver a iniciar sesión.`,
                              )
                            }
                          >
                            {user.active ? "Desactivar" : "Activar"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {resetFor && (
        <form
          className="inline-panel"
          onSubmit={(event) => {
            event.preventDefault();
            const password = String(new FormData(event.currentTarget).get("password") ?? "");
            if (password.length < 12) {
              setMessage({ kind: "error", text: "La contraseña debe tener al menos 12 caracteres." });
              return;
            }
            void change(resetFor, { password }, `Contraseña de ${resetFor.username} actualizada; sus sesiones abiertas se cerraron.`);
          }}
        >
          <label className="form-label" htmlFor="reset-password">Nueva contraseña para {resetFor.username}</label>
          <div className="inline-row">
            <input id="reset-password" name="password" className="field-input" type="password" autoComplete="new-password" minLength={12} maxLength={200} required autoFocus />
            <button type="submit" className="button-primary" disabled={busyId === resetFor.id}>Guardar</button>
            <button type="button" className="button-secondary" onClick={() => setResetFor(null)}>Cancelar</button>
          </div>
        </form>
      )}

      <form className="inline-panel" onSubmit={create}>
        <h3>Crear cuenta</h3>
        <div className="create-user-grid">
          <div>
            <label className="form-label" htmlFor="new-username">Usuario</label>
            <input id="new-username" name="username" className="field-input" autoComplete="off" required minLength={3} maxLength={80} placeholder="cajera.ana" spellCheck={false} />
          </div>
          <div>
            <label className="form-label" htmlFor="new-password">Contraseña inicial</label>
            <input id="new-password" name="password" className="field-input" type="password" autoComplete="new-password" required minLength={12} maxLength={200} />
          </div>
          <div>
            <label className="form-label" htmlFor="new-role">Rol</label>
            <select id="new-role" name="role" className="field-input" defaultValue="employee">
              <option value="employee">{ROLE_LABELS.employee}</option>
              <option value="admin">{ROLE_LABELS.admin}</option>
            </select>
          </div>
        </div>
        <div className="dialog-actions">
          <button type="submit" className="button-primary" disabled={busyId === "new"}>
            {busyId === "new" ? "Creando…" : "Crear cuenta"}
          </button>
        </div>
      </form>
    </div>
  );
}
