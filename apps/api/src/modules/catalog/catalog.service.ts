/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/consistent-type-imports */
import { randomUUID } from 'node:crypto';

import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { type PrismaClient, withTenant } from '@stayhub/db';

import { AuditService } from '../audit';
import { DATABASE_CLIENT } from '../database';
import { OutboxService } from '../outbox';
import { PhotoWorkerService } from './photo-worker.service';

function timeToString(value: Date): string {
  return value.toISOString().slice(11, 16);
}

function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function asRecord(value: unknown): Record<string, unknown> {
  return (value ?? {}) as Record<string, unknown>;
}

function serializeProperty(p: Record<string, any>) {
  return {
    id: p.id,
    tenantId: p.tenantId,
    companyId: p.companyId,
    name: p.name,
    address: p.address,
    city: p.city,
    region: p.region,
    country: p.country,
    lat: decimalToNumber(p.lat),
    lng: decimalToNumber(p.lng),
    timezone: p.timezone,
    checkInTime: timeToString(p.checkInTime as Date),
    checkOutTime: timeToString(p.checkOutTime as Date),
    houseRules: p.houseRules,
    status: p.status,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function serializeUnit(u: Record<string, any>) {
  return {
    id: u.id,
    tenantId: u.tenantId,
    propertyId: u.propertyId,
    name: u.name,
    unitType: u.unitType,
    maxGuests: u.maxGuests,
    includedGuests: u.includedGuests,
    bedrooms: u.bedrooms,
    bathrooms: decimalToNumber(u.bathrooms),
    amenities: u.amenities ?? [],
    baseRateMinor: Number(u.baseRateMinor),
    currency: u.currency,
    bookingMode: u.bookingMode,
    status: u.status,
    cancellationPolicyId: u.cancellationPolicyId,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

@Injectable()
export class CatalogService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: PrismaClient,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly photos: PhotoWorkerService,
  ) {}

  async listProperties(tenantId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const rows = await tx.property.findMany({ orderBy: { createdAt: 'desc' } });
      return rows.map((p) => serializeProperty(p as unknown as Record<string, unknown>));
    });
  }

  async getProperty(tenantId: string, id: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const row = await tx.property.findUnique({ where: { id } });
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Property not found' });
      return serializeProperty(row as unknown as Record<string, unknown>);
    });
  }

  async createProperty(
    tenantId: string,
    actorId: string | undefined,
    input: Record<string, unknown>,
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const id = randomUUID();
      const data = asRecord(input);
      const row = await tx.property.create({
        data: {
          id,
          tenantId,
          ...(data as any),
          checkInTime: new Date(
            `1970-01-01T${(data.checkInTime as string | undefined) ?? '14:00'}:00Z`,
          ),
          checkOutTime: new Date(
            `1970-01-01T${(data.checkOutTime as string | undefined) ?? '11:00'}:00Z`,
          ),
        },
      });
      const after = serializeProperty(row as unknown as Record<string, unknown>);
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'property.created',
        entity: 'property',
        entityId: row.id,
        after,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'property.created',
        payload: { propertyId: row.id },
      });
      return after;
    });
  }

  async updateProperty(
    tenantId: string,
    actorId: string | undefined,
    id: string,
    input: Record<string, unknown>,
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const beforeRow = await tx.property.findUnique({ where: { id } });
      if (!beforeRow)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Property not found' });
      const data = { ...asRecord(input) } as Record<string, unknown>;
      if (typeof data.checkInTime === 'string')
        data.checkInTime = new Date(`1970-01-01T${data.checkInTime}:00Z`);
      if (typeof data.checkOutTime === 'string')
        data.checkOutTime = new Date(`1970-01-01T${data.checkOutTime}:00Z`);
      const row = await tx.property.update({ where: { id }, data: data as any });
      const before = serializeProperty(beforeRow as unknown as Record<string, unknown>);
      const after = serializeProperty(row as unknown as Record<string, unknown>);
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'property.updated',
        entity: 'property',
        entityId: row.id,
        before,
        after,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'property.updated',
        payload: { propertyId: row.id },
      });
      return after;
    });
  }

  async listUnits(tenantId: string, propertyId?: string, amenity?: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const where: any = {};
      if (propertyId) where.propertyId = propertyId;
      if (amenity) where.amenities = { array_contains: [amenity] };
      const rows = await tx.unit.findMany({
        where: Object.keys(where).length ? where : undefined,
        orderBy: { createdAt: 'desc' },
      });
      return rows.map((u) => serializeUnit(u as unknown as Record<string, unknown>));
    });
  }

  async getUnit(tenantId: string, id: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      const row = await tx.unit.findUnique({ where: { id } });
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unit not found' });
      return serializeUnit(row as unknown as Record<string, unknown>);
    });
  }

  async createUnit(tenantId: string, actorId: string | undefined, input: Record<string, unknown>) {
    return withTenant(this.db, tenantId, async (tx) => {
      const data = asRecord(input);
      const property = await tx.property.findUnique({
        where: { id: String(data.propertyId) },
        select: { id: true },
      });
      if (!property)
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Property not found' });
      const row = await tx.unit.create({
        data: {
          id: randomUUID(),
          tenantId,
          ...(data as any),
          amenities: (data.amenities as string[] | undefined) ?? [],
          baseRateMinor: BigInt(data.baseRateMinor as number),
        },
      });
      const after = serializeUnit(row as unknown as Record<string, unknown>);
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'unit.created',
        entity: 'unit',
        entityId: row.id,
        after,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'unit.created',
        payload: { unitId: row.id, propertyId: row.propertyId },
      });
      return after;
    });
  }

  async updateUnit(
    tenantId: string,
    actorId: string | undefined,
    id: string,
    input: Record<string, unknown>,
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      const beforeRow = await tx.unit.findUnique({ where: { id } });
      if (!beforeRow) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unit not found' });
      const data = { ...asRecord(input) } as Record<string, unknown>;
      if (data.baseRateMinor !== undefined)
        data.baseRateMinor = BigInt(data.baseRateMinor as number);
      const row = await tx.unit.update({ where: { id }, data: data as any });
      const before = serializeUnit(beforeRow as unknown as Record<string, unknown>);
      const after = serializeUnit(row as unknown as Record<string, unknown>);
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'unit.updated',
        entity: 'unit',
        entityId: row.id,
        before,
        after,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'unit.updated',
        payload: { unitId: row.id, propertyId: row.propertyId },
      });
      return after;
    });
  }
  async listUnitPhotos(tenantId: string, unitId: string) {
    return withTenant(this.db, tenantId, async (tx) => {
      await this.requireUnit(tx, unitId);
      const rows = await (tx as any).unitPhoto.findMany({
        where: { unitId },
        orderBy: { sortOrder: 'asc' },
      });
      return rows.map((p: any) => ({
        id: p.id,
        tenantId: p.tenantId,
        unitId: p.unitId,
        url: p.url,
        storageKey: p.storageKey,
        status: p.status,
        sortOrder: p.sortOrder,
        createdAt: p.createdAt,
      }));
    });
  }

  async createPhotoUpload(
    tenantId: string,
    actorId: string | undefined,
    unitId: string,
    input: {
      key: string;
      publicUrl: string;
      contentType?: string;
      width?: number;
      height?: number;
    },
  ) {
    const queue = this.photos.getQueue();
    const result = await withTenant(this.db, tenantId, async (tx) => {
      await this.requireUnit(tx, unitId);
      const max = await (tx as any).unitPhoto.findFirst({
        where: { unitId },
        orderBy: { sortOrder: 'desc' },
        select: { sortOrder: true },
      });
      const row = await (tx as any).unitPhoto.create({
        data: {
          id: randomUUID(),
          tenantId,
          unitId,
          url: input.publicUrl,
          storageKey: input.key,
          status: queue ? 'pending' : 'ready',
          contentType: input.contentType ?? null,
          width: input.width ?? null,
          height: input.height ?? null,
          sortOrder: (max?.sortOrder ?? -1) + 1,
        },
      });
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'unit_photo.created',
        entity: 'unit_photo',
        entityId: row.id,
        after: { ...row } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'unit_photo.created',
        payload: { unitId, photoId: row.id, key: input.key },
      });
      return {
        id: row.id,
        tenantId: row.tenantId,
        unitId: row.unitId,
        url: row.url,
        storageKey: row.storageKey,
        status: row.status,
        sortOrder: row.sortOrder,
        createdAt: row.createdAt,
      };
    });
    if (queue) {
      await queue.add(
        'resize',
        { tenantId, photoId: String(result.id), key: String(result.storageKey) },
        { jobId: `photo:${String(result.id)}` },
      );
    }
    return result;
  }

  async reorderUnitPhotos(
    tenantId: string,
    actorId: string | undefined,
    unitId: string,
    photoIds: string[],
  ) {
    return withTenant(this.db, tenantId, async (tx) => {
      await this.requireUnit(tx, unitId);
      for (let i = 0; i < photoIds.length; i++) {
        await (tx as any).unitPhoto.updateMany({
          where: { id: photoIds[i], unitId, tenantId },
          data: { sortOrder: i },
        });
      }
      const rows = await (tx as any).unitPhoto.findMany({
        where: { unitId },
        orderBy: { sortOrder: 'asc' },
      });
      await this.audit.record(tx, {
        tenantId,
        actorId,
        action: 'unit_photo.reordered',
        entity: 'unit',
        entityId: unitId,
        after: { photoIds } as any,
      });
      await this.outbox.enqueue(tx, {
        tenantId,
        type: 'unit_photo.reordered',
        payload: { unitId, photoIds },
      });
      return rows.map((p: any) => ({
        id: p.id,
        tenantId: p.tenantId,
        unitId: p.unitId,
        url: p.url,
        storageKey: p.storageKey,
        status: p.status,
        sortOrder: p.sortOrder,
        createdAt: p.createdAt,
      }));
    });
  }

  private async requireUnit(tx: any, unitId: string) {
    const unit = await tx.unit.findUnique({ where: { id: unitId }, select: { id: true } });
    if (!unit) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unit not found' });
    return unit;
  }

  async importPropertiesUnitsCsv(
    tenantId: string,
    actorId: string | undefined,
    csv: string,
    dryRun: boolean,
  ) {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2)
      return {
        dryRun,
        rows: 0,
        createdProperties: 0,
        createdUnits: 0,
        errors: ['CSV must include header and at least one row'],
      };
    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idx = (name: string) => header.indexOf(name);
    const req = [
      'property_name',
      'unit_name',
      'unit_type',
      'max_guests',
      'base_rate_minor',
      'currency',
    ];
    const missing = req.filter((r) => idx(r) < 0);
    if (missing.length)
      return {
        dryRun,
        rows: 0,
        createdProperties: 0,
        createdUnits: 0,
        errors: [`Missing columns: ${missing.join(', ')}`],
      };
    const report: any = {
      dryRun,
      rows: lines.length - 1,
      createdProperties: 0,
      createdUnits: 0,
      errors: [] as string[],
      items: [] as any[],
    };
    const parsed = lines.slice(1).map((line, i) => {
      const cols = line.split(',').map((c) => c.trim());
      const get = (n: string) => {
        const j = idx(n);
        return j >= 0 ? (cols[j] ?? '') : '';
      };
      return {
        line: i + 2,
        companyId: get('company_id'),
        propertyName: get('property_name'),
        city: get('city'),
        address: get('address'),
        unitName: get('unit_name'),
        unitType: get('unit_type'),
        maxGuests: Number(get('max_guests') || '0'),
        baseRateMinor: Number(get('base_rate_minor') || '0'),
        currency: get('currency') || 'GHS',
        bookingMode: (get('booking_mode') || 'instant') as 'instant' | 'request',
        status: (get('status') || 'active') as any,
      };
    });
    for (const row of parsed) {
      if (!row.propertyName || !row.unitName || !row.unitType || row.maxGuests < 1) {
        report.errors.push(`Line ${row.line}: invalid required fields`);
        continue;
      }
      report.items.push({
        line: row.line,
        propertyName: row.propertyName,
        unitName: row.unitName,
        action: 'create',
      });
    }
    if (dryRun || report.errors.length) return report;
    return withTenant(this.db, tenantId, async (tx) => {
      const propCache = new Map<string, string>();
      for (const row of parsed) {
        if (!row.propertyName || !row.unitName || !row.unitType || row.maxGuests < 1) continue;
        let propertyId = propCache.get(row.propertyName);
        if (!propertyId) {
          const existing = await (tx as any).property.findFirst({
            where: { tenantId, name: row.propertyName },
          });
          if (existing) {
            propertyId = existing.id;
          } else {
            const companyId =
              row.companyId ||
              (await (tx as any).company.findFirst({ where: { tenantId }, select: { id: true } }))
                ?.id;
            if (!companyId) {
              report.errors.push(`Line ${row.line}: no company found`);
              continue;
            }
            const p = await (tx as any).property.create({
              data: {
                id: randomUUID(),
                tenantId,
                companyId,
                name: row.propertyName,
                city: row.city || null,
                address: row.address || null,
                checkInTime: new Date('1970-01-01T14:00:00Z'),
                checkOutTime: new Date('1970-01-01T11:00:00Z'),
              },
            });
            propertyId = p.id;
            report.createdProperties++;
            await this.audit.record(tx, {
              tenantId,
              actorId,
              action: 'property.created',
              entity: 'property',
              entityId: p.id,
              after: { name: p.name },
            });
            await this.outbox.enqueue(tx, {
              tenantId,
              type: 'property.created',
              payload: { propertyId: p.id, source: 'csv_import' },
            });
          }
          propCache.set(row.propertyName, propertyId as string);
        }
        const existingUnit = await (tx as any).unit.findFirst({
          where: { propertyId, name: row.unitName },
        });
        if (existingUnit) continue;
        const u = await (tx as any).unit.create({
          data: {
            id: randomUUID(),
            tenantId,
            propertyId,
            name: row.unitName,
            unitType: row.unitType,
            maxGuests: row.maxGuests,
            includedGuests: Math.min(2, row.maxGuests),
            baseRateMinor: BigInt(row.baseRateMinor),
            currency: row.currency,
            bookingMode: row.bookingMode,
            status: row.status,
            amenities: [],
          },
        });
        report.createdUnits++;
        await this.audit.record(tx, {
          tenantId,
          actorId,
          action: 'unit.created',
          entity: 'unit',
          entityId: u.id,
          after: { name: u.name, propertyId },
        });
        await this.outbox.enqueue(tx, {
          tenantId,
          type: 'unit.created',
          payload: { unitId: u.id, propertyId, source: 'csv_import' },
        });
      }
      return report;
    });
  }
}
