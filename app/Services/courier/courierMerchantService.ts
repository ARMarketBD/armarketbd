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

/** Lets shipments that were blocked by the seller's registration be sent. */
async function releaseShipments(sellerId: string): Promise<void> {
  await database
    .prepare(
      `UPDATE courier_shipments SET status = 'pending', next_run_at = ?, last_error = NULL, error_code = NULL
       WHERE seller_id = ? AND status = 'failed' AND error_code IN ('seller_not_registered', 'pickup_thana_unmatched')`
    )
    .run(new Date().toISOString(), sellerId);
}

async function update(id: string, fields: Record<string, string | number | null>): Promise<void> {
  const values = { ...fields, updated_at: new Date().toISOString() };
  await database
    .prepare(`UPDATE courier_merchants SET ${Object.keys(values).map((name) => `${name} = ?`).join(', ')} WHERE id = ?`)
    .run(...Object.values(values), id);
}

export async function registerSeller(row: CourierMerchant): Promise<void> {
  const seller = await db.findUserById(row.seller_id);
  const claimed = await database
    .prepare(
      `UPDATE courier_merchants SET attempts = attempts + 1, next_run_at = NULL, updated_at = ?
       WHERE id = ? AND status = 'pending' AND merchant_code IS NULL AND next_run_at IS NOT NULL`
    )
    .run(new Date().toISOString(), row.id) as { changes?: number };
  if (!claimed.changes) return;

  try {
    const area = await findCourierArea(row.pickup_district || '', row.pickup_thana || '');
    if (!area) throw new CourierError('invalid', `Match the thana "${row.pickup_thana}" to a Paperfly thana first.`);
    const { payout } = await getCourierConfig();
    if (!payout.mode || !payout.accountNumber || !payout.bankName || !payout.bankBranch) {
      throw new CourierError('invalid', 'Add the payout method, account number, bank name and branch in the courier settings.');
    }
    const { merchantCode } = await (await getCourierClient()).registerMerchant({
      merchantName: String(seller?.store_name || seller?.name || 'AR Market seller'),
      productNature: row.product_nature || 'General',
      pickup: {
        name: row.contact_name || '',
        phone: row.contact_phone || '',
        address: row.pickup_address || '',
        ...area,
      },
      payout,
    });
    // The seller may have saved a new address while Paperfly was answering.
    const latest = await getCourierMerchant(row.seller_id);
    const pickupChanged = PICKUP_FIELDS.some((field) => latest?.[field] !== row[field]);
    await update(row.id, {
      ...(pickupChanged ? { pickup_changed: 1 } : {}),
      status: merchantCode ? 'registered' : 'needs_code',
      merchant_code: merchantCode,
      registered_at: new Date().toISOString(),
      last_error: merchantCode ? null : 'Paperfly registered this seller but returned no merchant code. Enter the code from the Paperfly panel.',
    });
    if (merchantCode) await releaseShipments(row.seller_id);
  } catch (err: any) {
    const kind = err instanceof CourierError ? err.kind : 'invalid';
    const attempts = row.attempts + 1;
    if (kind === 'temporary' && attempts < MAX_ATTEMPTS) {
      await update(row.id, { last_error: err.message, next_run_at: new Date(Date.now() + RETRY_DELAYS_MS[attempts - 1]).toISOString() });
      return;
    }
    await update(row.id, {
      status: 'failed',
      // Marks a registration that may exist, so it is never repeated automatically.
      registered_at: kind === 'uncertain' ? new Date().toISOString() : null,
      last_error:
        kind === 'uncertain'
          ? `${err.message} The seller may already be registered. Check the Paperfly panel, then enter the code or retry.`
          : err instanceof CourierError
            ? err.message
            : 'The registration failed.',
    });
    if (!(err instanceof CourierError)) console.error('Courier registration error:', err?.name);
  }
}

/** Registers approved sellers whose pickup details are complete. */
export async function processSellerRegistrations(limit = 10): Promise<void> {
  if (!(await getCourierConfig()).enabled) return;
  // A claimed row without a result means the server stopped during the request.
  await database
    .prepare(
      `UPDATE courier_merchants
       SET status = 'failed', registered_at = updated_at,
           last_error = 'The registration was interrupted. Check the Paperfly panel, then enter the code or retry.'
       WHERE status = 'pending' AND next_run_at IS NULL AND attempts > 0 AND updated_at < ?`
    )
    .run(new Date(Date.now() - 10 * 60_000).toISOString());
  const due = await database
    .prepare(
      `SELECT * FROM courier_merchants
       WHERE provider = ? AND status = 'pending' AND next_run_at <= ? ORDER BY next_run_at`
    )
    .all(COURIER_PROVIDER, new Date().toISOString()) as unknown as CourierMerchant[];
  const approved = (await filterAsync(due, async (row) => (await db.findUserById(row.seller_id))?.seller_status === 'approved')).slice(0, limit);
  for (const row of approved) await registerSeller(row);
}

export async function listCourierMerchants(status?: string) {
  const rows = await database
    .prepare(
      `SELECT * FROM courier_merchants WHERE provider = ? ${status ? 'AND status = ?' : ''}
       ORDER BY CASE status WHEN 'failed' THEN 0 WHEN 'needs_code' THEN 1 WHEN 'pending' THEN 2 ELSE 3 END, updated_at DESC`
    )
    .all(COURIER_PROVIDER, ...(status ? [status] : [])) as unknown as CourierMerchant[];
  const withDetails = new Set(
    (await database.prepare('SELECT seller_id FROM courier_merchants WHERE provider = ?').all(COURIER_PROVIDER) as any[]).map((r) => r.seller_id)
  );
  const sellers = db.getAllUsers().filter((user) => user.role === 'seller' && user.seller_status === 'approved');
  return {
    merchants: await mapAsync(rows, async (row) => {
      const seller = await db.findUserById(row.seller_id);
      return { ...row, seller_name: seller?.store_name || seller?.name || row.seller_id, seller_status: seller?.seller_status };
    }),
    missing_details: sellers
      .filter((seller) => !withDetails.has(seller.id))
      .map((seller) => ({ seller_id: seller.id, seller_name: seller.store_name || seller.name })),
  };
}

export async function retrySellerRegistration(sellerId: string): Promise<void> {
  return database.transaction(async () => {
    const row = await getCourierMerchant(sellerId);
    if (!row) throw new CourierSettingsError('The seller has not added pickup details yet.');
    if (row.status !== 'failed') throw new CourierSettingsError('Only a failed registration can be tried again.');
    await update(row.id, { status: 'pending', attempts: 0, registered_at: null, last_error: null, next_run_at: new Date().toISOString() });
  });
}

export async function setSellerMerchantCode(sellerId: string, merchantCode: unknown): Promise<void> {
  return database.transaction(async () => {
    const row = await getCourierMerchant(sellerId);
    const code = String(merchantCode ?? '').trim();
    if (!row) throw new CourierSettingsError('The seller has not added pickup details yet.');
    if (!/^[\w-]{3,60}$/.test(code)) throw new CourierSettingsError('Enter the merchant code from the Paperfly panel.');
    const other = await database.prepare('SELECT seller_id FROM courier_merchants WHERE merchant_code = ? AND id <> ?').get(code, row.id);
    if (other) throw new CourierSettingsError('Another seller already uses this merchant code.');
    await update(row.id, {
      status: 'registered',
      merchant_code: code,
      registered_at: row.registered_at || new Date().toISOString(),
      last_error: null,
    });
    await releaseShipments(sellerId);
  });
}
