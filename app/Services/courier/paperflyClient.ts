import {
  CourierClient,
  CourierError,
  CourierEvent,
  CourierEventType,
  CourierMerchantInput,
  CourierOrderInput,
} from './types';

export const PAPERFLY_DEFAULT_URL = 'https://api.paperfly.com.bd';

export interface PaperflyCredentials {
  baseUrl: string;
  username: string;
  password: string;
  apiKey: string;
}

const TIMEOUT_MS = 15_000;
/** Failures that happen before a connection exists, so Paperfly received nothing. */
const NOT_SENT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']);

/** In the order Paperfly reports them: [field, our event, time field]. */
const TRACKING_FIELDS: Array<[string, CourierEventType, string]> = [
  ['Pick', 'picked', 'PickTime'],
  ['inTransit', 'in_transit', 'inTransitTime'],
  ['ReceivedAtPoint', 'received_at_point', 'ReceivedAtPointTime'],
  ['PickedForDelivery', 'out_for_delivery', 'PickedForDeliveryTime'],
  ['Delivered', 'delivered', 'DeliveredTime'],
  ['Returned', 'returned', 'ReturnedTime'],
  ['Partial', 'partial', 'PartialTime'],
  ['onHoldSchedule', 'on_hold', ''],
  ['close', 'closed', 'closeTime'],
];

/** Paperfly sends Bangladesh time without a zone, such as "2019-12-04 04:21:25". */
export function parsePaperflyTime(value: unknown): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(String(value || '').trim());
  if (!match) return null;
  const date = new Date(`${match[1]}T${match[2]}+06:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Finds the courier's explanation in the different shapes an error can have. */
function readErrorText(data: any): string {
  for (const value of [data?.error?.message, data?.error, data?.errors, data?.message, data?.success?.message]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (Array.isArray(value) && value.length > 0) return value.map(String).join(', ');
  }
  return '';
}

/** True when Paperfly does not know the order. A refused merchant code says nothing about the order. */
function isOrderNotFound(message: string): boolean {
  if (/merchant/i.test(message) && !/order|reference|data|record/i.test(message)) return false;
  return /not? .*(found|exist|valid)|no (order|data|record)|invalid (order|reference)/i.test(message);
}

function localPhone(phone: string): string {
  return String(phone || '').replace(/\D/g, '').replace(/^880/, '0');
}

export function createPaperflyClient(credentials: PaperflyCredentials): CourierClient {
  /** Keeps credentials, phone numbers and long personal details out of saved errors. */
  const safe = (text: string): string => {
    let result = text;
    for (const secret of [credentials.password, credentials.apiKey, credentials.username]) {
      if (secret) result = result.split(secret).join('[REDACTED]');
    }
    return result.replace(/\d{7,}/g, '[REDACTED]').slice(0, 200);
  };

  const post = async (path: string, body: Record<string, unknown>): Promise<any> => {
    let res: Response;
    let text: string;
    try {
      res = await fetch(`${credentials.baseUrl.replace(/\/+$/, '')}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`,
          Paperflykey: credentials.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await res.text();
    } catch (err: any) {
      const code = String(err?.cause?.code || err?.code || '');
      if (NOT_SENT_CODES.has(code)) throw new CourierError('temporary', 'Could not connect to Paperfly.');
      throw new CourierError('uncertain', 'Paperfly did not answer in time.');
    }

    let data: any = null;
    try {
      data = JSON.parse(text);
    } catch {
      // Handled below.
    }
    const reason = safe(readErrorText(data));
    if (res.status === 401 || res.status === 403) {
      throw new CourierError('auth', 'Paperfly refused the username, password or API key.');
    }
    if (res.status === 429) throw new CourierError('temporary', 'Paperfly is receiving too many requests.');
    if (res.status >= 500) throw new CourierError('uncertain', `Paperfly has a problem (HTTP ${res.status}).`);
    if (!data || typeof data !== 'object') {
      throw new CourierError('uncertain', `Paperfly sent a response that could not be read (HTTP ${res.status}).`);
    }
    const bodyCode = String(data.response_code ?? data.success?.response_code ?? data.success?.['response_code '] ?? '200');
    if (!res.ok || !data.success || data.error || bodyCode !== '200') {
      const isAuth = /unauthori[sz]ed|invalid (credential|key|user|password)|authentication/i.test(reason);
      throw new CourierError(isAuth ? 'auth' : 'invalid', reason || `Paperfly refused the request (HTTP ${res.status}).`);
    }
    return data;
  };

  return {
    async registerMerchant(input: CourierMerchantInput) {
      const data = await post('/MerchantRegistration', {
        merchant_name: input.merchantName,
        product_nature: input.productNature,
        address: input.pickup.address,
        thana: input.pickup.thana,
        district: input.pickup.district,
        website: '',
        facebook: '',
        company_phone: localPhone(input.pickup.phone),
        contact_name: input.pickup.name,
        designation: '',
        contact_number: localPhone(input.pickup.phone),
        email: '',
        account_name: input.payout.accountName,
        account_number: input.payout.accountNumber,
        bank_name: input.payout.bankName,
        bank_branch: input.payout.bankBranch,
        routing_number: input.payout.routingNumber,
        payment_mode: input.payout.mode,
      });
      // The documentation shows no code in the response, so accept the likely names and allow none.
      const code = [data.success?.merchantCode, data.success?.merchant_code, data.merchantCode, data.merchant_code].find(Boolean);
      return { merchantCode: code ? String(code).trim() : null };
    },

    async submitOrder(input: CourierOrderInput) {
      const data = await post('/NewOrderUpload', {
        merchantCode: input.merchantCode,
        merOrderRef: input.orderRef,
        // This marketplace uses the main merchant's registered Paperfly premises.
        // Paperfly's main-merchant example requires all child-merchant pickup fields blank.
        pickMerchantName: '',
        pickMerchantAddress: '',
        pickMerchantThana: '',
        pickMerchantDistrict: '',
        pickupMerchantPhone: '',
        productSizeWeight: input.productSize,
        productBrief: input.productBrief,
        packagePrice: String(input.collectAmount),
        deliveryOption: input.deliveryOption,
        custname: input.customer.name,
        custaddress: input.customer.address,
        customerThana: input.customer.thana,
        customerDistrict: input.customer.district,
        custPhone: localPhone(input.customer.phone),
        max_weight: String(input.weightKg),
      });
      const trackingNumber = String(data.success?.tracking_number || '').trim();
      if (!trackingNumber) throw new CourierError('uncertain', 'Paperfly accepted the order without a tracking number.');
      return { trackingNumber };
    },

    async trackOrder(orderRef: string, merchantCode: string) {
      let data: any;
      try {
        data = await post('/API-Order-Tracking', { ReferenceNumber: orderRef, merchantCode });
      } catch (err) {
        if (err instanceof CourierError && err.kind === 'invalid' && isOrderNotFound(err.message)) {
          return null;
        }
        throw err;
      }
      const statuses = data.success?.trackingStatus;
      if (!Array.isArray(statuses)) throw new CourierError('uncertain', 'Paperfly sent tracking data that could not be read.');
      if (statuses.length === 0) return null;
      const events: CourierEvent[] = [];
      for (const entry of statuses) {
        for (const [field, type, timeField] of TRACKING_FIELDS) {
          const message = String(entry?.[field] ?? '').trim();
          if (message) events.push({ type, message: safe(message), occurredAt: timeField ? parsePaperflyTime(entry[timeField]) : null });
        }
      }
      return events;
    },

    async cancelOrder(orderRef: string, merchantCode: string) {
      await post('/api/v1/cancel-order', { order_id: orderRef, merchantCode });
    },
  };
}
