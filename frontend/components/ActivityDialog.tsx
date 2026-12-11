"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import { describeAudit, formatDateTime } from "@/lib/format";
import type { AuditEntry } from "@/lib/types";
import { Dialog } from "./Dialog";

export function ActivityDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      eyebrow="BITÁCORA"
      title="Actividad reciente"
      size="large"
      description={<p>Quién agregó, editó, eliminó o movió productos, y los cambios de cuentas.</p>}
    >
      {open && <ActivityBody />}
    </Dialog>
  );
}

function ActivityBody() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPage = useCallback(async (next: number) => {
    setLoading(true);
    try {
      const result = await api.audit(next);
      setEntries((current) => (next === 1 ? result.items : [...current, ...result.items]));
      setPage(result.page);
      setTotalPages(result.totalPages);
      setError("");
    } catch (cause) {
      setError(friendlyError(cause, "No se pudo cargar la actividad."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadPage(1), 0);
    return () => window.clearTimeout(timer);
  }, [loadPage]);

  return (
    <div className="activity-panel">
      {error && <p role="alert" className="form-alert">{error}</p>}
      {!loading && entries.length === 0 && !error && <p className="muted-text">Todavía no hay actividad registrada.</p>}
      <ol className="activity-list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <span className="activity-text">
              <strong>{entry.username}</strong> {describeAudit(entry).replace(/^./, (c) => c.toLowerCase())}
            </span>
            <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time>
          </li>
        ))}
      </ol>
      {loading && <p className="muted-text">Cargando…</p>}
      {!loading && page < totalPages && (
        <div className="dialog-actions">
          <button type="button" className="button-secondary" onClick={() => void loadPage(page + 1)}>Ver más</button>
        </div>
      )}
    </div>
  );
}
