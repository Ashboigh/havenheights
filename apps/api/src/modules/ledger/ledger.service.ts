/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from 'node:crypto';

import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';

export interface JournalLineInput {
  accountId: string;
  direction: 'D' | 'C';
  amountMinor: number;
  currency: string;
  bookingId?: string;
  paymentId?: string;
  memo?: string;
}

@Injectable()
export class LedgerService {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  async postJournal(
    tenantId: string,
    companyId: string,
    input: { businessDate: string; lines: JournalLineInput[] },
  ) {
    if (!input.lines.length)
      throw new BadRequestException({
        code: 'INVALID_JOURNAL',
        message: 'Journal must have lines',
      });
    const byCurrency = new Map<string, number>();
    for (const line of input.lines) {
      if (line.amountMinor <= 0)
        throw new BadRequestException({
          code: 'INVALID_AMOUNT',
          message: 'amountMinor must be positive',
        });
      const delta = line.direction === 'D' ? line.amountMinor : -line.amountMinor;
      byCurrency.set(line.currency, (byCurrency.get(line.currency) ?? 0) + delta);
    }
    for (const [currency, balance] of byCurrency) {
      if (balance !== 0)
        throw new BadRequestException({
          code: 'UNBALANCED_JOURNAL',
          message: `Journal not balanced for ${currency}`,
        });
    }
    return withTenant(this.db, tenantId, async (tx) => {
      const journalId = randomUUID();
      for (const line of input.lines) {
        await tx.$executeRawUnsafe(
          `INSERT INTO ledger_entries (id,tenant_id,company_id,journal_id,account_id,direction,amount_minor,currency,booking_id,payment_id,business_date,memo)
           VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6,$7,$8,$9::uuid,$10::uuid,$11::date,$12)`,
          randomUUID(),
          tenantId,
          companyId,
          journalId,
          line.accountId,
          line.direction,
          line.amountMinor,
          line.currency,
          line.bookingId ?? null,
          line.paymentId ?? null,
          input.businessDate,
          line.memo ?? null,
        );
      }
      return { journalId, lines: input.lines.length };
    });
  }

  async ensureDefaultAccounts(tenantId: string, companyId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const defaults = [
        { code: '1000', name: 'Cash/Bank', type: 'asset' },
        { code: '1100', name: 'Accounts Receivable', type: 'asset' },
        { code: '2000', name: 'Deferred Revenue', type: 'liability' },
        { code: '2100', name: 'Refunds Payable', type: 'liability' },
        { code: '4000', name: 'Booking Revenue', type: 'revenue' },
        { code: '5000', name: 'Payment Processing Fees', type: 'expense' },
      ];
      for (const a of defaults) {
        await (tx as any).$executeRawUnsafe(
          `INSERT INTO ledger_accounts (id,tenant_id,company_id,code,name,type) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6) ON CONFLICT (company_id, code) DO NOTHING`,
          randomUUID(),
          tenantId,
          companyId,
          a.code,
          a.name,
          a.type,
        );
      }
      const rows = await (tx as any).$queryRawUnsafe(
        `SELECT id, code FROM ledger_accounts WHERE tenant_id=$1::uuid AND company_id=$2::uuid`,
        tenantId,
        companyId,
      );
      return Object.fromEntries((rows as any[]).map((r: any) => [r.code, r.id as string]));
    });
  }
}
