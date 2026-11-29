export type CommissionFreeDurationUnit = 'days' | 'months';

export interface CommissionFreeWindow {
  start_at: string;
  end_at: string;
  duration_value: number;
  duration_unit: CommissionFreeDurationUnit;
}

export interface CommissionFreeSellerFields {
  commission_free_start_at?: string | null;
  commission_free_end_at?: string | null;
  commission_free_duration_value?: number | null;
  commission_free_duration_unit?: CommissionFreeDurationUnit | string | null;
}

export interface CommissionFreeStatus {
  hasWindow: boolean;
  isActive: boolean;
  isExpired: boolean;
  remainingDays: number;
  remainingHours: number;
  remainingMs: number;
  startAt: string | null;
  endAt: string | null;
  inclusiveEndAt: string | null;
  durationValue: number | null;
  durationUnit: CommissionFreeDurationUnit | null;
  durationLabel: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export function normalizeCommissionFreeUnit(unit: unknown): CommissionFreeDurationUnit {
  return String(unit || '').trim().toLowerCase() === 'months' ? 'months' : 'days';
}

export function normalizeCommissionFreeDuration(value: unknown, fallback = 30): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

/**
 * Computes the immutable Commission-Free Period [start_at, end_at) from a seller's
 * account creation timestamp.
 *
 * - Days: exact N * 24 hours from start (e.g., Dec 1 00:00 + 30 days covers Dec 1–Dec 30;
 *   normal commission activates Dec 31 00:00).
 * - Months: calendar-accurate N months using UTC components with end-of-month clamping.
 */
export function computeCommissionFreeWindow(
  startIso: string | number | Date,
  durationValue: number,
  durationUnit: CommissionFreeDurationUnit | string
): CommissionFreeWindow {
  const startDate = new Date(startIso);
  const startMs = Number.isFinite(startDate.getTime()) ? startDate.getTime() : Date.now();
  const safeStart = new Date(startMs);
  const safeValue = normalizeCommissionFreeDuration(durationValue, 30);
  const safeUnit = normalizeCommissionFreeUnit(durationUnit);

  let endMs: number;
  if (safeUnit === 'months') {
    const startYear = safeStart.getUTCFullYear();
    const startMonth = safeStart.getUTCMonth();
    const totalMonths = startMonth + safeValue;
    const targetYear = startYear + Math.floor(totalMonths / 12);
    const targetMonth = totalMonths % 12;
    const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(safeStart.getUTCDate(), maxDay);
    endMs = Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      safeStart.getUTCHours(),
      safeStart.getUTCMinutes(),
      safeStart.getUTCSeconds(),
      safeStart.getUTCMilliseconds()
    );
  } else {
    endMs = startMs + safeValue * DAY_MS;
  }

  return {
    start_at: safeStart.toISOString(),
    end_at: new Date(endMs).toISOString(),
    duration_value: safeValue,
    duration_unit: safeUnit,
  };
}

/**
 * Evaluates a seller's Commission-Free status at a given timestamp (defaults to now).
 * Intentionally relies strictly on stored start/end timestamps — account suspension,
 * locks, or inactive states NEVER pause or extend the period.
 */
export function getCommissionFreeStatus(
  seller?: CommissionFreeSellerFields | null,
  atTimestamp?: string | number | Date
): CommissionFreeStatus {
  const startRaw = seller?.commission_free_start_at;
  const endRaw = seller?.commission_free_end_at;
  if (!startRaw || !endRaw) {
    return {
      hasWindow: false,
      isActive: false,
      isExpired: false,
      remainingDays: 0,
      remainingHours: 0,
      remainingMs: 0,
      startAt: null,
      endAt: null,
      inclusiveEndAt: null,
      durationValue: null,
      durationUnit: null,
      durationLabel: null,
    };
  }

  const startMs = new Date(startRaw).getTime();
  const endMs = new Date(endRaw).getTime();
  const refMs = atTimestamp !== undefined ? new Date(atTimestamp).getTime() : Date.now();

  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || !Number.isFinite(refMs)) {
    return {
      hasWindow: false,
      isActive: false,
      isExpired: false,
      remainingDays: 0,
      remainingHours: 0,
      remainingMs: 0,
      startAt: null,
      endAt: null,
      inclusiveEndAt: null,
      durationValue: null,
      durationUnit: null,
      durationLabel: null,
    };
  }

  const isActive = refMs >= startMs && refMs < endMs;
  const isExpired = refMs >= endMs;
  const remainingMs = isActive ? Math.max(0, endMs - refMs) : 0;
  const remainingDays = isActive ? Math.max(1, Math.ceil(remainingMs / DAY_MS)) : 0;
  const remainingHours = isActive ? Math.max(1, Math.ceil(remainingMs / HOUR_MS)) : 0;

  const unit = seller?.commission_free_duration_unit
    ? normalizeCommissionFreeUnit(seller.commission_free_duration_unit)
    : null;
  const val =
    seller?.commission_free_duration_value && Number(seller.commission_free_duration_value) > 0
      ? Math.floor(Number(seller.commission_free_duration_value))
      : null;
  const durationLabel =
    val && unit ? `${val} ${unit === 'months' ? (val === 1 ? 'Month' : 'Months') : val === 1 ? 'Day' : 'Days'}` : null;

  return {
    hasWindow: true,
    isActive,
    isExpired,
    remainingDays,
    remainingHours,
    remainingMs,
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    inclusiveEndAt: new Date(endMs - 1).toISOString(),
    durationValue: val,
    durationUnit: unit,
    durationLabel,
  };
}

/**
 * Returns true if an order placed at `orderPlacedAt` falls inside the seller's
 * permanently stored Commission-Free Period [start_at, end_at).
 */
export function isOrderInCommissionFreeWindow(
  seller?: CommissionFreeSellerFields | null,
  orderPlacedAt?: string | number | Date
): boolean {
  const status = getCommissionFreeStatus(seller, orderPlacedAt ?? Date.now());
  return status.isActive;
}
