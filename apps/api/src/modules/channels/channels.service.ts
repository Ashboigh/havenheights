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

  private assertSafeUrl(url: string) {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http/https URLs allowed');
    const host = u.hostname.toLowerCase();
    if (
      ['localhost', '127.0.0.1', '::1'].includes(host) ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      throw new Error('Blocked private/localhost URL');
    }
  }

  private parseIcalDates(text: string) {
    const events: Array<{ uid: string; start: string; end: string; summary?: string }> = [];
    const blocks = text.split('BEGIN:VEVENT').slice(1);
    for (const block of blocks) {
      const body = block.split('END:VEVENT')[0] ?? '';
      const lines = body.split(/\r?\n/);
      const line = (name: string) =>
        lines
          .find((l) => l.startsWith(name))
          ?.split(':')
          .slice(1)
          .join(':')
          .trim();
      const uid = line('UID');
      const dtStart = (line('DTSTART;VALUE=DATE') ?? line('DTSTART') ?? '').replace(/T.*$/, '');
      const dtEnd = (line('DTEND;VALUE=DATE') ?? line('DTEND') ?? '').replace(/T.*$/, '');
      const summary = line('SUMMARY');
      const norm = (d: string) =>
        d.length === 8 ? d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8) : d;
      if (uid && dtStart && dtEnd)
        events.push({ uid, start: norm(dtStart), end: norm(dtEnd), summary });
    }
    return events;
  }

  async syncImportFeed(tenantId: string, feedId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, unit_id, url FROM channel_feeds WHERE tenant_id=$1::uuid AND id=$2::uuid AND direction='import' AND active=true LIMIT 1`,
        tenantId,
        feedId,
      );
      const feed = (rows as any[])[0];
      if (!feed?.url) throw new Error('Feed not found or missing URL');
      this.assertSafeUrl(feed.url);
      const res = await fetch(feed.url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`Feed fetch failed: ${res.status}`);
      const text = await res.text();
      if (text.length > 2_000_000) throw new Error('Feed too large');
      const events = this.parseIcalDates(text);
      let upserted = 0;
      for (const ev of events) {
        await tx.$executeRawUnsafe(
          `INSERT INTO imported_events (id,tenant_id,feed_id,unit_id,external_uid,stay,summary,raw)
           VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5,daterange($6::date,$7::date,'[)'),$8,$9::jsonb)
           ON CONFLICT (feed_id, external_uid) DO UPDATE SET stay=EXCLUDED.stay, summary=EXCLUDED.summary, raw=EXCLUDED.raw`,
          randomUUID(),
          tenantId,
          feed.id,
          feed.unit_id,
          ev.uid,
          ev.start,
          ev.end,
          ev.summary ?? null,
          JSON.stringify(ev),
        );
        // create external block if not already present
        await tx.$executeRawUnsafe(
          `INSERT INTO unit_blocks (id,tenant_id,unit_id,stay,kind,source)
           SELECT $1::uuid,$2::uuid,$3::uuid,daterange($4::date,$5::date,'[)'),'external','ical'
           WHERE NOT EXISTS (SELECT 1 FROM unit_blocks WHERE tenant_id=$2::uuid AND unit_id=$3::uuid AND source='ical' AND stay = daterange($4::date,$5::date,'[)'))`,
          randomUUID(),
          tenantId,
          feed.unit_id,
          ev.start,
          ev.end,
        );
        // conflict detection
        const conflicts = await tx.$queryRawUnsafe(
          `SELECT b.id FROM bookings b WHERE b.tenant_id=$1::uuid AND b.unit_id=$2::uuid AND b.status IN ('CONFIRMED','PENDING_PAYMENT','CHECKED_IN') AND b.stay && daterange($3::date,$4::date,'[)') LIMIT 5`,
          tenantId,
          feed.unit_id,
          ev.start,
          ev.end,
        );
        for (const c of conflicts as any[]) {
          await tx.$executeRawUnsafe(
            `INSERT INTO channel_conflicts (id,tenant_id,unit_id,booking_id,status,details)
             SELECT $1::uuid,$2::uuid,$3::uuid,$4::uuid,'open',$5::jsonb
             WHERE NOT EXISTS (SELECT 1 FROM channel_conflicts WHERE tenant_id=$2::uuid AND booking_id=$4::uuid AND status='open')`,
            randomUUID(),
            tenantId,
            feed.unit_id,
            c.id,
            JSON.stringify({ feedId, externalUid: ev.uid, start: ev.start, end: ev.end }),
          );
        }
        upserted++;
      }
      await tx.$executeRawUnsafe(
        `UPDATE channel_feeds SET last_synced_at=now(), last_error=NULL WHERE id=$1::uuid`,
        feed.id,
      );
      return { feedId, upserted };
    }).catch(async (e) => {
      try {
        await (this.db as any).$executeRawUnsafe(
          `UPDATE channel_feeds SET last_error=$2 WHERE id=$1::uuid`,
          feedId,
          String(e?.message ?? e),
        );
      } catch {
        /* best-effort error record */
      }
      throw e;
    });
  }
}
