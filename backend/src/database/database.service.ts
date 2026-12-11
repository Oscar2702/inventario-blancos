import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { mkdir } from 'node:fs/promises';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { hash } from 'bcryptjs';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { isAuthEnabled } from '../auth/auth-config';
import { migrations } from './migrations';

export interface DatabaseQueryResult<Row> {
  rows: Row[];
  rowCount: number;
}

/** Lo mínimo que necesita un servicio para consultar, dentro o fuera de una transacción. */
export interface Queryable {
  query<Row extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: unknown[],
  ): Promise<DatabaseQueryResult<Row>>;
}

interface Executor extends Queryable {
  exec(sql: string): Promise<void>;
}

const MIGRATION_LOCK_ID = 727_274;

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy, Queryable {
  private readonly pool?: Pool;
  private embedded?: PGlite;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    const production = process.env.NODE_ENV === 'production';

    if (production && !connectionString) {
      throw new Error('DATABASE_URL es obligatorio en producción');
    }

    if (connectionString) {
      this.pool = new Pool({
        connectionString,
        ssl:
          process.env.DATABASE_SSL === 'true' ||
          (production && process.env.DATABASE_SSL !== 'false')
            ? {
                rejectUnauthorized:
                  process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
              }
            : undefined,
      });
    }
  }

  async onModuleInit(): Promise<void> {
    if (!this.pool) {
      const dataDir = process.env.PGLITE_DATA_DIR ?? './data/postgres';
      if (!dataDir.startsWith('memory://')) {
        await mkdir(dataDir, { recursive: true });
      }
      this.embedded = await PGlite.create(dataDir);
    }

    await this.runMigrations();
    if (isAuthEnabled()) {
      await this.seedUsers();
    }
  }

  async query<Row extends QueryResultRow = QueryResultRow>(
    sql: string,
    values: unknown[] = [],
  ): Promise<DatabaseQueryResult<Row>> {
    if (this.pool) {
      const result = await this.pool.query<Row>(sql, values);
      return { rows: result.rows, rowCount: result.rowCount ?? 0 };
    }
    return wrapPglite(this.requireEmbedded()).query<Row>(sql, values);
  }

  /** Ejecuta `work` en una transacción; si lanza un error, se revierte todo. */
  async transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T> {
    return this.withExecutor(work);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool?.end();
    await this.embedded?.close();
  }

  private async withExecutor<T>(work: (tx: Executor) => Promise<T>): Promise<T> {
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(wrapPgClient(client));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    }
    return this.requireEmbedded().transaction((tx) => work(wrapPglite(tx)));
  }

  private requireEmbedded(): PGlite {
    if (!this.embedded) {
      throw new Error('La base de datos todavía no está inicializada');
    }
    return this.embedded;
  }

  private async runMigrations(): Promise<void> {
    await this.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id VARCHAR(120) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const migration of migrations) {
      await this.withExecutor(async (tx) => {
        // Evita que dos instancias apliquen la misma migración a la vez.
        await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID]);
        const applied = await tx.query(
          'SELECT 1 FROM schema_migrations WHERE id = $1',
          [migration.id],
        );
        if (applied.rows.length > 0) return;

        await tx.exec(migration.sql);
        await tx.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
      });
    }
  }

  private async seedUsers(): Promise<void> {
    const existingAdmin = await this.query<{ id: number }>(
      "SELECT id FROM users WHERE role = 'admin' LIMIT 1",
    );
    if (existingAdmin.rows.length === 0) {
      const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
      const password = process.env.ADMIN_PASSWORD;
      if (!username || !password || password.length < 12) {
        throw new Error(
          'La primera ejecución requiere ADMIN_USERNAME y ADMIN_PASSWORD (mínimo 12 caracteres)',
        );
      }
      await this.query(
        "INSERT INTO users (username, password_hash, role) VALUES ($1, $2, 'admin')",
        [username, await hash(password, 12)],
      );
    }

    const employeeUsername = process.env.EMPLOYEE_USERNAME?.trim().toLowerCase();
    const employeePassword = process.env.EMPLOYEE_PASSWORD;
    if (!employeeUsername && !employeePassword) return;

    if (!employeeUsername || employeeUsername.length > 80) {
      throw new Error(
        'EMPLOYEE_USERNAME es obligatorio y debe tener máximo 80 caracteres',
      );
    }

    const existing = await this.query<{ role: string }>(
      'SELECT role FROM users WHERE username = $1',
      [employeeUsername],
    );
    const existingRole = existing.rows[0]?.role;
    if (existingRole && existingRole !== 'employee') {
      throw new Error(
        'EMPLOYEE_USERNAME ya pertenece a una cuenta que no es de empleado',
      );
    }
    if (!existingRole) {
      if (!employeePassword || employeePassword.length < 12) {
        throw new Error(
          'La primera creación del empleado requiere EMPLOYEE_PASSWORD de al menos 12 caracteres',
        );
      }
      await this.query(
        "INSERT INTO users (username, password_hash, role) VALUES ($1, $2, 'employee')",
        [employeeUsername, await hash(employeePassword, 12)],
      );
    }
  }
}

function wrapPgClient(client: PoolClient): Executor {
  return {
    async query<Row extends QueryResultRow>(sql: string, values: unknown[] = []) {
      const result = await client.query<Row>(sql, values);
      return { rows: result.rows, rowCount: result.rowCount ?? 0 };
    },
    async exec(sql: string) {
      await client.query(sql);
    },
  };
}

function wrapPglite(db: PGlite | Transaction): Executor {
  return {
    async query<Row extends QueryResultRow>(sql: string, values: unknown[] = []) {
      const result = await db.query<Row>(sql, values);
      return {
        rows: result.rows,
        rowCount: result.affectedRows ?? result.rows.length,
      };
    },
    async exec(sql: string) {
      await db.exec(sql);
    },
  };
}

/** True si `error` es una violación de unicidad de PostgreSQL. */
export function isUniqueViolation(error: unknown): error is { constraint?: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === '23505'
  );
}
