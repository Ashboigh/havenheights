/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID, randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

import { DATABASE_CLIENT } from '../database';

@Injectable()
export class ChannelsService {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  async createFeed(tenantId: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      const token = randomBytes(18).toString('hex');
      await tx.$executeRawUnsafe(
        `INSERT INTO channel_feeds (id,tenant_id,unit_id,direction,url,token,active) VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7)`,
        id,
        tenantId,
        input.unitId,
        input.direction,
        input.url ?? null,
        token,
        input.active ?? true,
      );
      return { id, unitId: input.unitId, direction: input.direction, token };
    });
  }

  async listFeeds(tenantId: string, unitId?: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      if (unitId)
        return tx.$queryRawUnsafe(
          `SELECT id,unit_id,direction,url,token,active,last_synced_at,last_error FROM channel_feeds WHERE tenant_id=$1::uuid AND unit_id=$2::uuid ORDER BY created_at DESC`,
          tenantId,
          unitId,
        );
      return tx.$queryRawUnsafe(
        `SELECT id,unit_id,direction,url,token,active,last_synced_at,last_error FROM channel_feeds WHERE tenant_id=$1::uuid ORDER BY created_at DESC LIMIT 200`,
        tenantId,
      );
    });
  }

  async exportIcal(tenantId: string, unitId: string, token: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const feedRows = await tx.$queryRawUnsafe(
        `SELECT id FROM channel_feeds WHERE tenant_id=$1::uuid AND unit_id=$2::uuid AND token=$3 AND direction='export' AND active=true LIMIT 1`,
        tenantId,
        unitId,
        token,
      );
      if (!(feedRows as any[])[0]) return null;
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, lower(stay)::text as start_date, upper(stay)::text as end_date, status FROM bookings WHERE tenant_id=$1::uuid AND unit_id=$2::uuid AND status IN ('CONFIRMED','CHECKED_IN','PENDING_PAYMENT')`,
        tenantId,
        unitId,
      );
      const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Haven Heights//Stayhub//EN',
        'CALSCALE:GREGORIAN',
        ...(rows as any[]).flatMap((b: any) => [
          'BEGIN:VEVENT',
          `UID:${b.id}@havenheights`,
          `DTSTART;VALUE=DATE:${String(b.start_date).replaceAll('-', '')}`,
          `DTEND;VALUE=DATE:${String(b.end_date).replaceAll('-', '')}`,
          `SUMMARY:${b.status}`,
          'END:VEVENT',
        ]),
        'END:VCALENDAR',
        '',
      ];
      return lines.join('\r\n');
    });
  }
}
