import type { DatabaseClient } from './client';
import { STARTER_ROLE_TEMPLATES } from '../src/utils/rbacCatalog';

const DEFAULT_FAQS = [
  {
    id: 'faq_delivery_time',
    question: 'How long does delivery take across Bangladesh?',
    answer: 'Standard retail deliveries arrive within 24–48 hours inside Dhaka and 48–72 hours across all other districts.',
    sort_order: 1,
  },
  {
    id: 'faq_payment_methods',
    question: 'Which payment methods are supported?',
    answer: 'We accept Cash on Delivery (COD), bKash, Nagad, Rocket, and verified bank transfers for advance and wholesale orders.',
    sort_order: 2,
  },
  {
    id: 'faq_wholesale_moq',
    question: 'How do Wholesale MOQ and Import shipping work?',
    answer: 'Wholesale listings display factory Minimum Order Quantities (MOQ) with tiered bulk pricing, while Import listings include transparent Air & Sea shipping calculators.',
    sort_order: 3,
  },
  {
    id: 'faq_order_tracking',
    question: 'How can I track my order status?',
    answer: 'Use the Order Tracking page with your Order ID (or QR invoice code) to view real-time confirmation, dispatch, and courier updates.',
    sort_order: 4,
  },
];

/** Adds the rows every installation starts with. Existing rows are never changed. */
export async function insertDefaultRows(database: DatabaseClient): Promise<void> {
  await database.transaction(async () => {
    const nowIso = new Date().toISOString();

    await database
      .prepare(
        `INSERT OR IGNORE INTO site_branding (
          id, dashboard_logo_url, storefront_logo_url, invoice_logo_url, favicon_url,
          marketplace_active, marketplace_primary_value, marketplace_audit_notes,
          updated_by, updated_at
        ) VALUES ('singleton', NULL, NULL, NULL, NULL, 1, ?, ?, 'system', ?)`
      )
      .run(
        'Marketplace Commission & Vendor Terms Active',
        'Verified multi-vendor marketplace governance & brand identity settings.',
        nowIso
      );

    await database
      .prepare("INSERT OR IGNORE INTO employee_id_sequence (id, last_seq, updated_at) VALUES ('employee', 0, ?)")
      .run(nowIso);

    // All starter roles on a new installation. Later only the protected Super Admin role is restored,
    // so roles that an admin deleted stay deleted.
    const roleCount = await database.prepare('SELECT COUNT(*) AS cnt FROM rbac_roles').get();
    const roles = Number(roleCount?.cnt) ? STARTER_ROLE_TEMPLATES.slice(0, 1) : STARTER_ROLE_TEMPLATES;
    for (const [index, role] of roles.entries()) {
      await database
        .prepare(
          `INSERT OR IGNORE INTO rbac_roles (
            id, name, description, is_system_protected, is_template, permissions_json, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'system', ?, ?)`
        )
        .run(
          role.id,
          role.name,
          role.description,
          role.is_system_protected || (roles.length === 1 && index === 0) ? 1 : 0,
          role.is_template ? 1 : 0,
          JSON.stringify(role.permissions),
          nowIso,
          nowIso
        );
    }

    if (await database.prepare("SELECT id FROM chat_settings WHERE id = 'singleton'").get()) return;
    await database
      .prepare(
        `INSERT INTO chat_settings (
          id, assistant_name, subtitle, welcome_message, theme_color, logo_url, updated_by, updated_at
        ) VALUES ('singleton', ?, ?, ?, ?, NULL, 'system', ?)`
      )
      .run(
        'Sobai AI',
        'Your Smart Shopping Assistant',
        'Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.',
        '#008080',
        nowIso
      );
    const faqCount = await database.prepare('SELECT COUNT(*) AS cnt FROM chat_faqs').get();
    if (Number(faqCount?.cnt)) return;
    for (const faq of DEFAULT_FAQS) {
      await database
        .prepare(
          `INSERT INTO chat_faqs (id, question, answer, sort_order, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)`
        )
        .run(faq.id, faq.question, faq.answer, faq.sort_order, nowIso, nowIso);
    }
  });
}
