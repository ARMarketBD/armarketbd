import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../../config/paths';
import bcrypt from 'bcryptjs';
import { drizzleDb, sqlite, initializeDatabase, parseUserRow, parseProductRow, parseOrderRow, parseCouponRow } from '../../database/drizzle';
import * as schema from '../Models/schema';
import {
  CommissionFreeDurationUnit,
  computeCommissionFreeWindow,
  getCommissionFreeStatus,
  isOrderInCommissionFreeWindow,
  normalizeCommissionFreeDuration,
  normalizeCommissionFreeUnit,
} from '../../src/utils/commissionFree';
import {
  LOW_STOCK_THRESHOLD,
  getProductStockCount,
  isProductLowStock,
} from '../../src/utils/inventory';
import { normalizeProductMediaInput } from '../Support/productMedia';

export interface Coupon {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed' | 'free_shipping';
  discountType?: 'percentage' | 'fixed' | 'free_shipping';
  value: number;
  first_order_only: boolean;
  firstOrderOnly?: boolean;
  giftable_system: boolean;
  giftableSystem?: boolean;
  intention_strategy: string;
  intentionStrategy?: string;
  funded_by: string;
  fundedBy?: string;
  seller_type?: string;
  sellerType?: string;
  category_restriction: string;
  categoryRestriction?: string;
  min_purchase: number;
  minPurchase?: number;
  max_discount?: number;
  maxDiscount?: number;
  total_usage_limit: number;
  totalUsageLimit?: number;
  per_user_limit: number;
  perUserLimit?: number;
  start_date: string;
  startDate?: string;
  expiry_date: string;
  expiryDate?: string;
  popup_deadline_hours?: number;
  popupDeadlineHours?: number;
  promote_banner_popup: boolean;
  promoteBannerPopup?: boolean;
  banner_image?: string;
  bannerImage?: string;
  status: 'active' | 'inactive' | 'expired';
  times_used: number;
  timesUsed?: number;
  created_at: string;
  updated_at: string;
}

export interface KycData {
  nid_front_url?: string;
  nid_back_url?: string;
  trade_license_url?: string;
  photo_url?: string;
  present_address?: string;
  permanent_address?: string;
  submitted_at?: string;
  updated_at?: string;
}

export interface NotificationItem {
  id: string;
  title?: string;
  message: string;
  msg?: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  unread?: boolean;
  category?: string;
  product_id?: string;
  product_title?: string;
  current_stock?: number;
  source?: 'auto' | 'admin_manual' | string;
  last_notified_at?: string;
  date?: string;
  created_at: string;
  updated_at?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'buyer' | 'seller' | 'admin';
  is_verified: boolean;
  verification_token: string | null;
  verification_token_expires: string | null;
  reset_token_hash: string | null;
  reset_token_expires: string | null;
  refresh_token_hash: string | null;
  two_factor_secret: string | null;
  two_factor_temp_secret?: string | null;
  two_factor_enabled: boolean;
  seller_status?: 'unverified' | 'pending' | 'approved' | 'suspended' | 'rejected' | 'need_docs';
  business_type?: 'Retailer' | 'Wholesaler' | 'Importer' | string;
  shop_id?: string;
  customer_id?: string;
  kyc_data?: KycData;
  store_name?: string;
  store_description?: string;
  phone?: string;
  avatar?: string;
  cover_photo?: string;
  address?: string;
  bio?: string;
  is_locked?: boolean;
  lock_reason?: string;
  is_suspended?: boolean;
  suspension_reason?: string;
  suspended_at?: string | null;
  suspended_until?: string | null;
  is_banned?: boolean;
  ban_reason?: string;
  banned_at?: string | null;
  feed_restricted?: boolean;
  feed_restriction_reason?: string;
  moderation_warnings?: Array<{
    id: string;
    reason: string;
    message: string;
    report_id?: string;
    admin_id?: string;
    created_at: string;
  }>;
  notifications?: NotificationItem[];
  admin_type?: 'super_admin' | 'employee' | 'general_admin';
  designation?: string;
  employee_id?: string;
  role_id?: string;
  permissions?: string[];
  individual_permissions_add?: string[];
  individual_permissions_revoke?: string[];
  session_version?: number;
  seller_commission_percent?: number;
  seller_commission_active?: boolean;
  commission_free_start_at?: string | null;
  commission_free_end_at?: string | null;
  commission_free_duration_value?: number | null;
  commission_free_duration_unit?: CommissionFreeDurationUnit | null;
  cart?: any[];
  wishlist?: string[];
  addresses?: any[];
  payment_methods?: any[];
  tickets?: any[];
  following_sellers?: any[];
  reviews?: any[];
  joined_groups?: any[];
  posts?: any[];
  cashback_balance?: number;
  reward_points?: number;
  withdrawn_amount?: number;
  mobile_verified?: boolean;
  account_active?: boolean;
  mobile_verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  seller_id: string;
  seller_name?: string;
  title: string;
  description: string;
  price: number;
  old_price?: number;
  category: string;
  stock: number;
  status: 'active' | 'out_of_stock' | 'draft' | 'archived';
  image_url?: string;
  image_urls?: string[];
  video_url?: string;
  vendor_type?: 'Retailer' | 'Wholesaler' | 'Importer';
  sku?: string;
  brand?: string;
  badge?: string;
  is_featured?: boolean;
  special_offer_id?: string;
  weight_kg?: number;
  moq?: number;
  country_source?: string;
  import_cost_bdt?: number;
  origin_country?: string;
  packaging_type?: 'per_piece' | 'per_carton';
  unit_weight?: number;
  carton_weight?: number;
  pieces_per_carton?: number;
  unit_cbm?: number;
  carton_cbm?: number;
  cbm_input_mode?: 'direct' | 'dimensions';
  dim_length_cm?: number;
  dim_width_cm?: number;
  dim_height_cm?: number;
  minimum_order_quantity?: number;
  minimum_order_unit?: 'pieces' | 'cartons';
  air_shipping_enabled?: boolean;
  air_calculation_method?: 'kg' | 'cbm' | 'fixed' | null;
  air_rate_per_kg?: number;
  air_rate_per_cbm?: number;
  air_fixed_cost?: number;
  sea_shipping_enabled?: boolean;
  sea_calculation_method?: 'kg' | 'cbm' | 'fixed' | null;
  sea_rate_per_kg?: number;
  sea_rate_per_cbm?: number;
  sea_fixed_cost?: number;
  supplier_location?: string;
  meta_title?: string;
  meta_keywords?: string;
  meta_description?: string;
  courier_status?: 'locked' | 'ready_for_delivery' | 'shipped';
  attributes_enabled?: boolean;
  colors?: { name: string; hex: string }[];
  sizes?: string[];
  views_count?: number;
  created_at: string;
  updated_at: string;
}

export interface PlatformExpense {
  id: string;
  category: 'operational' | 'marketing' | 'refund' | 'other';
  title: string;
  amount: number;
  expense_date: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface AnalyticsEventRecord {
  id: string;
  event_type: 'product_view' | 'page_view' | 'checkout_start';
  product_id?: string;
  seller_id?: string;
  category?: string;
  page_path?: string;
  referrer_source: 'direct' | 'search' | 'social' | 'referral' | 'campaign';
  device_type: 'desktop' | 'mobile' | 'tablet';
  session_id?: string;
  created_at: string;
}

export interface OrderItem {
  product_id: string;
  title: string;
  quantity: number;
  price: number;
  seller_id: string;
  seller_name?: string;
  shop_id?: string;
  segment?: string;
  vendor_type?: string;
  image?: string;
  selected_color?: string;
  selected_color_hex?: string;
  selected_size?: string;
  // Immutable import shipping snapshot fields
  origin_country?: string;
  originCountry?: string;
  packaging_type?: 'per_piece' | 'per_carton';
  selected_shipping_method?: 'air' | 'sea' | 'legacy';
  selected_calculation_method?: 'kg' | 'cbm' | 'fixed' | 'legacy';
  shipping_rate_snapshot?: number;
  shipping_fixed_cost_snapshot?: number;
  unit_weight_snapshot?: number;
  carton_weight_snapshot?: number;
  unit_cbm_snapshot?: number;
  carton_cbm_snapshot?: number;
  pieces_per_carton_snapshot?: number;
  moq_snapshot?: number;
  total_weight_snapshot?: number;
  total_cbm_snapshot?: number;
  ordered_quantity?: number;
  total_pieces?: number;
  import_shipping_cost?: number;
}

export interface Order {
  id: string;
  buyer_id: string;
  buyer_name: string;
  buyer_customer_id?: string;
  buyer_phone?: string;
  buyer_address?: string;
  buyer_district?: string;
  buyer_thana?: string;
  items: OrderItem[];
  total_amount: number;
  total_product_price?: number;
  total_import_shipping_cost?: number;
  total_bd_delivery_charge?: number;
  grand_total?: number;
  base_charge?: number;
  weight_charge?: number;
  total_weight_kg?: number;
  final_delivery_charge?: number;
  sale_amount?: number;
  marketplace_commission_type?: 'seller' | 'category' | 'platform' | 'none';
  marketplace_commission_percent?: number;
  marketplace_commission_amount?: number;
  commission_free_applied?: boolean;
  cod_fee?: number;
  cod_commission_amount?: number;
  seller_earnings?: number;
  is_cod?: boolean;
  payment_method?: string;
  paymentMethod?: string;
  payment_gateway?: string;
  paymentGateway?: string;
  is_advance_paid?: boolean;
  requires_advance?: boolean;
  advance_percent?: number;
  advance_amount?: number;
  advanceAmount?: number;
  paid_amount?: number;
  paidAmount?: number;
  due_amount?: number;
  dueAmount?: number;
  payment_choice?: 'advance' | 'full' | string;
  paymentChoice?: 'advance' | 'full' | string;
  sender_number?: string;
  senderNumber?: string;
  payment_sender_account?: string;
  paymentSenderAccount?: string;
  sender_phone?: string;
  senderPhone?: string;
  transaction_id?: string;
  transactionId?: string;
  trx_id?: string;
  trxId?: string;
  payment_status?:
    | 'advance_pending'
    | 'advance_verified'
    | 'full_verified'
    | 'rejected'
    | 'cod_pending'
    | string;
  payment_verified_at?: string;
  payment_verified_by?: string;
  order_segment?: 'retail' | 'wholesale' | 'import' | string;
  coupon_code?: string;
  couponCode?: string;
  coupon_discount?: number;
  couponDiscount?: number;
  applied_discount?: number;
  is_free_shipping?: boolean;
  isFreeShipping?: boolean;
  coupon_funded_by?: string;
  commission_rate?: number;
  commission_amount?: number;
  invoice_number?: string;
  invoice_url?: string;
  delivery_partner?: string;
  tracking_code?: string;
  estimated_delivery?: string;
  shipping_cost?: number;
  shipping_address?: string;
  courier_dispatch?: any;
  ivr_status?:
    | 'pending'
    | 'calling'
    | 'confirmed'
    | 'cancelled'
    | 'unanswered'
    | 'busy'
    | 'failed'
    | 'manual_review_needed'
    | string;
  ivr_attempts?: number;
  ivr_last_call?: string;
  ivr_next_retry?: string;
  ivr_call_id?: string;
  ivr_notes?: string;
  cancellation_reason?: string;
  status_history?: {
    ordered_at?: string;
    confirmed_at?: string;
    processing_at?: string;
    shipped_at?: string;
    delivered_at?: string;
    cancelled_at?: string;
    [key: string]: string | undefined;
  };
  status:
    | 'pending'
    | 'confirmed'
    | 'processing'
    | 'packing'
    | 'import_processing'
    | 'awaiting_bangladesh_shipment'
    | 'ready_for_shipment'
    | 'ready_for_bangladesh_delivery'
    | 'shipped'
    | 'delivered'
    | 'completed'
    | 'cancelled'
    | 'rejected'
    | 'manual_review_needed'
    | string;
  idempotency_key?: string;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  user_id: string;
  user_name?: string;
  product_id: string;
  product_title?: string;
  seller_id?: string;
  order_id: string;
  rating: number;
  comment?: string;
  image_urls?: string[];
  status?: 'published' | 'unpublished';
  seller_reply?: string;
  seller_reply_at?: string;
  admin_reply?: string;
  admin_reply_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Ticket {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  subject: string;
  title?: string;
  category?: string;
  message: string;
  attachment_url?: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface SellerWithdrawal {
  id: string;
  request_code?: string;
  seller_id: string;
  store_name?: string;
  seller_name?: string;
  seller_email?: string;
  shop_id?: string;
  amount: number;
  status: 'pending' | 'ready' | 'approved' | 'completed' | 'rejected';
  payment_method_id: string;
  payment_provider: string;
  account_type?: string;
  account_number: string;
  account_holder_name?: string;
  bank_name?: string;
  branch_name?: string;
  routing_code?: string;
  note?: string;
  admin_note?: string;
  paid_at?: string;
  processed_at?: string;
  created_at: string;
  updated_at: string;
}


const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const COMMISSION_FILE = path.join(DATA_DIR, 'commission_settings.json');
const COUPONS_FILE = path.join(DATA_DIR, 'coupons.json');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');
const WITHDRAWALS_FILE = path.join(DATA_DIR, 'seller_withdrawals.json');

// In-memory caches synced to disk and SQLite
let users: User[] = [];
let products: Product[] = [];
let orders: Order[] = [];
let coupons: Coupon[] = [];
let reviews: Review[] = [];
let tickets: Ticket[] = [];
let sellerWithdrawals: SellerWithdrawal[] = [];
let commissionSettings: any = null;

function saveCommissionToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(COMMISSION_FILE, JSON.stringify(commissionSettings, null, 2), 'utf-8');

    if (commissionSettings) {
      sqlite.prepare(`
        INSERT INTO commission_settings (
          id, platform_commission_enabled, category_commission_enabled, seller_commission_enabled,
          retailer_commission_percent, wholesaler_commission_percent, importer_commission_percent,
          cod_commission_percent, cod_fee, category_commissions, seller_commissions,
          new_seller_commission_free_enabled, new_seller_commission_free_duration, new_seller_commission_free_unit,
          updated_at
        ) VALUES ('singleton', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          platform_commission_enabled = excluded.platform_commission_enabled,
          category_commission_enabled = excluded.category_commission_enabled,
          seller_commission_enabled = excluded.seller_commission_enabled,
          retailer_commission_percent = excluded.retailer_commission_percent,
          wholesaler_commission_percent = excluded.wholesaler_commission_percent,
          importer_commission_percent = excluded.importer_commission_percent,
          cod_commission_percent = excluded.cod_commission_percent,
          cod_fee = excluded.cod_fee,
          category_commissions = excluded.category_commissions,
          seller_commissions = excluded.seller_commissions,
          new_seller_commission_free_enabled = excluded.new_seller_commission_free_enabled,
          new_seller_commission_free_duration = excluded.new_seller_commission_free_duration,
          new_seller_commission_free_unit = excluded.new_seller_commission_free_unit,
          updated_at = excluded.updated_at
      `).run(
        commissionSettings.platform_commission_enabled ? 1 : 0,
        commissionSettings.category_commission_enabled ? 1 : 0,
        commissionSettings.seller_commission_enabled ? 1 : 0,
        Number(commissionSettings.retailer_commission_percent ?? 3.0),
        Number(commissionSettings.wholesaler_commission_percent ?? 2.0),
        Number(commissionSettings.importer_commission_percent ?? 1.5),
        Number(commissionSettings.cod_commission_percent ?? 2.0),
        Number(commissionSettings.cod_fee ?? 0),
        JSON.stringify(commissionSettings.category_commissions || []),
        JSON.stringify(commissionSettings.seller_commissions || []),
        commissionSettings.new_seller_commission_free_enabled ? 1 : 0,
        normalizeCommissionFreeDuration(commissionSettings.new_seller_commission_free_duration, 30),
        normalizeCommissionFreeUnit(commissionSettings.new_seller_commission_free_unit),
        commissionSettings.updated_at || new Date().toISOString()
      );
    }
  } catch (err) {
    console.error('Error saving commission settings to disk & SQLite:', err);
  }
}

/**
 * Generate a sequential auto-increment Customer ID:
 * Format: CUST-10001, CUST-10002, CUST-10003, CUST-10004 ...
 */
export function generateCustomerId(): string {
  let highestNum = 10000;
  for (const u of users) {
    if (u.customer_id && u.customer_id.startsWith('CUST-')) {
      const parts = u.customer_id.split('-');
      if (parts.length === 2) {
        const num = parseInt(parts[1], 10);
        if (!isNaN(num) && num > highestNum) {
          highestNum = num;
        }
      }
    }
  }
  const nextNum = highestNum + 1;
  return `CUST-${nextNum}`;
}

/**
 * Generate a unique Sequential Role-Based Shop ID:
 * - Retailer: RTL-10001, RTL-10002...
 * - Wholesaler: WHS-10001, WHS-10002...
 * - Importer: IMP-10001, IMP-10002...
 */
export function generateShopId(businessType?: string): string {
  let prefix = 'RTL';
  const type = (businessType || '').toLowerCase();
  if (type.includes('wholesal')) {
    prefix = 'WHS';
  } else if (type.includes('import')) {
    prefix = 'IMP';
  } else {
    prefix = 'RTL';
  }

  let highestNum = 10000;
  for (const u of users) {
    if (u.shop_id && u.shop_id.startsWith(`${prefix}-`)) {
      const parts = u.shop_id.split('-');
      if (parts.length === 2) {
        const num = parseInt(parts[1], 10);
        if (!isNaN(num) && num > highestNum) {
          highestNum = num;
        }
      }
    }
  }
  return `${prefix}-${highestNum + 1}`;
}

function saveUsersToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO users (
        id, name, email, password_hash, role, is_verified, verification_token, verification_token_expires,
        reset_token_hash, reset_token_expires, refresh_token_hash, two_factor_secret, two_factor_temp_secret,
        two_factor_enabled, seller_status, business_type, shop_id, customer_id, store_name, store_description,
        phone, avatar, cover_photo, address, bio, is_locked, lock_reason,
        is_suspended, suspension_reason, suspended_at, suspended_until, is_banned, ban_reason, banned_at, feed_restricted, feed_restriction_reason, moderation_warnings,
        admin_type, designation, employee_id, role_id, permissions, individual_permissions_add, individual_permissions_revoke, session_version,
        seller_commission_percent, seller_commission_active,
        commission_free_start_at, commission_free_end_at, commission_free_duration_value, commission_free_duration_unit,
        kyc_data, notifications, addresses, payment_methods,
        tickets, following_sellers, reviews, joined_groups, posts, cart, wishlist, cashback_balance, reward_points,
        withdrawn_amount, mobile_verified, account_active, mobile_verified_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?
      )
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        email = excluded.email,
        password_hash = excluded.password_hash,
        role = excluded.role,
        is_verified = excluded.is_verified,
        verification_token = excluded.verification_token,
        verification_token_expires = excluded.verification_token_expires,
        reset_token_hash = excluded.reset_token_hash,
        reset_token_expires = excluded.reset_token_expires,
        refresh_token_hash = excluded.refresh_token_hash,
        two_factor_secret = excluded.two_factor_secret,
        two_factor_temp_secret = excluded.two_factor_temp_secret,
        two_factor_enabled = excluded.two_factor_enabled,
        seller_status = excluded.seller_status,
        business_type = excluded.business_type,
        shop_id = excluded.shop_id,
        customer_id = excluded.customer_id,
        store_name = excluded.store_name,
        store_description = excluded.store_description,
        phone = excluded.phone,
        avatar = excluded.avatar,
        cover_photo = excluded.cover_photo,
        address = excluded.address,
        bio = excluded.bio,
        is_locked = excluded.is_locked,
        lock_reason = excluded.lock_reason,
        is_suspended = excluded.is_suspended,
        suspension_reason = excluded.suspension_reason,
        suspended_at = excluded.suspended_at,
        suspended_until = excluded.suspended_until,
        is_banned = excluded.is_banned,
        ban_reason = excluded.ban_reason,
        banned_at = excluded.banned_at,
        feed_restricted = excluded.feed_restricted,
        feed_restriction_reason = excluded.feed_restriction_reason,
        moderation_warnings = excluded.moderation_warnings,
        admin_type = excluded.admin_type,
        designation = excluded.designation,
        employee_id = excluded.employee_id,
        role_id = excluded.role_id,
        permissions = excluded.permissions,
        individual_permissions_add = excluded.individual_permissions_add,
        individual_permissions_revoke = excluded.individual_permissions_revoke,
        session_version = excluded.session_version,
        seller_commission_percent = excluded.seller_commission_percent,
        seller_commission_active = excluded.seller_commission_active,
        commission_free_start_at = excluded.commission_free_start_at,
        commission_free_end_at = excluded.commission_free_end_at,
        commission_free_duration_value = excluded.commission_free_duration_value,
        commission_free_duration_unit = excluded.commission_free_duration_unit,
        kyc_data = excluded.kyc_data,
        notifications = excluded.notifications,
        addresses = excluded.addresses,
        payment_methods = excluded.payment_methods,
        tickets = excluded.tickets,
        following_sellers = excluded.following_sellers,
        reviews = excluded.reviews,
        joined_groups = excluded.joined_groups,
        posts = excluded.posts,
        cart = excluded.cart,
        wishlist = excluded.wishlist,
        cashback_balance = excluded.cashback_balance,
        reward_points = excluded.reward_points,
        withdrawn_amount = excluded.withdrawn_amount,
        mobile_verified = excluded.mobile_verified,
        account_active = excluded.account_active,
        mobile_verified_at = excluded.mobile_verified_at,
        updated_at = excluded.updated_at
    `);

    for (const u of users) {
      upsert.run(
        u.id, u.name, u.email.toLowerCase(), u.password_hash, u.role, u.is_verified ? 1 : 0,
        u.verification_token || null, u.verification_token_expires || null,
        u.reset_token_hash || null, u.reset_token_expires || null,
        u.refresh_token_hash || null, u.two_factor_secret || null, u.two_factor_temp_secret || null,
        u.two_factor_enabled ? 1 : 0, u.seller_status || 'unverified', u.business_type || null,
        u.shop_id || null, u.customer_id || null, u.store_name || null, u.store_description || null,
        u.phone || null, u.avatar || null, u.cover_photo || null, u.address || null, u.bio || null,
        u.is_locked ? 1 : 0, u.lock_reason || null,
        u.is_suspended ? 1 : 0, u.suspension_reason || null, u.suspended_at || null, u.suspended_until || null,
        u.is_banned ? 1 : 0, u.ban_reason || null, u.banned_at || null,
        u.feed_restricted ? 1 : 0, u.feed_restriction_reason || null,
        u.moderation_warnings ? JSON.stringify(u.moderation_warnings) : null,
        u.admin_type || null,
        u.designation || null,
        u.employee_id || null,
        u.role_id || null,
        u.permissions ? JSON.stringify(u.permissions) : null,
        u.individual_permissions_add ? JSON.stringify(u.individual_permissions_add) : null,
        u.individual_permissions_revoke ? JSON.stringify(u.individual_permissions_revoke) : null,
        u.session_version ?? 1,
        u.seller_commission_percent ?? null, u.seller_commission_active ? 1 : 0,
        u.commission_free_start_at || null,
        u.commission_free_end_at || null,
        u.commission_free_duration_value ?? null,
        u.commission_free_duration_unit || null,
        u.kyc_data ? JSON.stringify(u.kyc_data) : null,
        u.notifications ? JSON.stringify(u.notifications) : null,
        u.addresses ? JSON.stringify(u.addresses) : null,
        u.payment_methods ? JSON.stringify(u.payment_methods) : null,
        u.tickets ? JSON.stringify(u.tickets) : null,
        u.following_sellers ? JSON.stringify(u.following_sellers) : null,
        u.reviews ? JSON.stringify(u.reviews) : null,
        u.joined_groups ? JSON.stringify(u.joined_groups) : null,
        u.posts ? JSON.stringify(u.posts) : null,
        u.cart ? JSON.stringify(u.cart) : null,
        u.wishlist ? JSON.stringify(u.wishlist) : null,
        Number(u.cashback_balance || 0), Number(u.reward_points || 0),
        Number(u.withdrawn_amount || 0),
        u.mobile_verified === undefined ? 1 : u.mobile_verified ? 1 : 0,
        u.account_active === undefined ? 1 : u.account_active ? 1 : 0,
        u.mobile_verified_at || null,
        u.created_at || new Date().toISOString(), u.updated_at || new Date().toISOString()
      );
    }
  } catch (err) {
    console.error('Error saving users to disk & SQLite:', err);
  }
}

function saveProductsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO products (
        id, seller_id, seller_name, title, description, price, old_price, category,
        stock, status, image_url, image_urls, video_url, vendor_type, sku, brand, badge,
        is_featured, special_offer_id, weight_kg, moq, country_source, import_cost_bdt,
        origin_country, packaging_type, unit_weight, carton_weight, pieces_per_carton,
        unit_cbm, carton_cbm, cbm_input_mode, dim_length_cm, dim_width_cm, dim_height_cm,
        minimum_order_quantity, minimum_order_unit,
        air_shipping_enabled, air_calculation_method, air_rate_per_kg, air_rate_per_cbm, air_fixed_cost,
        sea_shipping_enabled, sea_calculation_method, sea_rate_per_kg, sea_rate_per_cbm, sea_fixed_cost,
        supplier_location, meta_title, meta_keywords, meta_description, courier_status,
        attributes_enabled, colors_json, sizes_json, views_count,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?
      )
      ON CONFLICT(id) DO UPDATE SET
        seller_id = excluded.seller_id,
        seller_name = excluded.seller_name,
        title = excluded.title,
        description = excluded.description,
        price = excluded.price,
        old_price = excluded.old_price,
        category = excluded.category,
        stock = excluded.stock,
        status = excluded.status,
        image_url = excluded.image_url,
        image_urls = excluded.image_urls,
        video_url = excluded.video_url,
        vendor_type = excluded.vendor_type,
        sku = excluded.sku,
        brand = excluded.brand,
        badge = excluded.badge,
        is_featured = excluded.is_featured,
        special_offer_id = excluded.special_offer_id,
        weight_kg = excluded.weight_kg,
        moq = excluded.moq,
        country_source = excluded.country_source,
        import_cost_bdt = excluded.import_cost_bdt,
        origin_country = excluded.origin_country,
        packaging_type = excluded.packaging_type,
        unit_weight = excluded.unit_weight,
        carton_weight = excluded.carton_weight,
        pieces_per_carton = excluded.pieces_per_carton,
        unit_cbm = excluded.unit_cbm,
        carton_cbm = excluded.carton_cbm,
        cbm_input_mode = excluded.cbm_input_mode,
        dim_length_cm = excluded.dim_length_cm,
        dim_width_cm = excluded.dim_width_cm,
        dim_height_cm = excluded.dim_height_cm,
        minimum_order_quantity = excluded.minimum_order_quantity,
        minimum_order_unit = excluded.minimum_order_unit,
        air_shipping_enabled = excluded.air_shipping_enabled,
        air_calculation_method = excluded.air_calculation_method,
        air_rate_per_kg = excluded.air_rate_per_kg,
        air_rate_per_cbm = excluded.air_rate_per_cbm,
        air_fixed_cost = excluded.air_fixed_cost,
        sea_shipping_enabled = excluded.sea_shipping_enabled,
        sea_calculation_method = excluded.sea_calculation_method,
        sea_rate_per_kg = excluded.sea_rate_per_kg,
        sea_rate_per_cbm = excluded.sea_rate_per_cbm,
        sea_fixed_cost = excluded.sea_fixed_cost,
        supplier_location = excluded.supplier_location,
        meta_title = excluded.meta_title,
        meta_keywords = excluded.meta_keywords,
        meta_description = excluded.meta_description,
        courier_status = excluded.courier_status,
        attributes_enabled = excluded.attributes_enabled,
        colors_json = excluded.colors_json,
        sizes_json = excluded.sizes_json,
        views_count = MAX(products.views_count, excluded.views_count),
        updated_at = excluded.updated_at
    `);

    for (const p of products) {
      const hasColors = Array.isArray(p.colors) && p.colors.length > 0;
      const hasSizes = Array.isArray(p.sizes) && p.sizes.length > 0;
      const attrsEnabled = Boolean(p.attributes_enabled) && (hasColors || hasSizes);
      const airEnabled = Boolean(p.air_shipping_enabled);
      const airMethod = airEnabled ? (p.air_calculation_method || null) : null;
      const seaEnabled = Boolean(p.sea_shipping_enabled);
      const seaMethod = seaEnabled ? (p.sea_calculation_method || null) : null;
      const normalizedMedia = normalizeProductMediaInput({
        image_url: p.image_url,
        image_urls: p.image_urls,
      });
      upsert.run(
        p.id, p.seller_id || '', p.seller_name || null, p.title || '', p.description || '',
        Number(p.price || 0), p.old_price ? Number(p.old_price) : null,
        p.category || 'General', Number(p.stock || 0), p.status || 'active',
        normalizedMedia.image_url || null,
        normalizedMedia.image_urls.length > 0 ? JSON.stringify(normalizedMedia.image_urls) : null,
        p.video_url || null, p.vendor_type || null,
        p.sku || null, p.brand || null, p.badge || null,
        p.is_featured ? 1 : 0, p.special_offer_id || null,
        p.weight_kg ? Number(p.weight_kg) : null, p.moq ? Number(p.moq) : null,
        p.country_source || null, p.import_cost_bdt ? Number(p.import_cost_bdt) : null,
        p.origin_country || p.country_source || null,
        p.packaging_type === 'per_carton' ? 'per_carton' : 'per_piece',
        p.unit_weight ? Number(p.unit_weight) : null,
        p.carton_weight ? Number(p.carton_weight) : null,
        p.pieces_per_carton ? Math.floor(Number(p.pieces_per_carton)) : null,
        p.unit_cbm ? Number(p.unit_cbm) : null,
        p.carton_cbm ? Number(p.carton_cbm) : null,
        p.cbm_input_mode === 'dimensions' ? 'dimensions' : 'direct',
        p.dim_length_cm ? Number(p.dim_length_cm) : null,
        p.dim_width_cm ? Number(p.dim_width_cm) : null,
        p.dim_height_cm ? Number(p.dim_height_cm) : null,
        p.minimum_order_quantity ? Math.floor(Number(p.minimum_order_quantity)) : (p.moq ? Math.floor(Number(p.moq)) : 1),
        p.minimum_order_unit === 'cartons' || p.packaging_type === 'per_carton' ? 'cartons' : 'pieces',
        airEnabled ? 1 : 0,
        airMethod,
        airEnabled && airMethod === 'kg' && p.air_rate_per_kg ? Number(p.air_rate_per_kg) : null,
        airEnabled && airMethod === 'cbm' && p.air_rate_per_cbm ? Number(p.air_rate_per_cbm) : null,
        airEnabled && airMethod === 'fixed' && p.air_fixed_cost ? Number(p.air_fixed_cost) : null,
        seaEnabled ? 1 : 0,
        seaMethod,
        seaEnabled && seaMethod === 'kg' && p.sea_rate_per_kg ? Number(p.sea_rate_per_kg) : null,
        seaEnabled && seaMethod === 'cbm' && p.sea_rate_per_cbm ? Number(p.sea_rate_per_cbm) : null,
        seaEnabled && seaMethod === 'fixed' && p.sea_fixed_cost ? Number(p.sea_fixed_cost) : null,
        p.supplier_location || null, p.meta_title || null, p.meta_keywords || null,
        p.meta_description || null, p.courier_status || 'locked',
        attrsEnabled ? 1 : 0,
        attrsEnabled && hasColors ? JSON.stringify(p.colors) : null,
        attrsEnabled && hasSizes ? JSON.stringify(p.sizes) : null,
        Number(p.views_count || 0),
        p.created_at || new Date().toISOString(), p.updated_at || new Date().toISOString()
      );
    }
  } catch (err) {
    console.error('Error saving products to disk & SQLite:', err);
  }
}

export class InventoryError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, code = 'OUT_OF_STOCK', statusCode = 400) {
    super(message);
    this.name = 'InventoryError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function normalizeProductInventoryState(prod: Product): boolean {
  const prevStock = Number(prod.stock || 0);
  const prevStatus = prod.status;
  const clampedStock = Math.max(0, Math.floor(isNaN(prevStock) ? 0 : prevStock));
  prod.stock = clampedStock;

  if (clampedStock <= 0) {
    if (prod.status !== 'draft' && prod.status !== 'archived') {
      prod.status = 'out_of_stock';
    }
  } else if (prod.status === 'out_of_stock' || !prod.status) {
    prod.status = 'active';
  }

  return prod.stock !== prevStock || prod.status !== prevStatus;
}

export interface LowStockNotificationMeta {
  product_id: string;
  seller_id: string;
  last_notified_stock: number;
  last_notified_at: string;
  last_notified_by: string | null;
  last_source: string;
  notification_count: number;
  updated_at: string;
}

function runInImmediateTransaction<T>(fn: () => T): T {
  if (sqlite.isTransaction) {
    return fn();
  }
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    sqlite.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      sqlite.exec('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors if transaction already rolled back
    }
    throw err;
  }
}

function getLowStockNotificationMap(): Map<string, LowStockNotificationMeta> {
  const map = new Map<string, LowStockNotificationMeta>();
  try {
    const rows = sqlite
      .prepare(
        `SELECT product_id, seller_id, last_notified_stock, last_notified_at, last_notified_by, last_source, notification_count, updated_at
         FROM low_stock_notifications`
      )
      .all() as unknown as LowStockNotificationMeta[];
    for (const row of rows) {
      map.set(row.product_id, row);
    }
  } catch (err) {
    console.warn('low_stock_notifications read notice:', err);
  }
  return map;
}

function clearLowStockNotificationLog(productId: string) {
  try {
    sqlite.prepare('DELETE FROM low_stock_notifications WHERE product_id = ?').run(productId);
  } catch (err) {
    console.warn('low_stock_notifications delete notice:', err);
  }
}

function upsertLowStockNotificationLog(params: {
  productId: string;
  sellerId: string;
  stock: number;
  source: 'auto' | 'admin_manual';
  notifiedBy?: string | null;
  nowIso: string;
}) {
  try {
    const existing = sqlite
      .prepare('SELECT product_id, notification_count FROM low_stock_notifications WHERE product_id = ?')
      .get(params.productId) as { product_id: string; notification_count: number } | undefined;

    if (existing) {
      sqlite
        .prepare(
          `UPDATE low_stock_notifications
           SET seller_id = ?,
               last_notified_stock = ?,
               last_notified_at = ?,
               last_notified_by = ?,
               last_source = ?,
               notification_count = ?,
               updated_at = ?
           WHERE product_id = ?`
        )
        .run(
          params.sellerId,
          params.stock,
          params.nowIso,
          params.notifiedBy || null,
          params.source,
          Number(existing.notification_count || 0) + 1,
          params.nowIso,
          params.productId
        );
    } else {
      sqlite
        .prepare(
          `INSERT INTO low_stock_notifications (
            product_id, seller_id, last_notified_stock, last_notified_at,
            last_notified_by, last_source, notification_count, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(
          params.productId,
          params.sellerId,
          params.stock,
          params.nowIso,
          params.notifiedBy || null,
          params.source,
          params.nowIso
        );
    }
  } catch (err) {
    console.warn('low_stock_notifications upsert notice:', err);
  }
}

function syncProductInventoryNotifications(
  prod: Product,
  prevStock?: number,
  options?: {
    source?: 'auto' | 'admin_manual';
    adminId?: string;
    adminName?: string;
    forceNotify?: boolean;
  }
): { notified: boolean; cleared: boolean; meta?: LowStockNotificationMeta | null } {
  const source: 'auto' | 'admin_manual' = options?.source === 'admin_manual' ? 'admin_manual' : 'auto';
  const stock = getProductStockCount(prod);
  const seller = users.find((u) => u.id === prod.seller_id);
  const nowIso = new Date().toISOString();

  // Inactive drafts / archived items do not participate in live low-stock alerts
  if (prod.status === 'draft' || prod.status === 'archived') {
    clearLowStockNotificationLog(prod.id);
    if (seller && Array.isArray(seller.notifications)) {
      const beforeLen = seller.notifications.length;
      seller.notifications = seller.notifications.filter(
        (n: any) => !((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id === prod.id)
      );
      if (seller.notifications.length !== beforeLen) {
        saveUsersToDisk();
        return { notified: false, cleared: true, meta: null };
      }
    }
    return { notified: false, cleared: false, meta: null };
  }

  // Case 1: Stock > threshold (10) -> Immediately clear low-stock / out-of-stock notifications
  if (stock > LOW_STOCK_THRESHOLD) {
    clearLowStockNotificationLog(prod.id);
    if (seller && Array.isArray(seller.notifications)) {
      const beforeLen = seller.notifications.length;
      seller.notifications = seller.notifications.filter(
        (n: any) => !((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id === prod.id)
      );
      if (seller.notifications.length !== beforeLen) {
        saveUsersToDisk();
        return { notified: false, cleared: true, meta: null };
      }
    }
    return { notified: false, cleared: false, meta: null };
  }

  // Case 2: Low Stock (1 <= stock <= 10)
  if (stock > 0 && stock <= LOW_STOCK_THRESHOLD) {
    if (!seller) {
      if (source === 'admin_manual' || prevStock === undefined || prevStock > LOW_STOCK_THRESHOLD || prevStock <= 0 || prevStock !== stock) {
        upsertLowStockNotificationLog({
          productId: prod.id,
          sellerId: prod.seller_id,
          stock,
          source,
          notifiedBy: options?.adminName || options?.adminId || null,
          nowIso,
        });
      }
      const meta = getLowStockNotificationMap().get(prod.id) || null;
      return { notified: true, cleared: false, meta };
    }

    if (!Array.isArray(seller.notifications)) seller.notifications = [];

    const existingLow = seller.notifications.find(
      (n: any) => n.category === 'low_stock' && n.product_id === prod.id
    );
    const hadOutOfStock = seller.notifications.some(
      (n: any) => n.category === 'out_of_stock' && n.product_id === prod.id
    );

    const crossedIntoLowStock =
      prevStock === undefined || prevStock > LOW_STOCK_THRESHOLD || prevStock <= 0;
    const stockChangedWithinRange = prevStock !== undefined && prevStock !== stock;
    const shouldIssueAlert =
      options?.forceNotify ||
      source === 'admin_manual' ||
      !existingLow ||
      hadOutOfStock ||
      crossedIntoLowStock ||
      stockChangedWithinRange;

    if (!shouldIssueAlert && existingLow) {
      // Unrelated edit (e.g. title update) while stock unchanged in low range: refresh product title quietly
      if (existingLow.product_title !== prod.title || existingLow.current_stock !== stock) {
        existingLow.product_title = prod.title;
        existingLow.current_stock = stock;
        saveUsersToDisk();
      }
      const meta = getLowStockNotificationMap().get(prod.id) || null;
      return { notified: false, cleared: false, meta };
    }

    // Deduplicate existing low_stock/out_of_stock alerts for this product so notification list stays clean
    seller.notifications = seller.notifications.filter(
      (n: any) => !((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id === prod.id)
    );

    const isManual = source === 'admin_manual';
    const alertTitle = isManual ? 'Admin Low Stock Reminder' : 'Low Stock Alert';
    const alertMessage = isManual
      ? `Reminder from AR Market Admin: "${prod.title}" has only ${stock} unit${stock === 1 ? '' : 's'} remaining (threshold <= ${LOW_STOCK_THRESHOLD}). Please update stock soon.`
      : `"${prod.title}" stock has reached ${stock} unit${stock === 1 ? '' : 's'} (Low Stock <= ${LOW_STOCK_THRESHOLD}). Click to update product stock.`;

    seller.notifications.unshift({
      id: `notif_lowstock_${prod.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: alertTitle,
      message: alertMessage,
      msg: alertMessage,
      type: 'warning',
      read: false,
      unread: true,
      category: 'low_stock',
      product_id: prod.id,
      product_title: prod.title,
      current_stock: stock,
      source,
      last_notified_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    } as NotificationItem);

    saveUsersToDisk();
    upsertLowStockNotificationLog({
      productId: prod.id,
      sellerId: prod.seller_id,
      stock,
      source,
      notifiedBy: options?.adminName || options?.adminId || (source === 'auto' ? 'system' : null),
      nowIso,
    });
    const meta = getLowStockNotificationMap().get(prod.id) || null;
    return { notified: true, cleared: false, meta };
  }

  // Case 3: Out of Stock (stock <= 0)
  clearLowStockNotificationLog(prod.id);
  if (seller) {
    if (!Array.isArray(seller.notifications)) seller.notifications = [];
    const existingOut = seller.notifications.find(
      (n: any) => n.category === 'out_of_stock' && n.product_id === prod.id
    );
    const shouldNotifyOut =
      !existingOut || prevStock === undefined || prevStock > 0;

    if (shouldNotifyOut) {
      seller.notifications = seller.notifications.filter(
        (n: any) => !((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id === prod.id)
      );
      const outMsg = `"${prod.title}" is now Out of Stock (0 units) and automatically hidden from the marketplace. Restock above 0 to make it live again.`;
      seller.notifications.unshift({
        id: `notif_outofstock_${prod.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: 'Out of Stock Alert',
        message: outMsg,
        msg: outMsg,
        type: 'error',
        read: false,
        unread: true,
        category: 'out_of_stock',
        product_id: prod.id,
        product_title: prod.title,
        current_stock: 0,
        source: 'auto',
        last_notified_at: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
      } as NotificationItem);
      saveUsersToDisk();
      return { notified: true, cleared: false, meta: null };
    }
  }

  return { notified: false, cleared: false, meta: null };
}

function saveOrdersToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO orders (
        id, buyer_id, buyer_name, buyer_customer_id, buyer_phone, buyer_address, buyer_district, buyer_thana,
        items, total_amount, total_product_price, total_import_shipping_cost, total_bd_delivery_charge, grand_total,
        sale_amount, marketplace_commission_type, marketplace_commission_percent,
        marketplace_commission_amount, commission_free_applied, cod_fee, cod_commission_amount, seller_earnings, is_cod,
        payment_method, payment_gateway, is_advance_paid, requires_advance, advance_percent,
        advance_amount, paid_amount, due_amount, payment_choice, sender_number, payment_sender_account,
        sender_phone, transaction_id, trx_id, payment_status, payment_verified_at, payment_verified_by,
        order_segment, coupon_code, coupon_discount, applied_discount, is_free_shipping, coupon_funded_by,
        commission_rate, commission_amount, status, status_history, invoice_number, invoice_url,
        delivery_partner, tracking_code, estimated_delivery, shipping_cost, shipping_address,
        idempotency_key, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?
      )
      ON CONFLICT(id) DO UPDATE SET
        buyer_id = excluded.buyer_id,
        buyer_name = excluded.buyer_name,
        buyer_customer_id = excluded.buyer_customer_id,
        buyer_phone = excluded.buyer_phone,
        buyer_address = excluded.buyer_address,
        buyer_district = excluded.buyer_district,
        buyer_thana = excluded.buyer_thana,
        items = excluded.items,
        total_amount = excluded.total_amount,
        total_product_price = excluded.total_product_price,
        total_import_shipping_cost = excluded.total_import_shipping_cost,
        total_bd_delivery_charge = excluded.total_bd_delivery_charge,
        grand_total = excluded.grand_total,
        sale_amount = excluded.sale_amount,
        marketplace_commission_type = excluded.marketplace_commission_type,
        marketplace_commission_percent = excluded.marketplace_commission_percent,
        marketplace_commission_amount = excluded.marketplace_commission_amount,
        commission_free_applied = excluded.commission_free_applied,
        cod_fee = excluded.cod_fee,
        cod_commission_amount = excluded.cod_commission_amount,
        seller_earnings = excluded.seller_earnings,
        is_cod = excluded.is_cod,
        payment_method = excluded.payment_method,
        payment_gateway = excluded.payment_gateway,
        is_advance_paid = excluded.is_advance_paid,
        requires_advance = excluded.requires_advance,
        advance_percent = excluded.advance_percent,
        advance_amount = excluded.advance_amount,
        paid_amount = excluded.paid_amount,
        due_amount = excluded.due_amount,
        payment_choice = excluded.payment_choice,
        sender_number = excluded.sender_number,
        payment_sender_account = excluded.payment_sender_account,
        sender_phone = excluded.sender_phone,
        transaction_id = excluded.transaction_id,
        trx_id = excluded.trx_id,
        payment_status = excluded.payment_status,
        payment_verified_at = excluded.payment_verified_at,
        payment_verified_by = excluded.payment_verified_by,
        order_segment = excluded.order_segment,
        coupon_code = excluded.coupon_code,
        coupon_discount = excluded.coupon_discount,
        applied_discount = excluded.applied_discount,
        is_free_shipping = excluded.is_free_shipping,
        coupon_funded_by = excluded.coupon_funded_by,
        commission_rate = excluded.commission_rate,
        commission_amount = excluded.commission_amount,
        status = excluded.status,
        status_history = excluded.status_history,
        invoice_number = excluded.invoice_number,
        invoice_url = excluded.invoice_url,
        delivery_partner = excluded.delivery_partner,
        tracking_code = excluded.tracking_code,
        estimated_delivery = excluded.estimated_delivery,
        shipping_cost = excluded.shipping_cost,
        shipping_address = excluded.shipping_address,
        idempotency_key = COALESCE(excluded.idempotency_key, orders.idempotency_key),
        updated_at = excluded.updated_at
    `);

    for (const o of orders) {
      upsert.run(
        o.id, o.buyer_id, o.buyer_name || 'Customer', o.buyer_customer_id || null,
        o.buyer_phone || null, o.buyer_address || null, o.buyer_district || null, o.buyer_thana || null,
        JSON.stringify(o.items || []), Number(o.total_amount || 0),
        o.total_product_price !== undefined && o.total_product_price !== null ? Number(o.total_product_price) : null,
        o.total_import_shipping_cost !== undefined && o.total_import_shipping_cost !== null ? Number(o.total_import_shipping_cost) : null,
        o.total_bd_delivery_charge !== undefined && o.total_bd_delivery_charge !== null ? Number(o.total_bd_delivery_charge) : null,
        o.grand_total !== undefined && o.grand_total !== null ? Number(o.grand_total) : null,
        o.sale_amount !== undefined && o.sale_amount !== null ? Number(o.sale_amount) : null,
        o.marketplace_commission_type || null,
        o.marketplace_commission_percent !== undefined && o.marketplace_commission_percent !== null ? Number(o.marketplace_commission_percent) : null,
        o.marketplace_commission_amount !== undefined && o.marketplace_commission_amount !== null ? Number(o.marketplace_commission_amount) : null,
        o.commission_free_applied ? 1 : 0,
        o.cod_fee ? Number(o.cod_fee) : null,
        o.cod_commission_amount !== undefined && o.cod_commission_amount !== null ? Number(o.cod_commission_amount) : null,
        o.seller_earnings !== undefined && o.seller_earnings !== null ? Number(o.seller_earnings) : null,
        o.is_cod ? 1 : 0, o.payment_method || 'bKash Direct',
        o.payment_gateway || 'bKash Direct', o.is_advance_paid ? 1 : 0,
        o.requires_advance ? 1 : 0,
        o.advance_percent ? Number(o.advance_percent) : null,
        o.advance_amount ? Number(o.advance_amount) : null,
        o.paid_amount ? Number(o.paid_amount) : null,
        o.due_amount ? Number(o.due_amount) : null,
        o.payment_choice || null, o.sender_number || null,
        o.payment_sender_account || null, o.sender_phone || null,
        o.transaction_id || null, o.trx_id || null,
        o.payment_status || 'advance_pending',
        o.payment_verified_at || null, o.payment_verified_by || null,
        o.order_segment || null, o.coupon_code || null,
        o.coupon_discount ? Number(o.coupon_discount) : null,
        o.applied_discount ? Number(o.applied_discount) : null,
        o.is_free_shipping ? 1 : 0, o.coupon_funded_by || null,
        o.commission_rate ? Number(o.commission_rate) : null,
        o.commission_amount ? Number(o.commission_amount) : null,
        o.status || 'pending',
        o.status_history ? JSON.stringify(o.status_history) : null,
        o.invoice_number || null, o.invoice_url || null,
        o.delivery_partner || null, o.tracking_code || null,
        o.estimated_delivery || null,
        o.shipping_cost ? Number(o.shipping_cost) : null,
        o.shipping_address || null,
        o.idempotency_key || null,
        o.created_at || new Date().toISOString(), o.updated_at || new Date().toISOString()
      );
    }
  } catch (err) {
    console.error('Error saving orders to disk & SQLite:', err);
  }
}

function saveCouponsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(COUPONS_FILE, JSON.stringify(coupons, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO coupons (
        id, code, discount_type, value, first_order_only, giftable_system,
        intention_strategy, funded_by, seller_type, category_restriction, min_purchase,
        max_discount, total_usage_limit, per_user_limit, start_date, expiry_date,
        popup_deadline_hours, promote_banner_popup, banner_image, status, times_used,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?
      )
      ON CONFLICT(id) DO UPDATE SET
        code = excluded.code,
        discount_type = excluded.discount_type,
        value = excluded.value,
        first_order_only = excluded.first_order_only,
        giftable_system = excluded.giftable_system,
        intention_strategy = excluded.intention_strategy,
        funded_by = excluded.funded_by,
        seller_type = excluded.seller_type,
        category_restriction = excluded.category_restriction,
        min_purchase = excluded.min_purchase,
        max_discount = excluded.max_discount,
        total_usage_limit = excluded.total_usage_limit,
        per_user_limit = excluded.per_user_limit,
        start_date = excluded.start_date,
        expiry_date = excluded.expiry_date,
        popup_deadline_hours = excluded.popup_deadline_hours,
        promote_banner_popup = excluded.promote_banner_popup,
        banner_image = excluded.banner_image,
        status = excluded.status,
        times_used = excluded.times_used,
        updated_at = excluded.updated_at
    `);

    for (const c of coupons) {
      const isFirstOrder = Boolean(c.first_order_only || c.firstOrderOnly);
      upsert.run(
        c.id,
        c.code.trim().toUpperCase(),
        c.discount_type || c.discountType || 'percentage',
        Number(c.value || 0),
        isFirstOrder ? 1 : 0,
        0,
        c.intention_strategy || c.intentionStrategy || 'Manual Usage',
        c.funded_by || c.fundedBy || 'platform',
        c.seller_type || c.sellerType || 'All Merchants',
        c.category_restriction || c.categoryRestriction || 'All Categories',
        Number(c.min_purchase ?? c.minPurchase ?? 0),
        c.max_discount !== undefined && c.max_discount !== null ? Number(c.max_discount) : (c.maxDiscount !== undefined && c.maxDiscount !== null ? Number(c.maxDiscount) : null),
        Number(c.total_usage_limit ?? c.totalUsageLimit ?? 1000),
        1,
        isFirstOrder ? null : (c.start_date || c.startDate || new Date().toISOString().split('T')[0]),
        isFirstOrder ? null : (c.expiry_date || c.expiryDate || null),
        c.popup_deadline_hours !== undefined && c.popup_deadline_hours !== null ? Number(c.popup_deadline_hours) : (c.popupDeadlineHours !== undefined && c.popupDeadlineHours !== null ? Number(c.popupDeadlineHours) : null),
        c.promote_banner_popup || c.promoteBannerPopup ? 1 : 0,
        c.banner_image || c.bannerImage || null,
        c.status || 'active',
        Number(c.times_used ?? c.timesUsed ?? 0),
        c.created_at || new Date().toISOString(),
        c.updated_at || new Date().toISOString()
      );
    }
  } catch (err) {
    console.error('Error saving coupons to disk & SQLite:', err);
  }
}

function saveReviewsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify(reviews, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO reviews (
        id, user_id, user_name, product_id, product_title, seller_id, order_id, rating, comment,
        image_urls, status, seller_reply, seller_reply_at, admin_reply, admin_reply_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        user_name = excluded.user_name,
        product_id = excluded.product_id,
        product_title = excluded.product_title,
        seller_id = excluded.seller_id,
        order_id = excluded.order_id,
        rating = excluded.rating,
        comment = excluded.comment,
        image_urls = excluded.image_urls,
        status = excluded.status,
        seller_reply = excluded.seller_reply,
        seller_reply_at = excluded.seller_reply_at,
        admin_reply = excluded.admin_reply,
        admin_reply_at = excluded.admin_reply_at,
        updated_at = excluded.updated_at
    `);

    for (const r of reviews) {
      upsert.run(
        r.id,
        r.user_id,
        r.user_name || null,
        r.product_id,
        r.product_title || null,
        r.seller_id || null,
        r.order_id,
        r.rating,
        r.comment || null,
        r.image_urls ? JSON.stringify(r.image_urls) : null,
        r.status || 'published',
        r.seller_reply || null,
        r.seller_reply_at || null,
        r.admin_reply || null,
        r.admin_reply_at || null,
        r.created_at || new Date().toISOString(),
        r.updated_at || new Date().toISOString()
      );
    }
  } catch (err) {
    console.error('Error saving reviews to disk & SQLite:', err);
  }
}

function saveTicketsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(TICKETS_FILE, JSON.stringify(tickets, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO tickets (
        id, user_id, user_name, user_email, subject, category, message, attachment_url, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        user_name = excluded.user_name,
        user_email = excluded.user_email,
        subject = excluded.subject,
        category = excluded.category,
        message = excluded.message,
        attachment_url = excluded.attachment_url,
        status = excluded.status,
        updated_at = excluded.updated_at
    `);

    for (const t of tickets) {
      upsert.run(
        t.id,
        t.user_id,
        t.user_name,
        t.user_email,
        t.subject,
        t.category || 'General',
        t.message,
        t.attachment_url || null,
        t.status,
        t.created_at,
        t.updated_at
      );
    }
  } catch (err) {
    console.error('Error saving tickets to disk & SQLite:', err);
  }
}

function generateWithdrawalRequestCode(): string {
  let highestNum = 10000;
  for (const w of sellerWithdrawals) {
    if (w.request_code && /^WR-\d+$/i.test(w.request_code)) {
      const num = parseInt(w.request_code.split('-')[1], 10);
      if (!isNaN(num) && num > highestNum) {
        highestNum = num;
      }
    }
  }
  return `WR-${highestNum + 1}`;
}

function saveWithdrawalsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(WITHDRAWALS_FILE, JSON.stringify(sellerWithdrawals, null, 2), 'utf-8');

    const upsert = sqlite.prepare(`
      INSERT INTO seller_withdrawals (
        id, request_code, seller_id, seller_name, shop_id, amount, status,
        payment_method_id, payment_provider, account_type, account_number,
        account_holder_name, bank_name, branch_name, routing_code,
        note, admin_note, paid_at, processed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        request_code = COALESCE(excluded.request_code, seller_withdrawals.request_code),
        status = excluded.status,
        admin_note = excluded.admin_note,
        paid_at = excluded.paid_at,
        processed_at = excluded.processed_at,
        updated_at = excluded.updated_at
    `);

    for (const w of sellerWithdrawals) {
      upsert.run(
        w.id,
        w.request_code || null,
        w.seller_id,
        w.seller_name || null,
        w.shop_id || null,
        Number(w.amount || 0),
        w.status || 'pending',
        w.payment_method_id,
        w.payment_provider,
        w.account_type || null,
        w.account_number,
        w.account_holder_name || null,
        w.bank_name || null,
        w.branch_name || null,
        w.routing_code || null,
        w.note || null,
        w.admin_note || null,
        w.paid_at || null,
        w.processed_at || null,
        w.created_at,
        w.updated_at
      );
    }
  } catch (err) {
    console.error('Error saving seller withdrawals to disk & SQLite:', err);
  }
}

function ensureStorage() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    initializeDatabase();

    // 1. Users Initialization (Dual-source recovery: SQLite + disk merge)
    const dbUsers = sqlite.prepare('SELECT * FROM users').all().map(parseUserRow);
    const userMap = new Map<string, User>();
    for (const u of dbUsers) {
      if (u && u.id) userMap.set(u.id, u);
    }
    if (fs.existsSync(USERS_FILE)) {
      try {
        const fileUsers: User[] = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
        if (Array.isArray(fileUsers)) {
          for (const fu of fileUsers) {
            if (fu && fu.id && !userMap.has(fu.id)) {
              userMap.set(fu.id, fu);
            }
          }
        }
      } catch (err) {
        console.error('Error reading USERS_FILE:', err);
      }
    }
    users = Array.from(userMap.values());

    let cachedDefaultHash: string | null = null;
    const getDefaultPasswordHash = () => {
      if (!cachedDefaultHash) cachedDefaultHash = bcrypt.hashSync('Password123!', 12);
      return cachedDefaultHash;
    };
    const now = new Date().toISOString();

    // Ensure demo buyer exists (preserving demo accounts)
    const existingDemoBuyer = users.find((u) => u.email === 'alex@armarketbd.com');
    if (!existingDemoBuyer) {
      users.push({
        id: 'usr_demo_buyer',
        name: 'Alex Merchant',
        email: 'alex@armarketbd.com',
        customer_id: 'CUST-10001',
        password_hash: getDefaultPasswordHash(),
        role: 'buyer',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        phone: '+1 (555) 234-5678',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        address: '142 Market Street, San Francisco, CA',
        bio: 'Avid tech enthusiast and conscious organic goods consumer.',
        created_at: now,
        updated_at: now,
      });
    } else {
      if (!existingDemoBuyer.customer_id) existingDemoBuyer.customer_id = 'CUST-10001';
    }

    // Ensure armarket super admin exists (Requirement: admin@armarket.com / Admin@2026#Secure)
    const existingArmarketAdmin = users.find((u) => u.email.toLowerCase() === 'admin@armarket.com');
    if (!existingArmarketAdmin) {
      users.push({
        id: 'usr_armarket_super_admin',
        name: 'AR Super Admin',
        email: 'admin@armarket.com',
        password_hash: bcrypt.hashSync('Admin@2026#Secure', 12),
        role: 'admin',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        phone: '+880 1711-000001',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        address: 'AR Market BD Headquarters, Dhaka, Bangladesh',
        bio: 'Super Administrator & Chief Marketplace Security Officer for AR Market BD.',
        created_at: now,
        updated_at: now,
      });
    } else {
      existingArmarketAdmin.role = 'admin';
      existingArmarketAdmin.is_verified = true;
      if (!existingArmarketAdmin.password_hash || !bcrypt.compareSync('Admin@2026#Secure', existingArmarketAdmin.password_hash)) {
        existingArmarketAdmin.password_hash = bcrypt.hashSync('Admin@2026#Secure', 12);
      }
    }

    // Ensure legacy super admin exists as fallback
    if (!users.some((u) => u.email === 'admin@armarketbd.com')) {
      users.push({
        id: 'usr_demo_admin',
        name: 'Super Administrator',
        email: 'admin@armarketbd.com',
        password_hash: getDefaultPasswordHash(),
        role: 'admin',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        phone: '+1 (555) 999-0001',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
        address: 'AR Market BD HQ, Suite 500, Austin, TX',
        bio: 'Chief Platform Security & Marketplace Operations Manager.',
        created_at: now,
        updated_at: now,
      });
    }

    // Ensure demo seller exists
    const existingDemoSeller = users.find((u) => u.email === 'seller@armarketbd.com');
    if (!existingDemoSeller) {
      users.push({
        id: 'usr_demo_seller',
        name: 'Elena Rostova',
        email: 'seller@armarketbd.com',
        password_hash: getDefaultPasswordHash(),
        role: 'seller',
        seller_status: 'approved',
        business_type: 'Retailer',
        shop_id: 'RTL-10024',
        store_name: 'Artisan Haven Studio',
        store_description: 'Handcrafted luxury ceramic and wooden homeware sustainably sourced.',
        phone: '+1 (555) 789-0123',
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
        address: '742 Craft Lane, Portland, OR',
        bio: 'Ceramist and eco-friendly home goods artisan with 10+ years experience.',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        created_at: now,
        updated_at: now,
      });
    } else {
      if (!existingDemoSeller.business_type) existingDemoSeller.business_type = 'Retailer';
      if (!existingDemoSeller.shop_id) existingDemoSeller.shop_id = 'RTL-10024';
    }

    // Ensure pending seller exists for realistic super admin verification tests
    const existingPendingSeller = users.find((u) => u.email === 'craftsman@greenworks.io');
    if (!existingPendingSeller) {
      users.push({
        id: 'usr_pending_seller_1',
        name: 'Marcus Vance',
        email: 'craftsman@greenworks.io',
        password_hash: getDefaultPasswordHash(),
        role: 'seller',
        seller_status: 'pending',
        business_type: 'Wholesaler',
        shop_id: 'WHS-10085',
        store_name: 'GreenWorks Woodcraft',
        store_description: 'Reclaimed teak and bamboo minimalist kitchen accessories.',
        phone: '+1 (555) 456-7890',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
        address: '89 Timber Ridge, Seattle, WA',
        bio: 'Sustainable woodturner and furniture designer awaiting merchant certification.',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
        updated_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
      });
    } else {
      if (!existingPendingSeller.business_type) existingPendingSeller.business_type = 'Wholesaler';
      if (!existingPendingSeller.shop_id) existingPendingSeller.shop_id = 'WHS-10085';
    }

    // Ensure all sellers have a unique Shop ID assigned
    for (const u of users) {
      if (u.role === 'seller' && !u.shop_id) {
        u.shop_id = generateShopId(u.business_type || 'Retailer');
      }
    }

    // Ensure all customers/buyers have a sequential Customer ID assigned (CUST-10001, CUST-10002, ...)
    let highestCustSeq = 10000;
    for (const u of users) {
      if (u.role === 'buyer' && u.customer_id && u.customer_id.startsWith('CUST-')) {
        const parts = u.customer_id.split('-');
        if (parts.length === 2) {
          const num = parseInt(parts[1], 10);
          if (!isNaN(num) && num > highestCustSeq) {
            highestCustSeq = num;
          }
        }
      }
    }

    for (const u of users) {
      if (u.role === 'buyer' && !u.customer_id) {
        highestCustSeq++;
        u.customer_id = `CUST-${highestCustSeq}`;
      }
    }

    // Clean up any legacy dummy / mock notifications from all users
    for (const u of users) {
      if (Array.isArray(u.notifications)) {
        u.notifications = u.notifications.filter(
          (n) =>
            n &&
            !n.id?.startsWith('notif_escrow_') &&
            !n.id?.startsWith('notif_welcome_') &&
            !n.id?.startsWith('notif_security_') &&
            n.id !== '1' &&
            n.title !== 'Escrow Payment Protection Active' &&
            n.title !== 'Welcome to AR Market Portal' &&
            n.title !== 'Welcome to AR Market BD Seller Portal' &&
            n.title !== 'Two-Factor & Security Available'
        );
      }
    }

    // Save updated users to both disk & SQLite
    saveUsersToDisk();

    // 2. Products Initialization
    const dbProducts = sqlite.prepare('SELECT * FROM products').all();
    if (dbProducts && dbProducts.length > 0) {
      products = dbProducts.map(parseProductRow);
    } else if (fs.existsSync(PRODUCTS_FILE)) {
      const data = fs.readFileSync(PRODUCTS_FILE, 'utf-8');
      products = JSON.parse(data);
    } else {
      products = [
        {
          id: 'prod_101',
          seller_id: 'usr_demo_seller',
          seller_name: 'Artisan Haven Studio',
          title: 'Handcrafted Ceramic Teapot Set',
          description: 'Matte teal ceramic teapot with 4 companion cups and bamboo serving tray.',
          price: 89.99,
          category: 'Home & Kitchen',
          stock: 24,
          status: 'active',
          image_url: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600&auto=format&fit=crop&q=80',
          created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: 'prod_102',
          seller_id: 'usr_demo_seller',
          seller_name: 'Artisan Haven Studio',
          title: 'Handmade Stoneware Pour-Over Dripper',
          description: 'Custom ribbed interior designed for balanced coffee extraction with walnut base ring.',
          price: 45.0,
          category: 'Coffee & Tea',
          stock: 15,
          status: 'active',
          image_url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600&auto=format&fit=crop&q=80',
          created_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: 'prod_103',
          seller_id: 'usr_demo_seller',
          seller_name: 'Artisan Haven Studio',
          title: 'Glazed Terracotta Planter with Saucer',
          description: 'Breathable natural clay planter with drainage hole and matching glazed saucer.',
          price: 34.5,
          category: 'Garden & Living',
          stock: 40,
          status: 'active',
          image_url: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?w=600&auto=format&fit=crop&q=80',
          created_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
        },
      ];
      saveProductsToDisk();
    }

    // Normalize existing product inventory states (stock <= 0 -> 'out_of_stock')
    let productsNormalized = false;
    for (const p of products) {
      if (normalizeProductInventoryState(p)) {
        productsNormalized = true;
      }
      syncProductInventoryNotifications(p, getProductStockCount(p), { source: 'auto' });
    }
    if (productsNormalized) {
      saveProductsToDisk();
    }

    // 4. Reviews Initialization (Dual-source recovery: SQLite + disk merge)
    const dbReviews = sqlite.prepare('SELECT * FROM reviews').all();
    const reviewMap = new Map<string, Review>();
    for (const r of dbReviews) {
      const review: Review = {
        id: r.id as string,
        user_id: r.user_id as string,
        user_name: (r.user_name as string) || undefined,
        product_id: r.product_id as string,
        product_title: (r.product_title as string) || undefined,
        seller_id: (r.seller_id as string) || undefined,
        order_id: r.order_id as string,
        rating: Number(r.rating) || 5,
        comment: (r.comment as string) || undefined,
        image_urls: r.image_urls
          ? (typeof r.image_urls === 'string' ? JSON.parse(r.image_urls as string) : r.image_urls)
          : [],
        status: ((r.status as string) || 'published') as 'published' | 'unpublished',
        seller_reply: (r.seller_reply as string) || undefined,
        seller_reply_at: (r.seller_reply_at as string) || undefined,
        admin_reply: (r.admin_reply as string) || undefined,
        admin_reply_at: (r.admin_reply_at as string) || undefined,
        created_at: (r.created_at as string) || new Date().toISOString(),
        updated_at: (r.updated_at as string) || new Date().toISOString(),
      };
      reviewMap.set(review.id, review);
    }
    if (fs.existsSync(REVIEWS_FILE)) {
      try {
        const fileReviews: Review[] = JSON.parse(fs.readFileSync(REVIEWS_FILE, 'utf-8'));
        if (Array.isArray(fileReviews)) {
          for (const fr of fileReviews) {
            if (fr && fr.id && !reviewMap.has(fr.id)) {
              reviewMap.set(fr.id, fr);
            }
          }
        }
      } catch (err) {
        console.error('Error reading REVIEWS_FILE:', err);
      }
    }
    reviews = Array.from(reviewMap.values());

    // 5. Tickets Initialization
    const dbTickets = sqlite.prepare('SELECT * FROM tickets').all();
    const ticketMap = new Map<string, Ticket>();
    for (const t of dbTickets) {
      ticketMap.set(t.id as string, t as unknown as Ticket);
    }
    if (fs.existsSync(TICKETS_FILE)) {
      try {
        const fileTickets: Ticket[] = JSON.parse(fs.readFileSync(TICKETS_FILE, 'utf-8'));
        if (Array.isArray(fileTickets)) {
          for (const ft of fileTickets) {
            if (ft && ft.id && !ticketMap.has(ft.id)) {
              ticketMap.set(ft.id, ft);
            }
          }
        }
      } catch (err) {
        console.error('Error reading TICKETS_FILE:', err);
      }
    }
    tickets = Array.from(ticketMap.values());

    // 3. Orders Initialization (Dual-source recovery: SQLite + disk merge)
    const dbOrders = sqlite.prepare('SELECT * FROM orders').all().map(parseOrderRow);
    const orderMap = new Map<string, Order>();
    for (const o of dbOrders) {
      if (o && o.id) orderMap.set(o.id, o);
    }
    if (fs.existsSync(ORDERS_FILE)) {
      try {
        const fileOrders: Order[] = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf-8'));
        if (Array.isArray(fileOrders)) {
          for (const fo of fileOrders) {
            if (fo && fo.id && !orderMap.has(fo.id)) {
              orderMap.set(fo.id, fo);
            }
          }
        }
      } catch (err) {
        console.error('Error reading ORDERS_FILE:', err);
      }
    }
    const seedOrderIds = new Set([
      'ord_901', 'ord_902',
      '#AR63833895', '#AR91686074', '#AR35737144', '#AR55255574', '#AR74953533',
      '#AR91503124', '#AR10094231', '#AR88190101', '#AR88190102', '#AR88190103',
      '#AR20489112', '#AR31876540', '#AR42918230', '#AR33741718', '#AR21921199'
    ]);
    const rawOrderCount = orderMap.size;
    const isSyntheticId = (rawId: unknown): boolean => {
      const upper = String(rawId || '').trim().toUpperCase();
      return (
        upper.startsWith('ORD-TEST') ||
        upper.startsWith('SIM-') ||
        upper.startsWith('DUMMY-') ||
        upper.startsWith('FAKE-') ||
        upper.startsWith('TEST-') ||
        upper.includes('MOCK')
      );
    };
    orders = Array.from(orderMap.values()).filter(
      (o: any) =>
        o &&
        o.id &&
        !seedOrderIds.has(o.id) &&
        !o.id.includes('ord_') &&
        !isSyntheticId(o.id) &&
        Array.isArray(o.items) &&
        o.items.length > 0 &&
        Number(o.total_amount || 0) > 0
    );

    let ordersDirty = orders.length !== rawOrderCount;
    if (ordersDirty) {
      // Remove any purged synthetic/dummy records from SQLite as well
      try {
        const validIds = new Set(orders.map((o) => o.id));
        for (const oldId of orderMap.keys()) {
          if (!validIds.has(oldId)) {
            sqlite.prepare('DELETE FROM orders WHERE id = ?').run(oldId);
          }
        }
      } catch (cleanupErr) {
        console.warn('Order startup sanitization warning:', cleanupErr);
      }
    }
    orders.forEach((o) => {
      // Normalize any hardcoded 'bKash Escrow Advance'
      if (o.payment_method === 'bKash Escrow Advance' || o.payment_method === 'bKash Escrow') {
        o.payment_method = 'bKash Direct';
        ordersDirty = true;
      }
      if (!o.payment_gateway) {
        o.payment_gateway = o.payment_method || (o.requires_advance ? 'bKash Direct' : 'Cash on Delivery');
        ordersDirty = true;
      }
      // Recover TrxID from ivr_notes if missing
      if (!o.transaction_id && o.ivr_notes) {
        const match = o.ivr_notes.match(/TrxID:\s*([A-Za-z0-9_-]+)/i);
        if (match && match[1]) {
          o.transaction_id = match[1].trim().toUpperCase();
          ordersDirty = true;
        }
      }
      // Recover sender_number if missing
      if (!o.sender_number && o.requires_advance && (o as any).buyer_phone) {
        o.sender_number = (o as any).buyer_phone;
        ordersDirty = true;
      }
      // Ensure paid_amount is set
      if (o.paid_amount === undefined && o.advance_amount !== undefined) {
        o.paid_amount = o.advance_amount;
        ordersDirty = true;
      }
      // Normalize wholesale orders with legacy status
      if (o.order_segment === 'wholesale' && (o.status === 'processing' || o.status === 'pending')) {
        o.status = 'confirmed';
        if (!o.status_history) o.status_history = {};
        if (!o.status_history.confirmed_at) o.status_history.confirmed_at = new Date().toISOString();
        ordersDirty = true;
      }
    });

    if (ordersDirty) {
      saveOrdersToDisk();
    }

    // Prune orphaned notifications that reference non-existent/deleted/test orders and sync read/unread flags
    let userNotifsSanitized = false;
    const validOrderIdSet = new Set<string>();
    for (const o of orders) {
      if (o?.id) {
        validOrderIdSet.add(o.id);
        validOrderIdSet.add(o.id.replace(/^#/, ''));
      }
    }
    for (const u of users) {
      if (Array.isArray(u.notifications) && u.notifications.length > 0) {
        const beforeLen = u.notifications.length;
        const cleaned = u.notifications
          .filter((n: any) => {
            if (!n) return false;
            const text = `${n.title || ''} ${n.message || ''} ${(n as any).description || ''}`;
            const ordRefs = text.match(/#AR[0-9A-Za-z_-]+/gi) || [];
            for (const ref of ordRefs) {
              const cleanRef = ref.trim();
              if (!validOrderIdSet.has(cleanRef) && !validOrderIdSet.has(cleanRef.replace(/^#/, ''))) {
                return false;
              }
            }
            if (/ORD-TEST-|DUMMY-|SIM-|MOCK/i.test(text)) return false;
            return true;
          })
          .map((n: any) => {
            const isRead = Boolean(n.read) || n.unread === false;
            return { ...n, read: isRead, unread: !isRead };
          });
        if (cleaned.length !== beforeLen) {
          u.notifications = cleaned;
          userNotifsSanitized = true;
        } else {
          u.notifications = cleaned;
        }
      }
    }
    if (userNotifsSanitized) {
      saveUsersToDisk();
    }

    // 4. Commission Settings Initialization (Dual-source: SQLite + JSON)
    const dbCommRow = sqlite.prepare("SELECT * FROM commission_settings WHERE id = 'singleton'").get() as any;
    if (dbCommRow) {
      let parsedCats: any[] = [];
      let parsedSellers: any[] = [];
      try {
        parsedCats = typeof dbCommRow.category_commissions === 'string' ? JSON.parse(dbCommRow.category_commissions) : [];
      } catch {}
      try {
        parsedSellers = typeof dbCommRow.seller_commissions === 'string' ? JSON.parse(dbCommRow.seller_commissions) : [];
      } catch {}
      commissionSettings = {
        platform_commission_enabled: Boolean(dbCommRow.platform_commission_enabled),
        category_commission_enabled: Boolean(dbCommRow.category_commission_enabled),
        seller_commission_enabled: Boolean(dbCommRow.seller_commission_enabled),
        retailer_commission_percent: Number(dbCommRow.retailer_commission_percent ?? 3.0),
        wholesaler_commission_percent: Number(dbCommRow.wholesaler_commission_percent ?? 2.0),
        importer_commission_percent: Number(dbCommRow.importer_commission_percent ?? 1.5),
        cod_commission_percent: Number(dbCommRow.cod_commission_percent ?? 2.0),
        cod_fee: Number(dbCommRow.cod_fee ?? 0),
        category_commissions: Array.isArray(parsedCats) ? parsedCats : [],
        seller_commissions: Array.isArray(parsedSellers) ? parsedSellers : [],
        new_seller_commission_free_enabled: Boolean(dbCommRow.new_seller_commission_free_enabled),
        new_seller_commission_free_duration: normalizeCommissionFreeDuration(dbCommRow.new_seller_commission_free_duration, 30),
        new_seller_commission_free_unit: normalizeCommissionFreeUnit(dbCommRow.new_seller_commission_free_unit),
        updated_at: dbCommRow.updated_at || new Date().toISOString(),
      };
    } else if (fs.existsSync(COMMISSION_FILE)) {
      try {
        const commData = fs.readFileSync(COMMISSION_FILE, 'utf-8');
        const parsedFileComm = JSON.parse(commData);
        commissionSettings = {
          ...parsedFileComm,
          new_seller_commission_free_enabled: Boolean(parsedFileComm?.new_seller_commission_free_enabled),
          new_seller_commission_free_duration: normalizeCommissionFreeDuration(parsedFileComm?.new_seller_commission_free_duration, 30),
          new_seller_commission_free_unit: normalizeCommissionFreeUnit(parsedFileComm?.new_seller_commission_free_unit),
        };
      } catch (_) {
        commissionSettings = null;
      }
    }

    // 5. Coupons Initialization (Dual-source recovery: SQLite + disk merge)
    const dbCoupons = sqlite.prepare('SELECT * FROM coupons').all().map(parseCouponRow);
    const couponMap = new Map<string, Coupon>();
    for (const c of dbCoupons) {
      if (c && c.id) couponMap.set(c.id, c);
    }
    if (fs.existsSync(COUPONS_FILE)) {
      try {
        const fileCoupons: any[] = JSON.parse(fs.readFileSync(COUPONS_FILE, 'utf-8'));
        if (Array.isArray(fileCoupons)) {
          for (const fc of fileCoupons) {
            if (fc && fc.id && !couponMap.has(fc.id)) {
              couponMap.set(fc.id, fc);
            }
          }
        }
      } catch (err) {
        console.error('Error reading COUPONS_FILE:', err);
      }
    }
    coupons = Array.from(couponMap.values());
    saveCouponsToDisk();

    // 6. Seller Withdrawals Initialization (Dual-source recovery: SQLite + disk merge)
    const dbWithdrawals = sqlite.prepare('SELECT * FROM seller_withdrawals').all();
    const withdrawalMap = new Map<string, SellerWithdrawal>();
    for (const w of dbWithdrawals) {
      withdrawalMap.set(w.id as string, {
        ...(w as any),
        amount: Number((w as any).amount || 0),
      });
    }
    if (fs.existsSync(WITHDRAWALS_FILE)) {
      try {
        const fileWithdrawals: SellerWithdrawal[] = JSON.parse(fs.readFileSync(WITHDRAWALS_FILE, 'utf-8'));
        if (Array.isArray(fileWithdrawals)) {
          for (const fw of fileWithdrawals) {
            if (fw && fw.id && !withdrawalMap.has(fw.id)) {
              withdrawalMap.set(fw.id, { ...fw, amount: Number(fw.amount || 0) });
            }
          }
        }
      } catch (err) {
        console.error('Error reading WITHDRAWALS_FILE:', err);
      }
    }
    sellerWithdrawals = Array.from(withdrawalMap.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    // Backfill unique WR-XXXXX request_code & paid_at chronologically for any legacy records
    if (sellerWithdrawals.length > 0) {
      const chronological = [...sellerWithdrawals].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      for (const w of chronological) {
        if (!w.request_code || !/^WR-\d+$/i.test(w.request_code)) {
          w.request_code = generateWithdrawalRequestCode();
        }
        if ((w.status === 'completed' || w.status === 'approved') && !w.paid_at) {
          w.paid_at = w.processed_at || w.updated_at || w.created_at;
        }
      }
    }

    // Reconcile withdrawn_amount from non-rejected withdrawals if SQLite column was newly migrated
    if (sellerWithdrawals.length > 0) {
      let usersAdjusted = false;
      for (const u of users) {
        if (u.role === 'seller') {
          const activeSum = sellerWithdrawals
            .filter((w) => w.seller_id === u.id && w.status !== 'rejected')
            .reduce((sum, w) => sum + Number(w.amount || 0), 0);
          if (activeSum > Number(u.withdrawn_amount || 0)) {
            u.withdrawn_amount = activeSum;
            usersAdjusted = true;
          }
        }
      }
      if (usersAdjusted) saveUsersToDisk();
    }
    saveWithdrawalsToDisk();
  } catch (err) {
    console.error('Error initializing data storage:', err);
  }
}

// Initialize on module load
ensureStorage();

export function saveReview(review: Review) {
  const existingIdx = reviews.findIndex(
    (r) => r.id === review.id || (r.order_id === review.order_id && r.product_id === review.product_id)
  );
  if (existingIdx !== -1) {
    reviews[existingIdx] = {
      ...reviews[existingIdx],
      ...review,
      status: review.status || reviews[existingIdx].status || 'published',
      updated_at: new Date().toISOString(),
    };
  } else {
    reviews.push({
      ...review,
      status: review.status || 'published',
    });
  }
  saveReviewsToDisk();
}

export function getAllReviews(): Review[] {
  return [...reviews];
}

export function findReview(orderId: string, productId: string): Review | undefined {
  return reviews.find((r) => r.order_id === orderId && r.product_id === productId);
}

export function findReviewById(id: string): Review | undefined {
  return reviews.find((r) => r.id === id);
}

export function updateReviewStatus(id: string, status: 'published' | 'unpublished'): Review | undefined {
  const rev = reviews.find((r) => r.id === id);
  if (!rev) return undefined;
  rev.status = status;
  rev.updated_at = new Date().toISOString();
  saveReviewsToDisk();
  return rev;
}

export function addReviewReply(
  id: string,
  reply: string,
  role: 'admin' | 'seller',
  sellerId?: string
): { success: boolean; review?: Review; error?: string } {
  const rev = reviews.find((r) => r.id === id);
  if (!rev) {
    return { success: false, error: 'Review not found.' };
  }

  const now = new Date().toISOString();
  if (role === 'admin') {
    rev.admin_reply = reply.trim();
    rev.admin_reply_at = now;
  } else if (role === 'seller') {
    // Verify product belongs to seller if sellerId is provided
    if (sellerId && rev.seller_id && rev.seller_id !== sellerId) {
      return { success: false, error: 'You are only authorized to reply to reviews for your own products.' };
    }
    rev.seller_reply = reply.trim();
    rev.seller_reply_at = now;
  }

  rev.updated_at = now;
  saveReviewsToDisk();
  return { success: true, review: rev };
}

export function deleteReview(id: string): boolean {
  const idx = reviews.findIndex((r) => r.id === id);
  if (idx === -1) return false;
  reviews.splice(idx, 1);
  try {
    sqlite.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify(reviews, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error deleting review from SQLite & disk:', err);
  }
  return true;
}

export function getReviewsBySellerId(sellerId: string): Review[] {
  if (!sellerId) return [];
  // Match directly by seller_id, or by product's seller_id
  const sellerProductIds = new Set(
    products.filter((p) => p.seller_id === sellerId).map((p) => p.id)
  );
  return reviews.filter(
    (r) => r.seller_id === sellerId || sellerProductIds.has(r.product_id)
  );
}

export interface OrderDeductionHooks {
  onOrderConfirmed?: (orderId: string) => void;
  onOrderCancelled?: (orderId: string, reason?: string) => void;
  onOrderDelivered?: (orderId: string) => void;
  onOrderStatusChanged?: (orderId: string, newStatus: string, prevStatus: string) => void;
}

let orderDeductionHooks: OrderDeductionHooks = {};

export function registerOrderDeductionHooks(hooks: OrderDeductionHooks): void {
  orderDeductionHooks = { ...orderDeductionHooks, ...hooks };
}

export const db = {
  drizzle: drizzleDb,
  sqlite,
  schema,
  saveReview,
  getAllReviews,
  findReview,
  findReviewById,
  updateReviewStatus,
  addReviewReply,
  deleteReview,
  getReviewsBySellerId,
  // User queries
  findUserByEmail(email: string): User | undefined {
    const normalized = email.trim().toLowerCase();
    let user = users.find((u) => u.email.toLowerCase() === normalized);
    if (!user) {
      try {
        const row = sqlite.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(normalized);
        if (row) {
          const parsed = parseUserRow(row);
          if (parsed) {
            if (!users.some((u) => u.id === parsed.id)) users.push(parsed);
            user = parsed;
          }
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by email:', err);
      }
    }
    return user;
  },

  findUserByEmailAndRole(email: string, role: string): User | undefined {
    const normalized = email.trim().toLowerCase();
    let user = users.find((u) => u.email.toLowerCase() === normalized && u.role === role);
    if (!user) {
      try {
        const row = sqlite.prepare('SELECT * FROM users WHERE LOWER(email) = ? AND role = ?').get(normalized, role);
        if (row) {
          const parsed = parseUserRow(row);
          if (parsed) {
            if (!users.some((u) => u.id === parsed.id)) users.push(parsed);
            user = parsed;
          }
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by email and role:', err);
      }
    }
    return user;
  },

  findUserByPhone(phone: string): User | undefined {
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
    let user = users.find((u) => u.phone && u.phone.replace(/[\s\-\(\)]/g, '').trim() === cleanPhone);
    if (!user && cleanPhone) {
      try {
        const rows = sqlite.prepare("SELECT * FROM users WHERE phone IS NOT NULL AND phone != ''").all().map(parseUserRow);
        user = rows.find((u: any) => u.phone && u.phone.replace(/[\s\-\(\)]/g, '').trim() === cleanPhone);
        if (user && !users.some((u) => u.id === user!.id)) {
          users.push(user);
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by phone:', err);
      }
    }
    return user;
  },

  findUserByPhoneAndRole(phone: string, role: string): User | undefined {
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
    let user = users.find(
      (u) => u.role === role && u.phone && u.phone.replace(/[\s\-\(\)]/g, '').trim() === cleanPhone
    );
    if (!user && cleanPhone) {
      try {
        const rows = sqlite.prepare("SELECT * FROM users WHERE role = ? AND phone IS NOT NULL AND phone != ''").all(role).map(parseUserRow);
        user = rows.find((u: any) => u.phone && u.phone.replace(/[\s\-\(\)]/g, '').trim() === cleanPhone);
        if (user && !users.some((u) => u.id === user!.id)) {
          users.push(user);
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by phone and role:', err);
      }
    }
    return user;
  },

  findUserById(id: string): User | undefined {
    let user = users.find((u) => u.id === id);
    if (!user) {
      try {
        const row = sqlite.prepare('SELECT * FROM users WHERE id = ?').get(id);
        if (row) {
          const parsed = parseUserRow(row);
          if (parsed) {
            if (!users.some((u) => u.id === parsed.id)) users.push(parsed);
            user = parsed;
          }
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by id:', err);
      }
    }
    return user;
  },

  findUserByVerificationToken(token: string): User | undefined {
    let user = users.find((u) => u.verification_token === token);
    if (!user && token) {
      try {
        const row = sqlite.prepare('SELECT * FROM users WHERE verification_token = ?').get(token);
        if (row) {
          const parsed = parseUserRow(row);
          if (parsed) {
            if (!users.some((u) => u.id === parsed.id)) users.push(parsed);
            user = parsed;
          }
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by verification_token:', err);
      }
    }
    return user;
  },

  findUserByResetTokenHash(tokenHash: string): User | undefined {
    let user = users.find((u) => u.reset_token_hash === tokenHash);
    if (!user && tokenHash) {
      try {
        const row = sqlite.prepare('SELECT * FROM users WHERE reset_token_hash = ?').get(tokenHash);
        if (row) {
          const parsed = parseUserRow(row);
          if (parsed) {
            if (!users.some((u) => u.id === parsed.id)) users.push(parsed);
            user = parsed;
          }
        }
      } catch (err) {
        console.error('Error fetching user from SQLite by reset_token_hash:', err);
      }
    }
    return user;
  },

  createUser(userData: Omit<User, 'id' | 'created_at' | 'updated_at'>): User {
    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    
    // Auto-generate unique Shop ID for seller accounts
    let shop_id = userData.shop_id;
    if (userData.role === 'seller' && !shop_id) {
      shop_id = generateShopId(userData.business_type || 'Retailer');
    }

    // Auto-generate sequential Customer ID for buyer accounts (CUST-10001, CUST-10002, ...)
    let customer_id = userData.customer_id;
    if (userData.role === 'buyer' && !customer_id) {
      customer_id = generateCustomerId();
    }

    // Snapshot New Seller Commission-Free Period ONLY at Seller account creation when enabled
    let commissionFreeSnapshot: {
      commission_free_start_at: string | null;
      commission_free_end_at: string | null;
      commission_free_duration_value: number | null;
      commission_free_duration_unit: CommissionFreeDurationUnit | null;
    } = {
      commission_free_start_at: null,
      commission_free_end_at: null,
      commission_free_duration_value: null,
      commission_free_duration_unit: null,
    };

    if (userData.role === 'seller') {
      if (userData.commission_free_start_at && userData.commission_free_end_at) {
        commissionFreeSnapshot = {
          commission_free_start_at: userData.commission_free_start_at,
          commission_free_end_at: userData.commission_free_end_at,
          commission_free_duration_value: userData.commission_free_duration_value ?? null,
          commission_free_duration_unit: userData.commission_free_duration_unit ?? null,
        };
      } else {
        const commSettings = this.getCommissionSettings();
        if (commSettings?.new_seller_commission_free_enabled) {
          const window = computeCommissionFreeWindow(
            now,
            commSettings.new_seller_commission_free_duration ?? 30,
            commSettings.new_seller_commission_free_unit ?? 'days'
          );
          commissionFreeSnapshot = {
            commission_free_start_at: window.start_at,
            commission_free_end_at: window.end_at,
            commission_free_duration_value: window.duration_value,
            commission_free_duration_unit: window.duration_unit,
          };
        }
      }
    }

    const newUser: User = {
      ...userData,
      email: userData.email.trim().toLowerCase(),
      id,
      shop_id,
      customer_id,
      seller_status: userData.role === 'seller' ? (userData.seller_status || 'pending') : undefined,
      is_suspended: Boolean(userData.is_suspended),
      is_banned: Boolean(userData.is_banned),
      feed_restricted: Boolean(userData.feed_restricted),
      mobile_verified: userData.mobile_verified === undefined ? true : Boolean(userData.mobile_verified),
      account_active: userData.account_active === undefined ? true : Boolean(userData.account_active),
      mobile_verified_at: userData.mobile_verified_at || null,
      moderation_warnings: Array.isArray(userData.moderation_warnings)
        ? userData.moderation_warnings
        : [],
      ...commissionFreeSnapshot,
      created_at: now,
      updated_at: now,
    };
    users.push(newUser);
    saveUsersToDisk();
    return newUser;
  },

  updateUser(id: string, updates: Partial<User>): User | undefined {
    const index = users.findIndex((u) => u.id === id);
    if (index === -1) return undefined;

    const existing = users[index];
    let shop_id = updates.shop_id !== undefined ? updates.shop_id : existing.shop_id;
    if ((updates.role === 'seller' || existing.role === 'seller') && !shop_id) {
      shop_id = generateShopId(updates.business_type || existing.business_type || 'Retailer');
    }

    let customer_id = updates.customer_id !== undefined ? updates.customer_id : existing.customer_id;
    if ((updates.role === 'buyer' || existing.role === 'buyer') && !customer_id) {
      customer_id = generateCustomerId();
    }

    users[index] = {
      ...existing,
      ...updates,
      shop_id,
      customer_id,
      updated_at: new Date().toISOString(),
    };
    saveUsersToDisk();

    // Sync seller_name in products if store_name or name was updated
    const updatedStoreName = updates.store_name || (existing.role === 'seller' ? updates.name : undefined);
    if (updatedStoreName) {
      let productsModified = false;
      products.forEach((p) => {
        if (p.seller_id === id) {
          p.seller_name = updatedStoreName;
          productsModified = true;
        }
      });
      if (productsModified) {
        saveProductsToDisk();
      }
    }

    return users[index];
  },

  deleteUser(id: string): boolean {
    const idx = users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      users.splice(idx, 1);
    }
    try {
      const info = sqlite.prepare('DELETE FROM users WHERE id = ?').run(id) as { changes?: number };
      saveUsersToDisk();
      return idx !== -1 || Number(info?.changes || 0) > 0;
    } catch (err) {
      console.error('Error deleting user from SQLite:', err);
      return false;
    }
  },

  getAllUsers(): User[] {
    return [...users];
  },

  // Customer specific queries
  getAllCustomers(): Array<
    Omit<User, 'password_hash' | 'two_factor_secret' | 'two_factor_temp_secret' | 'reset_token_hash'> & {
      orderCount: number;
      totalSpent: number;
    }
  > {
    const buyers = users.filter((u) => u.role === 'buyer');
    return buyers.map((buyer) => {
      const buyerOrders = orders.filter((o) => o.buyer_id === buyer.id);
      const totalSpent = buyerOrders
        .filter((o) => o.status === 'completed')
        .reduce((sum, o) => sum + o.total_amount, 0);

      const { password_hash, two_factor_secret, two_factor_temp_secret, reset_token_hash, ...safeBuyer } = buyer;
      return {
        ...safeBuyer,
        customer_id: buyer.customer_id || 'CUST-10001',
        orderCount: buyerOrders.length,
        totalSpent: Number(totalSpent.toFixed(2)),
      };
    });
  },

  // Seller specific queries
  getAllSellers(): Array<
    Omit<User, 'password_hash' | 'two_factor_secret' | 'two_factor_temp_secret' | 'reset_token_hash'> & {
      productCount: number;
      totalSalesAmount: number;
    }
  > {
    const sellers = users.filter((u) => u.role === 'seller');
    return sellers.map((seller) => {
      const sellerProducts = products.filter((p) => p.seller_id === seller.id);
      
      // Calculate strictly delivered/completed gross sales amount for seller
      let totalSales = 0;
      for (const order of orders) {
        const st = String(order.status || '').trim().toLowerCase();
        const ivr = String((order as any).ivr_status || '').trim().toLowerCase();
        const isCanceled = st === 'cancelled' || st === 'canceled' || st === 'rejected' || ivr === 'cancelled';
        if (!isCanceled && (st === 'delivered' || st === 'completed')) {
          const isDirectSeller = (order as any).seller_id === seller.id;
          const matchingItems = order.items.filter((item) => {
            if (item.seller_id === seller.id) return true;
            const prod = products.find((p) => p.id === item.product_id);
            return prod?.seller_id === seller.id || (isDirectSeller && !item.seller_id);
          });
          if (matchingItems.length > 0) {
            totalSales += matchingItems.reduce(
              (acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 1),
              0
            );
          } else if (isDirectSeller) {
            totalSales += Number(order.total_amount || 0);
          }
        }
      }

      const { password_hash, two_factor_secret, two_factor_temp_secret, reset_token_hash, ...safeSeller } = seller;
      return {
        ...safeSeller,
        seller_status: seller.seller_status || 'pending',
        productCount: sellerProducts.length,
        totalSalesAmount: Number(totalSales.toFixed(2)),
        commission_free_status: getCommissionFreeStatus(seller),
      };
    });
  },

  updateSellerStatus(id: string, status: 'approved' | 'suspended' | 'rejected' | 'pending' | 'unverified' | 'need_docs'): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    seller.seller_status = status;
    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  transferSellerRole(id: string, newBusinessType: 'Retailer' | 'Wholesaler' | 'Importer' | string): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    seller.business_type = newBusinessType;
    seller.shop_id = generateShopId(newBusinessType);
    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  lockSellerAccount(id: string, is_locked: boolean, reason?: string): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    seller.is_locked = is_locked;
    if (reason !== undefined) seller.lock_reason = reason;
    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  updateSellerAdmin(id: string, data: Partial<User> & { present_address?: string; permanent_address?: string }): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    if (data.name !== undefined) seller.name = data.name;
    if (data.store_name !== undefined) seller.store_name = data.store_name;
    if (data.email !== undefined) seller.email = data.email.toLowerCase().trim();
    if (data.phone !== undefined) seller.phone = data.phone;
    if (data.address !== undefined) seller.address = data.address;
    if (data.bio !== undefined) seller.bio = data.bio;
    if (data.store_description !== undefined) seller.store_description = data.store_description;
    if (data.seller_status !== undefined) seller.seller_status = data.seller_status;
    if (data.is_locked !== undefined) seller.is_locked = data.is_locked;
    if (data.lock_reason !== undefined) seller.lock_reason = data.lock_reason;

    if (data.present_address !== undefined || data.permanent_address !== undefined) {
      if (!seller.kyc_data) {
        seller.kyc_data = {};
      }
      if (data.present_address !== undefined) {
        seller.kyc_data.present_address = data.present_address;
        seller.address = data.present_address;
      }
      if (data.permanent_address !== undefined) {
        seller.kyc_data.permanent_address = data.permanent_address;
      }
    }

    if (data.business_type !== undefined && data.business_type !== seller.business_type) {
      seller.business_type = data.business_type;
      if (!data.shop_id) {
        seller.shop_id = generateShopId(data.business_type);
      }
    }
    if (data.shop_id !== undefined && data.shop_id.trim()) {
      seller.shop_id = data.shop_id.trim();
    }

    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  deleteSellerAccount(id: string): boolean {
    const index = users.findIndex((u) => u.id === id && u.role === 'seller');
    if (index === -1) return false;
    users.splice(index, 1);
    try {
      sqlite.prepare('DELETE FROM users WHERE id = ?').run(id);
    } catch (err) {
      console.error('Error deleting user from SQLite:', err);
    }
    saveUsersToDisk();
    return true;
  },

  sanitizeUserNotifications(rawList: any[]): any[] {
    if (!Array.isArray(rawList)) return [];
    const validOrderIdSet = new Set<string>();
    for (const o of orders) {
      if (o?.id) {
        validOrderIdSet.add(o.id);
        validOrderIdSet.add(o.id.replace(/^#/, ''));
      }
    }
    const productById = new Map<string, Product>();
    for (const p of products) {
      if (p?.id) productById.set(p.id, p);
    }
    return rawList
      .filter((n: any) => {
        if (!n) return false;
        if (
          n.id?.startsWith('notif_escrow_') ||
          n.id?.startsWith('notif_welcome_') ||
          n.id?.startsWith('notif_security_') ||
          n.id === '1' ||
          n.title === 'Escrow Payment Protection Active' ||
          n.title === 'Welcome to AR Market Portal' ||
          n.title === 'Welcome to AR Market BD Seller Portal' ||
          n.title === 'Two-Factor & Security Available'
        ) {
          return false;
        }
        if (n.category === 'low_stock' && n.product_id) {
          const prod = productById.get(String(n.product_id));
          if (!prod || !isProductLowStock(prod)) {
            return false;
          }
        }
        if (n.category === 'out_of_stock' && n.product_id) {
          const prod = productById.get(String(n.product_id));
          if (!prod || getProductStockCount(prod) > 0 || prod.status === 'draft' || prod.status === 'archived') {
            return false;
          }
        }
        const text = `${n.title || ''} ${n.message || ''} ${n.description || ''}`;
        if (/ORD-TEST-|DUMMY-|SIM-|MOCK/i.test(text)) return false;
        const ordRefs = text.match(/#AR[0-9A-Za-z_-]+/gi) || [];
        for (const ref of ordRefs) {
          const cleanRef = ref.trim();
          if (!validOrderIdSet.has(cleanRef) && !validOrderIdSet.has(cleanRef.replace(/^#/, ''))) {
            return false;
          }
        }
        return true;
      })
      .map((n: any) => {
        const isRead = Boolean(n.read) || n.unread === false;
        if ((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id) {
          const prod = productById.get(String(n.product_id));
          if (prod) {
            return {
              ...n,
              product_title: prod.title,
              current_stock: getProductStockCount(prod),
              read: isRead,
              unread: !isRead,
            };
          }
        }
        return { ...n, read: isRead, unread: !isRead };
      });
  },

  addUserNotification(
    userId: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info',
    title?: string
  ) {
    const user = users.find((u) => u.id === userId);
    if (!user) return;
    if (!user.notifications) user.notifications = [];

    // Strictly enforce 100% standard English format for all notifications
    let cleanMessage = message;
    let cleanTitle = title;
    if (/[\u0980-\u09F2\u09F4-\u09FF]/.test(cleanMessage)) {
      const orderMatch = cleanMessage.match(/#([A-Za-z0-9_-]+)/);
      const orderId = orderMatch ? orderMatch[1] : '';
      const statusMatch = cleanMessage.match(/:\s*([A-Za-z0-9_\s-]+)/);
      const status = statusMatch ? statusMatch[1].trim() : 'UPDATED';
      cleanTitle = cleanTitle || (orderId ? `Order Status: ${status}` : 'Order Update');
      cleanMessage = orderId
        ? `Your order #${orderId} status has been updated to: ${status}`
        : 'Your order status has been updated.';
    }

    user.notifications.unshift({
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: cleanTitle || 'Notification',
      message: cleanMessage,
      msg: cleanMessage,
      type,
      read: false,
      unread: true,
      created_at: new Date().toISOString(),
    } as any);
    saveUsersToDisk();
  },

  markUserNotificationsRead(userId: string, id?: string): boolean {
    const user = users.find((u) => u.id === userId);
    if (!user) return false;
    if (!Array.isArray(user.notifications) || user.notifications.length === 0) return true;
    user.notifications = user.notifications.map((n: any) =>
      !id || n.id === id ? { ...n, read: true, unread: false } : n
    );
    saveUsersToDisk();
    return true;
  },

  notifyAdmins(
    title: string,
    message: string,
    category: 'verification' | 'order' | 'alert' | 'payment' = 'order',
    targetView: string = 'orders'
  ) {
    const adminUsers = users.filter((u) => u.role === 'admin' || (u.role as string) === 'super_admin');
    const now = new Date().toISOString();
    adminUsers.forEach((admin) => {
      if (!admin.notifications) admin.notifications = [];
      admin.notifications.unshift({
        id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title,
        description: message,
        message,
        time: 'Just now',
        unread: true,
        read: false,
        category,
        targetView,
        created_at: now,
      } as any);
    });
    saveUsersToDisk();
  },

  notifyChatStaff(
    targetUserIds: string[],
    title: string,
    message: string,
    sessionId?: string
  ) {
    const idSet = new Set(targetUserIds.filter(Boolean));
    if (idSet.size === 0) return [];
    const now = new Date().toISOString();
    const createdNotifications: Array<{ userId: string; notification: any }> = [];
    for (const user of users) {
      if (!idSet.has(user.id)) continue;
      if (!user.notifications) user.notifications = [];
      const notif = {
        id: `notif_chat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title,
        description: message,
        message,
        time: 'Just now',
        unread: true,
        read: false,
        category: 'live_chat' as const,
        targetView: 'live-chat',
        sessionId: sessionId || undefined,
        created_at: now,
      };
      user.notifications.unshift(notif as any);
      createdNotifications.push({ userId: user.id, notification: notif });
    }
    if (createdNotifications.length > 0) {
      saveUsersToDisk();
    }
    return createdNotifications;
  },

  updateUserKyc(id: string, kycData: KycData): User | undefined {
    const user = users.find((u) => u.id === id);
    if (!user) return undefined;

    user.kyc_data = {
      ...(user.kyc_data || {}),
      ...kycData,
      submitted_at: kycData.submitted_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    user.seller_status = 'pending';
    user.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return user;
  },

  updateUserKycPaths(id: string, kycUpdates: Partial<KycData>): User | undefined {
    const user = users.find((u) => u.id === id);
    if (!user) return undefined;

    user.kyc_data = {
      ...(user.kyc_data || {}),
      ...kycUpdates,
      updated_at: new Date().toISOString(),
    };
    user.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return user;
  },

  getAllUsersSnapshot(): User[] {
    return users;
  },

  // Admin stats
  getAdminOverviewStats() {
    const sellerCount = users.filter((u) => u.role === 'seller').length;
    const buyerCount = users.filter((u) => u.role === 'buyer').length;

    // Count pending verifications: unverified users or sellers with pending status
    const pendingSellers = users.filter((u) => u.role === 'seller' && (u.seller_status === 'pending' || !u.seller_status)).length;
    const unverifiedUsers = users.filter((u) => !u.is_verified).length;
    const pendingVerifications = pendingSellers + unverifiedUsers;

    // Total sales across completed orders
    const totalSales = orders
      .filter((o) => o.status === 'completed')
      .reduce((sum, o) => sum + o.total_amount, 0);

    return {
      totalSales: Number(totalSales.toFixed(2)),
      sellerCount,
      buyerCount,
      pendingVerifications,
      breakdown: {
        pendingSellers,
        unverifiedUsers,
        approvedSellers: users.filter((u) => u.role === 'seller' && u.seller_status === 'approved').length,
        suspendedSellers: users.filter((u) => u.role === 'seller' && u.seller_status === 'suspended').length,
        totalProducts: products.length,
        totalOrders: orders.length,
      },
    };
  },

  // Seller products & stats
  getAllProducts(): Product[] {
    return [...products];
  },

  getProductsBySellerId(sellerId: string): Product[] {
    return products.filter((p) => p.seller_id === sellerId);
  },

  createProduct(productData: Omit<Product, 'id' | 'created_at' | 'updated_at'>): Product {
    const id = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const media = normalizeProductMediaInput({
      image_url: productData.image_url,
      image_urls: productData.image_urls,
    });
    const newProduct: Product = {
      ...productData,
      id,
      image_url: media.image_url || undefined,
      image_urls: media.image_urls,
      stock: Math.max(0, Math.floor(Number(productData.stock || 0))),
      status: productData.status || 'active',
      created_at: now,
      updated_at: now,
    };
    normalizeProductInventoryState(newProduct);
    runInImmediateTransaction(() => {
      products.unshift(newProduct);
      saveProductsToDisk();
    });
    syncProductInventoryNotifications(newProduct, undefined, { source: 'auto' });
    return newProduct;
  },

  updateProduct(id: string, updates: Partial<Product>): Product | undefined {
    const index = products.findIndex((p) => p.id === id);
    if (index === -1) return undefined;
    const prevProduct = { ...products[index] };
    const prevStock = getProductStockCount(prevProduct);
    const prevStatus = prevProduct.status;

    const nextProduct: Product = {
      ...prevProduct,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    if (updates.image_urls !== undefined || updates.image_url !== undefined) {
      const media = normalizeProductMediaInput({
        image_url: updates.image_url,
        image_urls: updates.image_urls,
        fallbackImageUrl: prevProduct.image_url,
      });
      nextProduct.image_url = media.image_url || undefined;
      nextProduct.image_urls = media.image_urls;
    }

    if (updates.stock !== undefined) {
      const parsedStock = Number(updates.stock);
      nextProduct.stock = Number.isFinite(parsedStock)
        ? Math.max(0, Math.floor(parsedStock))
        : prevStock;
    }

    // If product is being restocked above 0 and wasn't explicitly set to draft/archived, restore to active
    if (
      nextProduct.stock > 0 &&
      prevStatus === 'out_of_stock' &&
      updates.status !== 'draft' &&
      updates.status !== 'archived'
    ) {
      nextProduct.status = 'active';
    }
    normalizeProductInventoryState(nextProduct);

    try {
      runInImmediateTransaction(() => {
        products[index] = nextProduct;
        saveProductsToDisk();
      });
    } catch (err) {
      products[index] = prevProduct;
      throw err;
    }

    syncProductInventoryNotifications(nextProduct, prevStock, { source: 'auto' });
    return products[index];
  },

  deleteProduct(id: string, sellerId: string): boolean {
    const index = products.findIndex((p) => p.id === id && p.seller_id === sellerId);
    if (index === -1) return false;
    runInImmediateTransaction(() => {
      products.splice(index, 1);
      saveProductsToDisk();
      clearLowStockNotificationLog(id);
    });
    const seller = users.find((u) => u.id === sellerId);
    if (seller && Array.isArray(seller.notifications)) {
      const before = seller.notifications.length;
      seller.notifications = seller.notifications.filter(
        (n: any) => !((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id === id)
      );
      if (seller.notifications.length !== before) saveUsersToDisk();
    }
    return true;
  },

  deleteProductAdmin(id: string): boolean {
    const index = products.findIndex((p) => p.id === id);
    if (index === -1) return false;
    const removed = products[index];
    runInImmediateTransaction(() => {
      products.splice(index, 1);
      saveProductsToDisk();
      clearLowStockNotificationLog(id);
    });
    const seller = users.find((u) => u.id === removed.seller_id);
    if (seller && Array.isArray(seller.notifications)) {
      const before = seller.notifications.length;
      seller.notifications = seller.notifications.filter(
        (n: any) => !((n.category === 'low_stock' || n.category === 'out_of_stock') && n.product_id === id)
      );
      if (seller.notifications.length !== before) saveUsersToDisk();
    }
    return true;
  },

  getLowStockProductsWithSellers() {
    const notifMap = getLowStockNotificationMap();
    return products
      .filter((p) => isProductLowStock(p))
      .map((p) => {
        const seller = users.find((u) => u.id === p.seller_id);
        const log = notifMap.get(p.id);
        const sellerNotif = Array.isArray(seller?.notifications)
          ? (seller!.notifications as any[]).find(
              (n) => n.category === 'low_stock' && n.product_id === p.id
            )
          : undefined;
        return {
          id: p.id,
          title: p.title,
          sku: p.sku || '',
          category: p.category || 'General',
          brand: p.brand || '',
          vendor_type: p.vendor_type || seller?.business_type || 'Retailer',
          price: Number(p.price || 0),
          stock: getProductStockCount(p),
          status: p.status || 'active',
          image_url: p.image_url || '',
          updated_at: p.updated_at,
          created_at: p.created_at,
          seller_id: p.seller_id,
          seller_name: seller?.name || p.seller_name || 'Seller',
          store_name: seller?.store_name || p.seller_name || seller?.name || 'Marketplace Store',
          business_type: seller?.business_type || p.vendor_type || 'Retailer',
          shop_id: seller?.shop_id || '',
          seller_phone: seller?.phone || '',
          seller_email: seller?.email || '',
          seller_status: seller?.seller_status || 'pending',
          last_notified_at: log?.last_notified_at || sellerNotif?.last_notified_at || sellerNotif?.created_at || null,
          last_notified_by: log?.last_notified_by || null,
          last_source: log?.last_source || sellerNotif?.source || (sellerNotif ? 'auto' : null),
          notification_count: Number(log?.notification_count || (sellerNotif ? 1 : 0)),
          seller_notification_unread: Boolean(sellerNotif && !sellerNotif.read),
        };
      })
      .sort((a, b) => a.stock - b.stock || new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  },

  sendManualLowStockNotification(
    productId: string,
    adminActor?: { id?: string; name?: string }
  ): {
    success: boolean;
    error?: string;
    statusCode?: number;
    product?: Product;
    meta?: LowStockNotificationMeta | null;
  } {
    const product = products.find((p) => p.id === productId);
    if (!product) {
      return { success: false, error: 'Product not found.', statusCode: 404 };
    }
    const stock = getProductStockCount(product);
    if (stock <= 0) {
      return {
        success: false,
        error: 'Product is currently Out of Stock (0 units) and hidden from marketplace.',
        statusCode: 400,
        product,
      };
    }
    if (stock > LOW_STOCK_THRESHOLD) {
      syncProductInventoryNotifications(product, stock, { source: 'auto' });
      return {
        success: false,
        error: `Product stock (${stock} units) is above the low-stock threshold (<= ${LOW_STOCK_THRESHOLD}).`,
        statusCode: 400,
        product,
      };
    }

    const result = syncProductInventoryNotifications(product, stock, {
      source: 'admin_manual',
      adminId: adminActor?.id,
      adminName: adminActor?.name || 'Admin',
      forceNotify: true,
    });

    return {
      success: true,
      product,
      meta: result.meta || null,
    };
  },

  computeSellerFinancialSnapshot(sellerId: string) {
    const sellerUser = users.find((u) => u.id === sellerId);
    const sellerProducts = products.filter((p) => p.seller_id === sellerId);
    const commSettings = this.getCommissionSettings();

    const sellerOrders = orders.filter((o) => {
      const isDirectSeller = (o as any).seller_id === sellerId;
      const hasSellerItems = o.items.some((item) => {
        if (item.seller_id === sellerId) return true;
        const prod = products.find((p) => p.id === item.product_id);
        return prod?.seller_id === sellerId || (isDirectSeller && !item.seller_id);
      });
      return isDirectSeller || hasSellerItems;
    });

    // Priority 1: Seller-wise custom commission override (highest priority)
    let sellerOverridePercent = 0;
    if (commSettings?.seller_commission_enabled) {
      const customRule = commSettings.seller_commissions?.find(
        (s: any) => s.seller_id === sellerId && s.seller_commission_active
      );
      if (customRule && Number(customRule.seller_commission_percent || 0) > 0) {
        sellerOverridePercent = Number(customRule.seller_commission_percent);
      } else if (
        sellerUser?.seller_commission_active &&
        Number(sellerUser?.seller_commission_percent || 0) > 0
      ) {
        sellerOverridePercent = Number(sellerUser.seller_commission_percent);
      }
    }

    // Priority 3: Platform global commission rate by seller business type
    let platformPercent = 0;
    if (commSettings?.platform_commission_enabled) {
      const bType = String(sellerUser?.business_type || 'Retailer').toLowerCase();
      if (bType.includes('whole')) {
        platformPercent = Number(commSettings.wholesaler_commission_percent ?? 2.0);
      } else if (bType.includes('import')) {
        platformPercent = Number(commSettings.importer_commission_percent ?? 1.5);
      } else {
        platformPercent = Number(commSettings.retailer_commission_percent ?? 3.0);
      }
    }

    const resolveCategoryPercent = (categoryRaw?: string): number | null => {
      if (!commSettings?.category_commission_enabled || !categoryRaw) return null;
      const catLower = String(categoryRaw).trim().toLowerCase();
      const matched = commSettings.category_commissions?.find((c: any) => {
        if (!c.is_active) return false;
        const nameLower = String(c.category_name || '').trim().toLowerCase();
        const idLower = String(c.category_id || '').trim().toLowerCase();
        return (
          idLower === catLower ||
          nameLower === catLower ||
          nameLower.includes(catLower) ||
          catLower.includes(nameLower.split('&')[0].trim())
        );
      });
      if (matched && Number(matched.category_commission_percent || 0) > 0) {
        return Number(matched.category_commission_percent);
      }
      return null;
    };

    let totalDeliveredSales = 0;
    let netRevenueAccum = 0;
    let totalCommissionDeducted = 0;
    let totalCodFeeDeducted = 0;
    let escrowLockedAmount = 0;
    let escrowOrdersCount = 0;
    let deliveredOrdersCount = 0;
    let confirmedOrdersCount = 0;
    let pendingOrdersCount = 0;

    const recentOrders: Array<{
      orderId: string;
      date: string;
      buyerName: string;
      itemsCount: number;
      amount: number;
      netAmount?: number;
      status: string;
    }> = [];

    for (const order of sellerOrders) {
      const st = String(order.status || '').trim().toLowerCase();
      const ivr = String((order as any).ivr_status || '').trim().toLowerCase();
      const isCanceled =
        st === 'cancelled' || st === 'canceled' || st === 'rejected' || ivr === 'cancelled';

      const isDirectSeller = (order as any).seller_id === sellerId;
      const sellerItems = order.items.filter((item) => {
        if (item.seller_id === sellerId) return true;
        const prod = products.find((p) => p.id === item.product_id);
        return prod?.seller_id === sellerId || (isDirectSeller && !item.seller_id);
      });

      const sellerItemTotal = sellerItems.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
        0
      );
      const orderGross =
        sellerItems.length > 0 ? sellerItemTotal : Number(order.total_amount || 0);

      if (isCanceled) {
        pendingOrdersCount++;
        continue;
      }

      // STRICT ESCROW GUARDRAIL: Only strictly 'delivered' or 'completed' unlocks payout/revenue
      const isDelivered = st === 'delivered' || st === 'completed';

      if (!isDelivered) {
        escrowLockedAmount += orderGross;
        escrowOrdersCount++;
        if (['pending', 'pending_for_advance', 'advance_pending', 'paid_advance'].includes(st)) {
          pendingOrdersCount++;
        } else {
          confirmedOrdersCount++;
        }
        recentOrders.push({
          orderId: order.id,
          date: order.created_at,
          buyerName: order.buyer_name,
          itemsCount:
            sellerItems.length > 0
              ? sellerItems.reduce((acc, it) => acc + Number(it.quantity || 1), 0)
              : order.items.length,
          amount: Number(orderGross.toFixed(2)),
          status: order.status,
        });
        continue;
      }

      // Order is strictly 'delivered' or 'completed'
      deliveredOrdersCount++;
      totalDeliveredSales += orderGross;

      const allItemsSubtotal = order.items.reduce(
        (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
        0
      );
      const fullOrderItemsGross =
        allItemsSubtotal > 0
          ? allItemsSubtotal
          : Number((order as any).sale_amount || order.total_amount || 0);
      const shareRatio =
        sellerItems.length === order.items.length || orderGross >= fullOrderItemsGross
          ? 1
          : fullOrderItemsGross > 0
            ? Math.min(1, orderGross / fullOrderItemsGross)
            : 1;

      // 1. Marketplace Commission Deduction
      // Priority: Commission-Free Period / Waived Order > Stored Order Amount > Seller Override > Category > Platform
      const orderPlacedInFreeWindow = isOrderInCommissionFreeWindow(sellerUser, order.created_at);
      let orderMarketplaceCommission = 0;
      if (Boolean((order as any).commission_free_applied) || order.marketplace_commission_type === 'none') {
        orderMarketplaceCommission = 0;
      } else if (
        order.marketplace_commission_amount !== undefined &&
        order.marketplace_commission_amount !== null &&
        Number(order.marketplace_commission_amount) > 0
      ) {
        orderMarketplaceCommission = Number(order.marketplace_commission_amount) * shareRatio;
      } else if (orderPlacedInFreeWindow) {
        orderMarketplaceCommission = 0;
      } else if (sellerOverridePercent > 0) {
        orderMarketplaceCommission = (orderGross * sellerOverridePercent) / 100;
      } else if (sellerItems.length > 0) {
        for (const item of sellerItems) {
          const itemAmount = Number(item.price || 0) * Number(item.quantity || 1);
          const prod = products.find((p) => p.id === item.product_id);
          const catPct = resolveCategoryPercent(prod?.category || (item as any).category);
          const effectivePct = catPct !== null ? catPct : platformPercent;
          orderMarketplaceCommission += (itemAmount * effectivePct) / 100;
        }
      } else {
        orderMarketplaceCommission = (orderGross * platformPercent) / 100;
      }

      // 2. COD Fee & COD Commission Deduction (Applied for COD / partial-COD orders)
      const pm = String(order.payment_method || (order as any).paymentMethod || '').toLowerCase();
      const pc = String((order as any).payment_choice || (order as any).paymentChoice || '').toLowerCase();
      const hasCodDue = Number((order as any).due_amount || 0) > 0 && pc !== 'full';
      const isCodOrder =
        pc === 'cod' || pm.includes('cod') || pm.includes('cash on delivery') || hasCodDue;

      let orderCodDeduction = 0;
      if (
        order.cod_commission_amount !== undefined &&
        order.cod_commission_amount !== null &&
        Number(order.cod_commission_amount) > 0
      ) {
        orderCodDeduction = Number(order.cod_commission_amount) * shareRatio;
      } else if (
        order.cod_fee !== undefined &&
        order.cod_fee !== null &&
        Number(order.cod_fee) > 0
      ) {
        const codPct = isCodOrder ? Number(commSettings?.cod_commission_percent ?? 0) : 0;
        orderCodDeduction = ((orderGross * codPct) / 100) + Number(order.cod_fee) * shareRatio;
      } else if (isCodOrder) {
        const codPct = Number(commSettings?.cod_commission_percent ?? 0);
        const flatCodFee = Number(commSettings?.cod_fee ?? 0);
        orderCodDeduction = ((orderGross * codPct) / 100) + flatCodFee * shareRatio;
      }

      const roundedComm = Math.round(orderMarketplaceCommission * 100) / 100;
      const roundedCod = Math.round(orderCodDeduction * 100) / 100;
      const orderNet = Math.max(0, Math.round((orderGross - roundedComm - roundedCod) * 100) / 100);

      totalCommissionDeducted += roundedComm;
      totalCodFeeDeducted += roundedCod;
      netRevenueAccum += orderNet;

      recentOrders.push({
        orderId: order.id,
        date: order.created_at,
        buyerName: order.buyer_name,
        itemsCount:
          sellerItems.length > 0
            ? sellerItems.reduce((acc, it) => acc + Number(it.quantity || 1), 0)
            : order.items.length,
        amount: Number(orderGross.toFixed(2)),
        netAmount: orderNet,
        status: order.status,
      });
    }

    const totalSales = Math.round(totalDeliveredSales * 100) / 100;
    const netRevenue = Math.round(netRevenueAccum * 100) / 100;
    const withdrawnAmount = Number(sellerUser?.withdrawn_amount || 0);

    let totalDeductionsPaid = 0;
    let totalOutstandingDeduction = 0;
    let totalAdjustedDeduction = 0;
    try {
      const dedRow = sqlite
        .prepare(
          'SELECT total_outstanding, total_deducted_amount, total_adjusted_amount FROM seller_outstanding_balances WHERE seller_id = ?'
        )
        .get(sellerId) as { total_outstanding?: number; total_deducted_amount?: number; total_adjusted_amount?: number } | undefined;
      if (dedRow) {
        totalOutstandingDeduction = Number(dedRow.total_outstanding || 0);
        totalAdjustedDeduction = Number(dedRow.total_adjusted_amount || 0);
        totalDeductionsPaid = Math.round((Number(dedRow.total_deducted_amount || 0) + totalAdjustedDeduction) * 100) / 100;
      }
    } catch {
      // Deduction tables might not exist during initial bootstrap
    }

    const currentAmount = Math.max(0, Math.round((netRevenue - withdrawnAmount - totalDeductionsPaid) * 100) / 100);
    escrowLockedAmount = Math.round(escrowLockedAmount * 100) / 100;
    totalCommissionDeducted = Math.round(totalCommissionDeducted * 100) / 100;
    totalCodFeeDeducted = Math.round(totalCodFeeDeducted * 100) / 100;

    const withdrawals = this.getSellerWithdrawals(sellerId);
    let pendingAmount = 0;
    let pendingCount = 0;
    let paidAmount = 0;
    let paidCount = 0;

    for (const w of withdrawals) {
      const wst = String(w.status || 'pending').toLowerCase();
      const amt = Number(w.amount || 0);
      if (wst === 'pending' || wst === 'ready') {
        pendingAmount += amt;
        pendingCount++;
      } else if (wst === 'completed' || wst === 'approved' || wst === 'paid') {
        paidAmount += amt;
        paidCount++;
      }
    }

    pendingAmount = Math.round(pendingAmount * 100) / 100;
    paidAmount = Math.round(paidAmount * 100) / 100;

    return {
      allProducts: products,
      sellerProducts,
      sellerOrders,
      totalSales,
      netRevenue,
      withdrawnAmount,
      totalDeductionsPaid,
      totalOutstandingDeduction,
      totalAdjustedDeduction,
      currentAmount,
      escrowLockedAmount,
      escrowOrdersCount,
      totalCommissionDeducted,
      totalCodFeeDeducted,
      pendingAmount,
      pendingCount,
      paidAmount,
      paidCount,
      withdrawals,
      deliveredOrdersCount,
      confirmedOrdersCount,
      pendingOrdersCount,
      recentOrders,
      sellerUser,
    };
  },

  getSellerOverviewStats(sellerId: string) {
    const snap = this.computeSellerFinancialSnapshot(sellerId);
    const activeProducts = snap.sellerProducts.filter((p) => p.status === 'active').length;
    const totalProducts = snap.sellerProducts.length;

    return {
      totalSales: snap.totalSales,
      totalEarnings: snap.totalSales,
      netRevenue: snap.netRevenue,
      currentAmount: snap.currentAmount,
      withdrawnAmount: snap.withdrawnAmount,
      totalDeductionsPaid: snap.totalDeductionsPaid,
      totalOutstandingDeduction: snap.totalOutstandingDeduction,
      totalAdjustedDeduction: snap.totalAdjustedDeduction,
      escrowLockedAmount: snap.escrowLockedAmount,
      escrowOrdersCount: snap.escrowOrdersCount,
      totalCommissionDeducted: snap.totalCommissionDeducted,
      totalCodFeeDeducted: snap.totalCodFeeDeducted,
      pendingAmount: snap.pendingAmount,
      pendingCount: snap.pendingCount,
      paidAmount: snap.paidAmount,
      paidCount: snap.paidCount,
      totalOrders: snap.sellerOrders.length,
      confirmedOrdersCount: snap.confirmedOrdersCount,
      deliveredOrdersCount: snap.deliveredOrdersCount,
      activeProducts,
      totalProducts,
      pendingOrders: snap.pendingOrdersCount,
      sellerStatus: snap.sellerUser?.seller_status || 'pending',
      storeName: snap.sellerUser?.store_name || snap.sellerUser?.name,
      shopId: snap.sellerUser?.shop_id,
      businessType: snap.sellerUser?.business_type,
      commissionFreeStatus: getCommissionFreeStatus(snap.sellerUser),
      recentOrders: snap.recentOrders.slice(0, 10),
    };
  },

  /**
   * Authoritative server-side order commission calculator.
   * Respects New Seller Commission-Free Period at order placement timestamp (0% platform/category/seller commission),
   * while applying COD Commission & Delivery Charges normally, and automatically activating standard priority after expiry.
   */
  calculateOrderCommissionBreakdown(params: {
    items: OrderItem[];
    orderCreatedAt?: string;
    isCod: boolean;
    deliveryFee?: number;
    fallbackTotalAmount?: number;
  }) {
    const commSettings = this.getCommissionSettings();
    const createdAtIso = params.orderCreatedAt || new Date().toISOString();
    const items = Array.isArray(params.items) ? params.items : [];

    const resolveCategoryPercent = (categoryRaw?: string): { percent: number; matched: boolean } => {
      if (!commSettings?.category_commission_enabled || !categoryRaw) {
        return { percent: 0, matched: false };
      }
      const catLower = String(categoryRaw).trim().toLowerCase();
      const matched = commSettings.category_commissions?.find((c: any) => {
        if (!c.is_active) return false;
        const nameLower = String(c.category_name || '').trim().toLowerCase();
        const idLower = String(c.category_id || '').trim().toLowerCase();
        return (
          idLower === catLower ||
          nameLower === catLower ||
          nameLower.includes(catLower) ||
          catLower.includes(nameLower.split('&')[0].trim())
        );
      });
      if (matched && Number(matched.category_commission_percent || 0) > 0) {
        return { percent: Number(matched.category_commission_percent), matched: true };
      }
      return { percent: 0, matched: false };
    };

    const resolveSellerPercent = (sellerId?: string, sellerUser?: User): {
      type: 'seller' | 'category' | 'platform' | 'none';
      percent: number;
      commissionFree: boolean;
    } => {
      if (isOrderInCommissionFreeWindow(sellerUser, createdAtIso)) {
        return { type: 'none', percent: 0, commissionFree: true };
      }
      if (commSettings?.seller_commission_enabled && sellerId) {
        const customRule = commSettings.seller_commissions?.find(
          (s: any) => s.seller_id === sellerId && s.seller_commission_active
        );
        if (customRule && Number(customRule.seller_commission_percent || 0) > 0) {
          return {
            type: 'seller',
            percent: Number(customRule.seller_commission_percent),
            commissionFree: false,
          };
        }
        if (sellerUser?.seller_commission_active && Number(sellerUser?.seller_commission_percent || 0) > 0) {
          return {
            type: 'seller',
            percent: Number(sellerUser.seller_commission_percent),
            commissionFree: false,
          };
        }
      }
      return { type: 'platform', percent: 0, commissionFree: false };
    };

    const resolvePlatformPercent = (sellerUser?: User): number => {
      if (!commSettings?.platform_commission_enabled) return 0;
      const bType = String(sellerUser?.business_type || 'Retailer').toLowerCase();
      if (bType.includes('whole')) return Number(commSettings.wholesaler_commission_percent ?? 2.0);
      if (bType.includes('import')) return Number(commSettings.importer_commission_percent ?? 1.5);
      return Number(commSettings.retailer_commission_percent ?? 3.0);
    };

    let saleAmount = 0;
    let totalMarketplaceCommission = 0;
    let anyCommissionFree = false;
    let allCommissionFree = items.length > 0;
    let primaryType: 'seller' | 'category' | 'platform' | 'none' = 'none';

    for (const item of items) {
      const lineAmount = Math.max(0, Number(item.price || 0) * Number(item.quantity || 1));
      saleAmount += lineAmount;
      const prod = products.find((p) => p.id === item.product_id);
      const sellerId = item.seller_id || prod?.seller_id;
      const sellerUser = sellerId ? users.find((u) => u.id === sellerId) : undefined;

      const sellerCheck = resolveSellerPercent(sellerId, sellerUser);
      if (sellerCheck.commissionFree) {
        anyCommissionFree = true;
        continue;
      }

      allCommissionFree = false;
      let lineType: 'seller' | 'category' | 'platform' | 'none' = 'none';
      let linePct = 0;

      if (sellerCheck.type === 'seller' && sellerCheck.percent > 0) {
        lineType = 'seller';
        linePct = sellerCheck.percent;
      } else {
        const catCheck = resolveCategoryPercent(prod?.category || (item as any).category);
        if (catCheck.matched && catCheck.percent > 0) {
          lineType = 'category';
          linePct = catCheck.percent;
        } else if (commSettings?.platform_commission_enabled) {
          lineType = 'platform';
          linePct = resolvePlatformPercent(sellerUser);
        }
      }

      if (primaryType === 'none' && lineType !== 'none') {
        primaryType = lineType;
      }
      totalMarketplaceCommission += (lineAmount * linePct) / 100;
    }

    if (items.length === 0 && params.fallbackTotalAmount) {
      saleAmount = Math.max(0, Number(params.fallbackTotalAmount) - Number(params.deliveryFee || 0));
      allCommissionFree = false;
    }

    saleAmount = Math.round(saleAmount * 100) / 100;
    totalMarketplaceCommission = Math.round(totalMarketplaceCommission * 100) / 100;

    // COD Charge & Delivery Charge always apply normally regardless of Commission-Free Period
    const codPercent = params.isCod ? Number(commSettings?.cod_commission_percent ?? 0) : 0;
    const codFlatFee = params.isCod ? Number(commSettings?.cod_fee ?? 0) : 0;
    const codCommissionAmount = params.isCod
      ? Math.round((((saleAmount * codPercent) / 100) + codFlatFee) * 100) / 100
      : 0;

    const effectivePercent =
      saleAmount > 0 && totalMarketplaceCommission > 0
        ? Math.round(((totalMarketplaceCommission / saleAmount) * 100) * 100) / 100
        : 0;

    const sellerEarnings = Math.max(
      0,
      Math.round((saleAmount - totalMarketplaceCommission - codCommissionAmount) * 100) / 100
    );

    return {
      sale_amount: saleAmount,
      marketplace_commission_type: allCommissionFree ? ('none' as const) : primaryType,
      marketplace_commission_percent: allCommissionFree ? 0 : effectivePercent,
      marketplace_commission_amount: allCommissionFree ? 0 : totalMarketplaceCommission,
      commission_free_applied: anyCommissionFree && totalMarketplaceCommission === 0,
      cod_fee: codFlatFee,
      cod_commission_amount: codCommissionAmount,
      seller_earnings: sellerEarnings,
    };
  },

  getAllOrders(): Order[] {
    return orders.map((o) => {
      const buyer = users.find((u) => u.id === o.buyer_id);
      return {
        ...o,
        buyer_customer_id: o.buyer_customer_id || buyer?.customer_id || 'CUST-10001',
      };
    });
  },

  findOrderById(orderId: string): Order | undefined {
    if (!orderId) return undefined;
    const cleanId = String(orderId).trim();
    const withHash = cleanId.startsWith('#') ? cleanId : `#${cleanId}`;
    const withoutHash = cleanId.replace(/^#/, '');
    const decodedId = decodeURIComponent(cleanId);
    return orders.find(
      (o) =>
        o.id === cleanId ||
        o.id === withHash ||
        o.id === withoutHash ||
        o.id === decodedId ||
        o.id === `#${decodedId.replace(/^#/, '')}`
    );
  },

  isSyntheticOrderId(orderId?: string): boolean {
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
  },

  findOrderByIdempotencyKey(key?: string): Order | undefined {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) return undefined;
    const memMatch = orders.find((o) => o.idempotency_key === cleanKey);
    if (memMatch) return memMatch;
    try {
      const row = sqlite.prepare('SELECT * FROM orders WHERE idempotency_key = ? LIMIT 1').get(cleanKey);
      if (row) {
        const parsed = parseOrderRow(row) as Order;
        if (parsed && parsed.id && !orders.some((o) => o.id === parsed.id)) {
          orders.unshift(parsed);
        }
        return parsed;
      }
    } catch (_) {}
    return undefined;
  },

  findRecentDuplicateOrder(params: {
    buyer_id?: string;
    buyer_phone?: string;
    items?: { product_id: string; quantity: number; selected_color?: string; selected_size?: string }[];
    total_amount?: number;
    windowMs?: number;
  }): Order | undefined {
    const buyerId = String(params.buyer_id || '').trim();
    const cleanPhone = String(params.buyer_phone || '').replace(/[\s-]/g, '');
    const targetAmount = Math.round(Number(params.total_amount || 0));
    const windowMs = params.windowMs ?? 20000;
    const reqItems = Array.isArray(params.items) ? params.items : [];
    if (!buyerId || !cleanPhone || reqItems.length === 0 || targetAmount <= 0) return undefined;

    const buildSig = (list: { product_id: string; quantity: number; selected_color?: string; selected_size?: string }[]) =>
      list
        .map(
          (i) =>
            `${String(i.product_id || '').trim()}:${Math.max(1, Math.floor(Number(i.quantity || 1)))}:${String(i.selected_color || '').trim()}:${String(i.selected_size || '').trim()}`
        )
        .sort()
        .join('|');

    const reqSig = buildSig(reqItems);
    const now = Date.now();

    return orders.find((o) => {
      if (o.status === 'cancelled' || o.status === 'rejected') return false;
      if (String(o.buyer_id || '').trim() !== buyerId) return false;
      const oPhone = String(o.buyer_phone || '').replace(/[\s-]/g, '');
      if (oPhone !== cleanPhone) return false;
      if (Math.round(Number(o.total_amount || 0)) !== targetAmount) return false;
      const createdMs = new Date(o.created_at || 0).getTime();
      if (!createdMs || now - createdMs > windowMs) return false;
      return buildSig(o.items || []) === reqSig;
    });
  },

  createOrder(orderData: Partial<Order>): Order {
    const random8 = Math.floor(10000000 + Math.random() * 90000000);
    const id = orderData.id || `#AR${random8}`;
    if (this.isSyntheticOrderId(id)) {
      throw new InventoryError('Synthetic/dummy order IDs are forbidden.', 'INVALID_ORDER_ID', 400);
    }
    const now = new Date().toISOString();

    const resolvedTrxId =
      orderData.transaction_id ||
      (orderData as any).transactionId ||
      (orderData as any).trx_id ||
      (orderData as any).trxId ||
      (orderData.ivr_notes ? orderData.ivr_notes.match(/TrxID:\s*([A-Za-z0-9_-]+)/i)?.[1]?.trim().toUpperCase() : undefined);

    const resolvedSender =
      orderData.sender_number ||
      (orderData as any).senderNumber ||
      (orderData as any).payment_sender_account ||
      (orderData as any).paymentSenderAccount ||
      (orderData as any).sender_phone ||
      (orderData as any).senderPhone ||
      (orderData.requires_advance ? orderData.buyer_phone : undefined);

    const rawMethod =
      orderData.payment_method ||
      (orderData as any).paymentMethod ||
      orderData.payment_gateway ||
      (orderData as any).paymentGateway ||
      (orderData.requires_advance ? 'bKash Direct' : 'Cash on Delivery');

    const cleanMethod =
      rawMethod === 'bKash Escrow Advance' || rawMethod === 'bKash Escrow'
        ? 'bKash Direct'
        : rawMethod;

    const newOrder: Order = {
      ...orderData,
      id,
      idempotency_key: orderData.idempotency_key ? String(orderData.idempotency_key).trim() : undefined,
      buyer_id: orderData.buyer_id || 'usr_demo_buyer',
      buyer_name: orderData.buyer_name || 'Customer',
      buyer_customer_id: orderData.buyer_customer_id || 'CUST-10001',
      buyer_phone: orderData.buyer_phone || '',
      buyer_address: orderData.buyer_address || '',
      buyer_district: orderData.buyer_district || 'Dhaka',
      items: orderData.items || [],
      total_amount: orderData.total_amount || 0,
      payment_method: cleanMethod,
      paymentMethod: cleanMethod,
      payment_gateway: cleanMethod,
      paymentGateway: cleanMethod,
      is_advance_paid: orderData.is_advance_paid || false,
      requires_advance: orderData.requires_advance || false,
      advance_percent: orderData.advance_percent || 0,
      advance_amount: orderData.advance_amount || 0,
      advanceAmount: orderData.advance_amount || 0,
      paid_amount: orderData.paid_amount ?? (orderData as any).paidAmount ?? orderData.advance_amount ?? 0,
      paidAmount: orderData.paid_amount ?? (orderData as any).paidAmount ?? orderData.advance_amount ?? 0,
      due_amount: orderData.due_amount ?? (orderData as any).dueAmount ?? 0,
      dueAmount: orderData.due_amount ?? (orderData as any).dueAmount ?? 0,
      payment_choice: orderData.payment_choice || (orderData.requires_advance ? 'advance' : 'cod'),
      paymentChoice: orderData.payment_choice || (orderData.requires_advance ? 'advance' : 'cod'),
      sender_number: resolvedSender,
      senderNumber: resolvedSender,
      payment_sender_account: resolvedSender,
      paymentSenderAccount: resolvedSender,
      sender_phone: resolvedSender,
      senderPhone: resolvedSender,
      transaction_id: resolvedTrxId,
      transactionId: resolvedTrxId,
      trx_id: resolvedTrxId,
      trxId: resolvedTrxId,
      payment_status: orderData.payment_status || (orderData.requires_advance ? 'advance_pending' : 'pending'),
      order_segment: orderData.order_segment || 'retail',
      courier_dispatch: orderData.courier_dispatch || undefined,
      ivr_status: orderData.ivr_status || 'pending',
      ivr_attempts: orderData.ivr_attempts || 0,
      ivr_last_call: orderData.ivr_last_call || undefined,
      ivr_next_retry: orderData.ivr_next_retry || undefined,
      ivr_call_id: orderData.ivr_call_id || undefined,
      ivr_notes: orderData.ivr_notes || 'Pending initial IVR call verification',
      cancellation_reason: orderData.cancellation_reason || undefined,
      status_history: {
        ordered_at: orderData.created_at || now,
        confirmed_at: String(orderData.status || '').toLowerCase() === 'confirmed' ? (orderData.created_at || now) : undefined,
        processing_at: undefined,
        shipped_at: String(orderData.status || '').toLowerCase() === 'shipped' ? (orderData.created_at || now) : undefined,
        delivered_at: undefined,
        ...(orderData.status_history || {}),
      },
      status: orderData.status || 'pending',
      created_at: orderData.created_at || now,
      updated_at: now,
    };
    orders.unshift(newOrder);
    saveOrdersToDisk();
    if (String(newOrder.status || '').toLowerCase() === 'confirmed') {
      try {
        orderDeductionHooks.onOrderConfirmed?.(newOrder.id);
      } catch (hookErr) {
        console.error('Order deduction create-confirmed hook error:', hookErr);
      }
    }
    return newOrder;
  },

  createOrderWithInventoryStrict(orderData: Partial<Order>): { order: Order; duplicatePrevented: boolean } {
    const items = Array.isArray(orderData.items) ? orderData.items : [];
    if (items.length === 0) {
      throw new InventoryError('Cannot create an order with empty cart items.', 'EMPTY_ORDER_ITEMS', 400);
    }
    if (!orderData.buyer_id || String(orderData.buyer_id).trim() === '') {
      throw new InventoryError('Authenticated customer ID is required.', 'BUYER_ID_REQUIRED', 401);
    }
    if (orderData.id && this.isSyntheticOrderId(orderData.id)) {
      throw new InventoryError('Synthetic/test order IDs cannot be persisted.', 'INVALID_ORDER_ID', 400);
    }
    if (Number(orderData.total_amount || 0) <= 0) {
      throw new InventoryError('Order total must be greater than zero.', 'INVALID_ORDER_TOTAL', 400);
    }

    const requestedByProduct = new Map<string, { qty: number; title?: string }>();
    for (const item of items) {
      const pid = String(item.product_id || '').trim();
      if (!pid) continue;
      const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
      const existing = requestedByProduct.get(pid);
      if (existing) {
        existing.qty += qty;
      } else {
        requestedByProduct.set(pid, { qty, title: item.title });
      }
    }

    const cleanIdemKey = orderData.idempotency_key ? String(orderData.idempotency_key).trim() : '';
    const now = new Date().toISOString();
    const matchedProducts: { product: Product; prevStock: number; prevStatus: Product['status']; nextStock: number }[] = [];

    sqlite.exec('BEGIN IMMEDIATE');
    try {
      // Phase 0: Atomic 1-to-1 Idempotency & Duplicate Check inside SQLite transaction lock
      if (cleanIdemKey) {
        const existingByKey = this.findOrderByIdempotencyKey(cleanIdemKey);
        if (existingByKey) {
          sqlite.exec('COMMIT');
          return { order: existingByKey, duplicatePrevented: true };
        }
      }

      if (orderData.id) {
        const existingById = this.findOrderById(orderData.id);
        if (existingById) {
          if (existingById.buyer_id === orderData.buyer_id) {
            sqlite.exec('COMMIT');
            return { order: existingById, duplicatePrevented: true };
          }
          // Generate fresh collision-free ID if same random ID happened to belong to another buyer
          orderData = {
            ...orderData,
            id: `#AR${Math.floor(10000000 + Math.random() * 90000000)}`,
          };
        }
      }

      const recentDup = this.findRecentDuplicateOrder({
        buyer_id: orderData.buyer_id,
        buyer_phone: orderData.buyer_phone,
        items: items.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
          selected_color: i.selected_color,
          selected_size: i.selected_size,
        })),
        total_amount: Number(orderData.total_amount || 0),
        windowMs: 20000,
      });
      if (recentDup) {
        sqlite.exec('COMMIT');
        return { order: recentDup, duplicatePrevented: true };
      }

      // Phase 1: Validate all requested items strictly BEFORE mutating anything
      for (const [pid, reqInfo] of requestedByProduct.entries()) {
        const prod = products.find((p) => p.id === pid);
        if (!prod) continue;

        if (prod.status === 'draft' || prod.status === 'archived') {
          throw new InventoryError(
            `"${prod.title}" is currently unavailable for purchase.`,
            'PRODUCT_UNAVAILABLE',
            400
          );
        }

        const currentStock = Math.max(0, Math.floor(Number(prod.stock || 0)));
        if (currentStock <= 0 || prod.status === 'out_of_stock') {
          throw new InventoryError(
            `"${prod.title}" is currently Out of Stock.`,
            'OUT_OF_STOCK',
            400
          );
        }

        if (reqInfo.qty > currentStock) {
          throw new InventoryError(
            `Only ${currentStock} unit${currentStock === 1 ? '' : 's'} remaining for "${prod.title}".`,
            'INSUFFICIENT_STOCK',
            400
          );
        }

        matchedProducts.push({
          product: prod,
          prevStock: prod.stock,
          prevStatus: prod.status,
          nextStock: Math.max(0, currentStock - reqInfo.qty),
        });
      }

      // Phase 1.5: Atomic coupon usage lock inside SQLite transaction
      const txCouponCode = String(orderData.coupon_code || (orderData as any).couponCode || '')
        .trim()
        .toUpperCase();
      if (txCouponCode) {
        const txUser = orderData.buyer_id ? this.findUserById(orderData.buyer_id) : undefined;
        const txValidation = this.validateCouponForUser({
          code: txCouponCode,
          user: txUser || {
            id: orderData.buyer_id,
            customer_id: orderData.buyer_customer_id,
            phone: orderData.buyer_phone,
          },
          buyerPhone: orderData.buyer_phone,
          items,
          subtotal: Number(orderData.total_product_price ?? orderData.total_amount ?? 0),
        });
        if (!txValidation.valid) {
          throw new InventoryError(
            txValidation.error || `Coupon "${txCouponCode}" cannot be applied.`,
            txValidation.code || 'COUPON_INVALID',
            400
          );
        }
      }

      // Phase 2: Deduct stock and auto-mark 'out_of_stock' if stock hits 0
      for (const entry of matchedProducts) {
        entry.product.stock = entry.nextStock;
        entry.product.updated_at = now;
        normalizeProductInventoryState(entry.product);
      }

      if (matchedProducts.length > 0) {
        saveProductsToDisk();
      }

      const createdOrder = this.createOrder(orderData);
      sqlite.exec('COMMIT');

      for (const entry of matchedProducts) {
        syncProductInventoryNotifications(entry.product, entry.prevStock, { source: 'auto' });
      }

      return { order: createdOrder, duplicatePrevented: false };
    } catch (err) {
      for (const entry of matchedProducts) {
        entry.product.stock = entry.prevStock;
        entry.product.status = entry.prevStatus;
      }
      try {
        sqlite.exec('ROLLBACK');
      } catch (_) {
        // Ignore rollback failure if already rolled back
      }
      throw err;
    }
  },

  createOrderWithInventory(orderData: Partial<Order>): Order {
    return this.createOrderWithInventoryStrict(orderData).order;
  },

  restoreOrderInventory(orderId: string): boolean {
    const order = this.findOrderById(orderId);
    if (!order || (order as any).stock_restored) return false;

    const items = Array.isArray(order.items) ? order.items : [];
    const now = new Date().toISOString();
    const restoredEntries: Array<{ product: Product; prevStock: number; prevStatus: Product['status'] }> = [];

    const changed = runInImmediateTransaction(() => {
      let productsChanged = false;
      try {
        for (const item of items) {
          const pid = String(item.product_id || '').trim();
          if (!pid) continue;
          const prod = products.find((p) => p.id === pid);
          if (!prod) continue;

          const prevStock = getProductStockCount(prod);
          const prevStatus = prod.status;
          const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
          prod.stock = prevStock + qty;
          prod.updated_at = now;
          normalizeProductInventoryState(prod);
          restoredEntries.push({ product: prod, prevStock, prevStatus });
          productsChanged = true;
        }

        (order as any).stock_restored = true;
        if (productsChanged) {
          saveProductsToDisk();
        }
        return productsChanged;
      } catch (err) {
        for (const entry of restoredEntries) {
          entry.product.stock = entry.prevStock;
          entry.product.status = entry.prevStatus;
        }
        (order as any).stock_restored = false;
        throw err;
      }
    });

    for (const entry of restoredEntries) {
      syncProductInventoryNotifications(entry.product, entry.prevStock, { source: 'auto' });
    }

    return changed;
  },

  updateOrder(orderId: string, updates: Partial<Order>): Order | undefined {
    if (!orderId) return undefined;
    const cleanId = String(orderId).trim();
    const withHash = cleanId.startsWith('#') ? cleanId : `#${cleanId}`;
    const withoutHash = cleanId.replace(/^#/, '');
    const decodedId = decodeURIComponent(cleanId);
    const order = orders.find(
      (o) =>
        o.id === cleanId ||
        o.id === withHash ||
        o.id === withoutHash ||
        o.id === decodedId ||
        o.id === `#${decodedId.replace(/^#/, '')}`
    );
    if (!order) return undefined;
    const prevStatus = String(order.status || '').toLowerCase();
    const prevHistory = { ...(order.status_history || {}) };
    Object.assign(order, updates);
    const now = new Date().toISOString();
    order.updated_at = now;

    const nextStatus = String(order.status || '').toLowerCase();
    order.status_history = {
      ordered_at: prevHistory.ordered_at || order.created_at || now,
      ...prevHistory,
      ...(updates.status_history || {}),
    };
    if (nextStatus && nextStatus !== prevStatus) {
      order.status_history[`${nextStatus}_at`] = order.status_history[`${nextStatus}_at`] || now;
      if (nextStatus === 'confirmed' && !order.status_history.confirmed_at) {
        order.status_history.confirmed_at = now;
      } else if (nextStatus === 'shipped' && !order.status_history.shipped_at) {
        order.status_history.shipped_at = now;
      } else if ((nextStatus === 'delivered' || nextStatus === 'completed') && !order.status_history.delivered_at) {
        order.status_history.delivered_at = now;
      } else if (nextStatus === 'cancelled' && !order.status_history.cancelled_at) {
        order.status_history.cancelled_at = now;
      } else if ((nextStatus === 'returned' || nextStatus === 'rto') && !order.status_history.returned_at) {
        order.status_history.returned_at = now;
      }
    }

    const shouldRestore =
      (nextStatus === 'cancelled' || nextStatus === 'returned' || nextStatus === 'rto') &&
      prevStatus !== 'cancelled' &&
      prevStatus !== 'returned' &&
      prevStatus !== 'rto';
    if (shouldRestore) {
      this.restoreOrderInventory(order.id);
    }
    saveOrdersToDisk();

    if (nextStatus && nextStatus !== prevStatus) {
      try {
        if (nextStatus === 'confirmed') {
          orderDeductionHooks.onOrderConfirmed?.(order.id);
        } else if (
          nextStatus === 'cancelled' ||
          nextStatus === 'rejected' ||
          nextStatus === 'returned' ||
          nextStatus === 'rto'
        ) {
          orderDeductionHooks.onOrderCancelled?.(order.id, `Order transitioned to ${nextStatus}`);
        } else if (nextStatus === 'delivered' || nextStatus === 'completed') {
          orderDeductionHooks.onOrderDelivered?.(order.id);
          orderDeductionHooks.onOrderStatusChanged?.(order.id, nextStatus, prevStatus);
        } else {
          orderDeductionHooks.onOrderStatusChanged?.(order.id, nextStatus, prevStatus);
        }
      } catch (hookErr) {
        console.error('Order deduction lifecycle hook error:', hookErr);
      }
    }

    return order;
  },

  updateOrderStatus(orderId: string, status: Order['status']): Order | undefined {
    const order = this.findOrderById(orderId);
    if (!order) return undefined;
    const prevStatus = String(order.status || '').toLowerCase();
    order.status = status;
    const now = new Date().toISOString();
    order.updated_at = now;
    if (!order.status_history) {
      order.status_history = { ordered_at: order.created_at || now };
    }
    const s = String(status || '').toLowerCase();
    order.status_history[`${s}_at`] = order.status_history[`${s}_at`] || now;
    if (s === 'confirmed') {
      order.status_history.confirmed_at = order.status_history.confirmed_at || now;
    } else if (s === 'processing' || s === 'packing' || s === 'import_processing') {
      order.status_history.processing_at = order.status_history.processing_at || now;
      if (s === 'packing') order.status_history.packing_at = order.status_history.packing_at || now;
      if (s === 'import_processing') order.status_history.import_processing_at = order.status_history.import_processing_at || now;
    } else if (s === 'shipped') {
      order.status_history.shipped_at = order.status_history.shipped_at || now;
    } else if (s === 'ready_for_shipment') {
      order.status_history.ready_for_shipment_at = order.status_history.ready_for_shipment_at || now;
    } else if (s === 'ready_for_bangladesh_delivery') {
      order.status_history.ready_for_bangladesh_delivery_at = order.status_history.ready_for_bangladesh_delivery_at || now;
    } else if (s === 'awaiting_bangladesh_shipment') {
      order.status_history.awaiting_bangladesh_shipment_at = order.status_history.awaiting_bangladesh_shipment_at || now;
    } else if (s === 'delivered' || s === 'completed') {
      order.status_history.delivered_at = order.status_history.delivered_at || now;
    } else if (s === 'cancelled' || s === 'rejected' || s === 'returned' || s === 'rto') {
      if (s === 'cancelled' || s === 'rejected') {
        order.status_history[`${s}_at`] = order.status_history[`${s}_at`] || now;
      } else {
        order.status_history.returned_at = order.status_history.returned_at || now;
      }
      if (
        (s === 'cancelled' || s === 'returned' || s === 'rto') &&
        prevStatus !== 'cancelled' &&
        prevStatus !== 'returned' &&
        prevStatus !== 'rto'
      ) {
        this.restoreOrderInventory(order.id);
      }
    }

    saveOrdersToDisk();

    try {
      // Automatic Deduction Lifecycle Hooks (ESM-safe registered callbacks)
      if (s === 'confirmed' && prevStatus !== 'confirmed') {
        orderDeductionHooks.onOrderConfirmed?.(order.id);
      } else if (s === 'cancelled' || s === 'rejected' || s === 'returned' || s === 'rto') {
        orderDeductionHooks.onOrderCancelled?.(order.id, `Order transitioned to ${s}`);
      } else if ((s === 'delivered' || s === 'completed') && prevStatus !== 'delivered' && prevStatus !== 'completed') {
        orderDeductionHooks.onOrderDelivered?.(order.id);
        orderDeductionHooks.onOrderStatusChanged?.(order.id, s, prevStatus);
      } else if (s !== prevStatus) {
        orderDeductionHooks.onOrderStatusChanged?.(order.id, s, prevStatus);
      }
    } catch (hookErr) {
      console.error('Order deduction lifecycle hook error:', hookErr);
    }

    return order;
  },

  getCommissionSettings() {
    if (!commissionSettings) {
      commissionSettings = {
        platform_commission_enabled: true,
        category_commission_enabled: true,
        seller_commission_enabled: true,
        retailer_commission_percent: 3.0,
        wholesaler_commission_percent: 2.0,
        importer_commission_percent: 1.5,
        cod_commission_percent: 2.0,
        cod_fee: 0,
        new_seller_commission_free_enabled: false,
        new_seller_commission_free_duration: 30,
        new_seller_commission_free_unit: 'days' as CommissionFreeDurationUnit,
        category_commissions: [
          { category_id: 'cat-fashion', category_name: 'Fashion & Apparel', category_commission_percent: 5.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-electronics', category_name: 'Electronics & Tech', category_commission_percent: 3.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-beauty', category_name: 'Cosmetics & Beauty', category_commission_percent: 7.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-home', category_name: 'Home & Living', category_commission_percent: 4.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-ceramics', category_name: 'Ceramics & Handcrafts', category_commission_percent: 6.0, is_active: true, updated_at: new Date().toISOString() },
        ],
        seller_commissions: [
          { seller_id: 'usr_demo_seller', seller_name: 'Elena Rostova', shop_id: 'RTL-10024', store_name: 'Artisan Haven Studio', business_type: 'Retailer', seller_commission_percent: 4.0, seller_commission_active: true, updated_at: new Date().toISOString() },
          { seller_id: 'usr_pending_seller_1', seller_name: 'Marcus Vance', shop_id: 'WHS-10085', store_name: 'GreenWorks Woodcraft', business_type: 'Wholesaler', seller_commission_percent: 2.0, seller_commission_active: true, updated_at: new Date().toISOString() },
        ],
        updated_at: new Date().toISOString(),
      };
      saveCommissionToDisk();
    } else {
      commissionSettings.new_seller_commission_free_enabled = Boolean(
        commissionSettings.new_seller_commission_free_enabled
      );
      commissionSettings.new_seller_commission_free_duration = normalizeCommissionFreeDuration(
        commissionSettings.new_seller_commission_free_duration,
        30
      );
      commissionSettings.new_seller_commission_free_unit = normalizeCommissionFreeUnit(
        commissionSettings.new_seller_commission_free_unit
      );
    }
    return commissionSettings;
  },

  updateCommissionSettings(newSettings: any) {
    const current = this.getCommissionSettings();
    const merged = {
      ...current,
      ...newSettings,
      new_seller_commission_free_enabled:
        newSettings?.new_seller_commission_free_enabled !== undefined
          ? Boolean(newSettings.new_seller_commission_free_enabled)
          : Boolean(current.new_seller_commission_free_enabled),
      new_seller_commission_free_duration:
        newSettings?.new_seller_commission_free_duration !== undefined
          ? normalizeCommissionFreeDuration(newSettings.new_seller_commission_free_duration, 30)
          : normalizeCommissionFreeDuration(current.new_seller_commission_free_duration, 30),
      new_seller_commission_free_unit:
        newSettings?.new_seller_commission_free_unit !== undefined
          ? normalizeCommissionFreeUnit(newSettings.new_seller_commission_free_unit)
          : normalizeCommissionFreeUnit(current.new_seller_commission_free_unit),
      updated_at: new Date().toISOString(),
    };
    commissionSettings = merged;
    saveCommissionToDisk();
    return commissionSettings;
  },

  recordActivityLog(entry: {
    action: string;
    category?: string;
    actor_id?: string;
    actor_name?: string;
    actor_email?: string;
    actor_role?: string;
    ip?: string;
    status?: 'success' | 'pending' | 'failed';
    details: string;
    metadata?: Record<string, unknown>;
  }) {
    const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = new Date().toISOString();
    sqlite
      .prepare(
        `INSERT INTO activity_logs (
          id, action, category, actor_id, actor_name, actor_email, actor_role, ip, status, details, metadata, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        entry.action,
        entry.category || 'system',
        entry.actor_id || null,
        entry.actor_name || null,
        entry.actor_email || null,
        entry.actor_role || null,
        entry.ip || '127.0.0.1',
        entry.status || 'success',
        entry.details,
        entry.metadata ? JSON.stringify(entry.metadata) : null,
        createdAt
      );
    return {
      id,
      action: entry.action,
      category: entry.category || 'system',
      user: entry.actor_email || entry.actor_name || 'system',
      actor_id: entry.actor_id,
      actor_name: entry.actor_name,
      actor_role: entry.actor_role,
      ip: entry.ip || '127.0.0.1',
      status: entry.status || 'success',
      details: entry.details,
      metadata: entry.metadata || null,
      timestamp: createdAt,
      created_at: createdAt,
    };
  },

  getActivityLogs(options?: { category?: string; limit?: number }) {
    const limit = Math.min(500, Math.max(1, Number(options?.limit || 100)));
    const rows = options?.category
      ? (sqlite
          .prepare('SELECT * FROM activity_logs WHERE category = ? ORDER BY created_at DESC LIMIT ?')
          .all(options.category, limit) as any[])
      : (sqlite
          .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?')
          .all(limit) as any[]);

    return rows.map((r) => {
      let parsedMeta: any = null;
      if (typeof r.metadata === 'string' && r.metadata) {
        try {
          parsedMeta = JSON.parse(r.metadata);
        } catch {
          parsedMeta = null;
        }
      }
      return {
        id: r.id,
        action: r.action,
        category: r.category,
        user: r.actor_email || r.actor_name || 'system',
        actor_id: r.actor_id || undefined,
        actor_name: r.actor_name || undefined,
        actor_email: r.actor_email || undefined,
        actor_role: r.actor_role || undefined,
        ip: r.ip || '127.0.0.1',
        status: r.status || 'success',
        details: r.details,
        metadata: parsedMeta,
        timestamp: r.created_at,
        created_at: r.created_at,
      };
    });
  },

  // ==========================================
  // COUPON & PROMOTIONAL VOUCHER MANAGEMENT
  // ==========================================
  getAllCoupons(): Coupon[] {
    const todayStr = new Date().toISOString().split('T')[0];
    return coupons.map((c) => {
      const isFirstOrder = Boolean(c.first_order_only || c.firstOrderOnly);
      const isExpiredByDate = !isFirstOrder && Boolean(c.expiry_date && todayStr > c.expiry_date);
      let computedStatus: 'active' | 'inactive' | 'expired' = c.status || 'active';
      if (isExpiredByDate && computedStatus !== 'inactive') {
        computedStatus = 'expired';
      } else if (isFirstOrder && computedStatus === 'expired') {
        computedStatus = 'active';
      }
      const rawDeadline =
        c.popup_deadline_hours !== undefined && c.popup_deadline_hours !== null
          ? Number(c.popup_deadline_hours)
          : c.popupDeadlineHours !== undefined && c.popupDeadlineHours !== null
          ? Number(c.popupDeadlineHours)
          : undefined;
      return {
        ...c,
        id: c.id,
        code: c.code.trim().toUpperCase(),
        discountType: c.discount_type || c.discountType || 'percentage',
        discount_type: c.discount_type || c.discountType || 'percentage',
        value: Number(c.value || 0),
        firstOrderOnly: isFirstOrder,
        first_order_only: isFirstOrder,
        giftableSystem: false,
        giftable_system: false,
        intentionStrategy: c.intention_strategy || c.intentionStrategy || 'Manual Usage',
        intention_strategy: c.intention_strategy || c.intentionStrategy || 'Manual Usage',
        fundedBy: c.funded_by || c.fundedBy || 'Admin (Platform)',
        funded_by: c.funded_by || c.fundedBy || 'platform',
        sellerType: c.seller_type || c.sellerType || 'All Merchants',
        seller_type: c.seller_type || c.sellerType || 'All Merchants',
        categoryRestriction: c.category_restriction || c.categoryRestriction || 'All Categories',
        category_restriction: c.category_restriction || c.categoryRestriction || 'All Categories',
        minPurchase: Number(c.min_purchase ?? c.minPurchase ?? 0),
        min_purchase: Number(c.min_purchase ?? c.minPurchase ?? 0),
        maxDiscount: c.max_discount !== undefined && c.max_discount !== null ? Number(c.max_discount) : (c.maxDiscount !== undefined && c.maxDiscount !== null ? Number(c.maxDiscount) : undefined),
        max_discount: c.max_discount !== undefined && c.max_discount !== null ? Number(c.max_discount) : (c.maxDiscount !== undefined && c.maxDiscount !== null ? Number(c.maxDiscount) : undefined),
        totalUsageLimit: Number(c.total_usage_limit ?? c.totalUsageLimit ?? 1000),
        total_usage_limit: Number(c.total_usage_limit ?? c.totalUsageLimit ?? 1000),
        perUserLimit: 1,
        per_user_limit: 1,
        startDate: isFirstOrder ? '' : (c.start_date || c.startDate || todayStr),
        start_date: isFirstOrder ? '' : (c.start_date || c.startDate || todayStr),
        expiryDate: isFirstOrder ? '' : (c.expiry_date || c.expiryDate || ''),
        expiry_date: isFirstOrder ? '' : (c.expiry_date || c.expiryDate || ''),
        popupDeadlineHours: rawDeadline !== undefined ? rawDeadline : (isFirstOrder ? 24 : undefined),
        popup_deadline_hours: rawDeadline !== undefined ? rawDeadline : (isFirstOrder ? 24 : undefined),
        promoteBannerPopup: Boolean(c.promote_banner_popup || c.promoteBannerPopup),
        promote_banner_popup: Boolean(c.promote_banner_popup || c.promoteBannerPopup),
        bannerImage: c.banner_image || c.bannerImage || '',
        banner_image: c.banner_image || c.bannerImage || '',
        status: computedStatus,
        timesUsed: Number(c.times_used ?? c.timesUsed ?? 0),
        times_used: Number(c.times_used ?? c.timesUsed ?? 0),
        created_at: c.created_at || new Date().toISOString(),
        updated_at: c.updated_at || new Date().toISOString(),
      };
    });
  },

  findCouponById(id: string): Coupon | undefined {
    const all = this.getAllCoupons();
    return all.find((c) => c.id === id);
  },

  findCouponByCode(code: string): Coupon | undefined {
    if (!code) return undefined;
    const clean = code.trim().toUpperCase();
    const all = this.getAllCoupons();
    return all.find((c) => c.code.trim().toUpperCase() === clean);
  },

  findActiveFirstOrderCoupon(excludeId?: string): Coupon | undefined {
    const all = this.getAllCoupons();
    return all.find(
      (c) =>
        c.id !== excludeId &&
        Boolean(c.first_order_only || c.firstOrderOnly) &&
        c.status === 'active'
    );
  },

  createCoupon(data: Partial<Coupon>): Coupon {
    const cleanCode = (data.code || '').trim().toUpperCase();
    const id = data.id || `cpn_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const isFirstOrder = Boolean(data.first_order_only || data.firstOrderOnly);
    let resolvedStatus: 'active' | 'inactive' | 'expired' = (data.status as any) || 'active';
    if (isFirstOrder && resolvedStatus === 'expired') {
      resolvedStatus = 'active';
    }
    if (isFirstOrder && resolvedStatus === 'active') {
      const conflict = this.findActiveFirstOrderCoupon();
      if (conflict) {
        const err = new Error(
          `Cannot enable First Order Only: active coupon "${conflict.code}" already has First Order Only enabled. Turn off First Order Only on "${conflict.code}" or set it to Inactive first.`
        ) as Error & { status?: number; code?: string };
        err.status = 409;
        err.code = 'ACTIVE_FIRST_ORDER_EXISTS';
        throw err;
      }
    }
    const rawDeadline =
      data.popup_deadline_hours !== undefined && data.popup_deadline_hours !== null
        ? Number(data.popup_deadline_hours)
        : data.popupDeadlineHours !== undefined && data.popupDeadlineHours !== null
        ? Number(data.popupDeadlineHours)
        : undefined;
    const startDate = isFirstOrder ? '' : (data.start_date || data.startDate || now.split('T')[0]);
    const expiryDate = isFirstOrder
      ? ''
      : (data.expiry_date || data.expiryDate || new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0]);
    const promoteBanner = Boolean(data.promote_banner_popup || data.promoteBannerPopup);

    const newCoupon: Coupon = {
      id,
      code: cleanCode,
      discount_type: (data.discount_type || data.discountType || 'percentage') as any,
      discountType: (data.discount_type || data.discountType || 'percentage') as any,
      value: Number(data.value || 0),
      first_order_only: isFirstOrder,
      firstOrderOnly: isFirstOrder,
      giftable_system: false,
      giftableSystem: false,
      intention_strategy: data.intention_strategy || data.intentionStrategy || 'Manual Usage',
      intentionStrategy: data.intention_strategy || data.intentionStrategy || 'Manual Usage',
      funded_by: data.funded_by || data.fundedBy || 'platform',
      fundedBy: data.funded_by || data.fundedBy || 'Admin (Platform)',
      seller_type: data.seller_type || data.sellerType || 'All Merchants',
      sellerType: data.seller_type || data.sellerType || 'All Merchants',
      category_restriction: data.category_restriction || data.categoryRestriction || 'All Categories',
      categoryRestriction: data.category_restriction || data.categoryRestriction || 'All Categories',
      min_purchase: Number(data.min_purchase ?? data.minPurchase ?? 0),
      minPurchase: Number(data.min_purchase ?? data.minPurchase ?? 0),
      max_discount: data.max_discount !== undefined && data.max_discount !== null ? Number(data.max_discount) : (data.maxDiscount !== undefined && data.maxDiscount !== null ? Number(data.maxDiscount) : undefined),
      maxDiscount: data.max_discount !== undefined && data.max_discount !== null ? Number(data.max_discount) : (data.maxDiscount !== undefined && data.maxDiscount !== null ? Number(data.maxDiscount) : undefined),
      total_usage_limit: Number(data.total_usage_limit ?? data.totalUsageLimit ?? 100),
      totalUsageLimit: Number(data.total_usage_limit ?? data.totalUsageLimit ?? 100),
      per_user_limit: 1,
      perUserLimit: 1,
      start_date: startDate,
      startDate,
      expiry_date: expiryDate,
      expiryDate,
      popup_deadline_hours: rawDeadline !== undefined ? Math.max(1, rawDeadline) : (isFirstOrder ? 24 : undefined),
      popupDeadlineHours: rawDeadline !== undefined ? Math.max(1, rawDeadline) : (isFirstOrder ? 24 : undefined),
      promote_banner_popup: promoteBanner,
      promoteBannerPopup: promoteBanner,
      banner_image: data.banner_image || data.bannerImage || '',
      bannerImage: data.banner_image || data.bannerImage || '',
      status: resolvedStatus,
      times_used: 0,
      timesUsed: 0,
      created_at: now,
      updated_at: now,
    };
    coupons.unshift(newCoupon);
    saveCouponsToDisk();
    return newCoupon;
  },

  updateCoupon(id: string, updates: Partial<Coupon>): Coupon | undefined {
    const idx = coupons.findIndex((c) => c.id === id);
    if (idx === -1) return undefined;
    const existing = coupons[idx];
    const nextFirstOrder =
      updates.first_order_only !== undefined
        ? Boolean(updates.first_order_only)
        : updates.firstOrderOnly !== undefined
        ? Boolean(updates.firstOrderOnly)
        : Boolean(existing.first_order_only || existing.firstOrderOnly);
    const nextPromoteBanner =
      updates.promote_banner_popup !== undefined
        ? Boolean(updates.promote_banner_popup)
        : updates.promoteBannerPopup !== undefined
        ? Boolean(updates.promoteBannerPopup)
        : Boolean(existing.promote_banner_popup || existing.promoteBannerPopup);
    const nextStartDate = nextFirstOrder
      ? ''
      : (updates.start_date ?? updates.startDate ?? existing.start_date ?? existing.startDate ?? new Date().toISOString().split('T')[0]);
    const nextExpiryDate = nextFirstOrder
      ? ''
      : (updates.expiry_date ?? updates.expiryDate ?? existing.expiry_date ?? existing.expiryDate ?? '');
    const nextStatus =
      nextFirstOrder && (updates.status || existing.status) === 'expired'
        ? 'active'
        : ((updates.status ?? existing.status) as any);

    if (nextFirstOrder && nextStatus === 'active') {
      const conflict = this.findActiveFirstOrderCoupon(id);
      if (conflict) {
        const err = new Error(
          `Cannot save active First Order Only coupon: active coupon "${conflict.code}" already has First Order Only enabled. Turn off First Order Only on "${conflict.code}" or set it to Inactive first.`
        ) as Error & { status?: number; code?: string };
        err.status = 409;
        err.code = 'ACTIVE_FIRST_ORDER_EXISTS';
        throw err;
      }
    }

    const updated: Coupon = {
      ...existing,
      ...updates,
      code: updates.code ? updates.code.trim().toUpperCase() : existing.code,
      first_order_only: nextFirstOrder,
      firstOrderOnly: nextFirstOrder,
      giftable_system: false,
      giftableSystem: false,
      per_user_limit: 1,
      perUserLimit: 1,
      start_date: nextStartDate,
      startDate: nextStartDate,
      expiry_date: nextExpiryDate,
      expiryDate: nextExpiryDate,
      promote_banner_popup: nextPromoteBanner,
      promoteBannerPopup: nextPromoteBanner,
      status: nextStatus,
      created_at: existing.created_at,
      updated_at: new Date().toISOString(),
    };
    coupons[idx] = updated;
    saveCouponsToDisk();
    return this.findCouponById(id) || updated;
  },

  toggleCouponStatus(id: string): Coupon | undefined {
    const idx = coupons.findIndex((c) => c.id === id);
    if (idx === -1) return undefined;
    const existing = coupons[idx];
    const newStatus = existing.status === 'active' ? 'inactive' : 'active';
    const isFirstOrder = Boolean(existing.first_order_only || existing.firstOrderOnly);
    if (newStatus === 'active' && isFirstOrder) {
      const conflict = this.findActiveFirstOrderCoupon(id);
      if (conflict) {
        const err = new Error(
          `Cannot activate "${existing.code}": active coupon "${conflict.code}" already has First Order Only enabled. Turn off First Order Only on "${conflict.code}" or set it to Inactive first.`
        ) as Error & { status?: number; code?: string };
        err.status = 409;
        err.code = 'ACTIVE_FIRST_ORDER_EXISTS';
        throw err;
      }
    }
    existing.status = newStatus;
    existing.updated_at = new Date().toISOString();
    saveCouponsToDisk();
    return this.findCouponById(id) || existing;
  },

  deleteCoupon(id: string): boolean {
    const idx = coupons.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    coupons.splice(idx, 1);
    try {
      sqlite.prepare('DELETE FROM coupons WHERE id = ?').run(id);
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(COUPONS_FILE, JSON.stringify(coupons, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error deleting coupon from SQLite & disk:', err);
    }
    return true;
  },

  recordCouponUsage(code: string): boolean {
    const clean = code.trim().toUpperCase();
    const c = coupons.find((cp) => cp.code.trim().toUpperCase() === clean);
    if (c) {
      c.times_used = (c.times_used || c.timesUsed || 0) + 1;
      c.timesUsed = c.times_used;
      c.updated_at = new Date().toISOString();
      saveCouponsToDisk();
      return true;
    }
    return false;
  },

  hasUserPlacedPriorOrder(params: {
    userId?: string;
    customerId?: string;
    phone?: string;
    buyerPhone?: string;
  }): boolean {
    const cleanPhone = (p?: string) => String(p || '').replace(/[\s-]/g, '').trim();
    const userPhone = cleanPhone(params.phone);
    const reqPhone = cleanPhone(params.buyerPhone);
    return orders.some((o: any) => {
      const status = String(o.status || '').toLowerCase();
      if (status === 'cancelled') return false;
      const oPhone = cleanPhone(o.buyer_phone);
      const oSender = cleanPhone(o.sender_number);
      return Boolean(
        (params.userId && o.buyer_id === params.userId) ||
          (params.customerId && o.buyer_customer_id === params.customerId) ||
          (userPhone && (oPhone === userPhone || oSender === userPhone)) ||
          (reqPhone && (oPhone === reqPhone || oSender === reqPhone))
      );
    });
  },

  hasUserUsedCoupon(params: {
    code: string;
    userId?: string;
    customerId?: string;
    phone?: string;
    buyerPhone?: string;
  }): boolean {
    const cleanCode = String(params.code || '').trim().toUpperCase();
    if (!cleanCode) return false;
    const cleanPhone = (p?: string) => String(p || '').replace(/[\s-]/g, '').trim();
    const userPhone = cleanPhone(params.phone);
    const reqPhone = cleanPhone(params.buyerPhone);
    return orders.some((o: any) => {
      const status = String(o.status || '').toLowerCase();
      if (status === 'cancelled') return false;
      const oCode = String(o.coupon_code || o.couponCode || '').trim().toUpperCase();
      if (oCode !== cleanCode) return false;
      const oPhone = cleanPhone(o.buyer_phone);
      const oSender = cleanPhone(o.sender_number);
      return Boolean(
        (params.userId && o.buyer_id === params.userId) ||
          (params.customerId && o.buyer_customer_id === params.customerId) ||
          (userPhone && (oPhone === userPhone || oSender === userPhone)) ||
          (reqPhone && (oPhone === reqPhone || oSender === reqPhone))
      );
    });
  },

  validateCouponForUser(params: {
    code: string;
    user?: Partial<User> | null;
    buyerPhone?: string;
    items?: any[];
    subtotal?: number;
  }): {
    valid: boolean;
    coupon?: Coupon;
    discountAmount: number;
    isFreeShipping: boolean;
    error?: string;
    code?: string;
  } {
    const cleanCode = String(params.code || '').trim().toUpperCase();
    if (!cleanCode) {
      return { valid: false, discountAmount: 0, isFreeShipping: false, error: 'Coupon code is required.', code: 'COUPON_REQUIRED' };
    }

    const couponObj = this.findCouponByCode(cleanCode);
    if (!couponObj) {
      return {
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        error: `Coupon "${cleanCode}" does not exist or has been deleted.`,
        code: 'COUPON_NOT_FOUND',
      };
    }

    if (couponObj.status === 'inactive') {
      return {
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        error: `Coupon "${cleanCode}" is currently inactive. No discount or free shipping applies.`,
        code: 'COUPON_INACTIVE',
      };
    }

    const isFirstOrder = Boolean(couponObj.first_order_only || couponObj.firstOrderOnly);
    const todayDateStr = new Date().toISOString().split('T')[0];

    if (!isFirstOrder) {
      if (couponObj.status === 'expired' || (couponObj.expiryDate && todayDateStr > couponObj.expiryDate)) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" has expired.`,
          code: 'COUPON_EXPIRED',
        };
      }
      if (couponObj.startDate && todayDateStr < couponObj.startDate) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" is not active yet (Starts on ${couponObj.startDate}).`,
          code: 'COUPON_NOT_STARTED',
        };
      }
    }

    const totalLimit = Number(couponObj.total_usage_limit ?? couponObj.totalUsageLimit ?? 0);
    const timesUsed = Number(couponObj.times_used ?? couponObj.timesUsed ?? 0);
    if (totalLimit > 0 && timesUsed >= totalLimit) {
      return {
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        error: `Coupon "${cleanCode}" total usage limit (${totalLimit}) has been reached.`,
        code: 'COUPON_USAGE_LIMIT_REACHED',
      };
    }

    const authUser = params.user;
    if (authUser) {
      if (
        this.hasUserUsedCoupon({
          code: cleanCode,
          userId: authUser.id,
          customerId: authUser.customer_id,
          phone: authUser.phone,
          buyerPhone: params.buyerPhone,
        })
      ) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" has already been redeemed on this account (max 1 use per account).`,
          code: 'COUPON_ALREADY_USED',
        };
      }
    }

    if (isFirstOrder) {
      if (!authUser || !authUser.created_at) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" is valid for eligible new customer accounts only.`,
          code: 'FIRST_ORDER_ACCOUNT_REQUIRED',
        };
      }

      const userJoinTime = new Date(authUser.created_at).getTime();
      const couponCreatedTime = new Date(couponObj.created_at).getTime();
      if (!Number.isFinite(userJoinTime) || !Number.isFinite(couponCreatedTime) || userJoinTime < couponCreatedTime) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" is only eligible for new accounts created after this promotion launched.`,
          code: 'ACCOUNT_CREATED_BEFORE_COUPON',
        };
      }

      if (
        this.hasUserPlacedPriorOrder({
          userId: authUser.id,
          customerId: authUser.customer_id,
          phone: authUser.phone,
          buyerPhone: params.buyerPhone,
        })
      ) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" is valid for new customers on their first order only.`,
          code: 'FIRST_ORDER_ONLY',
        };
      }

      const deadlineHours = Number(couponObj.popup_deadline_hours ?? couponObj.popupDeadlineHours ?? 0);
      if (deadlineHours > 0) {
        const expiresAtMs = userJoinTime + deadlineHours * 3600 * 1000;
        if (Date.now() > expiresAtMs) {
          return {
            valid: false,
            discountAmount: 0,
            isFreeShipping: false,
            error: `Coupon "${cleanCode}" offer validity window (${deadlineHours} hours) has expired.`,
            code: 'OFFER_WINDOW_EXPIRED',
          };
        }
      }
    }

    const restriction = String(couponObj.category_restriction || couponObj.categoryRestriction || 'All Categories').trim();
    const items = Array.isArray(params.items) ? params.items : [];
    if (restriction && restriction.toLowerCase() !== 'all categories' && items.length > 0) {
      const targetCategory = restriction.toLowerCase();
      const allItemsMatch = items.every((rawItem: any) => {
        const prod = rawItem?.product || rawItem;
        const pid = String(prod?.id || rawItem?.product_id || '').trim();
        const dbProd = pid ? products.find((p) => p.id === pid) : undefined;
        const itemCategory = String(
          dbProd?.category ||
            rawItem?.category ||
            rawItem?.category_name ||
            prod?.category ||
            prod?.category_name ||
            ''
        )
          .trim()
          .toLowerCase();
        return Boolean(itemCategory && itemCategory === targetCategory);
      });

      if (!allItemsMatch) {
        return {
          valid: false,
          discountAmount: 0,
          isFreeShipping: false,
          error: `Coupon "${cleanCode}" requires all items in your cart to belong to the ${restriction} category.`,
          code: 'CATEGORY_MISMATCH',
        };
      }
    }

    const subtotal = Number(params.subtotal ?? 0);
    const minPurchase = Number(couponObj.min_purchase ?? couponObj.minPurchase ?? 0);
    if (minPurchase > 0 && subtotal < minPurchase) {
      return {
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        error: `Coupon "${cleanCode}" requires minimum order subtotal of ৳${minPurchase.toLocaleString()}.`,
        code: 'MIN_PURCHASE_NOT_MET',
      };
    }

    let discountAmount = 0;
    let isFreeShipping = false;
    const dType = String(couponObj.discount_type || couponObj.discountType || 'percentage');
    const cVal = Number(couponObj.value || 0);
    const maxDisc = Number(couponObj.max_discount ?? couponObj.maxDiscount ?? 0);

    if (dType === 'free_shipping') {
      isFreeShipping = true;
    } else if (dType === 'percentage') {
      let disc = Math.round((subtotal * cVal) / 100);
      if (maxDisc > 0 && disc > maxDisc) disc = maxDisc;
      discountAmount = Math.max(0, disc);
    } else if (dType === 'fixed') {
      discountAmount = Math.max(0, Math.min(subtotal, cVal));
    }

    return {
      valid: true,
      coupon: couponObj,
      discountAmount,
      isFreeShipping,
    };
  },

  // ==========================================
  // SUPPORT TICKET MANAGEMENT
  // ==========================================
  getAllTickets(): Ticket[] {
    return tickets;
  },

  createTicket(data: Partial<Ticket>): Ticket {
    const id = `tkt_${Date.now()}`;
    const now = new Date().toISOString();
    const finalSubject = (data.subject || data.title || '').trim();
    const finalMessage = (data.message || (data as any).description || '').trim();
    const newTicket: Ticket = {
      id,
      user_id: data.user_id!,
      user_name: data.user_name!,
      user_email: data.user_email!,
      subject: finalSubject,
      title: finalSubject,
      category: data.category || 'General',
      message: finalMessage,
      attachment_url: data.attachment_url,
      status: 'pending',
      created_at: now,
      updated_at: now,
    };
    tickets.unshift(newTicket);
    saveTicketsToDisk();
    return newTicket;
  },

  updateTicketStatus(id: string, status: string): Ticket | undefined {
    const t = tickets.find((t) => t.id === id);
    if (!t) return undefined;
    t.status = status;
    t.updated_at = new Date().toISOString();
    saveTicketsToDisk();
    return t;
  },

  deleteTicket(id: string): boolean {
    const idx = tickets.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    tickets.splice(idx, 1);
    saveTicketsToDisk();
    return true;
  },

  getAllPosts(options?: {
    status?: 'all' | 'published' | 'unpublished';
    includeUnpublished?: boolean;
  }) {
    const requestedStatus = options?.status;
    const includeUnpublished = Boolean(options?.includeUnpublished);
    const allPosts: any[] = [];

    for (const u of users) {
      if (Array.isArray(u.posts)) {
        for (const p of u.posts) {
          if (!p || typeof p !== 'object') continue;
          const normalizedStatus: 'published' | 'unpublished' =
            String(p.status || '').toLowerCase() === 'unpublished' || p.is_hidden === true
              ? 'unpublished'
              : 'published';

          if (requestedStatus === 'published' && normalizedStatus !== 'published') {
            continue;
          }
          if (requestedStatus === 'unpublished' && normalizedStatus !== 'unpublished') {
            continue;
          }
          if (!requestedStatus && !includeUnpublished && normalizedStatus !== 'published') {
            continue;
          }

          allPosts.push({
            ...p,
            id: String(p.id),
            status: normalizedStatus,
            is_pinned: Boolean(p.is_pinned),
            author_id: u.id,
            author_name: u.name,
            author_email: u.email,
            author_avatar: u.avatar || '',
            author_role: u.role,
            author_store_name: u.store_name || '',
            author_seller_status: u.seller_status || '',
            author_is_locked: Boolean(u.is_locked),
          });
        }
      }
    }

    return allPosts.sort((a, b) => {
      if (Boolean(a.is_pinned) !== Boolean(b.is_pinned)) {
        return a.is_pinned ? -1 : 1;
      }
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });
  },

  findPostById(postId: string) {
    const targetId = String(postId);
    for (const u of users) {
      if (Array.isArray(u.posts)) {
        const idx = u.posts.findIndex((p: any) => p && String(p.id) === targetId);
        if (idx !== -1) {
          const p = u.posts[idx];
          const normalizedStatus: 'published' | 'unpublished' =
            String(p.status || '').toLowerCase() === 'unpublished' || p.is_hidden === true
              ? 'unpublished'
              : 'published';
          return {
            user: u,
            index: idx,
            post: {
              ...p,
              id: String(p.id),
              status: normalizedStatus,
              is_pinned: Boolean(p.is_pinned),
              author_id: u.id,
              author_name: u.name,
              author_email: u.email,
              author_avatar: u.avatar || '',
              author_role: u.role,
              author_store_name: u.store_name || '',
            },
          };
        }
      }
    }
    return null;
  },

  updatePostModeration(
    postId: string,
    updates: {
      status?: 'published' | 'unpublished';
      moderation_status?: 'published' | 'removed' | 'suspended';
      is_pinned?: boolean;
    }
  ) {
    const found = this.findPostById(postId);
    if (!found) return null;

    const existingPosts = Array.isArray(found.user.posts) ? [...found.user.posts] : [];
    const current = existingPosts[found.index];
    const now = new Date().toISOString();

    const nextModerationStatus =
      updates.moderation_status !== undefined
        ? updates.moderation_status
        : updates.status === 'published'
        ? 'published'
        : updates.status === 'unpublished'
        ? current.moderation_status === 'suspended'
          ? 'suspended'
          : 'removed'
        : current.moderation_status ||
          (String(current.status || '').toLowerCase() === 'unpublished' || current.is_hidden === true
            ? 'removed'
            : 'published');

    const nextStatus: 'published' | 'unpublished' =
      updates.status !== undefined
        ? updates.status
        : nextModerationStatus === 'published'
        ? 'published'
        : 'unpublished';

    const nextPinned =
      updates.is_pinned !== undefined ? Boolean(updates.is_pinned) : Boolean(current.is_pinned);

    const updatedRawPost = {
      ...current,
      status: nextStatus,
      moderation_status: nextModerationStatus,
      is_hidden: nextStatus === 'unpublished',
      is_pinned: nextPinned,
      moderated_at: now,
      updated_at: now,
    };

    existingPosts[found.index] = updatedRawPost;
    this.updateUser(found.user.id, { posts: existingPosts });

    try {
      sqlite
        .prepare(
          `UPDATE feed_posts
           SET status = ?, moderation_status = ?, is_pinned = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(nextStatus, nextModerationStatus, nextPinned ? 1 : 0, now, String(postId));
    } catch {}

    return {
      ...updatedRawPost,
      id: String(updatedRawPost.id),
      author_id: found.user.id,
      author_name: found.user.name,
      author_email: found.user.email,
      author_avatar: found.user.avatar || '',
      author_role: found.user.role,
      author_store_name: found.user.store_name || '',
    };
  },

  deleteFeedPost(postId: string): boolean {
    const found = this.findPostById(postId);
    if (!found) return false;

    const existingPosts = Array.isArray(found.user.posts) ? [...found.user.posts] : [];
    existingPosts.splice(found.index, 1);
    this.updateUser(found.user.id, { posts: existingPosts });

    try {
      sqlite.prepare('DELETE FROM feed_posts WHERE id = ?').run(String(postId));
      sqlite.prepare('DELETE FROM feed_reactions WHERE post_id = ?').run(String(postId));
      sqlite.prepare('DELETE FROM feed_saves WHERE post_id = ?').run(String(postId));
      sqlite.prepare('DELETE FROM feed_shares WHERE post_id = ?').run(String(postId));
      sqlite.prepare('DELETE FROM feed_hides WHERE post_id = ?').run(String(postId));
      sqlite.prepare('DELETE FROM feed_impressions WHERE post_id = ?').run(String(postId));
    } catch {}

    return true;
  },

  // ==========================================
  // SELLER WITHDRAWAL REQUEST MANAGEMENT
  // ==========================================
  getSellerWithdrawals(sellerId: string): SellerWithdrawal[] {
    return sellerWithdrawals
      .filter((w) => w.seller_id === sellerId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  },

  getAllSellerWithdrawals(): SellerWithdrawal[] {
    const userMap = new Map(users.map((u) => [u.id, u]));
    return [...sellerWithdrawals]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((w) => {
        const seller = userMap.get(w.seller_id);
        return {
          ...w,
          store_name: seller?.store_name || w.store_name || w.seller_name || seller?.name || 'Seller Store',
          seller_name: seller?.store_name || seller?.name || w.seller_name,
          seller_email: seller?.email || w.seller_email || '',
          shop_id: seller?.shop_id || w.shop_id || w.seller_id,
        };
      });
  },

  executeSellerWithdrawalTransaction(params: {
    sellerId: string;
    amount: number;
    availableNetRevenue: number;
    paymentMethod: any;
    note?: string;
  }): { success: boolean; error?: string; withdrawal?: SellerWithdrawal; withdrawnAmount?: number; currentAmount?: number } {
    const sellerIndex = users.findIndex((u) => u.id === params.sellerId);
    if (sellerIndex === -1) {
      return { success: false, error: 'Seller account not found.' };
    }

    const seller = users[sellerIndex];
    const requestedAmount = Math.round(Number(params.amount) * 100) / 100;
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      return { success: false, error: 'Withdrawal amount must be greater than zero.' };
    }

    const previousWithdrawn = Number(seller.withdrawn_amount || 0);
    let totalDeductionsPaid = 0;
    let totalOutstanding = 0;
    try {
      const dedRow = sqlite
        .prepare('SELECT total_outstanding, total_deducted_amount, total_adjusted_amount FROM seller_outstanding_balances WHERE seller_id = ?')
        .get(params.sellerId) as { total_outstanding?: number; total_deducted_amount?: number; total_adjusted_amount?: number } | undefined;
      if (dedRow) {
        totalOutstanding = Number(dedRow.total_outstanding || 0);
        totalDeductionsPaid = Math.round((Number(dedRow.total_deducted_amount || 0) + Number(dedRow.total_adjusted_amount || 0)) * 100) / 100;
      }
    } catch {}

    if (totalOutstanding > 0) {
      return {
        success: false,
        error: `Withdrawal blocked: you have ৳${totalOutstanding.toLocaleString()} in outstanding deductions that will be adjusted automatically from upcoming delivered earnings.`,
      };
    }

    const availableBalance = Math.max(0, Math.round((Number(params.availableNetRevenue || 0) - previousWithdrawn - totalDeductionsPaid) * 100) / 100);

    if (requestedAmount > availableBalance) {
      return {
        success: false,
        error: `Requested amount (৳${requestedAmount.toLocaleString()}) exceeds your available balance (৳${availableBalance.toLocaleString()}).`,
      };
    }

    const now = new Date().toISOString();
    const pm = params.paymentMethod || {};
    const provider = String(pm.provider || pm.type || 'bKash').trim();
    const accountNumber = String(pm.account_number || pm.number || '').trim();

    const newWithdrawal: SellerWithdrawal = {
      id: `wd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      request_code: generateWithdrawalRequestCode(),
      seller_id: seller.id,
      store_name: seller.store_name || seller.name,
      seller_name: seller.store_name || seller.name,
      seller_email: seller.email,
      shop_id: seller.shop_id,
      amount: requestedAmount,
      status: 'pending',
      payment_method_id: String(pm.id || ''),
      payment_provider: provider,
      account_type: pm.account_type || undefined,
      account_number: accountNumber,
      account_holder_name: pm.account_holder_name || undefined,
      bank_name: pm.bank_name || undefined,
      branch_name: pm.branch_name || undefined,
      routing_code: pm.routing_code || undefined,
      note: params.note ? String(params.note).trim() : undefined,
      created_at: now,
      updated_at: now,
    };

    const newWithdrawnAmount = Math.round((previousWithdrawn + requestedAmount) * 100) / 100;
    const newCurrentAmount = Math.max(0, Math.round((Number(params.availableNetRevenue || 0) - newWithdrawnAmount - totalDeductionsPaid) * 100) / 100);

    // Atomic SQLite transaction updating both user balance and inserting withdrawal record
    try {
      sqlite.exec('BEGIN IMMEDIATE;');
      users[sellerIndex] = {
        ...seller,
        withdrawn_amount: newWithdrawnAmount,
        updated_at: now,
      };
      sellerWithdrawals.unshift(newWithdrawal);
      saveUsersToDisk();
      saveWithdrawalsToDisk();
      sqlite.exec('COMMIT;');
    } catch (txErr) {
      try {
        sqlite.exec('ROLLBACK;');
      } catch {}
      console.error('Seller withdrawal transaction failed:', txErr);
      return { success: false, error: 'Database transaction failed while processing withdrawal.' };
    }

    return {
      success: true,
      withdrawal: newWithdrawal,
      withdrawnAmount: newWithdrawnAmount,
      currentAmount: newCurrentAmount,
    };
  },

  updateSellerWithdrawalStatus(params: {
    id: string;
    status: 'pending' | 'ready' | 'completed' | 'rejected';
    adminNote?: string;
    availableNetRevenue?: number;
  }): { success: boolean; error?: string; withdrawal?: SellerWithdrawal } {
    const idx = sellerWithdrawals.findIndex((w) => w.id === params.id);
    if (idx === -1) {
      return { success: false, error: 'Withdrawal request not found.' };
    }

    const existing = sellerWithdrawals[idx];
    const prevStatus = String(existing.status || 'pending').toLowerCase();
    const isPrevPaid = prevStatus === 'completed' || prevStatus === 'paid' || prevStatus === 'approved';
    const isNextPaid = params.status === 'completed';
    const isSameStatus =
      (isPrevPaid && isNextPaid) || prevStatus === params.status;

    if (isSameStatus) {
      return { success: true, withdrawal: existing };
    }

    const wasRejected = prevStatus === 'rejected';
    const willBeRejected = params.status === 'rejected';
    const reqAmount = Number(existing.amount || 0);
    const now = new Date().toISOString();

    const sellerIndex = users.findIndex((u) => u.id === existing.seller_id);
    let balanceDelta: 'refund' | 'deduct' | null = null;

    if (!wasRejected && willBeRejected) {
      balanceDelta = 'refund';
    } else if (wasRejected && !willBeRejected) {
      if (sellerIndex !== -1 && typeof params.availableNetRevenue === 'number') {
        const prevWithdrawn = Number(users[sellerIndex].withdrawn_amount || 0);
        let dedPaid = 0;
        try {
          const dedRow = sqlite
            .prepare('SELECT total_deducted_amount, total_adjusted_amount FROM seller_outstanding_balances WHERE seller_id = ?')
            .get(existing.seller_id) as { total_deducted_amount?: number; total_adjusted_amount?: number } | undefined;
          if (dedRow) {
            dedPaid = Number(dedRow.total_deducted_amount || 0) + Number(dedRow.total_adjusted_amount || 0);
          }
        } catch {}
        const currentAvailable = Math.max(0, params.availableNetRevenue - prevWithdrawn - dedPaid);
        if (reqAmount > currentAvailable) {
          return {
            success: false,
            error: `Cannot reactivate ${existing.request_code || existing.id}: seller available balance (৳${currentAvailable.toLocaleString()}) is less than ৳${reqAmount.toLocaleString()}.`,
          };
        }
      }
      balanceDelta = 'deduct';
    }

    const updated: SellerWithdrawal = {
      ...existing,
      status: params.status,
      admin_note: params.adminNote ? String(params.adminNote).trim().slice(0, 300) : existing.admin_note,
      processed_at: params.status === 'pending' ? undefined : now,
      paid_at: params.status === 'completed' ? now : undefined,
      updated_at: now,
    };

    try {
      sqlite.exec('BEGIN IMMEDIATE;');
      sellerWithdrawals[idx] = updated;

      if (balanceDelta && sellerIndex !== -1) {
        const seller = users[sellerIndex];
        const prevWithdrawn = Number(seller.withdrawn_amount || 0);
        const nextWithdrawn =
          balanceDelta === 'refund'
            ? Math.max(0, Math.round((prevWithdrawn - reqAmount) * 100) / 100)
            : Math.round((prevWithdrawn + reqAmount) * 100) / 100;
        users[sellerIndex] = {
          ...seller,
          withdrawn_amount: nextWithdrawn,
          updated_at: now,
        };
        saveUsersToDisk();
      }

      saveWithdrawalsToDisk();
      sqlite.exec('COMMIT;');
    } catch (txErr) {
      try {
        sqlite.exec('ROLLBACK;');
      } catch {}
      console.error('Error updating withdrawal status:', txErr);
      return { success: false, error: 'Database transaction failed while updating withdrawal status.' };
    }

    const reqCode = updated.request_code || updated.id;
    const formattedAmt = Number(updated.amount || 0).toLocaleString('en-BD');
    if (params.status === 'completed') {
      this.addUserNotification(
        updated.seller_id,
        `Your withdrawal request ${reqCode} of ৳${formattedAmt} to ${updated.payment_provider} (${updated.account_number}) has been marked as Paid.`,
        'success',
        `Withdrawal Paid (${reqCode})`
      );
    } else if (params.status === 'ready') {
      this.addUserNotification(
        updated.seller_id,
        `Your withdrawal request ${reqCode} of ৳${formattedAmt} to ${updated.payment_provider} (${updated.account_number}) is now Ready for payout settlement.`,
        'info',
        `Withdrawal Ready (${reqCode})`
      );
    } else if (params.status === 'rejected') {
      const reasonSuffix = updated.admin_note ? ` Reason: ${updated.admin_note}` : '';
      this.addUserNotification(
        updated.seller_id,
        `Your withdrawal request ${reqCode} of ৳${formattedAmt} was Rejected and refunded to your available balance.${reasonSuffix}`,
        'warning',
        `Withdrawal Rejected (${reqCode})`
      );
    } else {
      this.addUserNotification(
        updated.seller_id,
        `Your withdrawal request ${reqCode} of ৳${formattedAmt} status has been updated to Pending review.`,
        'info',
        `Withdrawal Status: Pending (${reqCode})`
      );
    }

    const enriched = this.getAllSellerWithdrawals().find((w) => w.id === updated.id) || updated;
    return { success: true, withdrawal: enriched };
  },

  // --- Platform Expenses Ledger & Lightweight Telemetry Events ---
  getPlatformExpenses(): PlatformExpense[] {
    try {
      const rows = sqlite
        .prepare('SELECT * FROM platform_expenses ORDER BY expense_date DESC, created_at DESC')
        .all() as any[];
      return rows.map((r) => ({
        id: String(r.id),
        category: (r.category || 'operational') as PlatformExpense['category'],
        title: String(r.title || ''),
        amount: Number(r.amount || 0),
        expense_date: String(r.expense_date || ''),
        notes: r.notes || undefined,
        created_by: r.created_by || undefined,
        created_at: String(r.created_at || ''),
        updated_at: String(r.updated_at || ''),
      }));
    } catch (err) {
      console.error('Error reading platform_expenses:', err);
      return [];
    }
  },

  createPlatformExpense(input: {
    category: 'operational' | 'marketing' | 'refund' | 'other';
    title: string;
    amount: number;
    expense_date: string;
    notes?: string;
    created_by?: string;
  }): PlatformExpense {
    const id = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date().toISOString();
    const record: PlatformExpense = {
      id,
      category: input.category,
      title: input.title.trim(),
      amount: Math.max(0, Number(input.amount || 0)),
      expense_date: input.expense_date,
      notes: input.notes?.trim() || undefined,
      created_by: input.created_by || undefined,
      created_at: now,
      updated_at: now,
    };
    sqlite
      .prepare(
        `INSERT INTO platform_expenses (id, category, title, amount, expense_date, notes, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.category,
        record.title,
        record.amount,
        record.expense_date,
        record.notes || null,
        record.created_by || null,
        record.created_at,
        record.updated_at
      );
    return record;
  },

  deletePlatformExpense(id: string): boolean {
    const info = sqlite.prepare('DELETE FROM platform_expenses WHERE id = ?').run(id);
    return Number(info.changes || 0) > 0;
  },

  recordAnalyticsEvent(input: {
    event_type: 'product_view' | 'page_view' | 'checkout_start';
    product_id?: string;
    seller_id?: string;
    category?: string;
    page_path?: string;
    referrer_source?: 'direct' | 'search' | 'social' | 'referral' | 'campaign';
    device_type?: 'desktop' | 'mobile' | 'tablet';
    session_id?: string;
  }): AnalyticsEventRecord {
    const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date().toISOString();
    const allowedSources = ['direct', 'search', 'social', 'referral', 'campaign'];
    const allowedDevices = ['desktop', 'mobile', 'tablet'];
    const refSource = allowedSources.includes(String(input.referrer_source || '').toLowerCase())
      ? (String(input.referrer_source).toLowerCase() as AnalyticsEventRecord['referrer_source'])
      : 'direct';
    const devType = allowedDevices.includes(String(input.device_type || '').toLowerCase())
      ? (String(input.device_type).toLowerCase() as AnalyticsEventRecord['device_type'])
      : 'desktop';

    let resolvedSellerId = input.seller_id;
    let resolvedCategory = input.category;
    if (input.event_type === 'product_view' && input.product_id) {
      const prod = products.find((p) => p.id === input.product_id);
      if (prod) {
        resolvedSellerId = resolvedSellerId || prod.seller_id;
        resolvedCategory = resolvedCategory || prod.category;
        prod.views_count = Number(prod.views_count || 0) + 1;
      }
      try {
        sqlite
          .prepare('UPDATE products SET views_count = COALESCE(views_count, 0) + 1 WHERE id = ?')
          .run(input.product_id);
      } catch {}
    }

    const record: AnalyticsEventRecord = {
      id,
      event_type: input.event_type,
      product_id: input.product_id || undefined,
      seller_id: resolvedSellerId || undefined,
      category: resolvedCategory || undefined,
      page_path: input.page_path || undefined,
      referrer_source: refSource,
      device_type: devType,
      session_id: input.session_id || undefined,
      created_at: now,
    };

    try {
      sqlite
        .prepare(
          `INSERT INTO analytics_events (id, event_type, product_id, seller_id, category, page_path, referrer_source, device_type, session_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          record.id,
          record.event_type,
          record.product_id || null,
          record.seller_id || null,
          record.category || null,
          record.page_path || null,
          record.referrer_source,
          record.device_type,
          record.session_id || null,
          record.created_at
        );
    } catch (err) {
      console.error('Error recording analytics_event:', err);
    }
    return record;
  },

  getAnalyticsEvents(sinceIso?: string): AnalyticsEventRecord[] {
    try {
      const rows = sinceIso
        ? (sqlite
            .prepare('SELECT * FROM analytics_events WHERE created_at >= ? ORDER BY created_at DESC LIMIT 50000')
            .all(sinceIso) as any[])
        : (sqlite
            .prepare('SELECT * FROM analytics_events ORDER BY created_at DESC LIMIT 50000')
            .all() as any[]);
      return rows.map((r) => ({
        id: String(r.id),
        event_type: r.event_type as AnalyticsEventRecord['event_type'],
        product_id: r.product_id || undefined,
        seller_id: r.seller_id || undefined,
        category: r.category || undefined,
        page_path: r.page_path || undefined,
        referrer_source: (r.referrer_source || 'direct') as AnalyticsEventRecord['referrer_source'],
        device_type: (r.device_type || 'desktop') as AnalyticsEventRecord['device_type'],
        session_id: r.session_id || undefined,
        created_at: String(r.created_at || ''),
      }));
    } catch (err) {
      console.error('Error reading analytics_events:', err);
      return [];
    }
  },
};


