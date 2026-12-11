"use client";

import { useEffect, useState } from "react";
import { formatCurrency, formatDateTime, formatNumber, STOCK_LABELS, variantLabel } from "@/lib/format";
import type {
  InventorySummary,
  Page,
  Product,
  ProductQuery,
  ProductSortField,
  ProductStatusFilter,
} from "@/lib/types";
import { BoxIcon, EditIcon, MovementIcon, RestoreIcon, SearchIcon, SortIcon, TextileIcon, TrashIcon } from "./Icons";

type CatalogProps = {
  isAdmin: boolean;
  query: ProductQuery;
  page: Page<Product> | null;
  summary: InventorySummary | null;
  onQueryChange: (changes: Partial<ProductQuery>) => void;
  onPageChange: (page: number) => void;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onRestore: (product: Product) => void;
  onMovement: (product: Product) => void;
};

const SORT_OPTIONS: { value: `${ProductSortField}:${"asc" | "desc"}`; label: string }[] = [
  { value: "createdAt:desc", label: "Más recientes" },
  { value: "updatedAt:desc", label: "Modificados recientemente" },
  { value: "name:asc", label: "Nombre (A–Z)" },
  { value: "name:desc", label: "Nombre (Z–A)" },
  { value: "category:asc", label: "Categoría" },
  { value: "quantity:asc", label: "Menos existencias" },
  { value: "quantity:desc", label: "Más existencias" },
  { value: "price:asc", label: "Precio más bajo" },
  { value: "price:desc", label: "Precio más alto" },
];

export function Catalog({
  isAdmin,
  query,
  page,
  summary,
  onQueryChange,
  onPageChange,
  onEdit,
  onDelete,
  onRestore,
  onMovement,
}: CatalogProps) {
  // El texto se actualiza al instante; la búsqueda en el servidor espera 300 ms.
  const [searchText, setSearchText] = useState(query.search);
  useEffect(() => {
    if (searchText === query.search) return;
    const timer = window.setTimeout(() => onQueryChange({ search: searchText }), 300);
    return () => window.clearTimeout(timer);
  }, [searchText, query.search, onQueryChange]);

  const inTrash = query.status === "deleted";
  const loading = page === null;
  const items = page?.items ?? [];
  const filtersActive = Boolean(query.search || query.category || query.status !== "all");

  function sortBy(field: ProductSortField) {
    const order = query.sort === field && query.order === "asc" ? "desc" : "asc";
    onQueryChange({ sort: field, order });
  }
  const ariaSort = (field: ProductSortField) =>
    query.sort === field ? (query.order === "asc" ? "ascending" : "descending") : "none";
  const sortDirection = (field: ProductSortField) => (query.sort === field ? query.order : null);

  return (
    <section className="catalog-card" aria-labelledby="catalog-title">
      <div className="catalog-heading">
        <div>
          <p className="eyebrow">{inTrash ? "PAPELERA" : "TU CATÁLOGO"}</p>
          <h2 id="catalog-title">
            {inTrash ? "Productos eliminados" : "Productos"}
            <span className="catalog-count" aria-label={`${page?.total ?? 0} resultados`}>{formatNumber(page?.total ?? 0)}</span>
          </h2>
        </div>
        <div className="catalog-filters" role="search">
          <div className="search-wrap">
            <SearchIcon />
            <input
              className="field-input search-input"
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar nombre, SKU, color…"
              aria-label="Buscar por nombre, categoría, SKU, medida, color o descripción"
              maxLength={80}
            />
          </div>
          <select className="field-input filter-select" value={query.category} onChange={(e) => onQueryChange({ category: e.target.value })} aria-label="Filtrar por categoría">
            <option value="">Todas las categorías</option>
            {(summary?.categories ?? []).map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <select className="field-input filter-select" value={query.status} onChange={(e) => onQueryChange({ status: e.target.value as ProductStatusFilter })} aria-label="Filtrar por estado">
            <option value="all">Todos los estados</option>
            <option value="low">Por reabastecer</option>
            <option value="out">Agotados</option>
            {isAdmin && <option value="deleted">Papelera ({formatNumber(summary?.deletedCount ?? 0)})</option>}
          </select>
          <select
            className="field-input filter-select"
            value={`${query.sort}:${query.order}`}
            onChange={(e) => {
              const [sort, order] = e.target.value.split(":") as [ProductSortField, "asc" | "desc"];
              onQueryChange({ sort, order });
            }}
            aria-label="Ordenar productos"
          >
            {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      </div>

      <div className="catalog-content" aria-busy={loading}>
        {loading ? (
          <div className="catalog-empty"><span className="loading-ring" /><p>Cargando tu inventario…</p></div>
        ) : items.length === 0 ? (
          <div className="catalog-empty">
            <span className="empty-mark"><BoxIcon /></span>
            <h3>{inTrash ? "La papelera está vacía" : filtersActive ? "No encontramos resultados" : "Tu catálogo empieza aquí"}</h3>
            <p>
              {inTrash
                ? "Los productos que elimines aparecerán aquí y podrás restaurarlos."
                : filtersActive
                  ? "Prueba con otras palabras o quita los filtros."
                  : isAdmin
                    ? "Agrega tu primer producto con el formulario."
                    : "Todavía no hay productos registrados."}
            </p>
            {filtersActive && !inTrash && (
              <button type="button" className="button-secondary" onClick={() => { setSearchText(""); onQueryChange({ search: "", category: "", status: "all" }); }}>
                Quitar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="table-scroll">
            <table className="product-table">
              <caption className="sr-only">
                {inTrash ? "Productos en la papelera" : "Productos del inventario"}, página {page.page} de {page.totalPages}
              </caption>
              <thead>
                <tr>
                  <th scope="col" aria-sort={ariaSort("name")}>
                    <button type="button" className="sort-button" onClick={() => sortBy("name")}>Producto <SortIcon direction={sortDirection("name")} /></button>
                  </th>
                  <th scope="col" aria-sort={ariaSort("price")}>
                    <button type="button" className="sort-button" onClick={() => sortBy("price")}>Precio <SortIcon direction={sortDirection("price")} /></button>
                  </th>
                  <th scope="col" aria-sort={ariaSort("quantity")}>
                    <button type="button" className="sort-button" onClick={() => sortBy("quantity")}>Existencias <SortIcon direction={sortDirection("quantity")} /></button>
                  </th>
                  <th scope="col">{inTrash ? "Eliminado" : "Estado"}</th>
                  <th scope="col"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((product) => {
                  const variant = variantLabel(product);
                  return (
                    <tr key={product.id}>
                      <td data-label="Producto">
                        <div className="product-cell">
                          <span className="product-thumbnail"><TextileIcon /></span>
                          <span>
                            <strong>{product.name}</strong>
                            {variant && <span className="product-variant">{variant}</span>}
                            <small>{product.category}{product.sku ? ` · ${product.sku}` : ""}</small>
                          </span>
                        </div>
                      </td>
                      <td className="price-cell" data-label="Precio">
                        {formatCurrency(product.price)}
                        {product.costPrice !== null && <small className="minimum-caption">costo {formatCurrency(product.costPrice)}</small>}
                      </td>
                      <td data-label="Existencias">
                        <span className="quantity-value">{formatNumber(product.quantity)}</span>
                        <small className="minimum-caption">mín. {formatNumber(product.minimumStock)}</small>
                      </td>
                      <td data-label={inTrash ? "Eliminado" : "Estado"}>
                        {inTrash && product.deletedAt ? (
                          <span className="muted-text">{formatDateTime(product.deletedAt)}</span>
                        ) : (
                          <span className={`stock-badge stock-${product.stockStatus}`}><span />{STOCK_LABELS[product.stockStatus]}</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          {inTrash ? (
                            <button type="button" onClick={() => onRestore(product)} className="text-button" aria-label={`Restaurar ${product.name}`}>
                              <RestoreIcon /> Restaurar
                            </button>
                          ) : (
                            <>
                              <button type="button" onClick={() => onMovement(product)} className="icon-button" aria-label={`Registrar venta, entrada o ajuste de ${product.name}`} title="Venta, entrada o ajuste">
                                <MovementIcon />
                              </button>
                              {isAdmin && (
                                <>
                                  <button type="button" onClick={() => onEdit(product)} className="icon-button" aria-label={`Editar ${product.name}`} title="Editar">
                                    <EditIcon />
                                  </button>
                                  <button type="button" onClick={() => onDelete(product)} className="icon-button icon-button-delete" aria-label={`Eliminar ${product.name}`} title="Eliminar">
                                    <TrashIcon />
                                  </button>
                                </>
                              )}
                            </>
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
      </div>

      {page && page.totalPages > 1 && (
        <nav className="pagination" aria-label="Páginas del catálogo">
          <button type="button" className="button-secondary" onClick={() => onPageChange(page.page - 1)} disabled={page.page <= 1}>
            ← Anterior
          </button>
          <span>Página {page.page} de {page.totalPages}</span>
          <button type="button" className="button-secondary" onClick={() => onPageChange(page.page + 1)} disabled={page.page >= page.totalPages}>
            Siguiente →
          </button>
        </nav>
      )}
    </section>
  );
}
