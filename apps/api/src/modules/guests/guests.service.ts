/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID, createHash } from 'node:crypto';

import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AuditService } from '../audit';
import { DATABASE_CLIENT } from '../database';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { OutboxService } from '../outbox';

function hashOtp(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

@Injectable()
export class GuestsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async create(tenantId: string, actorId: string | undefined, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const row = await (tx as any).guest.create({
        data: {
          id: randomUUID(),
          tenantId,
          fullName: input.fullName,
          email: input.email ?? null,
          phone: input.phone ?? null,
          nationality: input.nationality ?? null,
          notes: input.notes ?? null,
        },
      });
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'guest.created',
        entity: 'guest',
        entityId: row.id,
        after: { fullName: row.fullName } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'guest.created',
        payload: { guestId: row.id },
      });
      return row;
    });
  }

  async list(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) =>
      (tx as any).guest.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async get(tenantId: string, id: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const row = await (tx as any).guest.findUnique({ where: { id } });
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Guest not found' });
      return row;
    });
  }

  async addConsent(tenantId: string, actorId: string | undefined, guestId: string, input: any) {
    return withTenant(this.db, tenantId, async (tx) => {
      const guest = await (tx as any).guest.findUnique({ where: { id: guestId } });
      if (!guest) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Guest not found' });
      const row = await (tx as any).guestConsent.create({
        data: {
          id: randomUUID(),
          tenantId,
          guestId,
          purpose: input.purpose,
          granted: !!input.granted,
          source: input.source ?? 'staff',
        },
      });
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'guest.consent_recorded',
        entity: 'guest_consent',
        entityId: row.id,
        after: row as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'guest.consent_recorded',
        payload: { guestId, consentId: row.id, purpose: row.purpose, granted: row.granted },
      });
      return row;
    });
  }

  async listConsents(tenantId: string, guestId: string) {
    return withTenant(this.db, tenantId, async (tx) =>
      (tx as any).guestConsent.findMany({ where: { tenantId, guestId }, orderBy: { at: 'desc' } }),
    );
  }

  // P1-31 minimal OTP (stored hashed; delivery is stubbed/logged by caller channel integration later)
  async requestOtp(tenantId: string, input: { phone?: string; email?: string }) {
    if (!input.phone && !input.email)
      throw new BadRequestException({ code: 'INVALID_INPUT', message: 'phone or email required' });
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = hashOtp(code);
    const id = randomUUID();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    return withTenant(this.db, tenantId, async (tx) => {
      await tx.$executeRawUnsafe(
        `INSERT INTO guest_otps (id, tenant_id, phone, email, code_hash, expires_at) VALUES ($1::uuid,$2::uuid,$3,$4,$5,$6::timestamptz)`,
        id,
        tenantId,
        input.phone ?? null,
        input.email ?? null,
        codeHash,
        expiresAt.toISOString(),
      );
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'guest.otp_requested',
        payload: { otpId: id, phone: input.phone ?? null, email: input.email ?? null },
      });
      // DEV ONLY: return code in response when not production? Better not. Return id.
      return { id, expiresAt, devCode: process.env.NODE_ENV === 'test' ? code : undefined };
    });
  }

  async verifyOtp(tenantId: string, input: { phone?: string; email?: string; code: string }) {
    if (!input.code)
      throw new BadRequestException({ code: 'INVALID_INPUT', message: 'code required' });
    const codeHash = hashOtp(input.code);
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.$queryRawUnsafe(
        `SELECT id, phone, email FROM guest_otps
         WHERE tenant_id=$1::uuid AND code_hash=$2 AND used_at IS NULL AND expires_at > now()
           AND (($3::text IS NULL AND phone IS NULL) OR phone=$3)
           AND (($4::text IS NULL AND email IS NULL) OR email=$4)
         ORDER BY created_at DESC LIMIT 1`,
        tenantId,
        codeHash,
        input.phone ?? null,
        input.email ?? null,
      );
      const row = (rows as any[])[0];
      if (!row)
        throw new BadRequestException({ code: 'INVALID_OTP', message: 'Invalid or expired code' });
      await tx.$executeRawUnsafe(`UPDATE guest_otps SET used_at=now() WHERE id=$1::uuid`, row.id);
      // find or create guest
      const guestRows = await tx.$queryRawUnsafe(
        `SELECT id FROM guests WHERE tenant_id=$1::uuid AND (($2::text IS NOT NULL AND phone=$2) OR ($3::text IS NOT NULL AND email=$3)) LIMIT 1`,
        tenantId,
        input.phone ?? null,
        input.email ?? null,
      );
      let guestId = (guestRows as any[])[0]?.id;
      if (!guestId) {
        guestId = randomUUID();
        await (tx as any).guest.create({
          data: {
            id: guestId,
            tenantId,
            fullName: input.phone ?? input.email ?? 'Guest',
            phone: input.phone ?? null,
            email: input.email ?? null,
          },
        });
      }
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'guest.otp_verified',
        payload: { guestId, phone: input.phone ?? null, email: input.email ?? null },
      });
      return { guestId, verified: true };
    });
  }
}
