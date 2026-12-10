import { Inject, Injectable } from '@nestjs/common';

import { withTenant, type DbTransaction, type PrismaClient } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';

export interface AuditRecordInput {
  tenantId: string;
  actorId?: string | null;
  actorIp?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  /** Record an audit row inside an existing transaction (atomic with the business write). */
  async record(tx: DbTransaction, input: AuditRecordInput): Promise<void> {
    await tx.auditLog.create({
      data: {
        tenantId: input.tenantId,
        actorId: input.actorId ?? null,
        actorIp: input.actorIp ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        before: (input.before as object | undefined) ?? undefined,
        after: (input.after as object | undefined) ?? undefined,
      },
    });
  }

  /** Convenience for standalone audit writes (own transaction). */
  async recordStandalone(input: AuditRecordInput): Promise<void> {
    await withTenant(this.db, input.tenantId, async (tx) => {
      await this.record(tx, input);
    });
  }
}
