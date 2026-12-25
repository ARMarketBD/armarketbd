import { forEachAsync } from '../Support/asyncCollections';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { APP_URL } from '../../config/app';
import { db, Order } from '../Repositories/db';
import { database } from '../../database/drizzle';
import {
  claimCallEvent,
  createCallLog,
  findCall,
  latestCallForOrder,
  listOpenCalls,
  OPEN_CALL_STATUSES,
  releaseCallEvent,
  updateCall,
  CallLog,
  CallStatus,
} from './callLogService';
import { isSameGateway, validateExternalGatewayUrl } from './communicationSettingsService';
import {
  decryptSecret as decryptStoredKey,
  encryptSecret,
  isEncryptedSecret,
  maskPhoneNumber,
  scrubSensitiveText,
} from './cryptoService';
import { dispatchOrderStatusNotifications } from './notificationDispatchService';
import { isValidBangladeshMobile, normalizeMobileNumber } from './smsService';

function isSyntheticOrTestOrderId(orderId?: string): boolean {
  const upper = String(orderId || '').trim().toUpperCase();
  return (
    !upper ||
    upper.startsWith('ORD-TEST') ||
    upper.startsWith('SIM-') ||
    upper.startsWith('DUMMY-') ||
    upper.startsWith('FAKE-') ||
    upper.startsWith('TEST-') ||
    upper.includes('MOCK')
  );
}

/** After these, a phone call must not change the order any more. */
const DECIDED_STATUSES = [
  'confirmed',
  'packing',
  'import_processing',
  'awaiting_bangladesh_shipment',
  'ready_for_shipment',
  'ready_for_bangladesh_delivery',
  'shipped',
  'delivered',
  'completed',
  'cancelled',
  'rejected',
  'returned',
  'rto',
];

function isAwaitingConfirmation(o: Order): boolean {
  return (
    !DECIDED_STATUSES.includes(String(o.status || '').toLowerCase()) &&
    !['confirmed', 'cancelled'].includes(String(o.ivr_status || '').toLowerCase())
  );
}

function isWaitingForAdvance(o: Order): boolean {
  return (
    o.status === 'pending_for_advance' ||
    o.ivr_status === 'pending_advance_verification' ||
    Boolean(o.requires_advance && o.payment_status === 'advance_pending')
  );
}

function isRealOrderEligibleForIvrQueue(o: Order): boolean {
  if (!o || !o.id || isSyntheticOrTestOrderId(o.id)) return false;
  if (!o.buyer_id || String(o.buyer_id).trim() === '') return false;
  if (!Array.isArray(o.items) || o.items.length === 0) return false;
  if (Number(o.total_amount || 0) <= 0) return false;
  const cleanPhone = String(o.buyer_phone || '').replace(/[\s-]/g, '');
  if (cleanPhone.length < 10) return false;

  if (!isAwaitingConfirmation(o) || o.payment_status === 'rejected') return false;

  if (
    o.ivr_status === 'unanswered' ||
    o.ivr_status === 'busy' ||
    o.ivr_status === 'failed' ||
    o.ivr_status === 'manual_review_needed'
  ) {
    return false;
  }

  if (isWaitingForAdvance(o)) return false;

  return true;
}

const SETTINGS_FILE = PLATFORM_SETTINGS_FILE;

/** Earlier versions encrypted the key this way. Kept only to read it; saving uses cryptoService. */
function decryptLegacyKey(cipherText: string): string {
  if (!cipherText.includes(':')) return cipherText;
  try {
    const secret = process.env.PBX_ENCRYPTION_SECRET || 'armarket_bd_secure_pbx_crypto_vault_key_2026_32bytes!';
    const [ivHex, encrypted] = cipherText.split(':');
    const key = crypto.createHash('sha256').update(secret).digest();
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(ivHex, 'hex'));
    return decipher.update(encrypted, 'hex', 'utf8') + decipher.final('utf8');
  } catch {
    return '';
  }
}

function decryptSecret(stored: string): string {
  return isEncryptedSecret(stored) ? decryptStoredKey(stored) : decryptLegacyKey(stored);
}

/**
 * Mask secret key for safe UI display (e.g., "••••••••8829")
 */
export function maskSecret(key: string): string {
  if (!key) return '';
  const plain = decryptSecret(key);
  if (plain.length <= 10) return '••••••••••••';
  return `••••••••${plain.slice(-4)}`;
}

export interface IvrConfig {
  gatewayUrl: string;
  apiAuthKey: string;
  encryptedAuthKey?: string;
  autoRetryPolicy: boolean;
  maxRetries: number;
  retryInterval: number; // in minutes
  supportTransferExt: string;
  autoDistribution: boolean;
  lastUpdated?: string;
}

/** Example values that earlier versions saved as if they were real. */
const EXAMPLE_KEY = 'pbx_live_key_9938a8e104fbd73a8829';
const EXAMPLE_HOST = 'your-pbx-provider.com';

export class IvrSettingsError extends Error {}

const DEFAULT_IVR_CONFIG: IvrConfig = {
  gatewayUrl: '',
  apiAuthKey: '',
  autoRetryPolicy: true,
  maxRetries: 3,
  retryInterval: 15, // standard 15 minutes
  supportTransferExt: '101',
  autoDistribution: true,
};

/**
 * Loads current IP Number & IVR settings with decrypted auth key
 */
export function getIvrSettings(): IvrConfig {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.ipNumberApi) {
        const stored = parsed.ipNumberApi;
        const storedKey = stored.encryptedAuthKey ? decryptSecret(stored.encryptedAuthKey) : String(stored.apiAuthKey || '');
        const rawKey = storedKey === EXAMPLE_KEY || storedKey.includes('•') ? '' : storedKey;
        const storedUrl = String(stored.gatewayUrl || '');

        return {
          gatewayUrl: storedUrl.includes(EXAMPLE_HOST) ? '' : storedUrl,
          apiAuthKey: rawKey,
          encryptedAuthKey: stored.encryptedAuthKey || encryptSecret(rawKey),
          autoRetryPolicy: typeof stored.autoRetryPolicy === 'boolean' ? stored.autoRetryPolicy : DEFAULT_IVR_CONFIG.autoRetryPolicy,
          maxRetries: Number(stored.maxRetries) || DEFAULT_IVR_CONFIG.maxRetries,
          retryInterval: Number(stored.retryInterval) || DEFAULT_IVR_CONFIG.retryInterval,
          supportTransferExt: stored.supportTransferExt || DEFAULT_IVR_CONFIG.supportTransferExt,
          autoDistribution: typeof stored.autoDistribution === 'boolean' ? stored.autoDistribution : DEFAULT_IVR_CONFIG.autoDistribution,
        };
      }
    }
  } catch (err) {
    console.error('Error reading IVR settings from disk:', err);
  }
  return { ...DEFAULT_IVR_CONFIG, encryptedAuthKey: encryptSecret(DEFAULT_IVR_CONFIG.apiAuthKey) };
}

export function isCallingConfigured(settings: IvrConfig = getIvrSettings()): boolean {
  return Boolean(settings.gatewayUrl && settings.apiAuthKey);
}

export function isIvrWebhookReady(): boolean {
  return (process.env.IVR_WEBHOOK_SECRET || '').length >= 32;
}

/** What the admin screens show. */
export function getIvrSettingsView() {
  const settings = getIvrSettings();
  return { ...hideIvrKey(settings), isConfigured: isCallingConfigured(settings), isWebhookReady: isIvrWebhookReady() };
}

/** Settings without the key, for the admin screen and for the shared settings file. */
export function hideIvrKey<T extends Partial<IvrConfig>>(settings: T): Omit<T, 'encryptedAuthKey'> {
  const { encryptedAuthKey, ...rest } = settings;
  const key = String(settings.apiAuthKey || encryptedAuthKey || '');
  return { ...rest, apiAuthKey: key.includes('•') ? key : maskSecret(key) };
}

/**
 * Saves IP Number & IVR settings to disk with strict encryption
 */
export function saveIvrSettings(settings: Partial<IvrConfig>): IvrConfig {
  try {
    const current = getIvrSettings();
    // The screen shows the saved key as dots. Sending that back, or nothing, keeps the saved key.
    const sentKey = String(settings.apiAuthKey || '').trim();
    const plainAuthKey = sentKey && !sentKey.includes('•') ? sentKey : current.apiAuthKey.trim();
    const encryptedKey = encryptSecret(plainAuthKey);

    const gatewayUrl = String(settings.gatewayUrl ?? current.gatewayUrl).trim();
    if (gatewayUrl) {
      try {
        validateExternalGatewayUrl(gatewayUrl, false);
      } catch (err: any) {
        throw new IvrSettingsError(err?.message || 'The gateway address is not valid.');
      }
      if (!gatewayUrl.startsWith('https://')) throw new IvrSettingsError('The gateway address must start with https://.');
      // Otherwise anyone who can edit this screen could send the hidden key to their own server.
      if (plainAuthKey && plainAuthKey !== sentKey && !isSameGateway(gatewayUrl, current.gatewayUrl)) {
        throw new IvrSettingsError('Enter the API key again when you change the gateway address.');
      }
    }

    const updated: IvrConfig = {
      gatewayUrl,
      apiAuthKey: plainAuthKey,
      encryptedAuthKey: encryptedKey,
      autoRetryPolicy: settings.autoRetryPolicy !== undefined ? settings.autoRetryPolicy : current.autoRetryPolicy,
      maxRetries: Math.max(1, Number(settings.maxRetries) || current.maxRetries),
      retryInterval: Math.max(1, Number(settings.retryInterval) || current.retryInterval),
      supportTransferExt: (settings.supportTransferExt || current.supportTransferExt).trim(),
      autoDistribution: settings.autoDistribution !== undefined ? settings.autoDistribution : current.autoDistribution,
      lastUpdated: new Date().toISOString(),
    };

    let allSettings: Record<string, any> = {};
    if (fs.existsSync(SETTINGS_FILE)) {
      try {
        allSettings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
      } catch (_) {
        allSettings = {};
      }
    }

    // Save with encrypted secret key
    allSettings.ipNumberApi = {
      gatewayUrl: updated.gatewayUrl,
      encryptedAuthKey: updated.encryptedAuthKey,
      // Store masked string in apiAuthKey for disk security
      apiAuthKey: maskSecret(updated.apiAuthKey),
      autoRetryPolicy: updated.autoRetryPolicy,
      maxRetries: updated.maxRetries,
      retryInterval: updated.retryInterval,
      supportTransferExt: updated.supportTransferExt,
      autoDistribution: updated.autoDistribution,
      lastUpdated: updated.lastUpdated,
    };

    const dir = path.dirname(SETTINGS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(allSettings, null, 2), 'utf-8');

    return updated;
  } catch (err) {
    if (!(err instanceof IvrSettingsError)) console.error('Error saving IVR settings:', err);
    throw err;
  }
}

export interface CallResult {
  success: boolean;
  /** The provider gave no clear answer, so the phone may have rung. */
  uncertain?: boolean;
  callId?: string;
  message?: string;
  error?: string;
}

const CALL_TIMEOUT_MS = 10_000;

/** Sends one call request. The provider's answer is never shown as a success unless it accepted the call. */
async function requestCall(settings: IvrConfig, call: CallLog, phone: string, order?: Order): Promise<CallResult> {
  const reference = order ? order.id.replace(/^#/, '') : 'TEST';
  const payload = {
    call_id: call.id,
    order_id: order?.id || null,
    customer_phone: phone,
    amount_bdt: Number(order?.grand_total ?? order?.total_amount ?? 0),
    due_amount: Number(order?.due_amount || 0),
    support_extension: settings.supportTransferExt,
    callback_webhook_url: `${APP_URL.replace(/\/+$/, '')}/api/ivr/callback`,
    dtmf_options: { '1': 'confirm', '2': 'cancel', '9': 'transfer' },
    voice_prompts: {
      language: 'en',
      message: order
        ? `Hello, this is a confirmation call from AR Market BD. Press 1 to confirm your order ${reference}, press 2 to cancel, or press 9 to speak with our support team.`
        : 'Hello, this is a test call from AR Market BD. No action is needed.',
    },
  };

  let res: Response;
  try {
    res = await fetch(`${settings.gatewayUrl.replace(/\/+$/, '')}/calls/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiAuthKey}`,
        'X-PBX-Authorization-Key': settings.apiAuthKey,
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch (err: any) {
    const notSent = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT'].includes(String(err?.cause?.code || ''));
    return notSent
      ? { success: false, error: 'Could not connect to the calling provider.' }
      : { success: false, uncertain: true, error: 'The calling provider did not answer in time. The phone may have rung.' };
  }
  const body: any = await res.json().catch(() => null);
  if (!res.ok || !body || body.success === false || body.error) {
    const reason = typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : '';
    const detail = scrubSensitiveText(reason, [settings.apiAuthKey]).replace(/\d{6,}/g, '[REDACTED]').slice(0, 200);
    const uncertain = res.status >= 500 || (res.ok && !body);
    return { success: false, uncertain, error: `The calling provider refused the call (HTTP ${res.status})${detail ? `: ${detail}` : '.'}` };
  }
  const providerId = [body.call_id, body.callId, body.id, body.data?.call_id, body.data?.id].find(Boolean);
  return { success: true, callId: providerId ? String(providerId).slice(0, 120) : undefined };
}

const CALL_IN_PROGRESS = 'A call for this order is already in progress.';

async function placeCall(
  phone: string,
  purpose: CallLog['purpose'],
  order: Order | undefined,
  initiatedBy: string | null
): Promise<CallResult> {
  const settings = getIvrSettings();
  if (!isCallingConfigured(settings)) {
    return { success: false, error: 'Add the calling provider address and key in IP Number API first.' };
  }
  const normalized = normalizeMobileNumber(phone);
  if (!isValidBangladeshMobile(normalized)) return { success: false, error: 'The phone number is not a valid Bangladesh mobile number.' };

  // Checked and saved in one step, before the request, so a second click finds this call and stops.
  const call = await database.transaction(async () => {
    const latest = order && (await latestCallForOrder(order.id));
    if (latest && OPEN_CALL_STATUSES.includes(latest.status)) return null;
    return createCallLog({ direction: 'outbound', purpose, phone: normalized, orderId: order?.id, initiatedBy });
  });
  if (!call) return { success: false, error: CALL_IN_PROGRESS };
  const result = await requestCall(settings, call, normalized, order);
  // A webhook can arrive before this answer. updateCall never moves a call back.
  await updateCall(call.id, {
    status: result.success ? 'initiated' : result.uncertain ? 'unknown' : 'failed',
    providerCallId: result.callId,
    error: result.error || null,
  });
  return { ...result, callId: call.id, message: result.success ? `Calling ${maskPhoneNumber(normalized)}.` : undefined };
}

/** Calls the customer of an order that is waiting for confirmation. */
export async function dispatchOutboundIvrCall(
  orderId: string,
  options: { initiatedBy?: string | null; isRetry?: boolean } = {}
): Promise<CallResult> {
  const order = db.findOrderById(orderId);
  if (!order || isSyntheticOrTestOrderId(order.id)) return { success: false, error: 'Order not found.' };
  if (!isAwaitingConfirmation(order)) return { success: false, error: 'This order no longer needs a confirmation call.' };
  if (isWaitingForAdvance(order)) return { success: false, error: 'Approve the advance payment before calling the customer.' };

  const settings = getIvrSettings();
  const attempts = (order.ivr_attempts || 0) + 1;
  const result = await placeCall(
    String(order.buyer_phone || ''),
    options.isRetry ? 'retry' : 'confirmation',
    order,
    options.initiatedBy || null
  );
  if (result.error === CALL_IN_PROGRESS) return result;
  // The customer may already have answered while the request was open.
  const current = db.findOrderById(order.id)!;
  if (!isAwaitingConfirmation(current)) return result;
  if (result.success) {
    if ((await latestCallForOrder(order.id))?.status !== 'initiated') return result;
    const now = Date.now();
    await db.updateOrder(order.id, {
      ivr_status: 'calling',
      ivr_call_id: result.callId,
      ivr_attempts: attempts,
      ivr_last_call: new Date(now).toISOString(),
      ivr_next_retry: undefined,
      ivr_notes: `Call ${attempts} of ${settings.maxRetries} started.`,
    });
    activeCallsMap.set(order.id, {
      callId: result.callId!,
      orderId: order.id,
      phone: order.buyer_phone || '',
      customerName: order.buyer_name || 'Customer',
      amount: order.total_amount || 0,
      startedAt: now,
      attempts,
    });
  } else {
    await db.updateOrder(order.id, { ivr_next_retry: undefined, ivr_notes: result.error });
  }
  return result;
}

/** Calls an admin's own number. It never touches an order. */
export function triggerTestCall(phone: string, initiatedBy?: string | null): Promise<CallResult> {
  return placeCall(phone, 'test', undefined, initiatedBy || null);
}

/**
 * Callback & DTMF Keypress Listener Interface
 */
export interface IvrCallbackPayload {
  /** Our call ID, which was sent with the request, or the provider's own ID. */
  call_id?: string;
  /** Unique for each event, if the provider has one. */
  event_id?: string;
  event?: string;
  digits?: string; // "1", "2", "9"
  dtmf?: string;
  call_status?: string;
  duration_seconds?: number;
  /** Only needed for a call that the customer started. */
  direction?: string;
  phone?: string;
}

const CALLBACK_STATUSES: Record<string, CallStatus> = {
  initiated: 'initiated',
  queued: 'initiated',
  ringing: 'ringing',
  answered: 'answered',
  in_progress: 'answered',
  dtmf_keypress: 'answered',
  completed: 'completed',
  call_completed: 'completed',
  no_answer: 'no_answer',
  unanswered: 'no_answer',
  busy: 'busy',
  failed: 'failed',
  call_failed: 'failed',
};

/** Handles one event from the calling provider. The same event is handled only once. */
export async function handleIvrCallback(payload: IvrCallbackPayload): Promise<{ success: boolean; status?: number; [key: string]: unknown }> {
  const callId = String(payload.call_id || '').trim().slice(0, 120);
  const digits = String(payload.digits || payload.dtmf || '').trim().slice(0, 10);
  const word = (value: unknown) => String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const status = CALLBACK_STATUSES[word(payload.call_status)] || CALLBACK_STATUSES[word(payload.event)];
  if (!callId || (!status && !digits)) return { success: false, status: 400, error: 'call_id and a known call status or digits are required.' };

  let call = await findCall(callId);
  if (!call && word(payload.direction) === 'inbound') {
    call = await createCallLog({
      direction: 'inbound',
      purpose: 'inbound',
      phone: normalizeMobileNumber(String(payload.phone || '')) || String(payload.phone || ''),
      providerCallId: callId,
    });
  }
  if (!call) return { success: false, status: 404, error: 'Unknown call.' };

  const eventKey = payload.event_id ? `id:${String(payload.event_id).slice(0, 200)}` : `${status || ''}:${digits}`;
  if (!await claimCallEvent(call.id, eventKey)) return { success: true, ignored: true, message: 'This event was already handled.' };
  try {
    const seconds = Number(payload.duration_seconds);
    const updated = await updateCall(call.id, {
      status: status || 'answered',
      digits: digits || undefined,
      durationSeconds: payload.duration_seconds !== undefined && Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : undefined,
    });
    return call.order_id && call.direction === 'outbound'
      ? await applyCallResult(updated, digits)
      : { success: true, action: 'event_logged', message: 'Call event saved.' };
  } catch (err) {
    await releaseCallEvent(call.id, eventKey);
    throw err;
  }
}

/** Updates the order from a call result. */
async function applyCallResult(call: CallLog, digits: string) {
  return database.transaction(async () => {
    const order_id = call.order_id!;
    const duration_seconds = call.duration_seconds;
    const key = digits;
    const settings = getIvrSettings();
    const order = db.findOrderById(order_id);
    if (!order || !isAwaitingConfirmation(order)) {
      return { success: true, ignored: true, message: 'The order no longer needs a confirmation call.' };
    }

    const nowIso = new Date().toISOString();
    const currentAttempts = Math.max(1, order.ivr_attempts || 0);

    // 1. Customer Pressed 1: CONFIRM ORDER
    if (key === '1') {
      const prevOrderStatus = String(order.status || 'pending').toLowerCase();
      const nextStatus = 'confirmed';
      const updatedOrder = await db.updateOrder(order_id, {
        status: nextStatus,
        ivr_status: 'confirmed',
        ivr_notes: `✅ Confirmed by customer via IVR (Key 1 pressed). ${duration_seconds ? `Call duration: ${duration_seconds}s.` : ''}`,
        updated_at: nowIso,
      });
      if (updatedOrder) {
        await dispatchOrderStatusNotifications({
          order: updatedOrder,
          previousStatus: prevOrderStatus,
          newStatus: nextStatus,
          actorRole: 'ivr',
          skipInApp: true,
        });
      }

      // Notify Super Admin
      await db.notifyAdmins(
        'Order Confirmed via IVR',
        `Order #${order.id} was confirmed by customer pressing 1 on automated IVR phone call. Status updated to ${nextStatus.toUpperCase()}.`,
        'order',
        'order-management'
      );

      // Trigger confirmation notification for customer (Strictly Standard English)
      if (order.buyer_id) {
        await db.addUserNotification(
          order.buyer_id,
          `Your order #${order.id} status has been updated to: CONFIRMED. Packaging is now in progress for fast delivery.`,
          'success',
          `Order #${order.id} Confirmed`
        );
      }

      // Notify respective sellers that a new confirmed order has arrived
      const dbProducts = db.getAllProducts();
      const sellerIds = new Set<string>();
      for (const item of order.items || []) {
        const prod = dbProducts.find((p) => p.id === item.product_id);
        const sId = prod?.seller_id || item.seller_id;
        if (sId) {
          sellerIds.add(sId);
        }
      }
      const isWholesale = order.order_segment === 'wholesale' || order.items?.some((i: any) => i.segment === 'wholesale');
      const isImport = order.order_segment === 'import' || order.items?.some((i: any) => i.segment === 'import' || i.originCountry || (i as any).import_cost);
      if ((order as any).seller_id) sellerIds.add((order as any).seller_id);
      for (const sId of sellerIds) {
        const title = isImport
          ? 'New Import Order Confirmed!'
          : isWholesale
          ? 'New Wholesale Order Confirmed!'
          : 'New Retail Order Confirmed!';
        const msg = isImport
          ? `New Import Order Confirmed! Order #${order.id} is now active. Buyer: ${order.buyer_name}. Please proceed with Import Processing.`
          : isWholesale
          ? `New Wholesale Order Confirmed! Order #${order.id} is now active. Buyer: ${order.buyer_name}. Please prepare for packing.`
          : `New Retail Order Confirmed! Order #${order.id} is now active. Buyer: ${order.buyer_name}. Please prepare for packing.`;
        await db.addUserNotification(sId, msg, 'success', title);
      }

      await finishActiveCall(order_id);

      return {
        success: true,
        action: 'order_confirmed',
        order_id,
        new_status: nextStatus,
        ivr_status: 'confirmed',
        message: `Order #${order_id} successfully confirmed via IVR Keypress 1.`,
      };
    }

    // 2. Customer Pressed 2: CANCEL ORDER
    if (key === '2') {
      const prevOrderStatus = String(order.status || 'pending').toLowerCase();
      const updatedOrder = await db.updateOrder(order_id, {
        status: 'cancelled',
        ivr_status: 'cancelled',
        cancellation_reason: 'Customer cancelled via IVR (Key 2 pressed)',
        ivr_notes: `❌ Cancelled by customer via IVR (Key 2 pressed). ${duration_seconds ? `Call duration: ${duration_seconds}s.` : ''}`,
        updated_at: nowIso,
      });
      if (updatedOrder) {
        await dispatchOrderStatusNotifications({
          order: updatedOrder,
          previousStatus: prevOrderStatus,
          newStatus: 'cancelled',
          actorRole: 'ivr',
          skipInApp: true,
        });
      }

      // Notify Super Admin
      await db.notifyAdmins(
        'Order Cancelled via IVR',
        `Customer pressed 2 to cancel Order #${order.id} during IVR phone verification call.`,
        'alert',
        'order-management'
      );

      if (order.buyer_id) {
        await db.addUserNotification(
          order.buyer_id,
          `Your order #${order.id} status has been updated to: CANCELLED as per your automated call request.`,
          'warning',
          `Order #${order.id} Cancelled`
        );
      }

      await finishActiveCall(order_id);

      return {
        success: true,
        action: 'order_cancelled',
        order_id,
        new_status: 'cancelled',
        ivr_status: 'cancelled',
        cancellation_reason: 'Customer cancelled via IVR',
        message: `Order #${order_id} cancelled via IVR Keypress 2.`,
      };
    }

    // 3. Customer Pressed 9: TRANSFER TO SUPPORT AGENT EXTENSION
    if (key === '9') {
      await db.updateOrder(order_id, {
        ivr_status: 'transferred_to_agent',
        ivr_notes: `Customer pressed 9: Call transferred to Support Agent Extension ${settings.supportTransferExt}.`,
        updated_at: nowIso,
      });

      await db.notifyAdmins(
        'IVR Support Transfer',
        `Customer for Order #${order.id} pressed 9 for live representative. Transferred to Extension ${settings.supportTransferExt}.`,
        'alert',
        'order-management'
      );

      return {
        success: true,
        action: 'transfer_agent',
        order_id,
        extension: settings.supportTransferExt,
        message: `Call transferred to Extension ${settings.supportTransferExt}.`,
      };
    }

    // 4. Call Result: UNANSWERED / BUSY / FAILED
    // A finished call without a key press leaves the order unconfirmed, so it counts as unanswered.
    const isFailedCall =
      ['no_answer', 'busy', 'failed', 'completed'].includes(call.status) &&
      order.ivr_status !== 'transferred_to_agent' &&
      (await latestCallForOrder(order_id))?.id === call.id;

    if (isFailedCall) {
      const rawStatus = call.status === 'busy' ? 'busy' : 'unanswered';

      // Check Auto-Retry Policy
      if (settings.autoRetryPolicy && currentAttempts < settings.maxRetries) {
        const nextRetryDate = new Date(Date.now() + settings.retryInterval * 60 * 1000).toISOString();

        await db.updateOrder(order_id, {
          ivr_status: rawStatus,
          ivr_next_retry: nextRetryDate,
          ivr_notes: `Call attempt ${currentAttempts}/${settings.maxRetries} resulted in "${rawStatus}". Next retry scheduled in ${settings.retryInterval} mins (${nextRetryDate}).`,
          updated_at: nowIso,
        });

        await finishActiveCall(order_id);

        return {
          success: true,
          action: 'retry_scheduled',
          order_id,
          ivr_status: rawStatus,
          attempt: currentAttempts,
          max_retries: settings.maxRetries,
          next_retry_at: nextRetryDate,
          message: `Call ${rawStatus}. Auto-retry scheduled at ${nextRetryDate} (${settings.retryInterval} mins interval).`,
        };
      } else {
        // Max Retries Reached! Auto-flag for Manual Review Needed / Pending Admin Action
        await db.updateOrder(order_id, {
          ivr_status: 'manual_review_needed',
          status: 'manual_review_needed',
          ivr_notes: `⚠️ Max retries (${currentAttempts}/${settings.maxRetries}) exceeded without customer answer. Flagged for Manual Review.`,
          updated_at: nowIso,
        });

        // Send Alert to Admin Notification Center
        await db.notifyAdmins(
          '⚠️ IVR Max Retries Exceeded',
          `Order #${order.id} failed verification after ${currentAttempts} call attempts. Customer did not answer. Flagged for Manual Admin Action.`,
          'alert',
          'order-management'
        );

        await finishActiveCall(order_id);

        return {
          success: true,
          action: 'manual_review_needed',
          order_id,
          ivr_status: 'manual_review_needed',
          new_status: 'manual_review_needed',
          attempts: currentAttempts,
          message: `Max call attempts (${settings.maxRetries}) reached. Order moved to Manual Review Needed.`,
        };
      }
    }

    return {
      success: true,
      action: 'event_logged',
      order_id,
      message: 'Call event saved.',
    };
  });
}

/** Repeats unanswered calls that an admin started, and closes calls that the provider never finished. */
export async function runIvrRetryCron() {
  const cutoff = new Date(Date.now() - STALE_CALL_MS).toISOString();
  for (const call of await listOpenCalls(cutoff)) {
    await updateCall(call.id, { status: 'unknown', error: 'The calling provider sent no final result.' });
    const order = call.order_id ? db.findOrderById(call.order_id) : undefined;
    if (order && order.ivr_status === 'calling' && order.ivr_call_id === call.id && isAwaitingConfirmation(order)) {
      await db.updateOrder(order.id, { ivr_status: 'failed', ivr_notes: 'The calling provider sent no final result. Call the customer again.' });
      await finishActiveCall(order.id);
    }
  }

  const settings = getIvrSettings();
  if (!settings.autoRetryPolicy || !isCallingConfigured(settings)) return;
  const now = Date.now();
  for (const order of db.getAllOrders()) {
    if (!order.ivr_next_retry || !['unanswered', 'busy'].includes(String(order.ivr_status))) continue;
    if (new Date(order.ivr_next_retry).getTime() > now || (order.ivr_attempts || 0) >= settings.maxRetries) continue;
    // Orders that staff handle by phone themselves have no call record, and are never dialled automatically.
    const latest = await latestCallForOrder(order.id);
    if (!latest || latest.id !== order.ivr_call_id || !['no_answer', 'busy', 'completed', 'failed'].includes(latest.status)) continue;
    await dispatchOutboundIvrCall(order.id, { initiatedBy: latest.initiated_by, isRetry: true });
  }
}

const STALE_CALL_MS = 30 * 60_000;
let retryTimer: NodeJS.Timeout | null = null;
let isCheckingCalls = false;

export function startIvrScheduler() {
  if (retryTimer) return;
  retryTimer = setInterval(() => {
    if (isCheckingCalls) return;
    isCheckingCalls = true;
    runIvrRetryCron()
      .catch((err) => console.error('[Calls] Background check failed:', err?.name))
      .finally(() => {
        isCheckingCalls = false;
      });
  }, 60_000);
  retryTimer.unref?.();
}

// ==========================================
// LIVE CALL MONITOR & QUEUE SYSTEM (BULK AUTO-DIALER)
// ==========================================

export const MAX_CONCURRENT_CHANNELS = 2; // Maximum concurrent active SIP trunk channels

export interface ActiveCallSession {
  callId: string;
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  startedAt: number;
  durationSeconds: number;
  /** Null until a real call has been placed. */
  callStatus: string | null;
  attempts: number;
}

export interface QueuedCallItem {
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  enqueuedAt: number;
  queuePosition: number;
  attempts: number;
}

// In-Memory Active Trunk State & FIFO Queue
const activeCallsMap = new Map<string, {
  callId: string;
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  startedAt: number;
  attempts: number;
}>();

const callQueueList: Array<{
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  enqueuedAt: number;
  attempts: number;
}> = [];

/**
 * Synchronizes orders requiring IVR confirmation into a strict FIFO queue
 * and guarantees at most MAX_CONCURRENT_CHANNELS (2) active calls.
 * If active calls < 2, sequentially auto-dials next orders from Call Queue (FIFO).
 */
export async function syncAndBalanceQueue(): Promise<void> {
  return database.transaction(async () => {
    const allOrders = db.getAllOrders();
    const orderMap = new Map(allOrders.map((o) => [o.id, o]));

    // 1. Clean up active calls:
    // Remove any order that is missing, synthetic, rejected, confirmed, cancelled, delivered, or moved to failed/unanswered
    for (const [orderId] of Array.from(activeCallsMap.entries())) {
      const o = orderMap.get(orderId);
      if (!o || !isRealOrderEligibleForIvrQueue(o)) {
        activeCallsMap.delete(orderId);
      }
    }

    // 2. Strictly whitelist only genuine customer orders eligible for the IVR confirmation pipeline (deduplicated by order ID)
    const seenOrderIds = new Set<string>();
    const eligibleOrders = allOrders.filter((o) => {
      if (!isRealOrderEligibleForIvrQueue(o)) return false;
      if (seenOrderIds.has(o.id)) return false;
      seenOrderIds.add(o.id);
      return true;
    });

    // Sort eligible orders FIFO: oldest creation/order date first
    eligibleOrders.sort((a, b) => {
      const timeA = new Date(a.created_at || a.updated_at || 0).getTime();
      const timeB = new Date(b.created_at || b.updated_at || 0).getTime();
      return timeA - timeB;
    });

    // 3. Separate into currently active vs waiting orders
    const waitingOrders: typeof eligibleOrders = [];
    for (const o of eligibleOrders) {
      if (!activeCallsMap.has(o.id)) {
        waitingOrders.push(o);
      }
    }

    // 4. FIFO Auto-Dialer:
    // If active calls < MAX_CONCURRENT_CHANNELS (2) and there are waiting orders,
    // sequentially promote the next serial orders from FIFO queue into Active Confirmation Calls!
    while (activeCallsMap.size < MAX_CONCURRENT_CHANNELS && waitingOrders.length > 0) {
      const nextOrder = waitingOrders.shift();
      if (!nextOrder) break;

      const isAlreadyShown = nextOrder.ivr_status === 'calling';
      const callId = nextOrder.ivr_call_id || '';
      const attempts = nextOrder.ivr_attempts || 0;
      const phone = nextOrder.buyer_phone || '';
      const customerName = nextOrder.buyer_name || 'Customer';
      const amount = nextOrder.total_amount || 0;

      activeCallsMap.set(nextOrder.id, {
        callId,
        orderId: nextOrder.id,
        phone,
        customerName,
        amount,
        startedAt: isAlreadyShown && nextOrder.ivr_last_call ? new Date(nextOrder.ivr_last_call).getTime() || Date.now() : Date.now(),
        attempts,
      });

      if (!isAlreadyShown) {
        // This only puts the order first in line for staff. No call has been made yet.
        await db.updateOrder(nextOrder.id, { ivr_status: 'calling', ivr_notes: 'Ready for a confirmation call.' });
      }
    }

    // 5. Update callQueueList strictly with remaining waiting orders
    callQueueList.length = 0;
    await forEachAsync(waitingOrders, async (o, index) => {
      callQueueList.push({
        orderId: o.id,
        phone: o.buyer_phone || '',
        customerName: o.buyer_name || 'Customer',
        amount: o.total_amount || 0,
        enqueuedAt: new Date(o.created_at || o.updated_at || Date.now()).getTime(),
        attempts: o.ivr_attempts || 0,
      });

      if (o.ivr_status !== 'queued') {
        await db.updateOrder(o.id, {
          ivr_status: 'queued',
          ivr_notes: `Queued at position #${index + 1} in the confirmation list.`,
        });
      }
    });
  });
}

/**
 * Enqueue an order for automatic IVR dialing (Strictly 1-to-1 idempotent for real orders only)
 */
export async function enqueueOrderForIvr(
  orderId: string,
  _overridePhone?: string,
  _isPriority: boolean = false
): Promise<{ status: 'calling' | 'queued'; message: string; callId?: string }> {
  if (!orderId || isSyntheticOrTestOrderId(orderId)) {
    return {
      status: 'queued',
      message: 'Ignored synthetic/non-existent order ID.',
    };
  }

  const order = db.findOrderById(orderId);
  if (!order || !isRealOrderEligibleForIvrQueue(order)) {
    return {
      status: 'queued',
      message: 'Order does not require IVR queueing or is ineligible.',
    };
  }

  // Strict idempotency: if already active or already queued, never re-mutate or double enqueue
  if (activeCallsMap.has(order.id)) {
    const existingSession = activeCallsMap.get(order.id);
    return {
      status: 'calling',
      callId: existingSession?.callId,
      message: `Order #${order.id} is already ready for a call.`,
    };
  }
  const existingPos = callQueueList.findIndex((item) => item.orderId === order.id);
  if (existingPos !== -1) {
    return {
      status: 'queued',
      message: `Order #${order.id} is already queued at position #${existingPos + 1}.`,
    };
  }

  if (order.ivr_status !== 'queued' && order.ivr_status !== 'calling') {
    await db.updateOrder(order.id, {
      ivr_status: 'queued',
      ivr_notes: 'Waiting for a confirmation call.',
      updated_at: new Date().toISOString(),
    });
  }

  await syncAndBalanceQueue();

  const isNowActive = activeCallsMap.has(order.id);
  if (isNowActive) {
    const session = activeCallsMap.get(order.id);
    return {
      status: 'calling',
      callId: session?.callId,
      message: 'The order is ready for a confirmation call.',
    };
  } else {
    const pos = callQueueList.findIndex((item) => item.orderId === order.id) + 1;
    return {
      status: 'queued',
      message: `The order is number ${pos || callQueueList.length} in the confirmation list.`,
    };
  }
}

/**
 * Process next queued item if trunk channels are available
 */
export async function processNextQueueItem() {
  await syncAndBalanceQueue();
}

/**
 * Clean up active call session and trigger queue worker
 */
export async function finishActiveCall(orderId: string) {
  activeCallsMap.delete(orderId);
  const qIdx = callQueueList.findIndex((item) => item.orderId === orderId);
  if (qIdx !== -1) {
    callQueueList.splice(qIdx, 1);
  }
  // Immediately promote next order in FIFO queue into live call!
  await syncAndBalanceQueue();
}

/**
 * Get comprehensive real-time live call monitoring snapshot
 */
export async function getLiveCallMonitor() {
  // Ensure real-time queue synchronization and auto-dialer promotions are up-to-date
  await syncAndBalanceQueue();

  const allOrders = db.getAllOrders();
  const now = Date.now();

  // Active Calls: strictly from activeCallsMap (maximum 2)
  const activeCalls: ActiveCallSession[] = [];
  for (const session of activeCallsMap.values()) {
    const call = await latestCallForOrder(session.orderId);
    const isLive = Boolean(call && OPEN_CALL_STATUSES.includes(call.status));
    activeCalls.push({
      callId: call?.id || '',
      orderId: session.orderId,
      phone: session.phone,
      customerName: session.customerName,
      amount: session.amount,
      startedAt: session.startedAt,
      durationSeconds: isLive ? Math.max(1, Math.floor((now - session.startedAt) / 1000)) : 0,
      callStatus: isLive ? call!.status : null,
      attempts: session.attempts,
    });
  }

  // Queued Calls: strictly from callQueueList (FIFO waiting line)
  const queuedCalls: QueuedCallItem[] = callQueueList.map((item, index) => ({
    orderId: item.orderId,
    phone: item.phone,
    customerName: item.customerName,
    amount: item.amount,
    enqueuedAt: item.enqueuedAt,
    queuePosition: index + 1,
    attempts: item.attempts,
  }));

  // Failed / Unanswered / Busy Calls: strictly real orders in failed / unanswered / manual review status
  const failedCalls = allOrders
    .filter(
      (o) =>
        o &&
        !isSyntheticOrTestOrderId(o.id) &&
        Array.isArray(o.items) &&
        o.items.length > 0 &&
        Number(o.total_amount || 0) > 0 &&
        o.status !== 'rejected' &&
        (o.ivr_status === 'unanswered' ||
          o.ivr_status === 'busy' ||
          o.ivr_status === 'failed' ||
          o.ivr_status === 'manual_review_needed')
    )
    .map((o) => ({
      orderId: o.id,
      phone: o.buyer_phone || '',
      customerName: o.buyer_name,
      amount: o.total_amount,
      status: o.status,
      ivr_status: o.ivr_status,
      attempts: o.ivr_attempts || 0,
      lastCallAt: o.ivr_last_call,
      nextRetryAt: o.ivr_next_retry,
      notes: o.ivr_notes,
    }));

  // Confirmed Calls via IVR or Super Admin
  const confirmedCalls = allOrders
    .filter(
      (o) =>
        o &&
        !isSyntheticOrTestOrderId(o.id) &&
        Array.isArray(o.items) &&
        o.items.length > 0 &&
        Number(o.total_amount || 0) > 0 &&
        (o.ivr_status === 'confirmed' || o.status === 'confirmed')
    )
    .slice(0, 15)
    .map((o) => ({
      orderId: o.id,
      phone: o.buyer_phone || '',
      customerName: o.buyer_name,
      amount: o.total_amount,
      status: o.status,
      ivr_status: o.ivr_status,
      confirmedAt: o.updated_at,
      notes: o.ivr_notes,
    }));

  return {
    success: true,
    stats: {
      activeCount: activeCalls.length,
      queuedCount: queuedCalls.length,
      failedCount: failedCalls.length,
      confirmedCount: confirmedCalls.length,
      totalChannels: MAX_CONCURRENT_CHANNELS,
      availableChannels: Math.max(0, MAX_CONCURRENT_CHANNELS - activeCalls.length),
    },
    activeCalls,
    queuedCalls,
    failedCalls,
    confirmedCalls,
    gateway: { configured: isCallingConfigured(), webhookReady: isIvrWebhookReady() },
  };
}

/**
 * Manual Admin Control 1: Confirmed
 * Manually confirms an order, updates status, and dequeues
 */
export async function manualConfirmOrder(orderId: string) {
  return database.transaction(async () => {
    const order = db.findOrderById(orderId);
    if (!order) return { success: false, error: 'Order not found' };

    const prevOrderStatus = String(order.status || 'pending').toLowerCase();
    const nextStatus = 'confirmed';
    const updated = await db.updateOrder(orderId, {
      status: nextStatus,
      ivr_status: 'confirmed',
      ivr_notes: '✅ Manually Confirmed by Super Admin in Live Confirmation Calls Monitor.',
      updated_at: new Date().toISOString(),
    });
    if (updated) {
      await dispatchOrderStatusNotifications({
        order: updated,
        previousStatus: prevOrderStatus,
        newStatus: nextStatus,
        actorRole: 'ivr',
        skipInApp: true,
      });
    }

    await db.notifyAdmins(
      'Order Manually Confirmed',
      `Order #${orderId} was manually confirmed by Super Admin in Confirmation Calls Monitor.`,
      'order',
      'confirmation-calls'
    );

    // Notify item sellers
    const dbProducts = db.getAllProducts();
    const sellerIds = new Set<string>();
    for (const item of order.items || []) {
      const prod = dbProducts.find((p) => p.id === item.product_id);
      const sId = prod?.seller_id || item.seller_id;
      if (sId) sellerIds.add(sId);
    }
    const isWholesale = order.order_segment === 'wholesale' || order.items?.some((i: any) => i.segment === 'wholesale');
    const isImport = order.order_segment === 'import' || order.items?.some((i: any) => i.segment === 'import' || i.originCountry || (i as any).import_cost);
    if ((order as any).seller_id) sellerIds.add((order as any).seller_id);
    for (const sId of sellerIds) {
      const title = isImport
        ? 'New Import Order Confirmed!'
        : isWholesale
        ? 'New Wholesale Order Confirmed!'
        : 'New Retail Order Confirmed!';
      const msg = isImport
        ? `New Import Order Confirmed! Order #${orderId} is now active. Buyer: ${order.buyer_name}. Please proceed with Import Processing.`
        : isWholesale
        ? `New Wholesale Order Confirmed! Order #${orderId} is now active. Buyer: ${order.buyer_name}. Please prepare for packing.`
        : `New Retail Order Confirmed! Order #${orderId} is now active. Buyer: ${order.buyer_name}. Please prepare for packing.`;
      await db.addUserNotification(sId, msg, 'success', title);
    }

    // Finish active call session and immediately promote next FIFO order from queue
    await finishActiveCall(orderId);

    return {
      success: true,
      action: 'confirmed',
      order: updated,
      message: `Order #${orderId} has been successfully CONFIRMED!`,
    };
  });
}

/**
 * Manual Admin Control 2: Cancelled
 * Manually cancels an order, updates status, logs reason, and dequeues
 */
export async function manualCancelOrder(orderId: string, reason?: string) {
  return database.transaction(async () => {
    const order = db.findOrderById(orderId);
    if (!order) return { success: false, error: 'Order not found' };

    const prevOrderStatus = String(order.status || 'pending').toLowerCase();
    const cancelReason = reason || 'Manually Cancelled by Super Admin in Live Confirmation Calls Monitor';
    const updated = await db.updateOrder(orderId, {
      status: 'cancelled',
      ivr_status: 'cancelled',
      cancellation_reason: cancelReason,
      ivr_notes: `❌ ${cancelReason}`,
      updated_at: new Date().toISOString(),
    });
    if (updated) {
      await dispatchOrderStatusNotifications({
        order: updated,
        previousStatus: prevOrderStatus,
        newStatus: 'cancelled',
        actorRole: 'ivr',
        skipInApp: true,
      });
    }

    await db.notifyAdmins(
      'Order Manually Cancelled',
      `Order #${orderId} was manually cancelled by Super Admin in Confirmation Calls Monitor.`,
      'alert',
      'confirmation-calls'
    );

    // Finish active call session and immediately promote next FIFO order from queue
    await finishActiveCall(orderId);

    return {
      success: true,
      action: 'cancelled',
      order: updated,
      message: `Order #${orderId} has been CANCELLED.`,
    };
  });
}

/**
 * Manual Admin Control 3: Mark Unanswered / Busy / Failed
 * Moves order to Failed Calls & Unanswered and promotes next order in queue
 */
export async function manualMarkUnanswered(orderId: string, reason?: string) {
  return database.transaction(async () => {
    const order = db.findOrderById(orderId);
    if (!order) return { success: false, error: 'Order not found' };

    const note = reason || 'Customer did not answer call. Moved to Failed & Unanswered.';

    const updated = await db.updateOrder(orderId, {
      ivr_status: 'unanswered',
      ivr_next_retry: undefined,
      ivr_notes: `⚠️ ${note}`,
      updated_at: new Date().toISOString(),
    });

    // Finish active call session and immediately promote next FIFO order from queue
    await finishActiveCall(orderId);

    return {
      success: true,
      action: 'unanswered',
      order: updated,
      message: `Order #${orderId} moved to Failed Calls & Unanswered.`,
    };
  });
}

/**
 * Manual Admin Control 4: Retry Call
 * Manually triggers a retry for an order (either dials immediately if channel available, or enqueues)
 */
export async function manualRetryCall(orderId: string) {
  const order = db.findOrderById(orderId);
  if (!order) return { success: false, error: 'Order not found' };

  // Remove from active calls if present
  activeCallsMap.delete(orderId);

  // Reset ivr_status to queued in DB
  await db.updateOrder(orderId, {
    ivr_status: 'queued',
    ivr_next_retry: undefined,
    ivr_notes: 'Put back in the confirmation list by an admin.',
    updated_at: new Date().toISOString(),
  });

  // Re-sync and balance queue
  await syncAndBalanceQueue();

  const isNowActive = activeCallsMap.has(orderId);

  return {
    success: true,
    action: 'retry_initiated',
    status: isNowActive ? 'calling' : 'queued',
    message: `Order ${orderId} is back in the confirmation list.`,
    order: db.findOrderById(orderId),
  };
}
