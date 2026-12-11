"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  size?: "small" | "medium" | "large";
  /** Si es false, Esc y el botón de cerrar no cierran (p. ej. mientras guarda). */
  dismissible?: boolean;
  children?: ReactNode;
};

/**
 * Ventana modal basada en <dialog>: el navegador maneja el foco, la tecla Esc
 * y bloquea el resto de la página mientras está abierta.
 */
export function Dialog({
  open,
  onClose,
  eyebrow,
  title,
  description,
  size = "medium",
  dismissible = true,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`app-dialog app-dialog-${size}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
    >
      {open && (
        <>
          <div className="dialog-header">
            <div>
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              <h2 id={titleId}>{title}</h2>
            </div>
            <button type="button" className="dialog-close" onClick={onClose} disabled={!dismissible} aria-label="Cerrar">
              ×
            </button>
          </div>
          {description && <div id={descriptionId} className="dialog-description">{description}</div>}
          {children}
        </>
      )}
    </dialog>
  );
}
