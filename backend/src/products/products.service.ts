
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

export interface Product {
  id: number;
  name: string;
  category: string;
  price: number;
  quantity: number;
  minimumStock: number;
  description?: string;
  createdAt: string;
}

@Injectable()
export class ProductsService {
  constructor(private readonly database: DatabaseService) {}

  async findAll(): Promise<Product[]> {
    const result = await this.database.query<ProductRow>(
      `SELECT ${productColumns} FROM products ORDER BY id DESC`,
    );
    return result.rows.map((row) => this.toProduct(row));
  }

  async findOne(id: number): Promise<Product> {
    const result = await this.database.query<ProductRow>(
      `SELECT ${productColumns} FROM products WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];

    if (!row) {
      throw new NotFoundException(`Producto ${id} no encontrado`);
    }

    return this.toProduct(row);
  }

  async create(dto: CreateProductDto): Promise<Product> {
    const result = await this.database.query<ProductRow>(
      `INSERT INTO products (name, category, price, quantity, minimum_stock, description)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${productColumns}`,
      [
        dto.name.trim(),
        dto.category.trim(),
        dto.price,
        dto.quantity,
        dto.minimumStock,
        dto.description?.trim() || null,
      ],
    );

    return this.toProduct(result.rows[0]);
  }

  async update(id: number, dto: UpdateProductDto): Promise<Product> {
    const fields = Object.keys(editableColumns) as Array<
      keyof typeof editableColumns
    >;
    if (!fields.some((field) => dto[field] !== undefined)) {
      throw new BadRequestException('Envía al menos un campo para actualizar');
    }

    const values: unknown[] = [];
    const assignments: string[] = [];

    for (const field of fields) {
      const value = dto[field];
      if (value === undefined) continue;

      values.push(typeof value === 'string' ? value.trim() : value);
      assignments.push(`${editableColumns[field]} = $${values.length}`);
    }

    if (assignments.length === 0) {
      throw new BadRequestException('Envía al menos un campo para actualizar');
    }

    values.push(id);
    const result = await this.database.query<ProductRow>(
      `UPDATE products SET ${assignments.join(', ')}
       WHERE id = $${values.length}
       RETURNING ${productColumns}`,
      values,
    );
    const row = result.rows[0];

    if (!row) {
      throw new NotFoundException(`Producto ${id} no encontrado`);
    }

    return this.toProduct(row);
  }

  async remove(id: number): Promise<{ message: string }> {
    const result = await this.database.query<{ id: number }>(
      'DELETE FROM products WHERE id = $1 RETURNING id',
      [id],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException(`Producto ${id} no encontrado`);
    }
    return { message: 'Producto eliminado correctamente' };
  }

  private toProduct(row: ProductRow): Product {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      price: Number(row.price),
      quantity: row.quantity,
      minimumStock: row.minimumStock,
      description: row.description ?? undefined,
      createdAt: new Date(row.createdAt).toISOString(),
    };
  }

}

interface ProductRow extends Record<string, unknown> {
  id: number;
  name: string;
  category: string;
  price: number | string;
  quantity: number;
  minimumStock: number;
  description: string | null;
  createdAt: string | Date;
}

const productColumns = `
  id,
  name,
  category,
  price,
  quantity,
  minimum_stock AS "minimumStock",
  description,
  created_at AS "createdAt"
`;

const editableColumns = {
  name: 'name',
  category: 'category',
  price: 'price',
  quantity: 'quantity',
  minimumStock: 'minimum_stock',
  description: 'description',
} as const;

