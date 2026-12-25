import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolveActiveConnection } from './connection';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import * as schema from '@/app/Models/schema';
import { STARTER_ROLE_TEMPLATES } from '../src/utils/rbacCatalog';

const isVitestWorker = process.env.VITEST === 'true' && process.env.AR_TEST_USE_MAIN_DB !== 'true';
// DB_CONNECTION / DB_DATABASE / DB_URL are resolved in config/database.ts.
// Only sqlite is implemented at runtime for now; other drivers fail fast with a clear message.
const activeConnection = resolveActiveConnection();
if (activeConnection.driver !== 'sqlite') {
  throw new Error('Unreachable: only the sqlite driver is implemented.');
}

const dbPath = isVitestWorker
  ? path.join(os.tmpdir(), `armarket-vitest-${process.pid}-${process.env.VITEST_POOL_ID || '0'}.db`)
  : activeConnection.database;

const dataDir = path.dirname(dbPath);
if (!isVitestWorker && dbPath !== ':memory:' && !fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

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

function removeSqliteFiles(targetPath: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${targetPath}${suffix}`;
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch (unlinkErr) {
      console.warn(`Could not remove SQLite file ${file}:`, unlinkErr);
    }
  }
}

function configureSqlitePragmas(instance: DatabaseSync) {
  instance.exec('PRAGMA busy_timeout = 5000;');
  instance.exec('PRAGMA journal_mode = WAL;');
  instance.exec('PRAGMA synchronous = NORMAL;');
  instance.exec('PRAGMA foreign_keys = ON;');
}

function validateSqliteSchemaAndTables(instance: DatabaseSync) {
  try {
    instance.exec('PRAGMA wal_checkpoint(PASSIVE);');
  } catch {}

  const integrityRow = instance.prepare('PRAGMA integrity_check(1)').get() as
    | { integrity_check?: string }
    | undefined;
  if (integrityRow?.integrity_check !== 'ok') {
    console.warn(
      '⚠️ SQLite integrity issue detected, attempting REINDEX recovery:',
      integrityRow?.integrity_check
    );
    instance.exec('REINDEX;');
    const recheckRow = instance.prepare('PRAGMA integrity_check(1)').get() as
      | { integrity_check?: string }
      | undefined;
    if (recheckRow?.integrity_check !== 'ok') {
      throw new Error(`SQLite integrity check failed after REINDEX: ${recheckRow?.integrity_check}`);
    }
  }

  const orphanIndexes = instance
    .prepare(
      `SELECT name, tbl_name FROM sqlite_master
       WHERE type = 'index'
         AND name NOT LIKE 'sqlite_autoindex_%'
         AND NOT EXISTS (
           SELECT 1 FROM sqlite_master t WHERE t.type = 'table' AND t.name = sqlite_master.tbl_name
         )`
    )
    .all() as Array<{ name: string; tbl_name: string }>;

  if (orphanIndexes.length > 0) {
    throw new Error(
      `Detected orphan SQLite indexes without parent table: ${orphanIndexes.map((i) => `${i.name}->${i.tbl_name}`).join(', ')}`
    );
  }

  const firstTable = instance
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' LIMIT 1`)
    .get() as { name?: string } | undefined;
  if (firstTable?.name) {
    const safeName = firstTable.name.replace(/"/g, '""');
    instance.prepare(`SELECT 1 FROM "${safeName}" LIMIT 1`).get();
  } else {
    instance.prepare('SELECT count(*) AS cnt FROM sqlite_master').get();
  }
}

function openHealthySqlite(): DatabaseSync {
  let instance: DatabaseSync | null = null;
  try {
    instance = new DatabaseSync(dbPath);
    configureSqlitePragmas(instance);
    validateSqliteSchemaAndTables(instance);
    return instance;
  } catch (err: any) {
    console.warn('⚠️ Detected corrupted or malformed SQLite database, attempting recovery:', err?.message || err);
    try {
      instance?.close();
    } catch (_) {}

    // First attempt recovery by clearing stale lock/shm/wal files without destroying data
    try {
      for (const suffix of ['-shm', '-wal']) {
        const lockFile = `${dbPath}${suffix}`;
        if (fs.existsSync(lockFile)) {
          fs.unlinkSync(lockFile);
        }
      }
      const retryInstance = new DatabaseSync(dbPath);
      configureSqlitePragmas(retryInstance);
      validateSqliteSchemaAndTables(retryInstance);
      return retryInstance;
    } catch (_) {
      // If recovery failed, reinitialize pristine database file
      removeSqliteFiles(dbPath);
      const fresh = new DatabaseSync(dbPath);
      configureSqlitePragmas(fresh);
      return fresh;
    }
  }
}

let activeSqliteInstance: DatabaseSync = openHealthySqlite();

export function reconnectSqlite(): DatabaseSync {
  try {
    activeSqliteInstance.close();
  } catch {}
  activeSqliteInstance = openHealthySqlite();
  try {
    initializeDatabase();
  } catch (initErr) {
    console.warn('[SQLite] Reconnect initializeDatabase warning:', initErr);
  }
  return activeSqliteInstance;
}

export const sqlite: DatabaseSync = new Proxy({} as DatabaseSync, {
  get(_target, prop) {
    if (prop === 'reconnect') return reconnectSqlite;
    if (prop === 'rawInstance') return activeSqliteInstance;
    const value = Reflect.get(activeSqliteInstance, prop, activeSqliteInstance);
    if (typeof value === 'function') {
      return function (...args: any[]) {
        try {
          return value.apply(activeSqliteInstance, args);
        } catch (err: any) {
          const errMsg = String(err?.message || '');
          const isDbError =
            errMsg.includes('file is not a database') ||
            errMsg.includes('database is closed') ||
            errMsg.includes('disk I/O error') ||
            err?.code === 'ERR_SQLITE_ERROR';
          if (isDbError) {
            console.warn(`[SQLite] Caught recoverable database error: "${errMsg}". Reconnecting healthy SQLite instance...`);
            const fresh = reconnectSqlite();
            const refreshedValue = Reflect.get(fresh, prop, fresh);
            if (typeof refreshedValue === 'function') {
              return refreshedValue.apply(fresh, args);
            }
          }
          throw err;
        }
      };
    }
    return value;
  },
  set(_target, prop, value) {
    return Reflect.set(activeSqliteInstance, prop, value, activeSqliteInstance);
  },
  has(_target, prop) {
    return Reflect.has(activeSqliteInstance, prop);
  },
});

export function closeHealthySqlite(): void {
  try {
    sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {}
  try {
    activeSqliteInstance.close();
  } catch {}
}

if (isVitestWorker && typeof process !== 'undefined') {
  process.once('exit', () => {
    try {
      activeSqliteInstance.close();
    } catch {}
    removeSqliteFiles(dbPath);
  });
}

// Drizzle ORM instance wrapping SQLite
export const drizzleDb =
// @ts-ignore
 drizzle(
  async (sql, params, method) => {
    try {
      if (method === 'get') {
        const row = sqlite.prepare(sql).get(...params);
        return { rows: row ? Object.values(row) : [] };
      } else if (method === 'all' || method === 'values') {
        const rows = sqlite.prepare(sql).all(...params);
        return { rows: rows.map((r: any) => Object.values(r)) };
      } else {
        sqlite.prepare(sql).run(...params);
        return { rows: [] };
      }
    } catch (err: any) {
      console.error('Drizzle query execution error:', err?.message || err);
      throw err;
    }
  },
  { schema }
);

// Initialize database schema tables
export function initializeDatabase() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      is_verified INTEGER NOT NULL DEFAULT 0,
      verification_token TEXT,
      verification_token_expires TEXT,
      reset_token_hash TEXT,
      reset_token_expires TEXT,
      refresh_token_hash TEXT,
      two_factor_secret TEXT,
      two_factor_temp_secret TEXT,
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      seller_status TEXT DEFAULT 'unverified',
      business_type TEXT,
      shop_id TEXT,
      customer_id TEXT,
      store_name TEXT,
      store_description TEXT,
      phone TEXT,
      avatar TEXT,
      cover_photo TEXT,
      address TEXT,
      bio TEXT,
      is_locked INTEGER DEFAULT 0,
      lock_reason TEXT,
      is_suspended INTEGER DEFAULT 0,
      suspension_reason TEXT,
      suspended_at TEXT,
      suspended_until TEXT,
      is_banned INTEGER DEFAULT 0,
      ban_reason TEXT,
      banned_at TEXT,
      feed_restricted INTEGER DEFAULT 0,
      feed_restriction_reason TEXT,
      moderation_warnings TEXT,
      admin_type TEXT,
      designation TEXT,
      permissions TEXT,
      seller_commission_percent REAL,
      seller_commission_active INTEGER DEFAULT 1,
      commission_free_start_at TEXT,
      commission_free_end_at TEXT,
      commission_free_duration_value INTEGER,
      commission_free_duration_unit TEXT,
      kyc_data TEXT,
      notifications TEXT,
      addresses TEXT,
      payment_methods TEXT,
      tickets TEXT,
      following_sellers TEXT,
      reviews TEXT,
      joined_groups TEXT,
      posts TEXT,
      cart TEXT,
      wishlist TEXT,
      cashback_balance REAL DEFAULT 0,
      reward_points INTEGER DEFAULT 0,
      withdrawn_amount REAL DEFAULT 0,
      mobile_verified INTEGER NOT NULL DEFAULT 1,
      account_active INTEGER NOT NULL DEFAULT 1,
      mobile_verified_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(email, role)
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      old_price REAL,
      category TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      image_url TEXT,
      image_urls TEXT,
      video_url TEXT,
      vendor_type TEXT,
      sku TEXT,
      brand TEXT,
      badge TEXT,
      is_featured INTEGER DEFAULT 0,
      special_offer_id TEXT,
      weight_kg REAL,
      moq INTEGER,
      country_source TEXT,
      import_cost_bdt REAL,
      origin_country TEXT,
      packaging_type TEXT DEFAULT 'per_piece',
      unit_weight REAL,
      carton_weight REAL,
      pieces_per_carton INTEGER,
      unit_cbm REAL,
      carton_cbm REAL,
      cbm_input_mode TEXT DEFAULT 'direct',
      dim_length_cm REAL,
      dim_width_cm REAL,
      dim_height_cm REAL,
      minimum_order_quantity INTEGER DEFAULT 1,
      minimum_order_unit TEXT DEFAULT 'pieces',
      air_shipping_enabled INTEGER DEFAULT 0,
      air_calculation_method TEXT,
      air_rate_per_kg REAL,
      air_rate_per_cbm REAL,
      air_fixed_cost REAL,
      sea_shipping_enabled INTEGER DEFAULT 0,
      sea_calculation_method TEXT,
      sea_rate_per_kg REAL,
      sea_rate_per_cbm REAL,
      sea_fixed_cost REAL,
      supplier_location TEXT,
      meta_title TEXT,
      meta_keywords TEXT,
      meta_description TEXT,
      courier_status TEXT DEFAULT 'locked',
      attributes_enabled INTEGER DEFAULT 0,
      colors_json TEXT,
      sizes_json TEXT,
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      buyer_id TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      buyer_customer_id TEXT,
      buyer_phone TEXT,
      buyer_address TEXT,
      buyer_district TEXT,
      items TEXT NOT NULL,
      total_amount REAL NOT NULL,
      total_product_price REAL,
      total_import_shipping_cost REAL,
      total_bd_delivery_charge REAL,
      grand_total REAL,
      sale_amount REAL,
      marketplace_commission_type TEXT,
      marketplace_commission_percent REAL,
      marketplace_commission_amount REAL,
      commission_free_applied INTEGER DEFAULT 0,
      cod_fee REAL,
      cod_commission_amount REAL,
      seller_earnings REAL,
      is_cod INTEGER DEFAULT 0,
      payment_method TEXT,
      payment_gateway TEXT,
      is_advance_paid INTEGER DEFAULT 0,
      requires_advance INTEGER DEFAULT 0,
      advance_percent REAL,
      advance_amount REAL,
      paid_amount REAL,
      due_amount REAL,
      payment_choice TEXT,
      sender_number TEXT,
      payment_sender_account TEXT,
      sender_phone TEXT,
      transaction_id TEXT,
      trx_id TEXT,
      payment_status TEXT,
      payment_verified_at TEXT,
      payment_verified_by TEXT,
      order_segment TEXT,
      coupon_code TEXT,
      coupon_discount REAL,
      applied_discount REAL,
      is_free_shipping INTEGER DEFAULT 0,
      coupon_funded_by TEXT,
      commission_rate REAL,
      commission_amount REAL,
      status TEXT NOT NULL DEFAULT 'pending',
      status_history TEXT,
      invoice_number TEXT,
      invoice_url TEXT,
      delivery_partner TEXT,
      tracking_code TEXT,
      estimated_delivery TEXT,
      shipping_cost REAL,
      shipping_address TEXT,
      idempotency_key TEXT,
      courier_dispatch TEXT,
      call_state TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      icon TEXT,
      image_url TEXT,
      banner_url TEXT,
      description TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      logo_url TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL,
      value REAL NOT NULL,
      first_order_only INTEGER DEFAULT 0,
      giftable_system INTEGER DEFAULT 0,
      intention_strategy TEXT DEFAULT 'Manual Usage',
      funded_by TEXT DEFAULT 'platform',
      category_restriction TEXT,
      min_purchase REAL DEFAULT 0,
      max_discount REAL,
      total_usage_limit INTEGER DEFAULT 1000,
      per_user_limit INTEGER DEFAULT 1,
      start_date TEXT,
      expiry_date TEXT,
      popup_deadline_hours INTEGER,
      promote_banner_popup INTEGER DEFAULT 0,
      banner_image TEXT,
      status TEXT DEFAULT 'active',
      times_used INTEGER DEFAULT 0,
      created_at TEXT,
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS commission_settings (
      id TEXT PRIMARY KEY,
      platform_commission_enabled INTEGER DEFAULT 1,
      category_commission_enabled INTEGER DEFAULT 1,
      seller_commission_enabled INTEGER DEFAULT 1,
      retailer_commission_percent REAL DEFAULT 3.0,
      wholesaler_commission_percent REAL DEFAULT 2.0,
      importer_commission_percent REAL DEFAULT 1.5,
      cod_commission_percent REAL DEFAULT 2.0,
      cod_fee REAL DEFAULT 0,
      category_commissions TEXT,
      seller_commissions TEXT,
      new_seller_commission_free_enabled INTEGER DEFAULT 0,
      new_seller_commission_free_duration INTEGER DEFAULT 30,
      new_seller_commission_free_unit TEXT DEFAULT 'days',
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      actor_id TEXT,
      actor_name TEXT,
      actor_email TEXT,
      actor_role TEXT,
      ip TEXT,
      status TEXT NOT NULL DEFAULT 'success',
      details TEXT NOT NULL,
      metadata TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT DEFAULT 'General',
      message TEXT NOT NULL,
      attachment_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT,
      product_id TEXT NOT NULL,
      product_title TEXT,
      seller_id TEXT,
      order_id TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT,
      image_urls TEXT,
      status TEXT DEFAULT 'published',
      seller_reply TEXT,
      seller_reply_at TEXT,
      admin_reply TEXT,
      admin_reply_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seller_withdrawals (
      id TEXT PRIMARY KEY,
      request_code TEXT,
      seller_id TEXT NOT NULL,
      seller_name TEXT,
      shop_id TEXT,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_method_id TEXT NOT NULL,
      payment_provider TEXT NOT NULL,
      account_type TEXT,
      account_number TEXT NOT NULL,
      account_holder_name TEXT,
      bank_name TEXT,
      branch_name TEXT,
      routing_code TEXT,
      note TEXT,
      admin_note TEXT,
      paid_at TEXT,
      processed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS image_assets (
      id TEXT PRIMARY KEY,
      public_url TEXT NOT NULL UNIQUE,
      sha256 TEXT NOT NULL,
      original_path TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL,
      width INTEGER,
      height INTEGER,
      has_alpha INTEGER DEFAULT 0,
      is_animated INTEGER DEFAULT 0,
      is_svg INTEGER DEFAULT 0,
      skip_optimization INTEGER DEFAULT 0,
      quality_version INTEGER DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'pending',
      variants_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_image_assets_sha256 ON image_assets(sha256);
    CREATE INDEX IF NOT EXISTS idx_image_assets_status ON image_assets(status);

    CREATE TABLE IF NOT EXISTS image_jobs (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      quality_version INTEGER NOT NULL DEFAULT 1,
      temp_path TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_image_jobs_status ON image_jobs(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_image_jobs_dedup ON image_jobs(sha256, quality_version, status);

    CREATE TABLE IF NOT EXISTS blog_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_blog_categories_slug ON blog_categories(slug);

    CREATE TABLE IF NOT EXISTS blogs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL,
      content_html TEXT NOT NULL,
      featured_image TEXT,
      category_id TEXT REFERENCES blog_categories(id) ON DELETE SET NULL,
      category_name TEXT NOT NULL,
      author_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unpublished',
      seo_title TEXT,
      meta_description TEXT,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_blogs_slug ON blogs(slug);
    CREATE INDEX IF NOT EXISTS idx_blogs_status_published ON blogs(status, published_at DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_blogs_category_status ON blogs(category_id, status);

    CREATE TABLE IF NOT EXISTS feed_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT,
      author_name TEXT NOT NULL,
      author_role TEXT,
      author_avatar TEXT,
      author_phone TEXT,
      author_email TEXT,
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      moderated_at TEXT,
      moderated_by TEXT,
      moderation_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_comments_post ON feed_comments(post_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_feed_comments_status ON feed_comments(status);

    CREATE TABLE IF NOT EXISTS feed_poll_votes (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      option_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_feed_poll_votes_post ON feed_poll_votes(post_id, option_id);

    CREATE TABLE IF NOT EXISTS feed_reports (
      id TEXT PRIMARY KEY,
      report_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      reporter_user_id TEXT,
      reporter_name TEXT NOT NULL,
      reporter_phone TEXT,
      reporter_email TEXT,
      reported_user_id TEXT,
      reported_name TEXT NOT NULL,
      reported_phone TEXT,
      reported_email TEXT,
      post_id TEXT NOT NULL,
      comment_id TEXT,
      content_title TEXT,
      content_snapshot TEXT NOT NULL,
      content_media_json TEXT,
      content_status TEXT NOT NULL DEFAULT 'published',
      last_action TEXT,
      admin_notes TEXT,
      escalation_note TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      action_history_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_reports_type_created ON feed_reports(report_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_reports_status_created ON feed_reports(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_reports_target ON feed_reports(post_id, comment_id);

    CREATE TABLE IF NOT EXISTS feed_content_overrides (
      target_key TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      moderated_by TEXT,
      reason TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feed_posts (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      author_role TEXT NOT NULL DEFAULT 'buyer',
      content_type TEXT NOT NULL DEFAULT 'general',
      title TEXT,
      content TEXT NOT NULL DEFAULT '',
      tag TEXT NOT NULL DEFAULT 'Community Feed',
      group_id TEXT,
      group_name TEXT,
      linked_product_id TEXT,
      product_segment TEXT,
      media_type TEXT NOT NULL DEFAULT 'none',
      media_urls_json TEXT,
      video_url TEXT,
      poll_question TEXT,
      poll_options_json TEXT,
      poll_duration_label TEXT,
      poll_starts_at TEXT,
      poll_ends_at TEXT,
      poll_closed_at TEXT,
      is_closed INTEGER NOT NULL DEFAULT 0,
      quality_score REAL NOT NULL DEFAULT 0.5,
      engagement_score REAL NOT NULL DEFAULT 0,
      likes_count INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      shares_count INTEGER NOT NULL DEFAULT 0,
      saves_count INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'published',
      moderation_status TEXT NOT NULL DEFAULT 'published',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_posts_status_created ON feed_posts(status, moderation_status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_posts_author ON feed_posts(author_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_posts_group ON feed_posts(group_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_posts_type ON feed_posts(content_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_posts_poll_expiry ON feed_posts(is_closed, poll_ends_at);

    CREATE TABLE IF NOT EXISTS feed_reactions (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      reaction_type TEXT NOT NULL DEFAULT 'like',
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_feed_reactions_user ON feed_reactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS feed_saves (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_feed_saves_user ON feed_saves(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS feed_shares (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'copy_link',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_shares_post ON feed_shares(post_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS feed_hides (
      post_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS feed_impressions (
      user_id TEXT NOT NULL,
      post_id TEXT NOT NULL,
      view_count INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT NOT NULL,
      clicked INTEGER NOT NULL DEFAULT 0,
      dwell_ms INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, post_id)
    );

    CREATE INDEX IF NOT EXISTS idx_feed_impressions_user ON feed_impressions(user_id, last_seen_at DESC);

    CREATE TABLE IF NOT EXISTS user_follows (
      follower_id TEXT NOT NULL,
      following_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (follower_id, following_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_follows_following ON user_follows(following_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS profile_views (
      id TEXT PRIMARY KEY,
      profile_user_id TEXT NOT NULL,
      viewer_id TEXT,
      session_key TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_profile_views_target ON profile_views(profile_user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_interests (
      user_id TEXT NOT NULL,
      interest_type TEXT NOT NULL,
      interest_key TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, interest_type, interest_key)
    );

    CREATE INDEX IF NOT EXISTS idx_user_interests_user ON user_interests(user_id, weight DESC);

    CREATE TABLE IF NOT EXISTS feed_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      category TEXT,
      image_url TEXT,
      privacy TEXT NOT NULL DEFAULT 'public',
      status TEXT NOT NULL DEFAULT 'active',
      is_blocked INTEGER NOT NULL DEFAULT 0,
      members_count INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_by_name TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_groups_public ON feed_groups(privacy, status, is_blocked);

    CREATE TABLE IF NOT EXISTS feed_group_members (
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL,
      PRIMARY KEY (group_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_feed_group_members_user ON feed_group_members(user_id, joined_at DESC);

    CREATE TABLE IF NOT EXISTS feed_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT,
      actor_avatar TEXT,
      event_type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target_url TEXT NOT NULL,
      post_id TEXT,
      group_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_notif_user_read_created ON feed_notifications(user_id, is_read, created_at DESC);

    CREATE TABLE IF NOT EXISTS feed_ranking_config (
      id TEXT PRIMARY KEY,
      weights_json TEXT NOT NULL,
      recycling_config_json TEXT NOT NULL,
      carousel_config_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );


    CREATE TABLE IF NOT EXISTS kyc_documents (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      field_type TEXT NOT NULL DEFAULT 'general',
      sha256 TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      avif_path TEXT,
      webp_path TEXT,
      thumb_avif_path TEXT,
      thumb_webp_path TEXT,
      width INTEGER,
      height INTEGER,
      quality INTEGER NOT NULL DEFAULT 85,
      size_bytes INTEGER,
      thumb_size_bytes INTEGER,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_kyc_docs_seller ON kyc_documents(seller_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_kyc_docs_sha256 ON kyc_documents(sha256, status);

    CREATE TABLE IF NOT EXISTS kyc_jobs (
      id TEXT PRIMARY KEY,
      doc_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      temp_path TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_kyc_jobs_status ON kyc_jobs(status, created_at ASC);

    CREATE TABLE IF NOT EXISTS platform_expenses (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date_cat ON platform_expenses(expense_date, category);

    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      product_id TEXT,
      seller_id TEXT,
      category TEXT,
      page_path TEXT,
      referrer_source TEXT NOT NULL DEFAULT 'direct',
      device_type TEXT NOT NULL DEFAULT 'desktop',
      session_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_analytics_events_type_created ON analytics_events(event_type, created_at, product_id);
    CREATE INDEX IF NOT EXISTS idx_orders_created_status ON orders(created_at, status, order_segment);
    CREATE INDEX IF NOT EXISTS idx_products_seller_cat_status ON products(seller_id, category, status);
    CREATE INDEX IF NOT EXISTS idx_users_role_created ON users(role, created_at);
    CREATE INDEX IF NOT EXISTS idx_withdrawals_status_created ON seller_withdrawals(status, created_at);

    CREATE TABLE IF NOT EXISTS level_configs (
      id TEXT PRIMARY KEY,
      config_json TEXT NOT NULL,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_level_states (
      user_id TEXT PRIMARY KEY,
      role_scope TEXT NOT NULL,
      current_level TEXT NOT NULL DEFAULT 'unqualified',
      eligible_level TEXT NOT NULL DEFAULT 'unqualified',
      is_manual_override INTEGER NOT NULL DEFAULT 0,
      manual_reason TEXT,
      grace_started_at TEXT,
      grace_expires_at TEXT,
      metrics_json TEXT,
      last_evaluated_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_user_level_states_scope_level ON user_level_states(role_scope, current_level);

    CREATE TABLE IF NOT EXISTS level_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT,
      user_role TEXT NOT NULL,
      previous_level TEXT NOT NULL,
      new_level TEXT NOT NULL,
      change_type TEXT NOT NULL,
      reason TEXT,
      changed_by_id TEXT,
      changed_by_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_level_history_user ON level_history(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_level_history_role_created ON level_history(user_role, created_at DESC);

    CREATE TABLE IF NOT EXISTS site_branding (
      id TEXT PRIMARY KEY,
      dashboard_logo_url TEXT,
      storefront_logo_url TEXT,
      invoice_logo_url TEXT,
      favicon_url TEXT,
      marketplace_active INTEGER NOT NULL DEFAULT 1,
      marketplace_primary_value TEXT NOT NULL DEFAULT '16 Active Taxonomy Categories',
      marketplace_audit_notes TEXT NOT NULL DEFAULT 'Verified multi-vendor marketplace governance & brand identity settings.',
      footer_legal_links_json TEXT,
      footer_copyright_text TEXT,
      footer_brand_description TEXT,
      footer_company_address TEXT,
      footer_contact_phone TEXT,
      footer_contact_email TEXT,
      footer_contact_hours TEXT,
      footer_social_links_json TEXT,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS low_stock_notifications (
      product_id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      last_notified_stock INTEGER NOT NULL DEFAULT 0,
      last_notified_at TEXT NOT NULL,
      last_notified_by TEXT,
      last_source TEXT NOT NULL DEFAULT 'auto',
      notification_count INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_low_stock_notifications_seller ON low_stock_notifications(seller_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS countries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_countries_name_ci ON countries(LOWER(name));
    CREATE UNIQUE INDEX IF NOT EXISTS idx_countries_code_ci ON countries(UPPER(code));

    CREATE TABLE IF NOT EXISTS districts (
      id TEXT PRIMARY KEY,
      country_id TEXT NOT NULL REFERENCES countries(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      bn_name TEXT,
      division TEXT,
      is_inside_dhaka INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_districts_country_name_ci ON districts(country_id, LOWER(name));
    CREATE INDEX IF NOT EXISTS idx_districts_country_id ON districts(country_id);

    CREATE TABLE IF NOT EXISTS thanas (
      id TEXT PRIMARY KEY,
      district_id TEXT NOT NULL REFERENCES districts(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_thanas_district_name_ci ON thanas(district_id, LOWER(name));
    CREATE INDEX IF NOT EXISTS idx_thanas_district_id ON thanas(district_id);

    CREATE TABLE IF NOT EXISTS location_display_settings (
      page_key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      show_country INTEGER NOT NULL DEFAULT 1,
      show_district INTEGER NOT NULL DEFAULT 1,
      show_thana INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS call_logs (
      id TEXT PRIMARY KEY,
      provider_call_id TEXT,
      direction TEXT NOT NULL,
      purpose TEXT NOT NULL,
      order_id TEXT,
      phone_masked TEXT NOT NULL,
      status TEXT NOT NULL,
      digits TEXT,
      duration_seconds INTEGER,
      error TEXT,
      initiated_by TEXT,
      answered_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_call_logs_created ON call_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_call_logs_order ON call_logs(order_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_call_logs_provider ON call_logs(provider_call_id);

    CREATE TABLE IF NOT EXISTS call_events (
      call_id TEXT NOT NULL REFERENCES call_logs(id) ON DELETE CASCADE,
      event_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (call_id, event_key)
    );

    CREATE TABLE IF NOT EXISTS courier_settings (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'paperfly',
      is_enabled INTEGER NOT NULL DEFAULT 0,
      api_base_url TEXT,
      username_enc TEXT,
      password_enc TEXT,
      api_key_enc TEXT,
      merchant_code TEXT,
      warehouse_contact_name TEXT,
      warehouse_phone TEXT,
      warehouse_address TEXT,
      warehouse_district TEXT,
      warehouse_thana TEXT,
      payout_mode TEXT,
      payout_account_name TEXT,
      payout_account_number_enc TEXT,
      payout_bank_name TEXT,
      payout_bank_branch TEXT,
      payout_routing_number TEXT,
      connection_status TEXT NOT NULL DEFAULT 'disconnected',
      last_tested_at TEXT,
      last_error TEXT,
      updated_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courier_merchants (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'paperfly',
      seller_id TEXT NOT NULL,
      merchant_code TEXT,
      product_nature TEXT,
      contact_name TEXT,
      contact_phone TEXT,
      pickup_address TEXT,
      pickup_district TEXT,
      pickup_thana TEXT,
      pickup_changed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      next_run_at TEXT,
      last_error TEXT,
      registered_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_courier_merchants_seller ON courier_merchants(provider, seller_id);

    CREATE TABLE IF NOT EXISTS courier_shipments (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'paperfly',
      order_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      merchant_code TEXT,
      merchant_order_ref TEXT NOT NULL,
      tracking_number TEXT,
      pickup_type TEXT NOT NULL DEFAULT 'seller',
      product_size TEXT NOT NULL DEFAULT 'standard',
      delivery_option TEXT NOT NULL DEFAULT 'regular',
      cod_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      next_run_at TEXT,
      last_error TEXT,
      error_code TEXT,
      needs_check INTEGER NOT NULL DEFAULT 0,
      cancel_state TEXT,
      cancel_attempts INTEGER NOT NULL DEFAULT 0,
      review_status TEXT,
      review_outcome TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      submitted_at TEXT,
      last_synced_at TEXT,
      delivered_at TEXT,
      cancelled_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_courier_shipments_ref ON courier_shipments(provider, merchant_order_ref);
    -- One live shipment per seller in an order; a cancelled one can be replaced.
    CREATE UNIQUE INDEX IF NOT EXISTS idx_courier_shipments_active ON courier_shipments(order_id, seller_id) WHERE status <> 'cancelled';
    CREATE INDEX IF NOT EXISTS idx_courier_shipments_poll ON courier_shipments(status, next_run_at);
    CREATE INDEX IF NOT EXISTS idx_courier_shipments_tracking ON courier_shipments(tracking_number);

    CREATE TABLE IF NOT EXISTS courier_shipment_events (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL REFERENCES courier_shipments(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      message TEXT,
      occurred_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_courier_events_dedup ON courier_shipment_events(shipment_id, event_type, occurred_at);

    CREATE TABLE IF NOT EXISTS courier_areas (
      provider TEXT NOT NULL,
      district TEXT NOT NULL,
      thana TEXT NOT NULL,
      PRIMARY KEY (provider, district, thana)
    );

    CREATE TABLE IF NOT EXISTS courier_thana_map (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'paperfly',
      thana_id TEXT NOT NULL REFERENCES thanas(id) ON DELETE CASCADE,
      courier_district TEXT NOT NULL,
      courier_thana TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_courier_thana_map_thana ON courier_thana_map(provider, thana_id);

    CREATE TABLE IF NOT EXISTS chat_settings (
      id TEXT PRIMARY KEY,
      assistant_name TEXT NOT NULL DEFAULT 'Sobai AI',
      subtitle TEXT NOT NULL DEFAULT 'Your Smart Shopping Assistant',
      welcome_message TEXT NOT NULL DEFAULT 'Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.',
      theme_color TEXT NOT NULL DEFAULT '#008080',
      logo_url TEXT,
      updated_by TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_faqs (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_faqs_order ON chat_faqs(sort_order ASC, created_at ASC);

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      session_type TEXT NOT NULL,
      user_id TEXT,
      guest_token_hash TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT,
      customer_email TEXT,
      customer_avatar TEXT,
      guest_problem TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      assigned_employee_id TEXT,
      assigned_employee_name TEXT,
      assigned_employee_designation TEXT,
      assigned_at TEXT,
      unread_staff_count INTEGER NOT NULL DEFAULT 0,
      unread_customer_count INTEGER NOT NULL DEFAULT 0,
      last_message_preview TEXT,
      last_message_at TEXT NOT NULL,
      closed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_sessions_status_last ON chat_sessions(status, last_message_at DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id, last_message_at DESC);
    CREATE INDEX IF NOT EXISTS idx_chat_sessions_assigned ON chat_sessions(assigned_employee_id, status);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL,
      sender_id TEXT,
      sender_name TEXT NOT NULL,
      sender_avatar TEXT,
      sender_designation TEXT,
      content TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      edited_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id, created_at ASC);
  `);

  try {
    const brandingCols = sqlite.prepare("PRAGMA table_info('site_branding')").all().map((c: any) => c.name);
    if (!brandingCols.includes('footer_legal_links_json')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_legal_links_json TEXT;');
    }
    if (!brandingCols.includes('footer_copyright_text')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_copyright_text TEXT;');
    }
    if (!brandingCols.includes('footer_brand_description')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_brand_description TEXT;');
    }
    if (!brandingCols.includes('footer_company_address')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_company_address TEXT;');
    }
    if (!brandingCols.includes('footer_contact_phone')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_contact_phone TEXT;');
    }
    if (!brandingCols.includes('footer_contact_email')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_contact_email TEXT;');
    }
    if (!brandingCols.includes('footer_contact_hours')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_contact_hours TEXT;');
    }
    if (!brandingCols.includes('footer_social_links_json')) {
      sqlite.exec('ALTER TABLE site_branding ADD COLUMN footer_social_links_json TEXT;');
    }
  } catch (brandingColErr) {
    console.warn('site_branding column migration notice:', brandingColErr);
  }

  try {
    const nowIso = new Date().toISOString();
    sqlite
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
  } catch (brandingSeedErr) {
    console.warn('site_branding seed notice:', brandingSeedErr);
  }

  // Migrate reviews table if columns are missing
  try {
    const reviewCols = sqlite.prepare("PRAGMA table_info('reviews')").all().map((c: any) => c.name);
    if (!reviewCols.includes('user_name')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN user_name TEXT;');
    }
    if (!reviewCols.includes('product_title')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN product_title TEXT;');
    }
    if (!reviewCols.includes('seller_id')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN seller_id TEXT;');
    }
    if (!reviewCols.includes('status')) {
      sqlite.exec("ALTER TABLE reviews ADD COLUMN status TEXT DEFAULT 'published';");
    }
    if (!reviewCols.includes('seller_reply')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN seller_reply TEXT;');
    }
    if (!reviewCols.includes('seller_reply_at')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN seller_reply_at TEXT;');
    }
    if (!reviewCols.includes('admin_reply')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN admin_reply TEXT;');
    }
    if (!reviewCols.includes('admin_reply_at')) {
      sqlite.exec('ALTER TABLE reviews ADD COLUMN admin_reply_at TEXT;');
    }
  } catch (revColErr) {
    console.warn('Reviews column migration notice:', revColErr);
  }

  // Migrate tickets table if columns are missing
  try {
    const ticketCols = sqlite.prepare("PRAGMA table_info('tickets')").all().map((c: any) => c.name);
    if (!ticketCols.includes('attachment_url')) {
      sqlite.exec('ALTER TABLE tickets ADD COLUMN attachment_url TEXT;');
    }
    if (!ticketCols.includes('category')) {
      sqlite.exec("ALTER TABLE tickets ADD COLUMN category TEXT DEFAULT 'General';");
    }
  } catch (ticketErr) {
    console.warn('Ticket column migration notice:', ticketErr);
  }

  // Migrate coupons table if columns are missing
  try {
    const couponCols = sqlite.prepare("PRAGMA table_info('coupons')").all().map((c: any) => c.name);
    if (!couponCols.includes('intention_strategy')) {
      sqlite.exec("ALTER TABLE coupons ADD COLUMN intention_strategy TEXT DEFAULT 'Manual Usage';");
    }
    if (!couponCols.includes('seller_type')) {
      sqlite.exec("ALTER TABLE coupons ADD COLUMN seller_type TEXT DEFAULT 'All Merchants';");
    }
  } catch (colErr) {
    console.warn('Coupon column migration notice:', colErr);
  }

  // Migrate products table if attribute or importer smart shipping columns are missing
  try {
    const productCols = sqlite.prepare("PRAGMA table_info('products')").all().map((c: any) => c.name);
    if (!productCols.includes('attributes_enabled')) {
      sqlite.exec('ALTER TABLE products ADD COLUMN attributes_enabled INTEGER DEFAULT 0;');
    }
    if (!productCols.includes('colors_json')) {
      sqlite.exec('ALTER TABLE products ADD COLUMN colors_json TEXT;');
    }
    if (!productCols.includes('sizes_json')) {
      sqlite.exec('ALTER TABLE products ADD COLUMN sizes_json TEXT;');
    }
    if (!productCols.includes('views_count')) {
      sqlite.exec('ALTER TABLE products ADD COLUMN views_count INTEGER NOT NULL DEFAULT 0;');
    }
    if (!productCols.includes('image_urls')) {
      sqlite.exec('ALTER TABLE products ADD COLUMN image_urls TEXT;');
    }

    const importerProductCols: Array<[string, string]> = [
      ['origin_country', 'TEXT'],
      ['packaging_type', "TEXT DEFAULT 'per_piece'"],
      ['unit_weight', 'REAL'],
      ['carton_weight', 'REAL'],
      ['pieces_per_carton', 'INTEGER'],
      ['unit_cbm', 'REAL'],
      ['carton_cbm', 'REAL'],
      ['cbm_input_mode', "TEXT DEFAULT 'direct'"],
      ['dim_length_cm', 'REAL'],
      ['dim_width_cm', 'REAL'],
      ['dim_height_cm', 'REAL'],
      ['minimum_order_quantity', 'INTEGER DEFAULT 1'],
      ['minimum_order_unit', "TEXT DEFAULT 'pieces'"],
      ['air_shipping_enabled', 'INTEGER DEFAULT 0'],
      ['air_calculation_method', 'TEXT'],
      ['air_rate_per_kg', 'REAL'],
      ['air_rate_per_cbm', 'REAL'],
      ['air_fixed_cost', 'REAL'],
      ['sea_shipping_enabled', 'INTEGER DEFAULT 0'],
      ['sea_calculation_method', 'TEXT'],
      ['sea_rate_per_kg', 'REAL'],
      ['sea_rate_per_cbm', 'REAL'],
      ['sea_fixed_cost', 'REAL'],
    ];
    for (const [colName, colDef] of importerProductCols) {
      if (!productCols.includes(colName)) {
        sqlite.exec(`ALTER TABLE products ADD COLUMN ${colName} ${colDef};`);
      }
    }

    const orderCols = sqlite.prepare("PRAGMA table_info('orders')").all().map((c: any) => c.name);
    const importerOrderCols: Array<[string, string]> = [
      ['total_product_price', 'REAL'],
      ['total_import_shipping_cost', 'REAL'],
      ['total_bd_delivery_charge', 'REAL'],
      ['grand_total', 'REAL'],
      ['buyer_thana', 'TEXT'],
      ['courier_dispatch', 'TEXT'],
      ['call_state', 'TEXT'],
    ];
    for (const [colName, colDef] of importerOrderCols) {
      if (!orderCols.includes(colName)) {
        sqlite.exec(`ALTER TABLE orders ADD COLUMN ${colName} ${colDef};`);
      }
    }

    // Database-level CHECK triggers for importer packaging and exclusive single calculation method
    const checkBody = (op: 'INSERT' | 'UPDATE') => `
      CREATE TRIGGER IF NOT EXISTS trg_products_import_shipping_${op.toLowerCase()}
      BEFORE ${op} ON products
      FOR EACH ROW
      BEGIN
        SELECT CASE
          WHEN NEW.packaging_type IS NOT NULL AND NEW.packaging_type NOT IN ('per_piece', 'per_carton')
            THEN RAISE(ABORT, 'CHECK constraint failed: packaging_type must be per_piece or per_carton')
          WHEN NEW.minimum_order_quantity IS NOT NULL AND NEW.minimum_order_quantity < 1
            THEN RAISE(ABORT, 'CHECK constraint failed: minimum_order_quantity must be >= 1')
          WHEN NEW.air_shipping_enabled = 1 AND (NEW.air_calculation_method IS NULL OR NEW.air_calculation_method NOT IN ('kg', 'cbm', 'fixed'))
            THEN RAISE(ABORT, 'CHECK constraint failed: air_calculation_method must be kg, cbm, or fixed when Air Shipping is enabled')
          WHEN NEW.sea_shipping_enabled = 1 AND (NEW.sea_calculation_method IS NULL OR NEW.sea_calculation_method NOT IN ('kg', 'cbm', 'fixed'))
            THEN RAISE(ABORT, 'CHECK constraint failed: sea_calculation_method must be kg, cbm, or fixed when Sea Shipping is enabled')
          WHEN NEW.air_shipping_enabled = 1 AND (
            (NEW.air_rate_per_kg IS NOT NULL AND NEW.air_calculation_method != 'kg') OR
            (NEW.air_rate_per_cbm IS NOT NULL AND NEW.air_calculation_method != 'cbm') OR
            (NEW.air_fixed_cost IS NOT NULL AND NEW.air_calculation_method != 'fixed')
          )
            THEN RAISE(ABORT, 'CHECK constraint failed: multiple Air Shipping calculation methods are forbidden')
          WHEN NEW.sea_shipping_enabled = 1 AND (
            (NEW.sea_rate_per_kg IS NOT NULL AND NEW.sea_calculation_method != 'kg') OR
            (NEW.sea_rate_per_cbm IS NOT NULL AND NEW.sea_calculation_method != 'cbm') OR
            (NEW.sea_fixed_cost IS NOT NULL AND NEW.sea_calculation_method != 'fixed')
          )
            THEN RAISE(ABORT, 'CHECK constraint failed: multiple Sea Shipping calculation methods are forbidden')
          WHEN (NEW.air_rate_per_kg IS NOT NULL AND NEW.air_rate_per_kg <= 0) OR
               (NEW.air_rate_per_cbm IS NOT NULL AND NEW.air_rate_per_cbm <= 0) OR
               (NEW.air_fixed_cost IS NOT NULL AND NEW.air_fixed_cost <= 0) OR
               (NEW.sea_rate_per_kg IS NOT NULL AND NEW.sea_rate_per_kg <= 0) OR
               (NEW.sea_rate_per_cbm IS NOT NULL AND NEW.sea_rate_per_cbm <= 0) OR
               (NEW.sea_fixed_cost IS NOT NULL AND NEW.sea_fixed_cost <= 0)
            THEN RAISE(ABORT, 'CHECK constraint failed: shipping rates and fixed costs must be > 0')
        END;
      END;
    `;
    sqlite.exec(checkBody('INSERT'));
    sqlite.exec(checkBody('UPDATE'));
  } catch (prodColErr) {
    console.warn('Products attribute/import column migration notice:', prodColErr);
  }

  // Ensure users table allows buyer and seller with same email without crashing
  try {
    sqlite.exec('DROP TABLE IF EXISTS users_migration;');
    const userIndexes = sqlite.prepare("PRAGMA index_list('users')").all();
    // Match only a unique index on email alone. UNIQUE(email, role) gets the same automatic index name,
    // so checking the name rebuilt this table on every startup and lost bans, suspensions and staff roles.
    const hasStrictEmailUnique = userIndexes.some((idx: any) => {
      if (!idx.unique) return false;
      const cols = sqlite.prepare('SELECT name FROM pragma_index_info(?)').all(idx.name) as any[];
      return cols.length === 1 && cols[0].name === 'email';
    });
    if (hasStrictEmailUnique) {
      // Migrate users table to remove strict global unique on email alone, replacing with unique per (email, role)
      sqlite.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE users_migration (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL,
          is_verified INTEGER NOT NULL DEFAULT 0,
          verification_token TEXT,
          verification_token_expires TEXT,
          reset_token_hash TEXT,
          reset_token_expires TEXT,
          refresh_token_hash TEXT,
          two_factor_secret TEXT,
          two_factor_temp_secret TEXT,
          two_factor_enabled INTEGER NOT NULL DEFAULT 0,
          seller_status TEXT DEFAULT 'unverified',
          business_type TEXT,
          shop_id TEXT,
          customer_id TEXT,
          store_name TEXT,
          store_description TEXT,
          phone TEXT,
          avatar TEXT,
          cover_photo TEXT,
          address TEXT,
          bio TEXT,
          is_locked INTEGER DEFAULT 0,
          lock_reason TEXT,
          admin_type TEXT,
          permissions TEXT,
          seller_commission_percent REAL,
          seller_commission_active INTEGER DEFAULT 1,
          kyc_data TEXT,
          notifications TEXT,
          addresses TEXT,
          payment_methods TEXT,
          tickets TEXT,
          following_sellers TEXT,
          reviews TEXT,
          joined_groups TEXT,
          posts TEXT,
          cart TEXT,
          wishlist TEXT,
          cashback_balance REAL DEFAULT 0,
          reward_points INTEGER DEFAULT 0,
          withdrawn_amount REAL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(email, role)
        );
      `);
      // Carry over every existing column, including ones added after this migration was written.
      const migrationCols = new Set(
        sqlite.prepare("PRAGMA table_info('users_migration')").all().map((c: any) => c.name)
      );
      const existingUserCols = sqlite.prepare("PRAGMA table_info('users')").all() as any[];
      for (const col of existingUserCols) {
        if (migrationCols.has(col.name)) continue;
        const defaultSql = col.dflt_value === null ? '' : ` DEFAULT ${col.dflt_value}`;
        sqlite.exec(`ALTER TABLE users_migration ADD COLUMN "${col.name}" ${col.type}${defaultSql};`);
      }
      const colList = existingUserCols.map((c) => `"${c.name}"`).join(', ');
      sqlite.exec(`
        INSERT OR IGNORE INTO users_migration (${colList}) SELECT ${colList} FROM users;
        DROP TABLE users;
        ALTER TABLE users_migration RENAME TO users;
        PRAGMA foreign_keys = ON;
      `);
    }
  } catch (uMigErr) {
    console.warn('Users table migration notice:', uMigErr);
  }

  // Ensure users table has moderation and withdrawn_amount columns
  try {
    const userCols = sqlite.prepare("PRAGMA table_info('users')").all().map((c: any) => c.name);
    if (!userCols.includes('withdrawn_amount')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN withdrawn_amount REAL DEFAULT 0;');
    }
    if (!userCols.includes('is_suspended')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN is_suspended INTEGER DEFAULT 0;');
    }
    if (!userCols.includes('suspension_reason')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN suspension_reason TEXT;');
    }
    if (!userCols.includes('is_banned')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN is_banned INTEGER DEFAULT 0;');
    }
    if (!userCols.includes('ban_reason')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN ban_reason TEXT;');
    }
    if (!userCols.includes('feed_restricted')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN feed_restricted INTEGER DEFAULT 0;');
    }
    if (!userCols.includes('feed_restriction_reason')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN feed_restriction_reason TEXT;');
    }
    if (!userCols.includes('moderation_warnings')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN moderation_warnings TEXT;');
    }
    if (!userCols.includes('commission_free_start_at')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN commission_free_start_at TEXT;');
    }
    if (!userCols.includes('commission_free_end_at')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN commission_free_end_at TEXT;');
    }
    if (!userCols.includes('commission_free_duration_value')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN commission_free_duration_value INTEGER;');
    }
    if (!userCols.includes('commission_free_duration_unit')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN commission_free_duration_unit TEXT;');
    }
    if (!userCols.includes('designation')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN designation TEXT;');
    }
    if (!userCols.includes('suspended_until')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN suspended_until TEXT;');
    }
    if (!userCols.includes('employee_id')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN employee_id TEXT;');
    }
    if (!userCols.includes('role_id')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN role_id TEXT;');
    }
    if (!userCols.includes('individual_permissions_add')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN individual_permissions_add TEXT;');
    }
    if (!userCols.includes('individual_permissions_revoke')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN individual_permissions_revoke TEXT;');
    }
    if (!userCols.includes('session_version')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN session_version INTEGER DEFAULT 1;');
    }
    if (!userCols.includes('suspended_at')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN suspended_at TEXT;');
    }
    if (!userCols.includes('banned_at')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN banned_at TEXT;');
    }
    if (!userCols.includes('mobile_verified')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN mobile_verified INTEGER NOT NULL DEFAULT 1;');
    }
    if (!userCols.includes('account_active')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN account_active INTEGER NOT NULL DEFAULT 1;');
    }
    if (!userCols.includes('mobile_verified_at')) {
      sqlite.exec('ALTER TABLE users ADD COLUMN mobile_verified_at TEXT;');
    }
  } catch (uWithdrawColErr) {
    console.warn('Users moderation column migration notice:', uWithdrawColErr);
  }

  // Create Advanced Employee Management & Granular RBAC tables
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS rbac_roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        is_system_protected INTEGER NOT NULL DEFAULT 0,
        is_template INTEGER NOT NULL DEFAULT 0,
        permissions_json TEXT NOT NULL,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_rbac_roles_name_ci ON rbac_roles(LOWER(name));

      CREATE TABLE IF NOT EXISTS employee_id_sequence (
        id TEXT PRIMARY KEY,
        last_seq INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS employee_profiles (
        user_id TEXT PRIMARY KEY,
        employee_id TEXT NOT NULL UNIQUE,
        role_id TEXT,
        nid_number TEXT NOT NULL,
        nid_front_doc_id TEXT,
        nid_back_doc_id TEXT,
        photo_doc_id TEXT,
        account_status TEXT NOT NULL DEFAULT 'active',
        suspended_at TEXT,
        suspended_until TEXT,
        suspension_reason TEXT,
        ban_reason TEXT,
        banned_at TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_employee_profiles_emp_id ON employee_profiles(employee_id);
      CREATE INDEX IF NOT EXISTS idx_employee_profiles_role_id ON employee_profiles(role_id);
      CREATE INDEX IF NOT EXISTS idx_employee_profiles_status ON employee_profiles(account_status, suspended_until);

      CREATE TABLE IF NOT EXISTS employee_documents (
        id TEXT PRIMARY KEY,
        employee_user_id TEXT NOT NULL,
        doc_type TEXT NOT NULL,
        webp_rel_path TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        width INTEGER,
        height INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_employee_docs_user ON employee_documents(employee_user_id, doc_type);

      CREATE TABLE IF NOT EXISTS employee_audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT,
        actor_name TEXT,
        actor_email TEXT,
        target_user_id TEXT,
        target_employee_id TEXT,
        target_name TEXT,
        action_type TEXT NOT NULL,
        previous_value_json TEXT,
        new_value_json TEXT,
        reason TEXT,
        ip_address TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_employee_audit_created ON employee_audit_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_employee_audit_target ON employee_audit_logs(target_user_id, created_at DESC);
    `);

    const nowIso = new Date().toISOString();
    sqlite
      .prepare("INSERT OR IGNORE INTO employee_id_sequence (id, last_seq, updated_at) VALUES ('employee', 0, ?)")
      .run(nowIso);

    const existingRoleCount = sqlite.prepare('SELECT COUNT(*) AS cnt FROM rbac_roles').get() as
      | { cnt?: number }
      | undefined;

    if (!existingRoleCount?.cnt) {
      const insertRole = sqlite.prepare(
        `INSERT OR IGNORE INTO rbac_roles (
          id, name, description, is_system_protected, is_template, permissions_json, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'system', ?, ?)`
      );
      for (const tpl of STARTER_ROLE_TEMPLATES) {
        insertRole.run(
          tpl.id,
          tpl.name,
          tpl.description,
          tpl.is_system_protected ? 1 : 0,
          tpl.is_template ? 1 : 0,
          JSON.stringify(tpl.permissions),
          nowIso,
          nowIso
        );
      }
    } else {
      // Always ensure system-protected Super Admin role exists
      const superRole = STARTER_ROLE_TEMPLATES[0];
      sqlite
        .prepare(
          `INSERT OR IGNORE INTO rbac_roles (
            id, name, description, is_system_protected, is_template, permissions_json, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, 1, 0, ?, 'system', ?, ?)`
        )
        .run(
          superRole.id,
          superRole.name,
          superRole.description,
          JSON.stringify(superRole.permissions),
          nowIso,
          nowIso
        );
    }
  } catch (rbacSchemaErr) {
    console.warn('RBAC schema initialization notice:', rbacSchemaErr);
  }

  // Seed default Chat Settings & initial FAQs once on fresh initialization
  try {
    const existingChatSettings = sqlite
      .prepare("SELECT id FROM chat_settings WHERE id = 'singleton'")
      .get();
    if (!existingChatSettings) {
      const nowIso = new Date().toISOString();
      sqlite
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

      const faqCountRow = sqlite.prepare('SELECT COUNT(*) AS cnt FROM chat_faqs').get() as { cnt?: number } | undefined;
      if (!faqCountRow?.cnt) {
        const defaultFaqs = [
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
        const insertFaq = sqlite.prepare(
          `INSERT INTO chat_faqs (id, question, answer, sort_order, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)`
        );
        for (const item of defaultFaqs) {
          insertFaq.run(item.id, item.question, item.answer, item.sort_order, nowIso, nowIso);
        }
      }
    }
  } catch (chatSeedErr) {
    console.warn('chat_settings / chat_faqs seed notice:', chatSeedErr);
  }

  // Ensure commission_settings table has new_seller_commission_free columns
  try {
    const commCols = sqlite.prepare("PRAGMA table_info('commission_settings')").all().map((c: any) => c.name);
    if (!commCols.includes('new_seller_commission_free_enabled')) {
      sqlite.exec('ALTER TABLE commission_settings ADD COLUMN new_seller_commission_free_enabled INTEGER DEFAULT 0;');
    }
    if (!commCols.includes('new_seller_commission_free_duration')) {
      sqlite.exec('ALTER TABLE commission_settings ADD COLUMN new_seller_commission_free_duration INTEGER DEFAULT 30;');
    }
    if (!commCols.includes('new_seller_commission_free_unit')) {
      sqlite.exec("ALTER TABLE commission_settings ADD COLUMN new_seller_commission_free_unit TEXT DEFAULT 'days';");
    }
  } catch (commColErr) {
    console.warn('Commission settings column migration notice:', commColErr);
  }

  // Ensure seller_withdrawals table has request_code and paid_at columns
  try {
    const wdCols = sqlite.prepare("PRAGMA table_info('seller_withdrawals')").all().map((c: any) => c.name);
    if (!wdCols.includes('request_code')) {
      sqlite.exec('ALTER TABLE seller_withdrawals ADD COLUMN request_code TEXT;');
    }
    if (!wdCols.includes('paid_at')) {
      sqlite.exec('ALTER TABLE seller_withdrawals ADD COLUMN paid_at TEXT;');
    }
  } catch (wdColErr) {
    console.warn('Seller withdrawals column migration notice:', wdColErr);
  }

  // Ensure orders table has idempotency_key column and unique partial index for 1-to-1 checkout integrity
  try {
    const orderCols = sqlite.prepare("PRAGMA table_info('orders')").all().map((c: any) => c.name);
    if (!orderCols.includes('idempotency_key')) {
      sqlite.exec('ALTER TABLE orders ADD COLUMN idempotency_key TEXT;');
    }
    if (!orderCols.includes('commission_free_applied')) {
      sqlite.exec('ALTER TABLE orders ADD COLUMN commission_free_applied INTEGER DEFAULT 0;');
    }
    sqlite.exec(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL AND idempotency_key != '';"
    );
  } catch (ordIdemErr) {
    console.warn('Orders idempotency_key migration notice:', ordIdemErr);
  }

  // Ensure image_jobs table has ephemeral temp_path column
  try {
    const imgJobCols = sqlite.prepare("PRAGMA table_info('image_jobs')").all().map((c: any) => c.name);
    if (!imgJobCols.includes('temp_path')) {
      sqlite.exec("ALTER TABLE image_jobs ADD COLUMN temp_path TEXT DEFAULT '';");
    }
  } catch (imgJobColErr) {
    console.warn('image_jobs column migration notice:', imgJobColErr);
  }

  // Ensure chat_messages table has edited_at column
  try {
    const chatMsgCols = sqlite.prepare("PRAGMA table_info('chat_messages')").all().map((c: any) => c.name);
    if (!chatMsgCols.includes('edited_at')) {
      sqlite.exec('ALTER TABLE chat_messages ADD COLUMN edited_at TEXT;');
    }
  } catch (chatMsgColErr) {
    console.warn('chat_messages edited_at column migration notice:', chatMsgColErr);
  }

  // Ensure employee_profiles has suspended_at and banned_at columns
  try {
    const empProfileCols = sqlite.prepare("PRAGMA table_info('employee_profiles')").all().map((c: any) => c.name);
    if (empProfileCols.length > 0) {
      if (!empProfileCols.includes('suspended_at')) {
        sqlite.exec('ALTER TABLE employee_profiles ADD COLUMN suspended_at TEXT;');
      }
      if (!empProfileCols.includes('banned_at')) {
        sqlite.exec('ALTER TABLE employee_profiles ADD COLUMN banned_at TEXT;');
      }
    }
  } catch (empProfileColErr) {
    console.warn('employee_profiles timestamp migration notice:', empProfileColErr);
  }

  // Create Centralized Communication, OTP Verification, Persistent Queue & Logs tables
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS communication_settings (
        id TEXT PRIMARY KEY,
        sms_enabled INTEGER NOT NULL DEFAULT 0,
        sms_provider TEXT NOT NULL DEFAULT 'ssl_wireless',
        sms_api_url TEXT,
        sms_api_key_enc TEXT,
        sms_api_secret_enc TEXT,
        sms_username TEXT,
        sms_order_updates_enabled INTEGER NOT NULL DEFAULT 0,
        sms_balance REAL,
        sms_balance_expires_at TEXT,
        sms_balance_checked_at TEXT,
        sms_balance_alerts TEXT,
        sms_sender_id TEXT,
        sms_sandbox_mode INTEGER NOT NULL DEFAULT 0,
        sms_connection_status TEXT NOT NULL DEFAULT 'disconnected',
        sms_last_tested_at TEXT,
        sms_last_error TEXT,
        email_enabled INTEGER NOT NULL DEFAULT 0,
        email_provider TEXT NOT NULL DEFAULT 'custom_smtp',
        email_smtp_host TEXT,
        email_smtp_port INTEGER DEFAULT 587,
        email_smtp_secure INTEGER NOT NULL DEFAULT 0,
        email_smtp_user TEXT,
        email_smtp_pass_enc TEXT,
        email_api_url TEXT,
        email_api_key_enc TEXT,
        email_domain TEXT,
        email_sender_address TEXT,
        email_sender_name TEXT NOT NULL DEFAULT 'AR Market BD',
        email_sandbox_mode INTEGER NOT NULL DEFAULT 0,
        email_connection_status TEXT NOT NULL DEFAULT 'disconnected',
        email_last_tested_at TEXT,
        email_last_error TEXT,
        updated_by TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sms_delivery_checks (
        log_id TEXT PRIMARY KEY,
        tracking_id TEXT NOT NULL,
        recipient_enc TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        next_check_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sms_delivery_checks_due ON sms_delivery_checks(next_check_at);

      CREATE TABLE IF NOT EXISTS otp_verifications (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        phone_normalized TEXT NOT NULL,
        purpose TEXT NOT NULL,
        otp_salt TEXT NOT NULL,
        otp_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        resend_count INTEGER NOT NULL DEFAULT 0,
        last_sent_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        consumed_at TEXT,
        blocked_until TEXT,
        reset_token_hash TEXT,
        reset_token_expires_at TEXT,
        reset_token_consumed_at TEXT,
        ip_address TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_otp_phone_purpose ON otp_verifications(phone_normalized, purpose, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_otp_expires ON otp_verifications(expires_at);
      CREATE INDEX IF NOT EXISTS idx_otp_reset_hash ON otp_verifications(reset_token_hash);

      CREATE TABLE IF NOT EXISTS notification_jobs (
        id TEXT PRIMARY KEY,
        idempotency_key TEXT NOT NULL UNIQUE,
        channel TEXT NOT NULL,
        category TEXT NOT NULL,
        recipient_address TEXT NOT NULL,
        recipient_user_id TEXT,
        subject TEXT,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        next_run_at TEXT NOT NULL,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_notification_jobs_poll ON notification_jobs(status, next_run_at ASC);

      CREATE TABLE IF NOT EXISTS communication_logs (
        id TEXT PRIMARY KEY,
        channel TEXT NOT NULL,
        category TEXT NOT NULL,
        provider TEXT NOT NULL,
        recipient_masked TEXT NOT NULL,
        status TEXT NOT NULL,
        error_message TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        metadata_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_comm_logs_created ON communication_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_comm_logs_channel_cat ON communication_logs(channel, category, created_at DESC);
    `);

    const commCols = sqlite.prepare("PRAGMA table_info('communication_settings')").all().map((c: any) => c.name);
    for (const [column, type] of [
      ['sms_username', 'TEXT'],
      ['sms_order_updates_enabled', 'INTEGER NOT NULL DEFAULT 0'],
      ['sms_balance', 'REAL'],
      ['sms_balance_expires_at', 'TEXT'],
      ['sms_balance_checked_at', 'TEXT'],
      ['sms_balance_alerts', 'TEXT'],
    ]) {
      if (!commCols.includes(column)) {
        sqlite.exec(`ALTER TABLE communication_settings ADD COLUMN ${column} ${type};`);
      }
    }
  } catch (commSchemaErr: any) {
    console.warn('Communication schema initialization notice:', commSchemaErr);
    if (String(commSchemaErr?.message || '').includes('malformed database schema')) {
      try {
        sqlite.exec(`
          DROP INDEX IF EXISTS idx_comm_logs_created;
          DROP INDEX IF EXISTS idx_comm_logs_channel_cat;
          CREATE TABLE IF NOT EXISTS communication_logs (
            id TEXT PRIMARY KEY,
            channel TEXT NOT NULL,
            category TEXT NOT NULL,
            provider TEXT NOT NULL,
            recipient_masked TEXT NOT NULL,
            status TEXT NOT NULL,
            error_message TEXT,
            retry_count INTEGER NOT NULL DEFAULT 0,
            metadata_json TEXT,
            created_at TEXT NOT NULL
          );
          CREATE INDEX IF NOT EXISTS idx_comm_logs_created ON communication_logs(created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_comm_logs_channel_cat ON communication_logs(channel, category, created_at DESC);
        `);
      } catch (repairErr) {
        console.error('Communication schema repair failed:', repairErr);
      }
    }
  }

  addMissingCourierColumns();
  initializeHomepageBanners();
}

/** Updates courier tables that were created before these columns existed. */
function addMissingCourierColumns(): void {
  const added: Record<string, Record<string, string>> = {
    courier_merchants: { pickup_changed: 'INTEGER NOT NULL DEFAULT 0', next_run_at: 'TEXT' },
    courier_shipments: {
      error_code: 'TEXT',
      needs_check: 'INTEGER NOT NULL DEFAULT 0',
      cancel_state: 'TEXT',
      cancel_attempts: 'INTEGER NOT NULL DEFAULT 0',
      review_status: 'TEXT',
      review_outcome: 'TEXT',
      review_note: 'TEXT',
      reviewed_by: 'TEXT',
      reviewed_at: 'TEXT',
    },
  };
  for (const [table, columns] of Object.entries(added)) {
    const existing = new Set(sqlite.prepare(`PRAGMA table_info('${table}')`).all().map((c: any) => c.name));
    for (const [column, type] of Object.entries(columns)) {
      if (!existing.has(column)) sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type};`);
    }
  }
}

/** Creates the homepage banner table and fills it with the original banners, once. */
function initializeHomepageBanners(): void {
  const exists = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homepage_banners'").get();
  if (exists) return;

  // One transaction, so a failed start cannot leave the table without its default banners.
  sqlite.exec(`
    BEGIN;
    CREATE TABLE homepage_banners (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('main', 'side', 'category')),
      badge TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      desktop_title TEXT NOT NULL DEFAULT '',
      subheading TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      cta_text TEXT NOT NULL DEFAULT '',
      cta_link TEXT NOT NULL DEFAULT '',
      badge_color TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO homepage_banners
      (id, kind, badge, title, desktop_title, subheading, description, image_url, cta_text, cta_link, badge_color, created_at, updated_at)
    VALUES
      ('main-1', 'main', 'AR Market BD', 'Biggest Deals On Your Favourite Products', 'Your Trusted Multi-Vendor Marketplace', 'Retail • Wholesale • Import', 'Connecting retail shoppers, wholesale buyers, and verified importers with guaranteed quality, tiered factory MOQ, and fast dispatch across Bangladesh.', 'default:hero-marketplace', 'Shop Now', '/shop', '', '2026-01-01T00:00:09.000Z', '2026-01-01T00:00:09.000Z'),
      ('main-2', 'main', 'B2B Wholesale Hub', 'Factory Direct Sourcing & Bulk Tiers', 'Wholesale Bulk Sourcing & Tiered MOQ', 'Direct Factory Prices', 'Save up to 45% on bulk lots with verified factory sellers, custom OEM specifications, and transparent freight container booking across Bangladesh.', 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1200', 'Shop Wholesale', '/wholesale', '', '2026-01-01T00:00:08.000Z', '2026-01-01T00:00:08.000Z'),
      ('main-3', 'main', 'Worldwide Imports', 'Curated Direct Imports Pre-Cleared', 'Curated Direct Imports Pre-Cleared', 'Europe • Japan • South Korea', 'Certified luxury electronics, precision smartwatches, and beauty skincare with pre-cleared customs and rapid 3–7 business day express delivery.', 'default:hero-mobile', 'Browse Imports', '/import', '', '2026-01-01T00:00:07.000Z', '2026-01-01T00:00:07.000Z'),
      ('side-1', 'side', 'AI ASSISTANT', 'Your Smart Shopping Assistant', '', 'Meet Sobai AI', 'Need help finding deals, wholesale bulk pricing, or tracking import parcels?', 'default:sobai-avatar', 'Chat Now', 'chat-ai', '#0f766e', '2026-01-01T00:00:09.000Z', '2026-01-01T00:00:09.000Z'),
      ('side-2', 'side', 'FLASH MEGA DEAL', 'Up to 50% Off Electronics', '', 'Verified Sellers', 'Top rated studio headphones, road run sneakers & smartwatches on sale now.', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&q=80&w=500', 'Explore Deals', '/special-offers', '#d97706', '2026-01-01T00:00:08.000Z', '2026-01-01T00:00:08.000Z');
    COMMIT;
  `);
}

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

export const db = drizzleDb;
