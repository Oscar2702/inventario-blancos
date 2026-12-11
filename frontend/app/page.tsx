"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

type Product = {
  id: number;
  name: string;
  category: string;
  price: number;
  quantity: number;
  minimumStock: number;
  description?: string;
  createdAt: string;
};

type ProductForm = {
  name: string;
  category: string;
  price: string;
  quantity: string;
  minimumStock: string;
  description: string;
};

type UserRole = "admin" | "employee";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/$/, "");
// Activo por defecto; solo se desactiva en desarrollo con NEXT_PUBLIC_AUTH_ENABLED=false.
const AUTH_ENABLED = process.env.NEXT_PUBLIC_AUTH_ENABLED?.trim().toLowerCase() !== "false";
const ACCESS_TOKEN_KEY = "inventory-access-token";
const ACCESS_ROLE_KEY = "inventory-access-role";
const REFRESH_INTERVAL_MS = 3_000;
const CUSTOM_CATEGORY = "__new_category__";

const DEFAULT_CATEGORIES = [
  "Sábanas",
  "Cobertores y edredones",
  "Colchas y cubrecamas",
  "Cobijas y frazadas",
  "Almohadas y fundas",
  "Toallas y baño",
  "Cortinas",
  "Manteles y mantelería",
  "Protectores de colchón",
  "Telas y confección",
  "Accesorios para el hogar",
  "Otros",
];

function subscribeToAccessToken(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("inventory-auth-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("inventory-auth-change", callback);
  };
}

function readAccessToken() {
  return AUTH_ENABLED ? window.sessionStorage.getItem(ACCESS_TOKEN_KEY) : null;
}

function readAccessRole(): UserRole {
  if (!AUTH_ENABLED) return "admin";
  return window.sessionStorage.getItem(ACCESS_ROLE_KEY) === "admin" ? "admin" : "employee";
}

function storeAccessToken(token: string | null, role?: UserRole) {
  if (token) {
    window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
    window.sessionStorage.setItem(ACCESS_ROLE_KEY, role === "admin" ? "admin" : "employee");
  } else {
    window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    window.sessionStorage.removeItem(ACCESS_ROLE_KEY);
  }
  window.dispatchEvent(new Event("inventory-auth-change"));
}

const emptyForm: ProductForm = {
  name: "",
  category: "",
  price: "",
  quantity: "",
  minimumStock: "2",
  description: "",
};

async function request<T>(
  path: string,
  init?: RequestInit,
  token?: string | null,
): Promise<T> {
  if (!API_URL) {
    throw new Error("Falta configurar NEXT_PUBLIC_API_URL para conectar con la API.");
  }
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: "no-store",
    signal: init?.signal ?? AbortSignal.timeout(12_000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && path !== "/auth/login") {
      storeAccessToken(null);
    }
    const message = Array.isArray(payload?.message)
      ? payload.message.join(". ")
      : payload?.message;
    throw new Error(message || "No se pudo completar la solicitud.");
  }

  return payload as T;
}

const currency = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 2,
});

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const accessToken = useSyncExternalStore(
    subscribeToAccessToken,
    readAccessToken,
    () => null,
  );
  const userRole = useSyncExternalStore(
    subscribeToAccessToken,
    readAccessRole,
    () => "admin" as UserRole,
  );
  const isAdmin = userRole === "admin";
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [notice, setNotice] = useState("");
  const requestInFlight = useRef(false);
  const hasProducts = products.length > 0;

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (pendingDelete && dialog && !dialog.open) dialog.showModal();
    if (!pendingDelete && dialog?.open) dialog.close();
  }, [pendingDelete]);

  const loadProducts = useCallback(
    async (quiet = false) => {
      if (requestInFlight.current) return;
      requestInFlight.current = true;
      if (!quiet) setLoading(true);

      try {
        const data = await request<Product[]>("/products", undefined, accessToken);
        setProducts(data);
        setError("");
        setSyncError("");
      } catch (cause) {
        const message =
          cause instanceof Error
            ? `${cause.message} Comprueba la conexión con la API.`
            : "No se pudo conectar con la API.";
        if (quiet) {
          setSyncError(message);
          if (!hasProducts) setError(message);
        } else {
          setError(message);
        }
      } finally {
        requestInFlight.current = false;
        if (!quiet) setLoading(false);
      }
    },
    [accessToken, hasProducts],
  );

  useEffect(() => {
    if (AUTH_ENABLED && !accessToken) {
      return;
    }

    const initialLoad = window.setTimeout(() => void loadProducts(), 0);
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void loadProducts(true);
    };
    const timer = window.setInterval(refreshIfVisible, REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      window.clearInterval(timer);
      window.clearTimeout(initialLoad);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [accessToken, loadProducts]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await request<{ accessToken: string; user: { role: UserRole } }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          username: formData.get("username"),
          password: formData.get("password"),
        }),
      });
      storeAccessToken(response.accessToken, response.user.role);
      setLoading(true);
    } catch (cause) {
      setAuthError(cause instanceof Error ? cause.message : "No se pudo iniciar sesión.");
    } finally {
      setAuthBusy(false);
    }
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setIsCustomCategory(false);
  }

  function signOut() {
    storeAccessToken(null);
    setProducts([]);
    resetForm();
    setError("");
    setSyncError("");
    setNotice("");
  }

  const existingCategories = useMemo(
    () => [...new Set(products.map((product) => product.category))].sort((a, b) => a.localeCompare(b, "es-MX")),
    [products],
  );
  const categoryOptions = useMemo(
    () => [...new Set([...DEFAULT_CATEGORIES, ...existingCategories])],
    [existingCategories],
  );

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("es-MX");
    return products.filter((product) => {
      const matchesSearch = `${product.name} ${product.category}`
        .toLocaleLowerCase("es-MX")
        .includes(query);
      const matchesCategory =
        categoryFilter === "all" || product.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [products, search, categoryFilter]);

  const unitCount = products.reduce((total, product) => total + product.quantity, 0);
  const lowStockCount = products.filter(
    (product) => product.quantity <= product.minimumStock,
  ).length;
  const inventoryValue = products.reduce(
    (total, product) => total + product.price * product.quantity,
    0,
  );
  function updateField(field: keyof ProductForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function startEditing(product: Product) {
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category,
      price: String(product.price),
      quantity: String(product.quantity),
      minimumStock: String(product.minimumStock),
      description: product.description ?? "",
    });
    setIsCustomCategory(false);
    setNotice("");
    setError("");
    document.getElementById("product-form")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!form.name.trim()) {
      setError("Escribe el nombre del producto.");
      return;
    }
    if (!form.category.trim()) {
      setError("Selecciona o escribe una categoría para el producto.");
      return;
    }

    setSaving(true);
    const body = {
      name: form.name.trim(),
      category: form.category.trim(),
      price: Number(form.price),
      quantity: Number(form.quantity),
      minimumStock: Number(form.minimumStock),
      description: form.description.trim(),
    };

    try {
      if (editingId === null) {
        await request<Product>(
          "/products",
          { method: "POST", body: JSON.stringify(body) },
          accessToken,
        );
        setNotice("Producto agregado al inventario.");
      } else {
        await request<Product>(
          `/products/${editingId}`,
          { method: "PATCH", body: JSON.stringify(body) },
          accessToken,
        );
        setNotice("Cambios guardados correctamente.");
      }
      resetForm();
      await loadProducts(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el producto.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    setDeletingId(product.id);
    setError("");
    setNotice("");
    try {
      await request<{ message: string }>(
        `/products/${product.id}`,
        { method: "DELETE" },
        accessToken,
      );
      if (editingId === product.id) resetForm();
      setNotice("Producto eliminado del inventario.");
      await loadProducts(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo eliminar el producto.");
    } finally {
      setDeletingId(null);
    }
  }

  if (AUTH_ENABLED && !accessToken) {
    return (
      <main className="login-shell">
        <section className="login-story" aria-label="Blancos y Confecciones">
          <BrandMark className="login-mark" />
          <p className="eyebrow login-eyebrow">Casa, descanso y detalle</p>
          <h1>Todo en orden.<br />Todo en su lugar.</h1>
          <p className="login-story-copy">
            Un espacio claro para cuidar cada pieza de tu inventario.
          </p>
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
            {authError && <p role="alert" className="form-alert">{authError}</p>}
            <label className="form-label" htmlFor="username">Usuario</label>
            <input className="field-input" id="username" name="username" autoComplete="username" required maxLength={80} placeholder="Tu usuario" />
            <label className="form-label form-label-spaced" htmlFor="password">Contraseña</label>
            <input className="field-input" id="password" name="password" type="password" autoComplete="current-password" required maxLength={200} placeholder="Tu contraseña" />
            <button className="button-primary login-submit" type="submit" disabled={authBusy}>
              {authBusy ? "Verificando acceso…" : "Entrar al inventario"}
              {!authBusy && <span aria-hidden="true">→</span>}
            </button>
            <p className="login-security"><LockIcon /> Tus datos están protegidos</p>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#inicio" aria-label="Blancos y Confecciones, inicio">
            <BrandMark className="brand-mark" />
            <span className="brand-copy">
              <span className="brand-name">Blancos <i>&</i> Confecciones</span>
              <span className="brand-tagline">DESCANSO, TEXTURA Y HOGAR</span>
            </span>
          </a>
          <div className="topbar-actions">
            {AUTH_ENABLED && <button type="button" onClick={signOut} className="button-quiet">Cerrar sesión</button>}
          </div>
        </div>
      </header>

      <div className="dashboard" id="inicio">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">CONTROL DE EXISTENCIAS</p>
            <h1>Inventario <span>de la tienda</span></h1>
            <p className="welcome-copy">Una vista clara de tus productos y lo que necesita reabastecerse.</p>
          </div>
          <div className="welcome-note"><SparkleIcon /><span>Textiles para cama, baño y hogar</span></div>
        </section>

        {(error || notice || syncError) && (
          <div role={error || syncError ? "alert" : "status"} className={`feedback-banner ${error || syncError ? "feedback-error" : "feedback-success"}`}>
            <span className="feedback-symbol" aria-hidden="true">{error || syncError ? "!" : "✓"}</span>
            <span>{error || syncError || notice}</span>
            <button type="button" className="feedback-dismiss" onClick={() => { setError(""); setNotice(""); setSyncError(""); }} aria-label="Cerrar aviso">×</button>
          </div>
        )}

        <section className="metrics-grid" aria-label="Resumen del inventario">
          <Metric label="Productos" value={products.length.toLocaleString("es-MX")} note="referencias activas" tone="green" icon={<BoxIcon />} />
          <Metric label="Piezas en tienda" value={unitCount.toLocaleString("es-MX")} note="unidades disponibles" tone="blue" icon={<StackIcon />} />
          <Metric label="Por reabastecer" value={lowStockCount.toLocaleString("es-MX")} note="en o debajo del mínimo" tone="amber" icon={<AlertIcon />} />
          <Metric label="Valor estimado" value={currency.format(inventoryValue)} note="precio por existencia" tone="rose" icon={<CoinIcon />} />
        </section>

        <section className={`workspace-grid ${isAdmin ? "" : "workspace-viewer"}`} aria-label={isAdmin ? "Administración de productos" : "Inventario de solo lectura"}>
          {isAdmin && (
          <form id="product-form" className="product-form-card" onSubmit={submitProduct}>
            <div className="form-card-heading">
              <div className="form-heading-mark">{editingId === null ? <PlusIcon /> : <EditIcon />}</div>
              <div>
                <p className="eyebrow">{editingId === null ? "NUEVO PRODUCTO" : "EDITAR PRODUCTO"}</p>
                <h2>{editingId === null ? "Agregar al catálogo" : "Actualizar producto"}</h2>
              </div>
            </div>

            <div className="form-fields">
              <label className="form-label" htmlFor="product-name">Nombre del producto</label>
              <input
                className="field-input"
                id="product-name"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="Ej. Juego de sábanas matrimonial"
                maxLength={80}
                autoComplete="off"
                required
              />

              <label className="form-label" htmlFor="product-category">Categoría</label>
              <select
                className="field-input"
                id="product-category"
                value={isCustomCategory ? CUSTOM_CATEGORY : form.category}
                onChange={(event) => {
                  if (event.target.value === CUSTOM_CATEGORY) {
                    setIsCustomCategory(true);
                    updateField("category", "");
                  } else {
                    setIsCustomCategory(false);
                    updateField("category", event.target.value);
                  }
                }}
                required={!isCustomCategory}
              >
                <option value="" disabled>Elige una categoría</option>
                {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
                <option value={CUSTOM_CATEGORY}>＋ Crear otra categoría</option>
              </select>
              {isCustomCategory && (
                <input
                  className="field-input custom-category-input"
                  value={form.category}
                  onChange={(event) => updateField("category", event.target.value)}
                  placeholder="Escribe la nueva categoría"
                  maxLength={80}
                  aria-label="Nombre de la nueva categoría"
                  autoFocus
                  required
                />
              )}

              <div className="quantity-fields">
                <div>
                  <label className="form-label" htmlFor="product-price">Precio <span>(MXN)</span></label>
                  <div className="input-prefix-wrap"><span aria-hidden="true">$</span><input className="field-input with-prefix" id="product-price" type="number" min="0" max="9999999999.99" step="0.01" value={form.price} onChange={(event) => updateField("price", event.target.value)} placeholder="0.00" required /></div>
                </div>
                <div>
                  <label className="form-label" htmlFor="product-quantity">Existencias</label>
                  <input className="field-input" id="product-quantity" type="number" min="0" max="2147483647" step="1" value={form.quantity} onChange={(event) => updateField("quantity", event.target.value)} placeholder="0" required />
                </div>
              </div>

              <label className="form-label" htmlFor="product-minimum-stock">Stock mínimo</label>
              <input
                className="field-input"
                id="product-minimum-stock"
                type="number"
                min="0"
                max="2147483647"
                step="1"
                value={form.minimumStock}
                onChange={(event) => updateField("minimumStock", event.target.value)}
                aria-describedby="minimum-stock-hint"
                required
              />
              <p className="field-hint" id="minimum-stock-hint">Se marcará para reponer cuando las existencias lleguen a este número o menos.</p>

              <label className="form-label" htmlFor="product-description">Descripción <span>(opcional)</span></label>
              <textarea className="field-input description-input" id="product-description" value={form.description} onChange={(event) => updateField("description", event.target.value)} placeholder="Color, tamaño, material…" maxLength={150} />
            </div>

            <div className="form-actions">
              {editingId !== null && <button type="button" onClick={resetForm} className="button-secondary" disabled={saving}>Cancelar</button>}
              <button className="button-primary submit-button" type="submit" disabled={saving}>
                {saving ? "Guardando…" : editingId === null ? "Agregar producto" : "Guardar cambios"}
                {!saving && <span aria-hidden="true">→</span>}
              </button>
            </div>
          </form>
          )}

          <section className="catalog-card" aria-label="Catálogo de productos">
            <div className="catalog-heading">
              <div>
                <p className="eyebrow">TU CATÁLOGO</p>
                <h2>Productos <span className="catalog-count">{visibleProducts.length}</span></h2>
              </div>
              <div className="catalog-filters">
                <div className="search-wrap"><SearchIcon /><input className="field-input search-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" aria-label="Buscar producto o categoría" /></div>
                <select className="field-input category-filter" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filtrar por categoría">
                  <option value="all">Todas las categorías</option>
                  {existingCategories.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </div>
            </div>

            <div className="catalog-content" aria-busy={loading}>
              {loading && products.length === 0 ? (
                <div className="catalog-empty"><span className="loading-ring" /><p>Cargando tu inventario…</p></div>
              ) : visibleProducts.length === 0 ? (
                <div className="catalog-empty">
                  <span className="empty-mark"><BoxIcon /></span>
                  <h3>{products.length === 0 ? "Tu catálogo empieza aquí" : "No encontramos resultados"}</h3>
                  <p>{products.length === 0 ? "Agrega tu primer producto con el formulario." : "Prueba otro nombre o cambia la categoría."}</p>
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="product-table">
                    <thead><tr><th>Producto</th><th>Precio</th><th>Existencias</th><th>Estado</th>{isAdmin && <th><span className="sr-only">Acciones</span></th>}</tr></thead>
                    <tbody>
                      {visibleProducts.map((product) => {
                        const outOfStock = product.quantity === 0;
                        const lowStock = outOfStock || product.quantity <= product.minimumStock;
                        return (
                          <tr key={product.id}>
                            <td data-label="Producto"><div className="product-cell"><span className="product-thumbnail"><TextileIcon /></span><span><strong>{product.name}</strong><small>{product.category}</small></span></div></td>
                            <td className="price-cell" data-label="Precio">{currency.format(product.price)}</td>
                            <td data-label="Existencias"><span className="quantity-value">{product.quantity.toLocaleString("es-MX")}</span><small className="minimum-caption">mín. {product.minimumStock}</small></td>
                            <td data-label="Estado"><span className={`stock-badge ${lowStock ? "stock-low" : "stock-ok"}`}><span />{outOfStock ? "Agotado" : lowStock ? "Reponer" : "En existencia"}</span></td>
                            {isAdmin && <td><div className="row-actions"><button type="button" onClick={() => startEditing(product)} disabled={saving || deletingId !== null} className="icon-button" aria-label={`Editar ${product.name}`} title="Editar"><EditIcon /></button><button type="button" onClick={() => setPendingDelete(product)} disabled={saving || deletingId !== null} className="icon-button icon-button-delete" aria-label={`Eliminar ${product.name}`} title="Eliminar"><TrashIcon /></button></div></td>}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </section>

      </div>
      <dialog
        ref={deleteDialogRef}
        className="confirm-dialog"
        aria-labelledby="delete-dialog-title"
        aria-describedby="delete-dialog-description"
        onClose={() => { if (deletingId === null) setPendingDelete(null); }}
      >
        {pendingDelete && <>
          <p className="eyebrow">CONFIRMAR ACCIÓN</p>
          <h2 id="delete-dialog-title">¿Eliminar producto?</h2>
          <p id="delete-dialog-description">¿Seguro que quieres eliminar <strong>{pendingDelete.name}</strong> del inventario?</p>
          <div className="confirm-dialog-actions">
            <button type="button" className="button-secondary" onClick={() => setPendingDelete(null)} disabled={deletingId !== null}>Cancelar</button>
            <button type="button" className="button-danger" onClick={async () => { const product = pendingDelete; setPendingDelete(null); await deleteProduct(product); }} disabled={deletingId !== null}>
              {deletingId === pendingDelete.id ? "Eliminando…" : "Sí, eliminar"}
            </button>
          </div>
        </>}
      </dialog>
    </main>
  );
}

function Metric({
  label,
  value,
  note,
  tone,
  icon,
}: {
  label: string;
  value: string;
  note: string;
  tone: "green" | "blue" | "amber" | "rose";
  icon: React.ReactNode;
}) {
  return (
    <article className="metric-card">
      <div className={`metric-icon metric-${tone}`}>{icon}</div>
      <div className="metric-text"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
    </article>
  );
}

function BrandMark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" role="img" aria-label="Emblema de tela bordada">
      <rect x="1" y="1" width="62" height="62" rx="21" fill="#e7c89f" />
      <path d="M14 20.5 32 14l18 6.5v23L32 50l-18-6.5v-23Z" fill="#f9f3e8" stroke="#174b43" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="m14.5 21 17.5 7 17.5-7M32 28v21" fill="none" stroke="#a56845" strokeWidth="2" strokeLinecap="round" />
      <path d="M22 35c3-3 5-3 8 0s5 3 8 0 5-3 8 0M22 41c3-3 5-3 8 0s5 3 8 0 5-3 8 0" fill="none" stroke="#174b43" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="32" cy="22" r="2.6" fill="#b9754f" />
    </svg>
  );
}

function BoxIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m4 7 8-4 8 4v10l-8 4-8-4V7Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="m4.5 7.5 7.5 4 7.5-4M12 12v8.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>;
}

function StackIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /></svg>;
}

function AlertIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.5 21 20H3l9-16.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="M12 9v4.5m0 3.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}

function CoinIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" /><path d="M15.5 8.5c-.8-.8-1.8-1.2-3.2-1.2-1.7 0-2.8.8-2.8 2s1 1.8 2.8 2.2c1.8.4 2.8 1.1 2.8 2.3s-1.1 2.1-2.9 2.1c-1.4 0-2.6-.5-3.5-1.4M12 5.5v13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" /><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>;
}

function EditIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m14 5 5 5M4 20l4.4-.9L19 8.5a2.1 2.1 0 0 0-3-3L5.4 16.1 4 20Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function PlusIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

function TrashIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function TextileIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7.5 12 5l7 2.5v9L12 19l-7-2.5v-9Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="m5.5 8 6.5 2.5L18.5 8M12 10.5V19m-4.5-6.2c1.7-1.2 2.8 1.2 4.5 0s2.8 1.2 4.5 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function LockIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="4" y="8.5" width="12" height="8.5" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M6.5 8.5V6a3.5 3.5 0 1 1 7 0v2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><path d="M10 11.5v2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}

function SparkleIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m10 2 1.6 5.4L17 9l-5.4 1.6L10 16l-1.6-5.4L3 9l5.4-1.6L10 2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="m16 13 .8 2.2L19 16l-2.2.8L16 19l-.8-2.2L13 16l2.2-.8L16 13Z" fill="currentColor" /></svg>;
}
