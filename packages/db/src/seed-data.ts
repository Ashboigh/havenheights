/**
 * Seed definitions for Phase 0 (P0-22).
 *
 * Roles follow docs/09. Permission strings are used by the RBAC guard that
 * lands in P0-32; keeping them here means the seed and the guard share one
 * vocabulary. Scopes (all/company/property) are applied per assignment, not
 * per role.
 */

export const PERMISSIONS = {
  propertyRead: 'property:read',
  propertyManage: 'property:manage',
  unitRead: 'unit:read',
  unitManage: 'unit:manage',
  rateRead: 'rate:read',
  rateUpdate: 'rate:update',
  feeManage: 'fee:manage',
  taxManage: 'tax:manage',
  policyManage: 'policy:manage',
  promoManage: 'promo:manage',
  calendarRead: 'calendar:read',
  calendarManage: 'calendar:manage',
  bookingRead: 'booking:read',
  bookingCreate: 'booking:create',
  bookingUpdate: 'booking:update',
  bookingCancel: 'booking:cancel',
  bookingCheckin: 'booking:checkin',
  bookingCheckout: 'booking:checkout',
  bookingDiscount: 'booking:discount',
  guestRead: 'guest:read',
  guestManage: 'guest:manage',
  folioRead: 'folio:read',
  folioCharge: 'folio:charge',
  paymentRead: 'payment:read',
  paymentRecord: 'payment:record',
  refundRequest: 'refund:request',
  refundApprove: 'refund:approve',
  ledgerRead: 'ledger:read',
  ledgerPost: 'ledger:post',
  ledgerAdjust: 'ledger:adjust',
  invoiceRead: 'invoice:read',
  invoiceManage: 'invoice:manage',
  reportRead: 'report:read',
  reportFinance: 'report:finance',
  taxReport: 'tax:report',
  periodClose: 'period:close',
  housekeepingRead: 'housekeeping:read',
  housekeepingManage: 'housekeeping:manage',
  workOrderRead: 'work_order:read',
  workOrderCreate: 'work_order:create',
  workOrderManage: 'work_order:manage',
  userRead: 'user:read',
  userManage: 'user:manage',
  roleManage: 'role:manage',
  auditRead: 'audit:read',
  settingsRead: 'settings:read',
  settingsManage: 'settings:manage',
  integrationRead: 'integration:read',
  integrationManage: 'integration:manage',
  apiRead: 'api:read',
  apiWrite: 'api:write',
  selfBookingRead: 'self:booking:read',
  selfProfileManage: 'self:profile:manage',
} as const;

type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

export const ALL_PERMISSIONS: Permission[] = [...new Set(Object.values(P))];

const READ_ONLY: Permission[] = [
  P.propertyRead,
  P.unitRead,
  P.rateRead,
  P.calendarRead,
  P.bookingRead,
  P.guestRead,
  P.folioRead,
  P.paymentRead,
  P.ledgerRead,
  P.invoiceRead,
  P.reportRead,
  P.reportFinance,
  P.taxReport,
  P.housekeepingRead,
  P.workOrderRead,
  P.userRead,
  P.auditRead,
  P.settingsRead,
  P.integrationRead,
];

const OPERATIONS: Permission[] = [
  P.propertyRead,
  P.unitRead,
  P.unitManage,
  P.calendarRead,
  P.calendarManage,
  P.bookingRead,
  P.bookingCreate,
  P.bookingUpdate,
  P.bookingCancel,
  P.bookingCheckin,
  P.bookingCheckout,
  P.guestRead,
  P.guestManage,
  P.folioRead,
  P.folioCharge,
  P.paymentRead,
  P.paymentRecord,
  P.refundRequest,
  P.housekeepingRead,
  P.housekeepingManage,
  P.workOrderRead,
  P.workOrderCreate,
  P.workOrderManage,
  P.userRead,
];

export interface SeedRole {
  name: string;
  permissions: Permission[];
  maxRefundMinor: bigint | null;
  maxDiscountPct: string | null;
}

export const SEED_ROLES: SeedRole[] = [
  {
    name: 'Super Admin',
    permissions: ALL_PERMISSIONS,
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
  {
    name: 'Finance Manager',
    permissions: [
      ...READ_ONLY,
      P.refundApprove,
      P.refundRequest,
      P.ledgerPost,
      P.ledgerAdjust,
      P.invoiceManage,
      P.periodClose,
    ],
    maxRefundMinor: 1_000_000n,
    maxDiscountPct: null,
  },
  {
    name: 'Revenue Manager',
    permissions: [
      P.propertyRead,
      P.unitRead,
      P.rateRead,
      P.rateUpdate,
      P.feeManage,
      P.taxManage,
      P.policyManage,
      P.promoManage,
      P.calendarRead,
      P.bookingRead,
      P.reportRead,
      P.reportFinance,
    ],
    maxRefundMinor: null,
    maxDiscountPct: '20.00',
  },
  {
    name: 'Property Manager',
    permissions: [...OPERATIONS, P.refundApprove],
    maxRefundMinor: 50_000n,
    maxDiscountPct: '10.00',
  },
  {
    name: 'Front Desk',
    permissions: [
      ...OPERATIONS.filter(
        (permission) =>
          permission !== P.refundRequest &&
          permission !== P.workOrderManage &&
          permission !== P.unitManage,
      ),
      P.bookingDiscount,
    ],
    maxRefundMinor: null,
    maxDiscountPct: '5.00',
  },
  {
    name: 'Housekeeping Supervisor',
    permissions: [
      P.propertyRead,
      P.unitRead,
      P.bookingRead,
      P.housekeepingRead,
      P.housekeepingManage,
      P.workOrderRead,
      P.workOrderCreate,
      P.workOrderManage,
    ],
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
  {
    name: 'Housekeeping Staff',
    permissions: [
      P.propertyRead,
      P.unitRead,
      P.housekeepingRead,
      P.housekeepingManage,
      P.workOrderRead,
      P.workOrderCreate,
    ],
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
  {
    name: 'Maintenance',
    permissions: [
      P.propertyRead,
      P.unitRead,
      P.workOrderRead,
      P.workOrderCreate,
      P.workOrderManage,
    ],
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
  {
    name: 'Auditor',
    permissions: READ_ONLY,
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
  {
    name: 'Guest',
    permissions: [P.selfBookingRead, P.selfProfileManage],
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
  {
    name: 'API Client',
    permissions: [P.apiRead, P.apiWrite, P.propertyRead, P.unitRead, P.calendarRead, P.bookingRead],
    maxRefundMinor: null,
    maxDiscountPct: null,
  },
];

export const SEED_DEFAULTS = {
  tenantId: '01900000-0000-7000-8000-000000000001',
  companyId: '01900000-0000-7000-8000-000000000002',
  adminId: '01900000-0000-7000-8000-000000000003',
  tenantName: 'Stayhub',
  companyLegalName: 'Stayhub Ltd',
  adminEmail: 'admin@stayhub.local',
  adminName: 'Stayhub Admin',
  adminPassword: 'ChangeMe!123',
} as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertUuid(value: string, label: string): string {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`${label} must be a UUID, received "${value}".`);
  }
  return value;
}
