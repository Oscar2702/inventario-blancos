import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth/auth-user';
import {
  DatabaseService,
  isUniqueViolation,
  type Queryable,
} from '../database/database.service';
import type { CreateMovementDto, MovementType } from './dto/create-movement.dto';
import { MAX_INTEGER, type CreateProductDto } from './dto/create-product.dto';
import type { ListProductsDto, ProductSortField } from './dto/list-products.dto';
import type { UpdateProductDto } from './dto/update-product.dto';

export type StockStatus = 'ok' | 'low' | 'out';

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

export interface ProductPage {
  items: Product[];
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

const productColumns = `
  id, name, category, sku, size, color, price,
  cost_price AS "costPrice",
  quantity,
  minimum_stock AS "minimumStock",
  description,
  created_at AS "createdAt",
  updated_at AS "updatedAt",
  deleted_at AS "deletedAt"
`;

const movementColumns = `
  id, product_id AS "productId", username, type,
  quantity_change AS "quantityChange",
  quantity_after AS "quantityAfter",
  note, created_at AS "createdAt"
`;

const sortColumns: Record<ProductSortField, string> = {
  name: 'lower(name)',
  category: 'lower(category)',
  price: 'price',
  quantity: 'quantity',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
};

/** Campos que se pueden editar y su columna en la base. */
const editableColumns = {
  name: 'name',
  category: 'category',
  price: 'price',
  quantity: 'quantity',
  minimumStock: 'minimum_stock',
  description: 'description',
  sku: 'sku',
  size: 'size',
  color: 'color',
  costPrice: 'cost_price',
} as const;
type EditableField = keyof typeof editableColumns;
const optionalTextFields = new Set<EditableField>(['description', 'sku', 'size', 'color']);

@Injectable()
export class ProductsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async findAll(query: ListProductsDto): Promise<ProductPage> {
    const values: unknown[] = [];
    const where: string[] = [
      query.status === 'deleted' ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL',
    ];

    if (query.search) {
      values.push(`%${escapeLike(query.search)}%`);
      const p = `$${values.length}`;
      where.push(
        `(name ILIKE ${p} ESCAPE '\\' OR category ILIKE ${p} ESCAPE '\\'
          OR description ILIKE ${p} ESCAPE '\\' OR sku ILIKE ${p} ESCAPE '\\'
          OR size ILIKE ${p} ESCAPE '\\' OR color ILIKE ${p} ESCAPE '\\')`,
      );
    }
    if (query.category) {
      values.push(query.category);
      where.push(`category = $${values.length}`);
    }
    if (query.status === 'low') where.push('quantity <= minimum_stock');
    if (query.status === 'out') where.push('quantity = 0');

    const whereSql = where.join(' AND ');
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    const orderSql = `${sortColumns[query.sort]} ${direction}, id ${direction}`;

    const countResult = await this.database.query<{ total: string | number }>(
      `SELECT count(*) AS total FROM products WHERE ${whereSql}`,
      values,
    );
    const total = Number(countResult.rows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const page = Math.min(query.page, totalPages);

    const itemsResult = await this.database.query<ProductRow>(
      `SELECT ${productColumns} FROM products
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, query.pageSize, (page - 1) * query.pageSize],
    );

    return {
      items: itemsResult.rows.map(toProduct),
      total,
      page,
      pageSize: query.pageSize,
      totalPages,
    };
  }

  async summary(): Promise<InventorySummary> {
    const [totals, categories] = await Promise.all([
      this.database.query<Record<string, string | number | null>>(
        `SELECT
           count(*) FILTER (WHERE deleted_at IS NULL) AS "productCount",
           coalesce(sum(quantity) FILTER (WHERE deleted_at IS NULL), 0) AS "unitCount",
           count(*) FILTER (WHERE deleted_at IS NULL AND quantity <= minimum_stock) AS "lowStockCount",
           count(*) FILTER (WHERE deleted_at IS NULL AND quantity = 0) AS "outOfStockCount",
           coalesce(sum(price * quantity) FILTER (WHERE deleted_at IS NULL), 0) AS "inventoryValue",
           coalesce(sum(cost_price * quantity) FILTER (WHERE deleted_at IS NULL), 0) AS "costValue",
           count(*) FILTER (WHERE deleted_at IS NULL AND cost_price IS NOT NULL) AS "productsWithCost",
           count(*) FILTER (WHERE deleted_at IS NOT NULL) AS "deletedCount"
         FROM products`,
      ),
      this.database.query<{ category: string }>(
        `SELECT DISTINCT category FROM products
         WHERE deleted_at IS NULL ORDER BY category`,
      ),
    ]);
    const row = totals.rows[0] ?? {};
    const number = (key: string) => Number(row[key] ?? 0);
    return {
      productCount: number('productCount'),
      unitCount: number('unitCount'),
      lowStockCount: number('lowStockCount'),
      outOfStockCount: number('outOfStockCount'),
      inventoryValue: number('inventoryValue'),
      costValue: number('costValue'),
      productsWithCost: number('productsWithCost'),
      deletedCount: number('deletedCount'),
      categories: categories.rows
        .map((category) => category.category)
        .sort((a, b) => a.localeCompare(b, 'es-MX')),
    };
  }

  async findOne(id: number): Promise<Product> {
    const result = await this.database.query<ProductRow>(
      `SELECT ${productColumns} FROM products WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    const row = result.rows[0];
    if (!row) throw notFound(id);
    return toProduct(row);
  }

  async create(actor: AuthUser, dto: CreateProductDto): Promise<Product> {
    const fields = {
      name: dto.name,
      category: dto.category,
      sku: emptyToNull(dto.sku),
      size: emptyToNull(dto.size),
      color: emptyToNull(dto.color),
      description: emptyToNull(dto.description),
      costPrice: dto.costPrice ?? null,
    };

    return this.withConflictMessages(() =>
      this.database.transaction(async (tx) => {
        await this.assertUnique(tx, fields);
        const result = await tx.query<ProductRow>(
          `INSERT INTO products
             (name, category, sku, size, color, price, cost_price, quantity, minimum_stock, description)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING ${productColumns}`,
          [
            fields.name,
            fields.category,
            fields.sku,
            fields.size,
            fields.color,
            dto.price,
            fields.costPrice,
            dto.quantity,
            dto.minimumStock,
            fields.description,
          ],
        );
        const product = toProduct(result.rows[0]);

        if (product.quantity > 0) {
          await this.insertMovement(tx, actor, product.id, 'entrada', product.quantity, product.quantity, 'Inventario inicial');
        }
        await this.audit.record(
          actor,
          'product.create',
          'product',
          product.id,
          { name: product.name, quantity: product.quantity },
          tx,
        );
        return product;
      }),
    );
  }

  async update(actor: AuthUser, id: number, dto: UpdateProductDto): Promise<Product> {
    const fields = (Object.keys(editableColumns) as EditableField[]).filter(
      (field) => dto[field] !== undefined,
    );
    if (fields.length === 0) {
      throw new BadRequestException('Envía al menos un campo para actualizar');
    }

    return this.withConflictMessages(() =>
      this.database.transaction(async (tx) => {
        const currentResult = await tx.query<ProductRow>(
          `SELECT ${productColumns} FROM products
           WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
          [id],
        );
        const currentRow = currentResult.rows[0];
        if (!currentRow) throw notFound(id);
        const current = toProduct(currentRow);

        const next: Record<EditableField, unknown> = { ...current };
        for (const field of fields) {
          const value = dto[field];
          next[field] = optionalTextFields.has(field) ? emptyToNull(value as string | null) : value;
        }

        // Solo se revisan duplicados si cambia lo que identifica al producto;
        // así se pueden editar registros antiguos que ya estaban repetidos.
        const identityChanged = (['name', 'size', 'color', 'sku'] as const).some(
          (field) =>
            String(next[field] ?? '').toLowerCase() !== String(current[field] ?? '').toLowerCase(),
        );
        if (identityChanged) {
          await this.assertUnique(
            tx,
            {
              name: next.name as string,
              size: next.size as string | null,
              color: next.color as string | null,
              sku: next.sku as string | null,
            },
            id,
          );
        }

        const values: unknown[] = [];
        const assignments: string[] = [];
        const changes: Record<string, { from: unknown; to: unknown }> = {};
        for (const field of fields) {
          if (next[field] === current[field]) continue;
          values.push(next[field]);
          assignments.push(`${editableColumns[field]} = $${values.length}`);
          changes[field] = { from: current[field], to: next[field] };
        }
        if (assignments.length === 0) return current;

        values.push(id);
        const result = await tx.query<ProductRow>(
          `UPDATE products SET ${assignments.join(', ')}, updated_at = NOW()
           WHERE id = $${values.length}
           RETURNING ${productColumns}`,
          values,
        );
        const product = toProduct(result.rows[0]);

        if (changes.quantity) {
          await this.insertMovement(
            tx,
            actor,
            id,
            'ajuste',
            product.quantity - current.quantity,
            product.quantity,
            'Ajuste al editar el producto',
          );
        }
        await this.audit.record(actor, 'product.update', 'product', id, { name: product.name, changes }, tx);
        return product;
      }),
    );
  }

  async remove(actor: AuthUser, id: number): Promise<{ message: string }> {
    await this.database.transaction(async (tx) => {
      const result = await tx.query<{ name: string }>(
        `UPDATE products SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING name`,
        [id],
      );
      if (!result.rows[0]) throw notFound(id);
      await this.audit.record(actor, 'product.delete', 'product', id, { name: result.rows[0].name }, tx);
    });
    return { message: 'Producto enviado a la papelera' };
  }

  async restore(actor: AuthUser, id: number): Promise<Product> {
    return this.withConflictMessages(() =>
      this.database.transaction(async (tx) => {
        const currentResult = await tx.query<ProductRow>(
          `SELECT ${productColumns} FROM products
           WHERE id = $1 AND deleted_at IS NOT NULL FOR UPDATE`,
          [id],
        );
        const currentRow = currentResult.rows[0];
        if (!currentRow) throw new NotFoundException(`El producto ${id} no está en la papelera`);
        const current = toProduct(currentRow);
        await this.assertUnique(tx, current, id);

        const result = await tx.query<ProductRow>(
          `UPDATE products SET deleted_at = NULL, updated_at = NOW()
           WHERE id = $1 RETURNING ${productColumns}`,
          [id],
        );
        await this.audit.record(actor, 'product.restore', 'product', id, { name: current.name }, tx);
        return toProduct(result.rows[0]);
      }),
    );
  }

  async addMovement(
    actor: AuthUser,
    id: number,
    dto: CreateMovementDto,
  ): Promise<{ product: Product; movement: StockMovement }> {
    if (dto.type !== 'ajuste' && dto.quantity < 1) {
      throw new BadRequestException('La cantidad debe ser de al menos 1 pieza');
    }

    return this.database.transaction(async (tx) => {
      const currentResult = await tx.query<{ quantity: number }>(
        `SELECT quantity FROM products
         WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [id],
      );
      const current = currentResult.rows[0];
      if (!current) throw notFound(id);

      let quantityAfter: number;
      if (dto.type === 'entrada') {
        quantityAfter = current.quantity + dto.quantity;
        if (quantityAfter > MAX_INTEGER) {
          throw new BadRequestException('La cantidad supera el máximo permitido');
        }
      } else if (dto.type === 'venta') {
        if (dto.quantity > current.quantity) {
          throw new ConflictException(
            `Solo hay ${current.quantity} ${current.quantity === 1 ? 'pieza' : 'piezas'} en existencia`,
          );
        }
        quantityAfter = current.quantity - dto.quantity;
      } else {
        quantityAfter = dto.quantity;
        if (quantityAfter === current.quantity) {
          throw new BadRequestException(`Las existencias ya son ${current.quantity}`);
        }
      }

      const result = await tx.query<ProductRow>(
        `UPDATE products SET quantity = $1, updated_at = NOW()
         WHERE id = $2 RETURNING ${productColumns}`,
        [quantityAfter, id],
      );
      const product = toProduct(result.rows[0]);
      const movement = await this.insertMovement(
        tx,
        actor,
        id,
        dto.type,
        quantityAfter - current.quantity,
        quantityAfter,
        emptyToNull(dto.note),
      );
      await this.audit.record(
        actor,
        'stock.movement',
        'product',
        id,
        { name: product.name, type: dto.type, change: movement.quantityChange, after: quantityAfter },
        tx,
      );
      return { product, movement };
    });
  }

  async listMovements(id: number): Promise<StockMovement[]> {
    const exists = await this.database.query('SELECT 1 FROM products WHERE id = $1', [id]);
    if (!exists.rows[0]) throw notFound(id);
    const result = await this.database.query<MovementRow>(
      `SELECT ${movementColumns} FROM stock_movements
       WHERE product_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 50`,
      [id],
    );
    return result.rows.map(toMovement);
  }

  private async insertMovement(
    tx: Queryable,
    actor: AuthUser,
    productId: number,
    type: MovementType,
    quantityChange: number,
    quantityAfter: number,
    note: string | null,
  ): Promise<StockMovement> {
    const result = await tx.query<MovementRow>(
      `INSERT INTO stock_movements
         (product_id, user_id, username, type, quantity_change, quantity_after, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${movementColumns}`,
      [productId, actor.id, actor.username, type, quantityChange, quantityAfter, note],
    );
    return toMovement(result.rows[0]);
  }

  /** Revisa duplicados antes de guardar para dar un mensaje claro. */
  private async assertUnique(
    tx: Queryable,
    product: { name: string; size: string | null; color: string | null; sku: string | null },
    excludeId?: number,
  ): Promise<void> {
    const duplicate = await tx.query(
      `SELECT 1 FROM products
       WHERE deleted_at IS NULL AND id <> $4
         AND lower(name) = lower($1)
         AND lower(coalesce(size, '')) = lower(coalesce($2, ''))
         AND lower(coalesce(color, '')) = lower(coalesce($3, ''))
       LIMIT 1`,
      [product.name, product.size, product.color, excludeId ?? 0],
    );
    if (duplicate.rows[0]) {
      throw new ConflictException('Ya existe un producto con ese nombre, medida y color');
    }
    if (product.sku) {
      const skuTaken = await tx.query(
        `SELECT 1 FROM products
         WHERE deleted_at IS NULL AND id <> $2 AND lower(sku) = lower($1)
         LIMIT 1`,
        [product.sku, excludeId ?? 0],
      );
      if (skuTaken.rows[0]) {
        throw new ConflictException(`El SKU ${product.sku} ya está en uso`);
      }
    }
  }

  /** Convierte una violación de unicidad (por una carrera) en un 409 claro. */
  private async withConflictMessages<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          error.constraint === 'products_sku_unique'
            ? 'Ese SKU ya está en uso'
            : 'Ya existe un producto con ese nombre, medida y color',
        );
      }
      throw error;
    }
  }
}

function notFound(id: number) {
  return new NotFoundException(`Producto ${id} no encontrado`);
}

function emptyToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function stockStatus(quantity: number, minimumStock: number): StockStatus {
  if (quantity === 0) return 'out';
  if (quantity <= minimumStock) return 'low';
  return 'ok';
}

interface ProductRow extends Record<string, unknown> {
  id: number;
  name: string;
  category: string;
  sku: string | null;
  size: string | null;
  color: string | null;
  price: number | string;
  costPrice: number | string | null;
  quantity: number;
  minimumStock: number;
  description: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  deletedAt: string | Date | null;
}

interface MovementRow extends Record<string, unknown> {
  id: number;
  productId: number;
  username: string;
  type: MovementType;
  quantityChange: number;
  quantityAfter: number;
  note: string | null;
  createdAt: string | Date;
}

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    sku: row.sku,
    size: row.size,
    color: row.color,
    price: Number(row.price),
    costPrice: row.costPrice === null ? null : Number(row.costPrice),
    quantity: row.quantity,
    minimumStock: row.minimumStock,
    description: row.description,
    stockStatus: stockStatus(row.quantity, row.minimumStock),
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
    deletedAt: row.deletedAt === null ? null : new Date(row.deletedAt).toISOString(),
  };
}

function toMovement(row: MovementRow): StockMovement {
  return {
    id: row.id,
    productId: row.productId,
    username: row.username,
    type: row.type,
    quantityChange: row.quantityChange,
    quantityAfter: row.quantityAfter,
    note: row.note,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}
