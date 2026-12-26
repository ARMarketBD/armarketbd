import { db } from '../Repositories/db';
import { PLATFORM_NAME, SUPPORT_EMAIL } from '../../config/app';
import { scrubSensitiveText } from './cryptoService';
import { notificationQueueService } from './notificationQueueService';

export type SellerStatusTemplateKey =
  | 'Pending'
  | 'Approved'
  | 'Need Docs'
  | 'Rejected'
  | 'Suspended'
  | 'Unsuspended'
  | 'Locked'
  | 'Unlocked';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeStatusKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function formatStatusLabel(raw: unknown): string {
  const key = normalizeStatusKey(raw);
  if (!key) return 'Pending';
  return key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatOrderDate(rawDate: unknown): string {
  if (!rawDate) return new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' });
  const d = new Date(String(rawDate));
  if (Number.isNaN(d.getTime())) return String(rawDate);
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderTemplateString(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_m, key) => vars[key] ?? '');
}

function wrapBrandedEmailHtml(opts: {
  title: string;
  badgeText: string;
  badgeColor?: string;
  bodyHtml: string;
  platformName: string;
  supportEmail: string;
}): string {
  const accent = '#008080';
  const badgeBg = opts.badgeColor || '#e6f4f4';
  const badgeTextColor = opts.badgeColor ? '#ffffff' : accent;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f7f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
          <tr>
            <td style="background-color:${accent};padding:20px 28px;color:#ffffff;">
              <div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;">${escapeHtml(opts.platformName)}</div>
              <div style="font-size:12px;opacity:0.9;margin-top:4px;">Marketplace Automated Notification</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <div style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${badgeBg};color:${badgeTextColor};font-size:12px;font-weight:700;margin-bottom:16px;">
                ${escapeHtml(opts.badgeText)}
              </div>
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.35;color:#0f172a;">${escapeHtml(opts.title)}</h1>
              <div style="font-size:14px;line-height:1.65;color:#334155;">
                ${opts.bodyHtml}
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              Need help? Contact us at <a href="mailto:${escapeHtml(opts.supportEmail)}" style="color:${accent};text-decoration:none;font-weight:600;">${escapeHtml(opts.supportEmail)}</a><br/>
              &copy; ${new Date().getFullYear()} ${escapeHtml(opts.platformName)}. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface OrderNotificationDispatchResult {
  dispatched: boolean;
  skippedDuplicate?: boolean;
  inAppRecipients: string[];
  emailJobsQueued: number;
}

/**
 * Post-commit dispatcher for Order Status Transitions.
 * Sends in-app bell notifications AND queues HTML/text emails for both Customer and involved Seller(s)
 * strictly when `previousStatus !== newStatus`.
 */
export async function dispatchOrderStatusNotifications(params: {
  order: any;
  previousStatus: string;
  newStatus: string;
  actorRole?: 'admin' | 'seller' | 'ivr' | 'system';
  skipInApp?: boolean;
}): Promise<OrderNotificationDispatchResult> {
  const { order, previousStatus, newStatus, skipInApp } = params;
  if (!order) {
    return { dispatched: false, inAppRecipients: [], emailJobsQueued: 0 };
  }

  const prevKey = normalizeStatusKey(previousStatus);
  const nextKey = normalizeStatusKey(newStatus);
  if (!nextKey || prevKey === nextKey) {
    return { dispatched: false, skippedDuplicate: true, inAppRecipients: [], emailJobsQueued: 0 };
  }

  const cleanOrderId = String(order.id || '').startsWith('#')
    ? String(order.id)
    : `#${String(order.id || '')}`;
  const prevLabel = formatStatusLabel(prevKey || 'pending');
  const nextLabel = formatStatusLabel(nextKey);
  const orderDateStr = formatOrderDate(order.created_at);
  const mutationStamp = String(order.updated_at || new Date().toISOString());

  const allProducts = db.getAllProducts();
  const productById = new Map(allProducts.map((p) => [p.id, p]));

  const items: any[] = Array.isArray(order.items) ? order.items : [];
  const productNamesList: string[] = [];
  const sellerIds = new Set<string>();

  if (order.seller_id) {
    sellerIds.add(String(order.seller_id));
  }

  for (const item of items) {
    const prod = item?.product_id ? productById.get(String(item.product_id)) : undefined;
    const itemTitle = String(item?.title || item?.product_title || item?.name || prod?.title || '').trim();
    if (itemTitle && !productNamesList.includes(itemTitle)) {
      productNamesList.push(itemTitle);
    }
    const sId = prod?.seller_id || item?.seller_id;
    if (sId) {
      sellerIds.add(String(sId));
    }
  }

  const productNamesSummary = productNamesList.length > 0 ? productNamesList.join(', ') : 'Marketplace Order Items';
  const totalAmount = Number(order.grand_total ?? order.total_amount ?? 0);
  const inAppRecipients: string[] = [];
  let emailJobsQueued = 0;

  // 1. Customer In-App Notification & Email
  const buyer = order.buyer_id ? await db.findUserById(String(order.buyer_id)) : undefined;
  const buyerName = String(buyer?.name || order.buyer_name || 'Valued Customer');
  const buyerEmail = String(buyer?.email || order.buyer_email || '').trim().toLowerCase();

  if (!skipInApp && order.buyer_id && buyer) {
    const buyerType: 'info' | 'success' | 'warning' | 'error' =
      nextKey === 'cancelled' ? 'warning' : 'success';
    const buyerMsg = `Order ${cleanOrderId} (${productNamesSummary}) status updated from ${prevLabel} to ${nextLabel}. Order Date: ${orderDateStr}.`;
    await db.addUserNotification(buyer.id, buyerMsg, buyerType, `Order Status: ${nextLabel.toUpperCase()}`);
    inAppRecipients.push(buyer.id);
  }

  if (buyerEmail) {
    const subject = `[${PLATFORM_NAME}] Order ${cleanOrderId} Status Updated: ${nextLabel}`;
    const bodyHtml = `
      <p>Hello <strong>${escapeHtml(buyerName)}</strong>,</p>
      <p>Your order status on <strong>${escapeHtml(PLATFORM_NAME)}</strong> has been updated.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:13px;">
        <tr><td style="color:#64748b;width:150px;">Order ID</td><td style="font-weight:700;color:#0f172a;">${escapeHtml(cleanOrderId)}</td></tr>
        <tr><td style="color:#64748b;">Products</td><td style="font-weight:600;color:#0f172a;">${escapeHtml(productNamesSummary)}</td></tr>
        <tr><td style="color:#64748b;">Previous Status</td><td>${escapeHtml(prevLabel)}</td></tr>
        <tr><td style="color:#64748b;">New Status</td><td style="font-weight:700;color:#008080;">${escapeHtml(nextLabel)}</td></tr>
        <tr><td style="color:#64748b;">Order Date</td><td>${escapeHtml(orderDateStr)}</td></tr>
        ${totalAmount > 0 ? `<tr><td style="color:#64748b;">Total Amount</td><td style="font-weight:700;">&#2547;${escapeHtml(totalAmount.toLocaleString('en-US'))}</td></tr>` : ''}
      </table>
      <p>You can track live order progress anytime from your Customer Dashboard.</p>
    `;
    const html = wrapBrandedEmailHtml({
      title: `Order ${cleanOrderId} — ${nextLabel}`,
      badgeText: `Order Update: ${nextLabel}`,
      bodyHtml,
      platformName: PLATFORM_NAME,
      supportEmail: SUPPORT_EMAIL,
    });
    const text = `Hello ${buyerName},\n\nYour order ${cleanOrderId} on ${PLATFORM_NAME} has been updated.\nProducts: ${productNamesSummary}\nPrevious Status: ${prevLabel}\nNew Status: ${nextLabel}\nOrder Date: ${orderDateStr}\n\nThank you for shopping with ${PLATFORM_NAME}.\nSupport: ${SUPPORT_EMAIL}`;

    const qRes = await notificationQueueService.enqueueEmailNotification({
      idempotencyKey: `order:${cleanOrderId}:${mutationStamp}:${prevKey}->${nextKey}:buyer:${buyer?.id || buyerEmail}`,
      category: 'order_status',
      to: buyerEmail,
      userId: buyer?.id || null,
      subject,
      html,
      text,
      metadata: {
        orderId: cleanOrderId,
        previousStatus: prevKey,
        newStatus: nextKey,
        recipientRole: 'buyer',
      },
    });
    if (qRes.enqueued) emailJobsQueued += 1;
  }

  // 2. Seller(s) In-App Notification & Email
  for (const sId of sellerIds) {
    const sellerUser = await db.findUserById(sId);
    if (!sellerUser) continue;

    const sellerProducts = items
      .filter((it) => {
        const p = it?.product_id ? productById.get(String(it.product_id)) : undefined;
        return p?.seller_id === sId || it?.seller_id === sId;
      })
      .map((it) => {
        const p = it?.product_id ? productById.get(String(it.product_id)) : undefined;
        return String(it?.title || it?.product_title || it?.name || p?.title || '').trim();
      })
      .filter(Boolean);

    const sellerProductText =
      sellerProducts.length > 0 ? Array.from(new Set(sellerProducts)).join(', ') : productNamesSummary;

    if (!skipInApp) {
      const sellerMsg = `Order ${cleanOrderId} (${sellerProductText}) status updated from ${prevLabel} to ${nextLabel}. Order Date: ${orderDateStr}.`;
      await db.addUserNotification(
        sId,
        sellerMsg,
        nextKey === 'cancelled' ? 'warning' : 'info',
        `Order Status: ${nextLabel.toUpperCase()}`
      );
      inAppRecipients.push(sId);
    }

    const sellerEmail = String(sellerUser.email || '').trim().toLowerCase();
    if (sellerEmail) {
      const sellerDisplayName = String(sellerUser.store_name || sellerUser.name || 'Merchant');
      const subject = `[${PLATFORM_NAME}] Seller Order ${cleanOrderId} Status: ${nextLabel}`;
      const bodyHtml = `
        <p>Hello <strong>${escapeHtml(sellerDisplayName)}</strong>,</p>
        <p>An order containing your products on <strong>${escapeHtml(PLATFORM_NAME)}</strong> has transitioned to a new status.</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:13px;">
          <tr><td style="color:#64748b;width:150px;">Order ID</td><td style="font-weight:700;color:#0f172a;">${escapeHtml(cleanOrderId)}</td></tr>
          <tr><td style="color:#64748b;">Products</td><td style="font-weight:600;color:#0f172a;">${escapeHtml(sellerProductText)}</td></tr>
          <tr><td style="color:#64748b;">Previous Status</td><td>${escapeHtml(prevLabel)}</td></tr>
          <tr><td style="color:#64748b;">New Status</td><td style="font-weight:700;color:#008080;">${escapeHtml(nextLabel)}</td></tr>
          <tr><td style="color:#64748b;">Order Date</td><td>${escapeHtml(orderDateStr)}</td></tr>
        </table>
        <p>Please check your Seller Dashboard for fulfillment details.</p>
      `;
      const html = wrapBrandedEmailHtml({
        title: `Seller Order ${cleanOrderId} — ${nextLabel}`,
        badgeText: `Order Status: ${nextLabel}`,
        bodyHtml,
        platformName: PLATFORM_NAME,
        supportEmail: SUPPORT_EMAIL,
      });
      const text = `Hello ${sellerDisplayName},\n\nOrder ${cleanOrderId} (${sellerProductText}) status updated from ${prevLabel} to ${nextLabel}.\nOrder Date: ${orderDateStr}\n\nPlease review your Seller Dashboard.\nSupport: ${SUPPORT_EMAIL}`;

      const qRes = await notificationQueueService.enqueueEmailNotification({
        idempotencyKey: `order:${cleanOrderId}:${mutationStamp}:${prevKey}->${nextKey}:seller:${sId}`,
        category: 'order_status',
        to: sellerEmail,
        userId: sId,
        subject,
        html,
        text,
        metadata: {
          orderId: cleanOrderId,
          previousStatus: prevKey,
          newStatus: nextKey,
          recipientRole: 'seller',
        },
      });
      if (qRes.enqueued) emailJobsQueued += 1;
    }
  }

  return {
    dispatched: inAppRecipients.length > 0 || emailJobsQueued > 0,
    inAppRecipients,
    emailJobsQueued,
  };
}

export type OrderEventKey = 'placed' | 'payment_approved' | 'payment_rejected';

const ORDER_EVENT_EMAILS: Record<OrderEventKey, { subject: string; badge: string; badgeColor?: string; message: string }> = {
  placed: {
    subject: 'We received your order',
    badge: 'Order received',
    message: 'Thank you for your order. We will contact you to confirm it.',
  },
  payment_approved: {
    subject: 'Your payment is approved',
    badge: 'Payment approved',
    message: 'We checked and approved your payment. We will now confirm and prepare your order.',
  },
  payment_rejected: {
    subject: 'Your payment could not be approved',
    badge: 'Payment not approved',
    badgeColor: '#dc2626',
    message: 'We could not match your payment. Please check the transaction details and contact support.',
  },
};

/** Queues one customer email for an order event. Never throws, so it cannot block checkout or payment checks. */
export async function dispatchOrderEventEmail(order: any, event: OrderEventKey): Promise<{ queued: boolean }> {
  // Order placement/payment emails are intentionally disabled; only order status transitions email.
  if (event === 'placed' || event === 'payment_approved' || event === 'payment_rejected') {
    return { queued: false };
  }
  try {
    const buyer = order?.buyer_id ? await db.findUserById(String(order.buyer_id)) : undefined;
    const to = String(buyer?.email || order?.buyer_email || '').trim().toLowerCase();
    if (!order?.id || !to) return { queued: false };

    const email = ORDER_EVENT_EMAILS[event];
    const orderId = `#${String(order.id).replace(/^#/, '')}`;
    const name = String(buyer?.name || order.buyer_name || 'Customer');
    const money = (value: unknown) => `৳${Number(value || 0).toLocaleString('en-US')}`;
    const rows: Array<[string, string]> = [
      ['Order ID', orderId],
      ['Total', money(order.grand_total ?? order.total_amount)],
    ];
    if (event !== 'payment_rejected' && Number(order.paid_amount) > 0) {
      rows.push([event === 'placed' ? 'Payment being checked' : 'Paid', money(order.paid_amount)]);
      rows.push(['Due on delivery', money(order.due_amount)]);
    }

    const bodyHtml = `
      <p>Hello <strong>${escapeHtml(name)}</strong>,</p>
      <p>${escapeHtml(email.message)}</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:13px;">
        ${rows
          .map(([label, value]) => `<tr><td style="color:#64748b;width:170px;">${label}</td><td style="font-weight:700;">${escapeHtml(value)}</td></tr>`)
          .join('')}
      </table>
    `;
    // A customer can pay again after a rejection, so a payment event is unique for each transaction.
    const reference = event === 'placed' ? '' : `:${order.transaction_id || order.payment_status || ''}`;
    const result = await notificationQueueService.enqueueEmailNotification({
      idempotencyKey: `order-event:${orderId}:${event}${reference}`,
      category: event === 'placed' ? 'order_placed' : 'order_payment',
      to,
      userId: buyer?.id || null,
      subject: `[${PLATFORM_NAME}] ${email.subject}: ${orderId}`,
      html: wrapBrandedEmailHtml({
        title: `${email.subject}: ${orderId}`,
        badgeText: email.badge,
        badgeColor: email.badgeColor,
        bodyHtml,
        platformName: PLATFORM_NAME,
        supportEmail: SUPPORT_EMAIL,
      }),
      text: `Hello ${name},\n\n${email.message}\n\n${rows.map(([label, value]) => `${label}: ${value}`).join('\n')}\n\nSupport: ${SUPPORT_EMAIL}`,
    });
    return { queued: result.enqueued };
  } catch (err) {
    console.error('Could not queue an order email:', scrubSensitiveText(err));
    return { queued: false };
  }
}


/**
 * Queues a customer email when an existing support ticket changes status.
 * The in-app notification remains the route's responsibility.
 */
export async function dispatchTicketStatusEmail(params: {
  ticket: any;
  previousStatus: string;
  newStatus: string;
}): Promise<{ queued: boolean }> {
  try {
    const { ticket, previousStatus, newStatus } = params;
    const previous = normalizeStatusKey(previousStatus);
    const next = normalizeStatusKey(newStatus);
    if (!ticket?.id || !next || previous === next) return { queued: false };

    const user = ticket.user_id ? await db.findUserById(String(ticket.user_id)) : undefined;
    const to = String(ticket.user_email || user?.email || '').trim().toLowerCase();
    if (!to) return { queued: false };

    const name = String(ticket.user_name || user?.name || 'Customer');
    const title = String(ticket.subject || ticket.title || 'Support Request');
    const ticketId = String(ticket.id);
    const previousLabel = formatStatusLabel(previous || 'pending');
    const nextLabel = formatStatusLabel(next);
    const subject = `[${PLATFORM_NAME}] Support Ticket #${ticketId} Status: ${nextLabel}`;
    const bodyHtml = `
      <p>Hello <strong>${escapeHtml(name)}</strong>,</p>
      <p>The status of your support ticket has been updated.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:13px;">
        <tr><td style="color:#64748b;width:150px;">Ticket ID</td><td style="font-weight:700;">#${escapeHtml(ticketId)}</td></tr>
        <tr><td style="color:#64748b;">Subject</td><td>${escapeHtml(title)}</td></tr>
        <tr><td style="color:#64748b;">Previous Status</td><td>${escapeHtml(previousLabel)}</td></tr>
        <tr><td style="color:#64748b;">New Status</td><td style="font-weight:700;color:#008080;">${escapeHtml(nextLabel)}</td></tr>
      </table>
      <p>You can view the latest update from your AR Market BD account.</p>
    `;
    const html = wrapBrandedEmailHtml({
      title: `Support Ticket #${ticketId} — ${nextLabel}`,
      badgeText: `Ticket Status: ${nextLabel}`,
      bodyHtml,
      platformName: PLATFORM_NAME,
      supportEmail: SUPPORT_EMAIL,
    });
    const stamp = String(ticket.updated_at || `${previous}->${next}`);
    const result = await notificationQueueService.enqueueEmailNotification({
      idempotencyKey: `ticket-status:${ticketId}:${stamp}:${previous}->${next}`,
      category: 'ticket_status',
      to,
      userId: ticket.user_id || user?.id || null,
      subject,
      html,
      text: `Hello ${name},\n\nYour support ticket #${ticketId} (${title}) status changed from ${previousLabel} to ${nextLabel}.\n\nAR Market BD Support: ${SUPPORT_EMAIL}`,
      metadata: { ticketId, previousStatus: previous, newStatus: next },
    });
    return { queued: result.enqueued };
  } catch (err) {
    console.error('Could not queue a ticket status email:', scrubSensitiveText(err));
    return { queued: false };
  }
}

interface SellerTemplateDefinition {
  subject: string;
  title: string;
  badgeText: string;
  badgeColor?: string;
  bodyHtml: string;
  bodyText: string;
}

const SELLER_STATUS_TEMPLATES: Record<SellerStatusTemplateKey, SellerTemplateDefinition> = {
  Pending: {
    subject: 'Your Seller Account is Under Review — {{Platform_Name}}',
    title: 'Seller Application Under Review',
    badgeText: 'Status: Pending Verification',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Thank you for registering as a seller on <strong>{{Platform_Name}}</strong>. Your seller account and submitted verification details are currently <strong>Pending Review</strong>.</p>
      <p>Our onboarding compliance team reviews applications promptly. You will receive an email notification as soon as a decision is made.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nYour seller account on {{Platform_Name}} is currently Pending Review. Our verification team will notify you once reviewed.\n\nSupport: {{Support_Email}}',
  },
  Approved: {
    subject: 'Congratulations! Your Seller Account is Approved — {{Platform_Name}}',
    title: 'Your Seller Account Has Been Approved',
    badgeText: 'Status: Approved',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Congratulations! Your KYC verification on <strong>{{Platform_Name}}</strong> has been successfully approved.</p>
      <p>Your storefront is now active. You can add products, manage inventory, and fulfill customer orders from your Seller Dashboard.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nCongratulations! Your seller account on {{Platform_Name}} has been Approved. You can now publish products and accept orders from your Seller Dashboard.\n\nSupport: {{Support_Email}}',
  },
  'Need Docs': {
    subject: 'Action Required: Additional Documents Needed — {{Platform_Name}}',
    title: 'Additional Verification Documents Required',
    badgeText: 'Status: Need Docs',
    badgeColor: '#d97706',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Our verification team reviewed your seller application on <strong>{{Platform_Name}}</strong> and requires additional documentation before approval.</p>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px;margin:14px 0;">
        <strong>Reviewer Note / Reason:</strong><br/>{{ReasonHtml}}
      </div>
      <p>Please log in to your Seller Dashboard and upload clear copies of the requested documents.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nAdditional documents are required for your seller verification on {{Platform_Name}}.\nReason: {{Reason}}\nPlease upload the requested documents from your Seller Dashboard.\n\nSupport: {{Support_Email}}',
  },
  Rejected: {
    subject: 'Update on Your Seller Application — {{Platform_Name}}',
    title: 'Seller Verification Rejected',
    badgeText: 'Status: Rejected',
    badgeColor: '#dc2626',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>We regret to inform you that your seller verification on <strong>{{Platform_Name}}</strong> could not be approved at this time.</p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px;margin:14px 0;">
        <strong>Reason:</strong><br/>{{ReasonHtml}}
      </div>
      <p>Please review the feedback above, update your KYC details, and resubmit your application or reach out to {{Support_Email}}.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nYour seller application on {{Platform_Name}} was Rejected.\nReason: {{Reason}}\nPlease update your documents and resubmit, or contact {{Support_Email}}.',
  },
  Suspended: {
    subject: 'Important Notice: Seller Account Suspended — {{Platform_Name}}',
    title: 'Your Seller Account Has Been Suspended',
    badgeText: 'Status: Suspended',
    badgeColor: '#dc2626',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Your seller account on <strong>{{Platform_Name}}</strong> has been <strong>Suspended</strong> due to a compliance or policy review.</p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px;margin:14px 0;">
        <strong>Reason:</strong><br/>{{ReasonHtml}}
      </div>
      <p>While suspended, your listings are hidden from public view. Please contact <a href="mailto:{{Support_Email}}" style="color:#008080;">{{Support_Email}}</a> to resolve this matter.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nYour seller account on {{Platform_Name}} has been Suspended.\nReason: {{Reason}}\nPlease contact {{Support_Email}} for assistance.',
  },
  Unsuspended: {
    subject: 'Good News: Your Seller Account Has Been Unsuspended — {{Platform_Name}}',
    title: 'Seller Account Suspension Lifted',
    badgeText: 'Status: Unsuspended',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Your seller account suspension on <strong>{{Platform_Name}}</strong> has been lifted (<strong>Unsuspended</strong>).</p>
      <p>You may now access your Seller Dashboard and review your storefront and verification status.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nYour seller account on {{Platform_Name}} has been Unsuspended. You can now access your Seller Dashboard.\n\nSupport: {{Support_Email}}',
  },
  Locked: {
    subject: 'Security Alert: Seller Account Locked — {{Platform_Name}}',
    title: 'Your Seller Account Has Been Locked',
    badgeText: 'Status: Locked',
    badgeColor: '#dc2626',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Your seller profile on <strong>{{Platform_Name}}</strong> has been temporarily <strong>Locked</strong> by platform administration.</p>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px;margin:14px 0;">
        <strong>Reason:</strong><br/>{{ReasonHtml}}
      </div>
      <p>Seller dashboard operations are restricted until unlocked. Please contact <a href="mailto:{{Support_Email}}" style="color:#008080;">{{Support_Email}}</a>.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nYour seller account on {{Platform_Name}} has been Locked.\nReason: {{Reason}}\nPlease contact {{Support_Email}} for assistance.',
  },
  Unlocked: {
    subject: 'Your Seller Account Has Been Unlocked — {{Platform_Name}}',
    title: 'Seller Account Unlocked',
    badgeText: 'Status: Unlocked',
    bodyHtml: `
      <p>Hello <strong>{{Name}}</strong>,</p>
      <p>Your seller profile on <strong>{{Platform_Name}}</strong> has been <strong>Unlocked</strong> and full merchant dashboard access has been restored.</p>
      <p>Thank you for your cooperation.</p>
    `,
    bodyText:
      'Hello {{Name}},\n\nYour seller account on {{Platform_Name}} has been Unlocked and full access is restored.\n\nSupport: {{Support_Email}}',
  },
};

export function resolveSellerStatusTemplateKey(
  rawStatus: string,
  previousRawStatus?: string
): SellerStatusTemplateKey | null {
  const nextNorm = normalizeStatusKey(rawStatus);
  const prevNorm = normalizeStatusKey(previousRawStatus);

  if (nextNorm === 'unsuspended' || (prevNorm === 'suspended' && nextNorm === 'pending')) {
    return 'Unsuspended';
  }
  if (nextNorm === 'pending') return 'Pending';
  if (nextNorm === 'approved') return 'Approved';
  if (nextNorm === 'need_docs') return 'Need Docs';
  if (nextNorm === 'rejected') return 'Rejected';
  if (nextNorm === 'suspended') return 'Suspended';
  if (nextNorm === 'locked') return 'Locked';
  if (nextNorm === 'unlocked') return 'Unlocked';
  return null;
}

export async function dispatchSellerStatusEmail(params: {
  seller: any;
  previousStatus?: string;
  newStatus: string;
  reason?: string;
}): Promise<{ queued: boolean; skippedDuplicate?: boolean; templateKey?: SellerStatusTemplateKey; jobId?: string }> {
  const { seller, previousStatus, newStatus, reason } = params;
  if (!seller) return { queued: false };

  const prevNorm = normalizeStatusKey(previousStatus);
  const nextNorm = normalizeStatusKey(newStatus);
  if (prevNorm && nextNorm && prevNorm === nextNorm) {
    return { queued: false, skippedDuplicate: true };
  }

  const templateKey = resolveSellerStatusTemplateKey(newStatus, previousStatus);
  if (!templateKey) return { queued: false };

  const email = String(seller.email || '').trim().toLowerCase();
  if (!email) return { queued: false, templateKey };

  const tpl = SELLER_STATUS_TEMPLATES[templateKey];
  const sellerName = String(seller.name || seller.store_name || 'Seller');
  const cleanReason = String(reason || '').trim() || 'Reviewed by platform compliance team.';

  const vars = {
    Platform_Name: PLATFORM_NAME,
    Name: sellerName,
    Support_Email: SUPPORT_EMAIL,
    Reason: cleanReason,
    ReasonHtml: escapeHtml(cleanReason),
  };

  const subject = renderTemplateString(tpl.subject, vars);
  const title = renderTemplateString(tpl.title, vars);
  const bodyHtml = renderTemplateString(tpl.bodyHtml, {
    ...vars,
    Name: escapeHtml(sellerName),
    Platform_Name: escapeHtml(PLATFORM_NAME),
    Support_Email: escapeHtml(SUPPORT_EMAIL),
  });
  const text = renderTemplateString(tpl.bodyText, vars);
  const html = wrapBrandedEmailHtml({
    title,
    badgeText: tpl.badgeText,
    badgeColor: tpl.badgeColor,
    bodyHtml,
    platformName: PLATFORM_NAME,
    supportEmail: SUPPORT_EMAIL,
  });

  const stamp = String(seller.updated_at || new Date().toISOString());
  const qRes = await notificationQueueService.enqueueEmailNotification({
    idempotencyKey: `seller-status:${seller.id}:${stamp}:${prevNorm || 'none'}->${templateKey}`,
    category: 'seller_status',
    to: email,
    userId: seller.id,
    subject,
    html,
    text,
    metadata: {
      sellerId: seller.id,
      statusKey: templateKey,
      previousStatus: prevNorm || null,
    },
  });

  return {
    queued: qRes.enqueued,
    templateKey,
    jobId: qRes.jobId,
  };
}
