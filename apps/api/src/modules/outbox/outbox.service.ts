import { Inject, Injectable } from '@nestjs/common';

import { withTenant, type DbTransaction, type PrismaClient } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';

export interface OutboxEventInput {
  tenantId: string;
  type: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class OutboxService {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  /** Enqueue an outbox event inside an existing transaction (atomic with the business write). */
  async enqueue(tx: DbTransaction, input: OutboxEventInput): Promise<string> {
    const row = await tx.outboxEvent.create({
      data: {
        tenantId: input.tenantId,
        type: input.type,
        payload: input.payload as object,
      },
      select: { id: true },
    });

    return row.id;
  }

  /** Convenience for standalone outbox writes (own transaction). */
  async enqueueStandalone(input: OutboxEventInput): Promise<string> {
    return withTenant(this.db, input.tenantId, async (tx) => this.enqueue(tx, input));
  }
}
