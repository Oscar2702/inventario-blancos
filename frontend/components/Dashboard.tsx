"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/errors";
import { formatCurrency, formatNumber, ROLE_LABELS } from "@/lib/format";
import type { InventorySummary, Page, Product, ProductQuery, SessionUser } from "@/lib/types";
import { ActivityDialog } from "./ActivityDialog";
import { Catalog } from "./Catalog";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { FeedbackBanner, type Feedback } from "./FeedbackBanner";
import { AlertIcon, BoxIcon, BrandMark, ClockIcon, CoinIcon, KeyIcon, StackIcon, UsersIcon } from "./Icons";
import { MovementDialog } from "./MovementDialog";
import { PasswordDialog } from "./PasswordDialog";
import { ProductForm } from "./ProductForm";
import { UsersDialog } from "./UsersDialog";

/** Cada cuánto se actualiza el catálogo mientras la página está visible. */
const SYNC_EVERY_MS = 30_000;

const INITIAL_QUERY: ProductQuery = {
  search: "",
  category: "",
  status: "all",
  sort: "createdAt",
  order: "desc",
  page: 1,
  pageSize: 20,
};

type OpenDialog = "users" | "activity" | "password" | null;

export function Dashboard({
  user,
  authEnabled,
  onSignOut,
}: {
  user: SessionUser;
  authEnabled: boolean;
  onSignOut: () => void;
}) {
  const isAdmin = user.role === "admin";
  const [query, setQuery] = useState<ProductQuery>(INITIAL_QUERY);
  const [page, setPage] = useState<Page<Product> | null>(null);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [loadError, setLoadError] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [movementProduct, setMovementProduct] = useState<Product | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const latestRequest = useRef(0);
  const queryRef = useRef(query);

  const load = useCallback(async (nextQuery: ProductQuery) => {
    const requestId = ++latestRequest.current;
    try {
      const [products, totals] = await Promise.all([api.products(nextQuery), api.summary()]);
      // Ignora respuestas viejas si ya se pidió otra búsqueda.
      if (requestId !== latestRequest.current) return;
      setPage(products);
      setSummary(totals);
      setLoadError("");
    } catch (error) {
      if (requestId !== latestRequest.current) return;
      setLoadError(friendlyError(error, "No se pudo cargar el inventario."));
    }
  }, []);

  const reload = useCallback(() => load(queryRef.current), [load]);

  useEffect(() => {
    queryRef.current = query;
    const timer = window.setTimeout(() => void load(query), 0);
    return () => window.clearTimeout(timer);
  }, [query, load]);

  useEffect(() => {
    const syncIfVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    const timer = window.setInterval(syncIfVisible, SYNC_EVERY_MS);
    document.addEventListener("visibilitychange", syncIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", syncIfVisible);
    };
  }, [reload]);

  const updateQuery = useCallback((changes: Partial<ProductQuery>) => {
    setQuery((current) => ({ ...current, page: 1, ...changes }));
  }, []);

  async function restore(product: Product) {
    try {
      await api.restoreProduct(product.id);
      setFeedback({ kind: "success", text: `“${product.name}” volvió al inventario.` });
      await reload();
    } catch (error) {
      setFeedback({ kind: "error", text: friendlyError(error, "No se pudo restaurar el producto.") });
    }
  }

  async function confirmDelete(product: Product) {
    await api.deleteProduct(product.id);
    setPendingDelete(null);
    if (editing?.id === product.id) setEditing(null);
    setFeedback({
      kind: "success",
      text: `“${product.name}” se envió a la papelera.`,
      action: { label: "Deshacer", run: () => restore(product) },
    });
    await reload();
  }

  const lowStock = summary?.lowStockCount ?? 0;
  const outOfStock = summary?.outOfStockCount ?? 0;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#inicio" aria-label="Blancos y Confecciones, inicio">
            <BrandMark className="brand-mark" />
            <span className="brand-copy">
              <span className="brand-name">Blancos <i>&amp;</i> Confecciones</span>
              <span className="brand-tagline">DESCANSO, TEXTURA Y HOGAR</span>
            </span>
          </a>
          <nav className="topbar-actions" aria-label="Cuenta y administración">
            <span className="role-chip" title={`Sesión de ${user.username}`}>
              {user.username} · {ROLE_LABELS[user.role]}
            </span>
            {isAdmin && (
              <>
                <button type="button" className="button-quiet" onClick={() => setOpenDialog("activity")}>
                  <ClockIcon /> <span>Actividad</span>
                </button>
                {authEnabled && (
                  <button type="button" className="button-quiet" onClick={() => setOpenDialog("users")}>
                    <UsersIcon /> <span>Usuarios</span>
                  </button>
                )}
              </>
            )}
            {authEnabled && (
              <>
                <button type="button" className="button-quiet" onClick={() => setOpenDialog("password")}>
                  <KeyIcon /> <span>Contraseña</span>
                </button>
                <button type="button" className="button-quiet" onClick={onSignOut}>Cerrar sesión</button>
              </>
            )}
          </nav>
        </div>
      </header>

      <div className="dashboard" id="inicio">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">CONTROL DE EXISTENCIAS</p>
            <h1>Inventario <span>de la tienda</span></h1>
            <p className="welcome-copy">
              {isAdmin
                ? "Agrega productos, registra ventas y entradas, y revisa qué necesita reabastecerse."
                : "Consulta existencias y registra ventas, entradas o conteos."}
            </p>
          </div>
          {!authEnabled && (
            <p className="dev-note" role="note">Modo desarrollo: el inicio de sesión está desactivado.</p>
          )}
        </section>

        <div aria-live="polite">
          {feedback && <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />}
          {loadError && !feedback && (
            <FeedbackBanner
              feedback={{ kind: "error", text: loadError, action: { label: "Reintentar", run: reload } }}
              onDismiss={() => setLoadError("")}
            />
          )}
        </div>

        <section className="metrics-grid" aria-label="Resumen del inventario">
          <Metric label="Productos" value={summary ? formatNumber(summary.productCount) : "—"} note="en el catálogo" tone="green" icon={<BoxIcon />} />
          <Metric label="Piezas en tienda" value={summary ? formatNumber(summary.unitCount) : "—"} note="unidades disponibles" tone="blue" icon={<StackIcon />} />
          <Metric
            label="Por reabastecer"
            value={summary ? formatNumber(lowStock) : "—"}
            note={outOfStock > 0 ? `${formatNumber(outOfStock)} agotado${outOfStock === 1 ? "" : "s"}` : "en o debajo del mínimo"}
            tone="amber"
            icon={<AlertIcon />}
            onClick={lowStock > 0 ? () => updateQuery({ status: "low" }) : undefined}
            actionLabel="Ver productos por reabastecer"
          />
          <Metric
            label="Valor de venta"
            value={summary ? formatCurrency(summary.inventoryValue) : "—"}
            note={summary && summary.productsWithCost > 0 ? `costo: ${formatCurrency(summary.costValue)}` : "precio × existencias"}
            tone="rose"
            icon={<CoinIcon />}
          />
        </section>

        <section className={`workspace-grid ${isAdmin ? "" : "workspace-viewer"}`}>
          {isAdmin && (
            <ProductForm
              key={editing?.id ?? "new"}
              editing={editing}
              categories={summary?.categories ?? []}
              onCancel={() => setEditing(null)}
              onSaved={async (product, created) => {
                setEditing(null);
                setFeedback({
                  kind: "success",
                  text: created ? `“${product.name}” se agregó al inventario.` : "Cambios guardados.",
                });
                await reload();
              }}
            />
          )}

          <Catalog
            isAdmin={isAdmin}
            query={query}
            page={page}
            summary={summary}
            onQueryChange={updateQuery}
            onPageChange={(nextPage) => setQuery((current) => ({ ...current, page: nextPage }))}
            onEdit={(product) => {
              setEditing(product);
              setFeedback(null);
              document.getElementById("product-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            onDelete={setPendingDelete}
            onRestore={restore}
            onMovement={setMovementProduct}
          />
        </section>
      </div>

      <MovementDialog
        product={movementProduct}
        onClose={() => setMovementProduct(null)}
        onSaved={async (product, message) => {
          setFeedback({ kind: "success", text: message });
          setMovementProduct(product);
          await reload();
        }}
      />
      <ConfirmDeleteDialog product={pendingDelete} onCancel={() => setPendingDelete(null)} onConfirm={confirmDelete} />
      {isAdmin && <ActivityDialog open={openDialog === "activity"} onClose={() => setOpenDialog(null)} />}
      {isAdmin && authEnabled && (
        <UsersDialog open={openDialog === "users"} currentUser={user} onClose={() => setOpenDialog(null)} />
      )}
      {authEnabled && (
        <PasswordDialog
          open={openDialog === "password"}
          onClose={() => setOpenDialog(null)}
          onChanged={() => {
            setOpenDialog(null);
            setFeedback({ kind: "success", text: "Contraseña actualizada. Se cerraron tus otras sesiones." });
          }}
        />
      )}
    </main>
  );
}

function Metric({
  label,
  value,
  note,
  tone,
  icon,
  onClick,
  actionLabel,
}: {
  label: string;
  value: string;
  note: string;
  tone: "green" | "blue" | "amber" | "rose";
  icon: React.ReactNode;
  onClick?: () => void;
  actionLabel?: string;
}) {
  const content = (
    <>
      <div className={`metric-icon metric-${tone}`}>{icon}</div>
      <div className="metric-text"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="metric-card metric-card-button" onClick={onClick} aria-label={`${label}: ${value}. ${actionLabel}`}>
        {content}
      </button>
    );
  }
  return <article className="metric-card">{content}</article>;
}
