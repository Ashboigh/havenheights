import { z } from 'zod';

const uuid = z.string().uuid();
const currency = z.string().length(3).toUpperCase();

export const createPropertySchema = z.object({
  companyId: uuid,
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(120).optional(),
  region: z.string().trim().max(120).optional(),
  country: z.string().length(2).toUpperCase().default('GH'),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  timezone: z.string().trim().min(1).default('Africa/Accra'),
  checkInTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .default('14:00'),
  checkOutTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .default('11:00'),
  houseRules: z.string().trim().max(5000).optional(),
  status: z.enum(['active', 'inactive']).default('active'),
});

export const updatePropertySchema = createPropertySchema.partial().omit({ companyId: true });

export const createUnitSchema = z.object({
  propertyId: uuid,
  name: z.string().trim().min(1).max(200),
  unitType: z.string().trim().min(1).max(80),
  maxGuests: z.number().int().min(1).max(100),
  includedGuests: z.number().int().min(1).max(100).default(2),
  bedrooms: z.number().int().min(0).max(100).optional(),
  bathrooms: z.number().min(0).max(100).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).default([]),
  baseRateMinor: z.coerce.number().int().min(0),
  currency: currency.default('GHS'),
  bookingMode: z.enum(['instant', 'request']).default('instant'),
  status: z.enum(['active', 'inactive', 'out_of_service']).default('active'),
  cancellationPolicyId: uuid.optional().nullable(),
});

export const updateUnitSchema = createUnitSchema.partial().omit({ propertyId: true });

export const createPhotoUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']).default('image/jpeg'),
});

export const reorderPhotosSchema = z.object({
  photoIds: z.array(z.string().uuid()).min(1),
});

export const confirmPhotoSchema = z.object({
  key: z.string().trim().min(1),
  publicUrl: z.string().url(),
  contentType: z.string().trim().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export const importCsvSchema = z.object({
  csv: z.string().min(1),
  dryRun: z.boolean().default(true),
});
