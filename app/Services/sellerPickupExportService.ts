import { database } from '../../database/drizzle';
import { db } from '../Repositories/db';
import { COURIER_PROVIDER } from './courier/courierSettingsService';

export interface SentShipmentPickupRow {
  order_id: string;
  pickup_address: string;
  pickup_phone: string;
}

/**
 * Returns one row per sent Order/Seller pair. Pickup details are read from the seller's
 * current KYC profile so edits are reflected in the next manual export.
 */
export async function getSentShipmentPickupRows(): Promise<SentShipmentPickupRow[]> {
  const shipments = await database
    .prepare(
      `SELECT order_id, seller_id, MIN(submitted_at) AS submitted_at
       FROM courier_shipments
       WHERE provider = ? AND submitted_at IS NOT NULL
       GROUP BY order_id, seller_id
       ORDER BY submitted_at, order_id`
    )
    .all(COURIER_PROVIDER) as Array<{ order_id: string; seller_id: string; submitted_at: string }>;

  const rows: SentShipmentPickupRow[] = [];
  for (const shipment of shipments) {
    const seller = await db.findUserById(shipment.seller_id);
    rows.push({
      order_id: shipment.order_id,
      pickup_address: String(seller?.kyc_data?.pickup_address || ''),
      // Export Bangladesh numbers in the courier-friendly local format, not +880 international form.
      pickup_phone: String(seller?.kyc_data?.pickup_phone || '').replace(/^\+880/, '0'),
    });
  }
  return rows;
}
