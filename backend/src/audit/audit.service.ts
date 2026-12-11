import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user';
import { DatabaseService, type Queryable } from '../database/database.service';

export type AuditAction =
  | 'product.create'
  | 'product.update'
  | 'product.delete'
  | 'product.restore'
  | 'stock.movement'
  | 'user.create'
  | 'user.update'
  | 'user.password'
  | 'auth.password';

export type AuditEntity = 'product' | 'user';

export interface AuditEntry {
  id: number;
  username: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId: number | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly database: DatabaseService) {}

  /** Registra una acción. Pasa `tx` para que quede en la misma transacción. */
  async record(
    actor: AuthUser,
    action: AuditAction,
    entity: AuditEntity,
    entityId: number | null,
    details?: Record<string, unknown>,
    tx: Queryable = this.database,
  ): Promise<void> {
    await tx.query(
      `INSERT INTO audit_log (user_id, username, action, entity, entity_id, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        actor.id,
        actor.username,
        action,
        entity,
        entityId,
        details ? JSON.stringify(details) : null,
      ],
    );
  }

  async list(page: number, pageSize: number) {
    const offset = (page - 1) * pageSize;
    const [items, total] = await Promise.all([
      this.database.query<AuditRow>(
        `SELECT id, username, action, entity, entity_id AS "entityId", details,
                created_at AS "createdAt"
         FROM audit_log
         ORDER BY created_at DESC, id DESC
         LIMIT $1 OFFSET $2`,
        [pageSize, offset],
      ),
      this.database.query<{ total: string | number }>(
        'SELECT count(*) AS total FROM audit_log',
      ),
    ]);
    const totalCount = Number(total.rows[0]?.total ?? 0);
    return {
      items: items.rows.map(
        (row): AuditEntry => ({
          id: row.id,
          username: row.username,
          action: row.action,
          entity: row.entity,
          entityId: row.entityId,
          details:
            typeof row.details === 'string'
              ? (JSON.parse(row.details) as Record<string, unknown>)
              : row.details,
          createdAt: new Date(row.createdAt).toISOString(),
        }),
      ),
      total: totalCount,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  }
}

interface AuditRow extends Record<string, unknown> {
  id: number;
  username: string;
  action: AuditAction;
  entity: AuditEntity;
  entityId: number | null;
  details: Record<string, unknown> | string | null;
  createdAt: string | Date;
}
