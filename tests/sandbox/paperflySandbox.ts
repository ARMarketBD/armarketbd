import type http from 'node:http';
import { Reply, SandboxServer } from './server';

/** Made-up credentials that only this sandbox accepts. */
export const PAPERFLY_SANDBOX_LOGIN = { username: 'sandbox-merchant', password: 'sandbox-password', api_key: 'sandbox-paperfly-key' };
export const PAPERFLY_SANDBOX_MERCHANT = 'M-1-SANDBOX';
export const PAPERFLY_SANDBOX_AREAS = ['Dhanmondi', 'Banani', 'Badda', 'Mirpur', 'Uttara'].map((thana) => ({ district: 'Dhaka', thana }));

const STEPS = {
  picked: ['Pick', 'Order has been picked'],
  in_transit: ['inTransit', 'Order is in the processing'],
  received_at_point: ['ReceivedAtPoint', 'Order has been received at point'],
  out_for_delivery: ['PickedForDelivery', 'Picked for delivery'],
  delivered: ['Delivered', 'Order has been delivered'],
  returned: ['Returned', 'Order has been returned'],
  partial: ['Partial', 'Order has been partially delivered'],
  closed: ['close', 'Order is closed'],
} as const;
export type PaperflyStep = keyof typeof STEPS;

interface SandboxOrder {
  request: Record<string, string>;
  tracking: string;
  cancelled: boolean;
  status: Record<string, string>;
}

/** Behaves as Paperfly's four API documents describe. */
export class PaperflySandbox extends SandboxServer {
  merchants = new Map<string, Record<string, string>>();
  orders = new Map<string, SandboxOrder>();
  /** The documents show no merchant code in the registration answer, so both cases can be tested. */
  returnsMerchantCode = true;

  protected clear(): void {
    this.merchants.clear();
    this.orders.clear();
    this.returnsMerchantCode = true;
  }

  /** Moves a parcel forward, as the courier would. */
  progress(orderRef: string, step: PaperflyStep, time = '2026-06-01 10:00:00'): void {
    const order = this.orders.get(orderRef);
    if (!order) throw new Error(`Unknown sandbox order ${orderRef}`);
    const [field, message] = STEPS[step];
    order.status[field] = message;
    order.status[`${field}Time`] = time;
  }

  protected control(path: string, body: any): unknown {
    if (path === 'progress') this.progress(body.order, body.step, body.time);
    else if (path === 'reset') this.reset();
    else return { merchants: [...this.merchants], orders: [...this.orders].map(([ref, order]) => ({ ref, ...order })) };
    return undefined;
  }

  protected handle(path: string, body: Record<string, string>, headers: http.IncomingHttpHeaders): Reply {
    const { username, password, api_key: key } = PAPERFLY_SANDBOX_LOGIN;
    const login = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    const refuse = (message: string, status = 400): Reply => ({ status, body: { error: { message }, response_code: status } });
    if (headers.authorization !== login || headers.paperflykey !== key) return refuse('Unauthorized', 401);
    const missing = (...fields: string[]) => fields.filter((field) => !String(body[field] ?? '').trim());
    const knows = (district: string, thana: string) =>
      PAPERFLY_SANDBOX_AREAS.some((area) => area.district === district && area.thana === thana);
    const knowsMerchant = body.merchantCode === PAPERFLY_SANDBOX_MERCHANT || this.merchants.has(body.merchantCode);

    if (path === '/MerchantRegistration') {
      const empty = missing('merchant_name', 'product_nature', 'address', 'thana', 'district', 'contact_number', 'account_number', 'bank_name', 'bank_branch', 'payment_mode');
      if (empty.length > 0) return refuse(`Missing ${empty.join(', ')}`);
      if (!knows(body.district, body.thana)) return refuse('Thana does not match');
      if (!['beftn', 'cash', 'bkash', 'rocket', 'nagad'].includes(body.payment_mode)) return refuse('Invalid payment_mode');
      const code = `M-1-${5000 + this.merchants.size}`;
      this.merchants.set(code, body);
      return {
        body: { success: { message: 'succefully registered', ...(this.returnsMerchantCode ? { merchantCode: code } : {}) }, response_code: 200 },
      };
    }

    if (!knowsMerchant) return refuse('Invalid merchantCode');
    if (path === '/NewOrderUpload') {
      const empty = missing('merOrderRef', 'productSizeWeight', 'packagePrice', 'deliveryOption', 'custname', 'custaddress', 'customerDistrict', 'custPhone');
      if (empty.length > 0) return refuse(`Missing ${empty.join(', ')}`);
      if (!knows(body.customerDistrict, body.customerThana)) return refuse('Customer thana does not match');
      if (body.pickMerchantAddress && !knows(body.pickMerchantDistrict, body.pickMerchantThana)) return refuse('Pickup thana does not match');
      if (!['standard', 'large', 'special'].includes(body.productSizeWeight)) return refuse('Invalid productSizeWeight');
      if (!['regular', 'express'].includes(body.deliveryOption)) return refuse('Invalid deliveryOption');
      if (!/^01\d{9}$/.test(body.custPhone)) return refuse('Invalid custPhone');
      if (!/^\d+(\.\d+)?$/.test(body.packagePrice)) return refuse('Invalid packagePrice');
      if (this.orders.has(body.merOrderRef)) return refuse('merOrderRef already exists');
      const tracking = `010626-1714-A3-A${this.orders.size + 1}`;
      this.orders.set(body.merOrderRef, { request: body, tracking, cancelled: false, status: {} });
      return { body: { success: { message: 'successfully inserted', tracking_number: tracking }, response_code: 200 } };
    }

    const order = this.orders.get(path === '/API-Order-Tracking' ? body.ReferenceNumber : body.order_id);
    if (!order || order.request.merchantCode !== body.merchantCode) return refuse('Order not found');
    if (path === '/API-Order-Tracking') {
      const blank = Object.fromEntries(Object.values(STEPS).flatMap(([field]) => [[field, ''], [`${field}Time`, '']]));
      return {
        body: { success: { message: 'success', trackingStatus: [{ ...blank, onHoldSchedule: '', ...order.status }] }, response_code: 200 },
      };
    }
    if (path === '/api/v1/cancel-order') {
      if (order.cancelled) return refuse('Order already cancelled');
      if (order.status.Delivered) return refuse('Order is already delivered');
      order.cancelled = true;
      return { body: { success: { message: 'successfully cancelled', 'response_code ': '200' } } };
    }
    return refuse('Unknown API', 404);
  }
}
