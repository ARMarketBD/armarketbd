/**
 * What a courier integration must provide. Paperfly is the only one today; another
 * courier can be added by implementing CourierClient.
 */
export type CourierErrorKind =
  /** The courier refused the data. Sending it again will not help until it is corrected. */
  | 'invalid'
  /** The username, password or API key was refused. */
  | 'auth'
  /** The request certainly did not reach the courier, so it is safe to try again. */
  | 'temporary'
  /** The courier may have processed the request. Check before sending it again. */
  | 'uncertain';

export class CourierError extends Error {
  constructor(
    readonly kind: CourierErrorKind,
    message: string
  ) {
    super(message);
    this.name = 'CourierError';
  }
}

export interface CourierAddress {
  name: string;
  phone: string;
  address: string;
  district: string;
  thana: string;
}

export interface CourierMerchantInput {
  merchantName: string;
  productNature: string;
  pickup: CourierAddress;
  payout: { mode: string; accountName: string; accountNumber: string; bankName: string; bankBranch: string; routingNumber: string };
}

export interface CourierOrderInput {
  merchantCode: string;
  orderRef: string;
  /** Leave out when the parcel is picked up from the merchant's registered address. */
  pickup: CourierAddress | null;
  customer: CourierAddress;
  productSize: string;
  productBrief: string;
  deliveryOption: string;
  collectAmount: number;
  weightKg: number;
}

export type CourierEventType =
  | 'picked'
  | 'in_transit'
  | 'received_at_point'
  | 'out_for_delivery'
  | 'delivered'
  | 'returned'
  | 'partial'
  | 'on_hold'
  | 'closed';

export interface CourierEvent {
  type: CourierEventType;
  message: string;
  /** Null when the courier gives no time for the event. */
  occurredAt: string | null;
}

export interface CourierClient {
  /** The code is null when the courier accepts the merchant but does not return a code. */
  registerMerchant(input: CourierMerchantInput): Promise<{ merchantCode: string | null }>;
  submitOrder(input: CourierOrderInput): Promise<{ trackingNumber: string }>;
  /** Returns null when the courier does not know the order. */
  trackOrder(orderRef: string, merchantCode: string): Promise<CourierEvent[] | null>;
  cancelOrder(orderRef: string, merchantCode: string): Promise<void>;
}
