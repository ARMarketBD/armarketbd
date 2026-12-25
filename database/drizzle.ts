import os from 'os';
import path from 'path';
import { getTableName, is, Table } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { describeConnection } from '../config/database';
import * as sqliteSchema from '../app/Models/schema';
import { resolveConnection } from './connection';
import { DatabaseClient } from './client';
import { insertDefaultRows } from './defaults';
import { connectionFailure, toDatabaseError } from './errors';
import type { NetworkDatabase } from './network';
import type { SqliteEngine } from './sqliteEngine';

/**
 * The database runtime. DB_CONNECTION picks the engine once, at startup, and nothing else in the
 * application knows which one is in use. There is no fallback: if the chosen database cannot be
 * reached, startup fails.
 */
const isVitestWorker = process.env.VITEST === 'true' && process.env.AR_TEST_USE_MAIN_DB !== 'true';
const configured = resolveConnection();

// Suppress Node.js experimental SQLite warning
if (typeof process !== 'undefined') {
  const defaultEmitWarning = process.emitWarning;
  process.emitWarning = (warning: string | Error, ...args: any[]) => {
    const msg = typeof warning === 'string' ? warning : warning?.message || '';
    if (msg.includes('SQLite') || msg.includes('node:sqlite')) {
      return;
    }
    return (defaultEmitWarning as any).call(process, warning, ...args);
  };
  process.on('warning', (warning) => {
    if (
      warning.name === 'ExperimentalWarning' &&
      (warning.message.includes('SQLite') || warning.message.includes('node:sqlite'))
    ) {
      return;
    }
    console.warn(warning);
  });
}

type Engine =
  | { driver: 'sqlite'; adapter: SqliteEngine }
  | { driver: 'pgsql' | 'mysql'; adapter: NetworkDatabase };

async function openEngine(): Promise<Engine> {
  // Drivers load on demand, so a SQLite installation never opens or needs a network driver.
  if (configured.driver === 'sqlite') {
    const { createSqliteEngine, removeSqliteFiles } = await import('./sqliteEngine');
    if (!isVitestWorker) return { driver: 'sqlite', adapter: createSqliteEngine(configured.database) };
    // Every test worker gets its own file, never the configured one.
    const file = path.join(os.tmpdir(), `armarket-vitest-${process.pid}-${process.env.VITEST_POOL_ID || '0'}.db`);
    const adapter = createSqliteEngine(file);
    process.once('exit', () => {
      try {
        adapter.connection.close();
      } catch {}
      removeSqliteFiles(file);
    });
    return { driver: 'sqlite', adapter };
  }

  const { createNetworkDatabase } = await import('./network');
  if (isVitestWorker) {
    const { createTestDatabase } = await import('./testDatabase');
    return { driver: configured.driver, adapter: createNetworkDatabase(await createTestDatabase(configured)) };
  }
  return { driver: configured.driver, adapter: createNetworkDatabase(configured) };
}

const STARTUP_ATTEMPTS = 10;

/** A database container often starts a few seconds after the app, so give it a moment. */
async function waitUntilReachable(engine: Engine): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await engine.adapter.ping();
    } catch (err) {
      if (attempt >= STARTUP_ATTEMPTS || toDatabaseError(err).kind !== 'connection') {
        await engine.adapter.close().catch(() => {});
        throw connectionFailure(configured, err);
      }
      console.warn(`[Database] Waiting for ${describeConnection(configured)} (attempt ${attempt} of ${STARTUP_ATTEMPTS}).`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

const engine = await openEngine();
await waitUntilReachable(engine);

const primaryKeys = Object.fromEntries(
  Object.values(sqliteSchema)
    .filter((table) => is(table, Table))
    .map((table) => {
      const { columns, primaryKeys: composite } = getTableConfig(table as any);
      const single = columns.filter((column) => column.primary);
      return [getTableName(table as any), (single.length ? single : composite.flatMap((key) => key.columns)).map((c) => c.name)];
    })
);

/** Runs application SQL on whichever engine is configured. See database/client.ts. */
export const database = new DatabaseClient(() => engine.adapter, primaryKeys);

/** Creates or upgrades the tables and adds the rows the app needs to start. Safe to repeat. */
export async function initializeDatabase(): Promise<void> {
  if (engine.driver === 'sqlite') {
    const { initializeSqliteSchema } = await import('./sqliteSchema');
    // Schema changes use the connection directly, so they must not land inside someone's transaction.
    await database.withSchemaLock(() => initializeSqliteSchema(engine.adapter.connection));
  } else {
    await engine.adapter.migrate();
  }
  await insertDefaultRows(database);
}

// Every importer may query straight away, so the tables exist before this module finishes loading.
await initializeDatabase();

/** Waits for an open transaction, then closes the file or the connection pool. Safe to repeat. */
let closing: Promise<void> | undefined;
export function closeDatabase(): Promise<void> {
  return (closing ??= database.withSchemaLock(() => engine.adapter.close()));
}

/** Drizzle ORM on the active engine, with that engine's schema as `activeSchema`. */
export const drizzleDb: any =
  engine.driver === 'sqlite'
    ? drizzle(
        async (sql, params, method) => {
          const statement = database.prepare(sql);
          if (method === 'run') {
            await statement.run(...params);
            return { rows: [] };
          }
          const rows = (await statement.all(...params)).map((row) => Object.values(row));
          return { rows: method === 'get' ? (rows[0] ?? []) : rows } as { rows: any[] };
        },
        { schema: sqliteSchema }
      )
    : engine.adapter.drizzle;

export const activeSchema: typeof sqliteSchema =
  engine.driver === 'sqlite'
    ? sqliteSchema
    : engine.driver === 'pgsql'
      ? ((await import('../app/Models/schema.pg')) as any)
      : ((await import('../app/Models/schema.mysql')) as any);

// Model serialization/deserialization helpers
export function parseUserRow(row: any): any {
  if (!row) return undefined;
  return {
    ...row,
    is_verified: Boolean(row.is_verified),
    mobile_verified: row.mobile_verified === undefined || row.mobile_verified === null ? true : Boolean(row.mobile_verified),
    account_active: row.account_active === undefined || row.account_active === null ? true : Boolean(row.account_active),
    mobile_verified_at: row.mobile_verified_at || undefined,
    two_factor_enabled: Boolean(row.two_factor_enabled),
    is_locked: Boolean(row.is_locked),
    is_suspended: Boolean(row.is_suspended),
    suspended_at: row.suspended_at || undefined,
    suspended_until: row.suspended_until || undefined,
    is_banned: Boolean(row.is_banned),
    banned_at: row.banned_at || undefined,
    feed_restricted: Boolean(row.feed_restricted),
    moderation_warnings: typeof row.moderation_warnings === 'string' ? safeJsonParse(row.moderation_warnings, []) : row.moderation_warnings || [],
    seller_commission_active: Boolean(row.seller_commission_active),
    commission_free_start_at: row.commission_free_start_at || undefined,
    commission_free_end_at: row.commission_free_end_at || undefined,
    commission_free_duration_value:
      row.commission_free_duration_value !== null && row.commission_free_duration_value !== undefined
        ? Number(row.commission_free_duration_value)
        : undefined,
    commission_free_duration_unit: row.commission_free_duration_unit || undefined,
    employee_id: row.employee_id || undefined,
    role_id: row.role_id || undefined,
    session_version: row.session_version !== null && row.session_version !== undefined ? Number(row.session_version) : 1,
    permissions: typeof row.permissions === 'string' ? safeJsonParse(row.permissions, []) : row.permissions || [],
    individual_permissions_add:
      typeof row.individual_permissions_add === 'string'
        ? safeJsonParse(row.individual_permissions_add, [])
        : row.individual_permissions_add || [],
    individual_permissions_revoke:
      typeof row.individual_permissions_revoke === 'string'
        ? safeJsonParse(row.individual_permissions_revoke, [])
        : row.individual_permissions_revoke || [],
    kyc_data: typeof row.kyc_data === 'string' ? safeJsonParse(row.kyc_data, undefined) : row.kyc_data,
    notifications: typeof row.notifications === 'string' ? safeJsonParse(row.notifications, []) : row.notifications || [],
    addresses: typeof row.addresses === 'string' ? safeJsonParse(row.addresses, []) : row.addresses || [],
    payment_methods: typeof row.payment_methods === 'string' ? safeJsonParse(row.payment_methods, []) : row.payment_methods || [],
    tickets: typeof row.tickets === 'string' ? safeJsonParse(row.tickets, []) : row.tickets || [],
    following_sellers: typeof row.following_sellers === 'string' ? safeJsonParse(row.following_sellers, []) : row.following_sellers || [],
    reviews: typeof row.reviews === 'string' ? safeJsonParse(row.reviews, []) : row.reviews || [],
    joined_groups: typeof row.joined_groups === 'string' ? safeJsonParse(row.joined_groups, []) : row.joined_groups || [],
    posts: typeof row.posts === 'string' ? safeJsonParse(row.posts, []) : row.posts || [],
    cart: typeof row.cart === 'string' ? safeJsonParse(row.cart, []) : row.cart || [],
    wishlist: typeof row.wishlist === 'string' ? safeJsonParse(row.wishlist, []) : row.wishlist || [],
    cashback_balance: Number(row.cashback_balance || 0),
    reward_points: Number(row.reward_points || 0),
    withdrawn_amount: Number(row.withdrawn_amount || 0),
  };
}

export function parseProductRow(row: any): any {
  if (!row) return undefined;
  const parsedColors =
    typeof row.colors_json === 'string'
      ? safeJsonParse(row.colors_json, [])
      : Array.isArray(row.colors)
      ? row.colors
      : [];
  const parsedSizes =
    typeof row.sizes_json === 'string'
      ? safeJsonParse(row.sizes_json, [])
      : Array.isArray(row.sizes)
      ? row.sizes
      : [];
  const attributesEnabled = Boolean(row.attributes_enabled) && (parsedColors.length > 0 || parsedSizes.length > 0);
  const parsedImageUrlsRaw =
    typeof row.image_urls === 'string'
      ? safeJsonParse(row.image_urls, [])
      : Array.isArray(row.image_urls)
      ? row.image_urls
      : [];
  const resolvedImageUrls: string[] = [];
  const pushValidImg = (val: unknown) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed && !resolvedImageUrls.includes(trimmed) && resolvedImageUrls.length < 5) {
        resolvedImageUrls.push(trimmed);
      }
    }
  };
  if (Array.isArray(parsedImageUrlsRaw)) {
    parsedImageUrlsRaw.forEach(pushValidImg);
  }
  if (resolvedImageUrls.length === 0 && typeof row.image_url === 'string' && row.image_url.trim()) {
    pushValidImg(row.image_url);
  }
  const primaryImageUrl = resolvedImageUrls[0] || (typeof row.image_url === 'string' ? row.image_url.trim() : '') || undefined;
  return {
    ...row,
    image_url: primaryImageUrl,
    image_urls: resolvedImageUrls,
    images: resolvedImageUrls,
    is_featured: Boolean(row.is_featured),
    price: Number(row.price || 0),
    old_price: row.old_price ? Number(row.old_price) : undefined,
    stock: Number(row.stock || 0),
    views_count: Number(row.views_count || 0),
    weight_kg: row.weight_kg ? Number(row.weight_kg) : undefined,
    moq: row.moq ? Number(row.moq) : undefined,
    import_cost_bdt: row.import_cost_bdt ? Number(row.import_cost_bdt) : undefined,
    origin_country: row.origin_country || row.country_source || undefined,
    packaging_type: row.packaging_type === 'per_carton' ? 'per_carton' : 'per_piece',
    unit_weight: row.unit_weight !== null && row.unit_weight !== undefined ? Number(row.unit_weight) : undefined,
    carton_weight: row.carton_weight !== null && row.carton_weight !== undefined ? Number(row.carton_weight) : undefined,
    pieces_per_carton: row.pieces_per_carton !== null && row.pieces_per_carton !== undefined ? Number(row.pieces_per_carton) : undefined,
    unit_cbm: row.unit_cbm !== null && row.unit_cbm !== undefined ? Number(row.unit_cbm) : undefined,
    carton_cbm: row.carton_cbm !== null && row.carton_cbm !== undefined ? Number(row.carton_cbm) : undefined,
    cbm_input_mode: row.cbm_input_mode === 'dimensions' ? 'dimensions' : 'direct',
    dim_length_cm: row.dim_length_cm !== null && row.dim_length_cm !== undefined ? Number(row.dim_length_cm) : undefined,
    dim_width_cm: row.dim_width_cm !== null && row.dim_width_cm !== undefined ? Number(row.dim_width_cm) : undefined,
    dim_height_cm: row.dim_height_cm !== null && row.dim_height_cm !== undefined ? Number(row.dim_height_cm) : undefined,
    minimum_order_quantity: row.minimum_order_quantity ? Number(row.minimum_order_quantity) : (row.moq ? Number(row.moq) : 1),
    minimum_order_unit: row.minimum_order_unit === 'cartons' || row.packaging_type === 'per_carton' ? 'cartons' : 'pieces',
    air_shipping_enabled: Boolean(row.air_shipping_enabled),
    air_calculation_method: row.air_calculation_method || null,
    air_rate_per_kg: row.air_rate_per_kg !== null && row.air_rate_per_kg !== undefined ? Number(row.air_rate_per_kg) : undefined,
    air_rate_per_cbm: row.air_rate_per_cbm !== null && row.air_rate_per_cbm !== undefined ? Number(row.air_rate_per_cbm) : undefined,
    air_fixed_cost: row.air_fixed_cost !== null && row.air_fixed_cost !== undefined ? Number(row.air_fixed_cost) : undefined,
    sea_shipping_enabled: Boolean(row.sea_shipping_enabled),
    sea_calculation_method: row.sea_calculation_method || null,
    sea_rate_per_kg: row.sea_rate_per_kg !== null && row.sea_rate_per_kg !== undefined ? Number(row.sea_rate_per_kg) : undefined,
    sea_rate_per_cbm: row.sea_rate_per_cbm !== null && row.sea_rate_per_cbm !== undefined ? Number(row.sea_rate_per_cbm) : undefined,
    sea_fixed_cost: row.sea_fixed_cost !== null && row.sea_fixed_cost !== undefined ? Number(row.sea_fixed_cost) : undefined,
    attributes_enabled: attributesEnabled,
    colors: attributesEnabled ? parsedColors : [],
    sizes: attributesEnabled ? parsedSizes : [],
  };
}

export function parseOrderRow(row: any): any {
  if (!row) return undefined;
  const { call_state: callState, ...columns } = row;
  return {
    ...columns,
    ...(typeof callState === 'string' ? safeJsonParse(callState, {}) : {}),
    items: typeof row.items === 'string' ? safeJsonParse(row.items, []) : row.items || [],
    status_history: typeof row.status_history === 'string' ? safeJsonParse(row.status_history, undefined) : row.status_history,
    total_amount: Number(row.total_amount || 0),
    total_product_price: row.total_product_price !== null && row.total_product_price !== undefined ? Number(row.total_product_price) : undefined,
    total_import_shipping_cost: row.total_import_shipping_cost !== null && row.total_import_shipping_cost !== undefined ? Number(row.total_import_shipping_cost) : undefined,
    total_bd_delivery_charge: row.total_bd_delivery_charge !== null && row.total_bd_delivery_charge !== undefined ? Number(row.total_bd_delivery_charge) : undefined,
    grand_total: row.grand_total !== null && row.grand_total !== undefined ? Number(row.grand_total) : undefined,
    sale_amount: row.sale_amount ? Number(row.sale_amount) : undefined,
    marketplace_commission_percent:
      row.marketplace_commission_percent !== null && row.marketplace_commission_percent !== undefined
        ? Number(row.marketplace_commission_percent)
        : undefined,
    marketplace_commission_amount:
      row.marketplace_commission_amount !== null && row.marketplace_commission_amount !== undefined
        ? Number(row.marketplace_commission_amount)
        : undefined,
    commission_free_applied: Boolean(row.commission_free_applied),
    cod_fee: row.cod_fee ? Number(row.cod_fee) : undefined,
    cod_commission_amount: row.cod_commission_amount ? Number(row.cod_commission_amount) : undefined,
    seller_earnings: row.seller_earnings ? Number(row.seller_earnings) : undefined,
    is_cod: Boolean(row.is_cod),
    is_advance_paid: Boolean(row.is_advance_paid),
    requires_advance: Boolean(row.requires_advance),
    advance_percent: row.advance_percent ? Number(row.advance_percent) : undefined,
    advance_amount: row.advance_amount ? Number(row.advance_amount) : undefined,
    paid_amount: row.paid_amount ? Number(row.paid_amount) : undefined,
    due_amount: row.due_amount ? Number(row.due_amount) : undefined,
    coupon_discount: row.coupon_discount ? Number(row.coupon_discount) : undefined,
    applied_discount: row.applied_discount ? Number(row.applied_discount) : undefined,
    is_free_shipping: Boolean(row.is_free_shipping),
    commission_rate: row.commission_rate ? Number(row.commission_rate) : undefined,
    commission_amount: row.commission_amount ? Number(row.commission_amount) : undefined,
    shipping_cost: row.shipping_cost ? Number(row.shipping_cost) : undefined,
    courier_dispatch:
      typeof row.courier_dispatch === 'string' ? safeJsonParse(row.courier_dispatch, undefined) : row.courier_dispatch || undefined,
    idempotency_key: row.idempotency_key || undefined,
  };
}

export function parseCouponRow(row: any): any {
  if (!row) return undefined;
  return {
    ...row,
    value: Number(row.value || 0),
    first_order_only: Boolean(row.first_order_only),
    giftable_system: Boolean(row.giftable_system),
    min_purchase: Number(row.min_purchase || 0),
    max_discount: row.max_discount !== null && row.max_discount !== undefined ? Number(row.max_discount) : undefined,
    total_usage_limit: row.total_usage_limit !== null && row.total_usage_limit !== undefined ? Number(row.total_usage_limit) : 1000,
    per_user_limit: row.per_user_limit !== null && row.per_user_limit !== undefined ? Number(row.per_user_limit) : 1,
    popup_deadline_hours: row.popup_deadline_hours !== null && row.popup_deadline_hours !== undefined ? Number(row.popup_deadline_hours) : undefined,
    promote_banner_popup: Boolean(row.promote_banner_popup),
    times_used: Number(row.times_used || 0),
    category_restriction: row.category_restriction || 'All Categories',
    intention_strategy: row.intention_strategy || 'Manual Usage',
    seller_type: row.seller_type || 'All Merchants',
  };
}

function safeJsonParse(val: string, fallback: any) {
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}
