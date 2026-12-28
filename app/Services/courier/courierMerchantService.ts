import { filterAsync, mapAsync } from '../../Support/asyncCollections';
import crypto from 'crypto';
import { database } from '../../../database/drizzle';
import { db } from '../../Repositories/db';
import { isValidBangladeshMobile, normalizeMobileNumber } from '../smsService';
import { COURIER_PROVIDER, CourierSettingsError, getCourierClient, getCourierConfig } from './courierSettingsService';
import { findCourierArea } from './thanaMapService';
import { CourierError } from './types';

const MAX_ATTEMPTS = 5;
const PICKUP_FIELDS = ['contact_name', 'contact_phone', 'pickup_address', 'pickup_district', 'pickup_thana'] as const;
export const RETRY_DELAYS_MS = [1, 5, 15, 60, 240].map((minutes) => minutes * 60_000);

/**
 * pending: waiting for details, seller approval or the next attempt
 * needs_code: Paperfly accepted the seller, but an admin must enter the merchant code
 */
export type MerchantStatus = 'pending' | 'registered' | 'failed' | 'needs_code';

export interface CourierMerchant {
  id: string;
  seller_id: string;
  merchant_code: string | null;
  product_nature: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  pickup_address: string | null;
  pickup_district: string | null;
  pickup_thana: string | null;
  pickup_changed: number;
  status: MerchantStatus;
  attempts: number;
  next_run_at: string | null;
  last_error: string | null;
  registered_at: string | null;
}

export async function getCourierMerchant(sellerId: string): Promise<CourierMerchant | undefined> {
  return await database
    .prepare('SELECT * FROM courier_merchants WHERE provider = ? AND seller_id = ?')
    .get(COURIER_PROVIDER, sellerId) as unknown as CourierMerchant | undefined;
}

/** The pickup details a seller may see and edit. */
export async function getPickupDetails(sellerId: string) {
  const row = await getCourierMerchant(sellerId);
  return {
    contact_name: row?.contact_name || '',
    contact_phone: row?.contact_phone || '',
    pickup_address: row?.pickup_address || '',
    pickup_district: row?.pickup_district || '',
    pickup_thana: row?.pickup_thana || '',
    product_nature: row?.product_nature || '',
    is_complete: Boolean(row?.pickup_address),
  };
}

export async function savePickupDetails(sellerId: string, input: Record<string, unknown>) {
  return database.transaction(async () => {
    const seller = await db.findUserById(sellerId);
    if (!seller || seller.role !== 'seller') throw new CourierSettingsError('Seller not found.');
    const read = (field: string, label: string, max: number) => {
      const value = String(input[field] ?? '').trim();
      if (!value) throw new CourierSettingsError(`${label} is required.`);
      if (value.length > max) throw new CourierSettingsError(`${label} must be ${max} characters or fewer.`);
      return value;
    };
    const details = {
      contact_name: read('contact_name', 'Contact name', 100),
      contact_phone: read('contact_phone', 'Phone number', 20),
      pickup_address: read('pickup_address', 'Pickup address', 300),
      pickup_district: read('pickup_district', 'District', 60),
      pickup_thana: read('pickup_thana', 'Thana', 60),
      product_nature: read('product_nature', 'Product type', 60),
    };
    if (!isValidBangladeshMobile(normalizeMobileNumber(details.contact_phone))) {
      throw new CourierSettingsError('Enter a valid Bangladesh mobile number, such as 01712345678.');
    }
    details.contact_phone = normalizeMobileNumber(details.contact_phone);
    const place = await database
      .prepare(
        `SELECT 1 FROM thanas t JOIN districts d ON d.id = t.district_id
       WHERE t.is_active = 1 AND LOWER(d.name) = LOWER(?) AND LOWER(t.name) = LOWER(?)`
      )
      .get(details.pickup_district, details.pickup_thana);
    if (!place) throw new CourierSettingsError('Choose a district and thana from the list.');

    const existing = await getCourierMerchant(sellerId);
    const now = new Date().toISOString();
    if (!existing) {
      await database
        .prepare(
          `INSERT INTO courier_merchants (id, provider, seller_id, contact_name, contact_phone, pickup_address, pickup_district,
           pickup_thana, product_nature, status, attempts, next_run_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
        )
        .run(crypto.randomUUID(), COURIER_PROVIDER, sellerId, ...Object.values(details), now, now, now);
    } else {
      const isRegistered = existing.status === 'registered' || existing.status === 'needs_code';
      const pickupChanged = PICKUP_FIELDS.some((field) => existing[field] !== details[field]);
      // Paperfly keeps the address from registration, so later orders must carry the new one.
      await database
        .prepare(
          `UPDATE courier_merchants
         SET contact_name = ?, contact_phone = ?, pickup_address = ?, pickup_district = ?, pickup_thana = ?, product_nature = ?,
             pickup_changed = ?, status = ?, attempts = ?, next_run_at = ?, last_error = ?, updated_at = ?
         WHERE id = ?`
        )
        .run(
          ...Object.values(details),
          isRegistered && pickupChanged ? 1 : existing.pickup_changed,
          // A registration that may already exist at Paperfly needs an admin, not another automatic attempt.
          isRegistered || existing.registered_at ? existing.status : 'pending',
          isRegistered ? existing.attempts : 0,
          isRegistered ? existing.next_run_at : now,
          isRegistered || existing.registered_at ? existing.last_error : null,
          now,
          existing.id
        );
      await releaseShipments(sellerId);
    }
    return await getPickupDetails(sellerId);
  });
}

