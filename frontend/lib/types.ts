export type UserRole = "admin" | "employee";
export type StockStatus = "ok" | "low" | "out";
export type MovementType = "entrada" | "venta" | "ajuste";
export type ProductStatusFilter = "all" | "low" | "out" | "deleted";
export type ProductSortField = "name" | "category" | "price" | "quantity" | "createdAt" | "updatedAt";
export type SortOrder = "asc" | "desc";

export interface SessionUser {
  id: number | null;
  username: string;
  role: UserRole;
}

export interface Product {
  id: number;
  name: string;
  category: string;
  sku: string | null;
  size: string | null;
  color: string | null;
  price: number;
  costPrice: number | null;
  quantity: number;
  minimumStock: number;
  description: string | null;
  stockStatus: StockStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface InventorySummary {
  productCount: number;
  unitCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  inventoryValue: number;
  costValue: number;
  productsWithCost: number;
  deletedCount: number;
  categories: string[];
}

export interface StockMovement {
  id: number;
  productId: number;
  username: string;
  type: MovementType;
  quantityChange: number;
  quantityAfter: number;
  note: string | null;
  createdAt: string;
}

export interface ManagedUser {
  id: number;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: number;
  username: string;
  action: string;
  entity: "product" | "user";
  entityId: number | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

export interface ProductQuery {
  search: string;
  category: string;
  status: ProductStatusFilter;
  sort: ProductSortField;
  order: SortOrder;
  page: number;
  pageSize: number;
}
