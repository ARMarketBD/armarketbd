// Generated from schema.ts by scripts/generate-dialect-schemas.ts. Do not edit by hand.
import { sql } from 'drizzle-orm';
import { check, double, index, int, longtext, mysqlTable, primaryKey, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';

export const usersTable = mysqlTable('users', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: longtext('name').notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  password_hash: longtext('password_hash').notNull(),
  role: varchar('role', { length: 255 }).notNull(), // 'buyer' | 'seller' | 'admin'
  is_verified: int('is_verified').notNull().default(0),
  verification_token: longtext('verification_token'),
  verification_token_expires: longtext('verification_token_expires'),
  reset_token_hash: longtext('reset_token_hash'),
  reset_token_expires: longtext('reset_token_expires'),
  refresh_token_hash: longtext('refresh_token_hash'),
  two_factor_secret: longtext('two_factor_secret'),
  two_factor_temp_secret: longtext('two_factor_temp_secret'),
  two_factor_enabled: int('two_factor_enabled').notNull().default(0),
  seller_status: longtext('seller_status').default(sql`('unverified')`),
  business_type: longtext('business_type'),
  shop_id: longtext('shop_id'),
  customer_id: longtext('customer_id'),
  store_name: longtext('store_name'),
  store_description: longtext('store_description'),
  phone: longtext('phone'),
  avatar: longtext('avatar'),
  cover_photo: longtext('cover_photo'),
  address: longtext('address'),
  bio: longtext('bio'),
  is_locked: int('is_locked').default(0),
  lock_reason: longtext('lock_reason'),
  is_suspended: int('is_suspended').default(0),
  suspension_reason: longtext('suspension_reason'),
  suspended_at: longtext('suspended_at'),
  suspended_until: longtext('suspended_until'),
  is_banned: int('is_banned').default(0),
  ban_reason: longtext('ban_reason'),
  banned_at: longtext('banned_at'),
  feed_restricted: int('feed_restricted').default(0),
  feed_restriction_reason: longtext('feed_restriction_reason'),
  moderation_warnings: longtext('moderation_warnings'), // JSON array
  admin_type: longtext('admin_type'),
  designation: longtext('designation'),
  employee_id: longtext('employee_id'),
  role_id: longtext('role_id'),
  permissions: longtext('permissions'), // JSON array
  individual_permissions_add: longtext('individual_permissions_add'), // JSON array
  individual_permissions_revoke: longtext('individual_permissions_revoke'), // JSON array
  session_version: int('session_version').default(1),
  seller_commission_percent: double('seller_commission_percent'),
  seller_commission_active: int('seller_commission_active').default(1),
  commission_free_start_at: longtext('commission_free_start_at'),
  commission_free_end_at: longtext('commission_free_end_at'),
  commission_free_duration_value: int('commission_free_duration_value'),
  commission_free_duration_unit: longtext('commission_free_duration_unit'),
  kyc_data: longtext('kyc_data'), // JSON object
  notifications: longtext('notifications'), // JSON array
  addresses: longtext('addresses'), // JSON array
  payment_methods: longtext('payment_methods'), // JSON array
  tickets: longtext('tickets'), // JSON array
  following_sellers: longtext('following_sellers'), // JSON array
  reviews: longtext('reviews'), // JSON array
  joined_groups: longtext('joined_groups'), // JSON array
  posts: longtext('posts'), // JSON array
  cart: longtext('cart'), // JSON array
  wishlist: longtext('wishlist'), // JSON array
  cashback_balance: double('cashback_balance').default(0),
  reward_points: int('reward_points').default(0),
  withdrawn_amount: double('withdrawn_amount').default(0),
  mobile_verified: int('mobile_verified').notNull().default(1),
  account_active: int('account_active').notNull().default(1),
  mobile_verified_at: longtext('mobile_verified_at'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('uq_users_email_role').on(table.email, table.role),
  index('idx_users_role_created').on(table.role, table.created_at),
]);

export const productsTable = mysqlTable('products', {
  id: varchar('id', { length: 255 }).primaryKey(),
  seller_id: varchar('seller_id', { length: 255 }).notNull(),
  seller_name: longtext('seller_name'),
  title: longtext('title').notNull(),
  description: longtext('description').notNull(),
  price: double('price').notNull(),
  old_price: double('old_price'),
  category: varchar('category', { length: 255 }).notNull(),
  stock: int('stock').notNull().default(0),
  status: varchar('status', { length: 255 }).notNull().default('active'),
  image_url: longtext('image_url'),
  image_urls: longtext('image_urls'),
  video_url: longtext('video_url'),
  vendor_type: longtext('vendor_type'),
  sku: longtext('sku'),
  brand: longtext('brand'),
  badge: longtext('badge'),
  is_featured: int('is_featured').default(0),
  special_offer_id: longtext('special_offer_id'),
  weight_kg: double('weight_kg'),
  moq: int('moq'),
  country_source: longtext('country_source'),
  import_cost_bdt: double('import_cost_bdt'),
  origin_country: longtext('origin_country'),
  packaging_type: longtext('packaging_type').default(sql`('per_piece')`),
  unit_weight: double('unit_weight'),
  carton_weight: double('carton_weight'),
  pieces_per_carton: int('pieces_per_carton'),
  unit_cbm: double('unit_cbm'),
  carton_cbm: double('carton_cbm'),
  cbm_input_mode: longtext('cbm_input_mode').default(sql`('direct')`),
  dim_length_cm: double('dim_length_cm'),
  dim_width_cm: double('dim_width_cm'),
  dim_height_cm: double('dim_height_cm'),
  minimum_order_quantity: int('minimum_order_quantity').default(1),
  minimum_order_unit: longtext('minimum_order_unit').default(sql`('pieces')`),
  air_shipping_enabled: int('air_shipping_enabled').default(0),
  air_calculation_method: longtext('air_calculation_method'),
  air_rate_per_kg: double('air_rate_per_kg'),
  air_rate_per_cbm: double('air_rate_per_cbm'),
  air_fixed_cost: double('air_fixed_cost'),
  sea_shipping_enabled: int('sea_shipping_enabled').default(0),
  sea_calculation_method: longtext('sea_calculation_method'),
  sea_rate_per_kg: double('sea_rate_per_kg'),
  sea_rate_per_cbm: double('sea_rate_per_cbm'),
  sea_fixed_cost: double('sea_fixed_cost'),
  supplier_location: longtext('supplier_location'),
  meta_title: longtext('meta_title'),
  meta_keywords: longtext('meta_keywords'),
  meta_description: longtext('meta_description'),
  courier_status: longtext('courier_status').default(sql`('locked')`),
  attributes_enabled: int('attributes_enabled').default(0),
  colors_json: longtext('colors_json'),
  sizes_json: longtext('sizes_json'),
  views_count: int('views_count').notNull().default(0),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_products_seller_cat_status').on(table.seller_id, table.category, table.status),
  check('chk_products_packaging_type', sql`packaging_type IS NULL OR packaging_type IN ('per_piece', 'per_carton')`),
  check('chk_products_minimum_order', sql`minimum_order_quantity IS NULL OR minimum_order_quantity >= 1`),
  check('chk_products_air_method', sql`COALESCE(air_shipping_enabled, 0) <> 1 OR (air_calculation_method IS NOT NULL AND air_calculation_method IN ('kg', 'cbm', 'fixed'))`),
  check('chk_products_air_single_method', sql`COALESCE(air_shipping_enabled, 0) <> 1 OR ((air_rate_per_kg IS NULL OR air_calculation_method = 'kg') AND (air_rate_per_cbm IS NULL OR air_calculation_method = 'cbm') AND (air_fixed_cost IS NULL OR air_calculation_method = 'fixed'))`),
  check('chk_products_air_rates_positive', sql`COALESCE(air_rate_per_kg, 1) > 0 AND COALESCE(air_rate_per_cbm, 1) > 0 AND COALESCE(air_fixed_cost, 1) > 0`),
  check('chk_products_sea_method', sql`COALESCE(sea_shipping_enabled, 0) <> 1 OR (sea_calculation_method IS NOT NULL AND sea_calculation_method IN ('kg', 'cbm', 'fixed'))`),
  check('chk_products_sea_single_method', sql`COALESCE(sea_shipping_enabled, 0) <> 1 OR ((sea_rate_per_kg IS NULL OR sea_calculation_method = 'kg') AND (sea_rate_per_cbm IS NULL OR sea_calculation_method = 'cbm') AND (sea_fixed_cost IS NULL OR sea_calculation_method = 'fixed'))`),
  check('chk_products_sea_rates_positive', sql`COALESCE(sea_rate_per_kg, 1) > 0 AND COALESCE(sea_rate_per_cbm, 1) > 0 AND COALESCE(sea_fixed_cost, 1) > 0`),
]);

export const ordersTable = mysqlTable('orders', {
  id: varchar('id', { length: 255 }).primaryKey(),
  buyer_id: longtext('buyer_id').notNull(),
  buyer_name: longtext('buyer_name').notNull(),
  buyer_customer_id: longtext('buyer_customer_id'),
  buyer_phone: longtext('buyer_phone'),
  buyer_address: longtext('buyer_address'),
  buyer_district: longtext('buyer_district'),
  buyer_thana: longtext('buyer_thana'),
  items: longtext('items').notNull(), // JSON array of OrderItem
  total_amount: double('total_amount').notNull(),
  total_product_price: double('total_product_price'),
  total_import_shipping_cost: double('total_import_shipping_cost'),
  total_bd_delivery_charge: double('total_bd_delivery_charge'),
  grand_total: double('grand_total'),
  sale_amount: double('sale_amount'),
  marketplace_commission_type: longtext('marketplace_commission_type'),
  marketplace_commission_percent: double('marketplace_commission_percent'),
  marketplace_commission_amount: double('marketplace_commission_amount'),
  commission_free_applied: int('commission_free_applied').default(0),
  cod_fee: double('cod_fee'),
  cod_commission_amount: double('cod_commission_amount'),
  seller_earnings: double('seller_earnings'),
  is_cod: int('is_cod').default(0),
  payment_method: longtext('payment_method'),
  payment_gateway: longtext('payment_gateway'),
  is_advance_paid: int('is_advance_paid').default(0),
  requires_advance: int('requires_advance').default(0),
  advance_percent: double('advance_percent'),
  advance_amount: double('advance_amount'),
  paid_amount: double('paid_amount'),
  due_amount: double('due_amount'),
  payment_choice: longtext('payment_choice'),
  sender_number: longtext('sender_number'),
  payment_sender_account: longtext('payment_sender_account'),
  sender_phone: longtext('sender_phone'),
  transaction_id: longtext('transaction_id'),
  trx_id: longtext('trx_id'),
  payment_status: longtext('payment_status'),
  payment_verified_at: longtext('payment_verified_at'),
  payment_verified_by: longtext('payment_verified_by'),
  order_segment: varchar('order_segment', { length: 255 }),
  coupon_code: longtext('coupon_code'),
  coupon_discount: double('coupon_discount'),
  applied_discount: double('applied_discount'),
  is_free_shipping: int('is_free_shipping').default(0),
  coupon_funded_by: longtext('coupon_funded_by'),
  commission_rate: double('commission_rate'),
  commission_amount: double('commission_amount'),
  status: varchar('status', { length: 255 }).notNull().default('pending'),
  status_history: longtext('status_history'), // JSON object
  invoice_number: longtext('invoice_number'),
  invoice_url: longtext('invoice_url'),
  delivery_partner: longtext('delivery_partner'),
  tracking_code: longtext('tracking_code'),
  estimated_delivery: longtext('estimated_delivery'),
  shipping_cost: double('shipping_cost'),
  shipping_address: longtext('shipping_address'),
  idempotency_key: varchar('idempotency_key', { length: 255 }),
  courier_dispatch: longtext('courier_dispatch'), // JSON summary for order lists; courier_shipments holds the real data
  call_state: longtext('call_state'), // JSON with the confirmation call fields (ivr_*) and the cancellation reason
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_orders_created_status').on(table.created_at, table.status, table.order_segment),
  uniqueIndex('idx_orders_idempotency_key').on(sql`(CASE WHEN idempotency_key IS NOT NULL AND idempotency_key != '' THEN idempotency_key END)`),
]);

export const categoriesTable = mysqlTable('categories', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: longtext('name').notNull(),
  slug: longtext('slug').notNull(),
  icon: longtext('icon'),
  image_url: longtext('image_url'),
  banner_url: longtext('banner_url'),
  description: longtext('description'),
  is_active: int('is_active').default(1),
  created_at: longtext('created_at'),
  updated_at: longtext('updated_at'),
});

export const brandsTable = mysqlTable('brands', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: longtext('name').notNull(),
  slug: longtext('slug').notNull(),
  logo_url: longtext('logo_url'),
  is_active: int('is_active').default(1),
  created_at: longtext('created_at'),
  updated_at: longtext('updated_at'),
});

export const couponsTable = mysqlTable('coupons', {
  id: varchar('id', { length: 255 }).primaryKey(),
  code: varchar('code', { length: 255 }).notNull().unique(),
  discount_type: longtext('discount_type').notNull(),
  value: double('value').notNull(),
  first_order_only: int('first_order_only').default(0),
  giftable_system: int('giftable_system').default(0),
  intention_strategy: longtext('intention_strategy').default(sql`('Manual Usage')`),
  funded_by: longtext('funded_by').default(sql`('platform')`),
  category_restriction: longtext('category_restriction'),
  min_purchase: double('min_purchase').default(0),
  max_discount: double('max_discount'),
  total_usage_limit: int('total_usage_limit').default(1000),
  per_user_limit: int('per_user_limit').default(1),
  start_date: longtext('start_date'),
  expiry_date: longtext('expiry_date'),
  popup_deadline_hours: int('popup_deadline_hours'),
  promote_banner_popup: int('promote_banner_popup').default(0),
  banner_image: longtext('banner_image'),
  status: longtext('status').default(sql`('active')`),
  times_used: int('times_used').default(0),
  seller_type: longtext('seller_type').default(sql`('All Merchants')`),
  created_at: longtext('created_at'),
  updated_at: longtext('updated_at'),
});

export const commissionSettingsTable = mysqlTable('commission_settings', {
  id: varchar('id', { length: 255 }).primaryKey(), // singleton
  platform_commission_enabled: int('platform_commission_enabled').default(1),
  category_commission_enabled: int('category_commission_enabled').default(1),
  seller_commission_enabled: int('seller_commission_enabled').default(1),
  retailer_commission_percent: double('retailer_commission_percent').default(3.0),
  wholesaler_commission_percent: double('wholesaler_commission_percent').default(2.0),
  importer_commission_percent: double('importer_commission_percent').default(1.5),
  cod_commission_percent: double('cod_commission_percent').default(2.0),
  cod_fee: double('cod_fee').default(0),
  category_commissions: longtext('category_commissions'), // JSON array
  seller_commissions: longtext('seller_commissions'), // JSON array
  new_seller_commission_free_enabled: int('new_seller_commission_free_enabled').default(0),
  new_seller_commission_free_duration: int('new_seller_commission_free_duration').default(30),
  new_seller_commission_free_unit: longtext('new_seller_commission_free_unit').default(sql`('days')`),
  updated_at: longtext('updated_at'),
});

export const activityLogsTable = mysqlTable('activity_logs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  action: longtext('action').notNull(),
  category: longtext('category').notNull().default(sql`('system')`),
  actor_id: longtext('actor_id'),
  actor_name: longtext('actor_name'),
  actor_email: longtext('actor_email'),
  actor_role: longtext('actor_role'),
  ip: longtext('ip'),
  status: longtext('status').notNull().default(sql`('success')`),
  details: longtext('details').notNull(),
  metadata: longtext('metadata'),
  created_at: longtext('created_at').notNull(),
});

export const communicationSettingsTable = mysqlTable('communication_settings', {
  id: varchar('id', { length: 255 }).primaryKey(), // 'default'
  sms_enabled: int('sms_enabled').notNull().default(0),
  sms_provider: longtext('sms_provider').notNull().default(sql`('ssl_wireless')`),
  sms_api_url: longtext('sms_api_url'),
  sms_api_key_enc: longtext('sms_api_key_enc'),
  sms_api_secret_enc: longtext('sms_api_secret_enc'),
  sms_username: longtext('sms_username'), // Account login for providers that need one (MiMSMS)
  sms_order_updates_enabled: int('sms_order_updates_enabled').notNull().default(0),
  sms_balance: double('sms_balance'),
  sms_balance_expires_at: longtext('sms_balance_expires_at'),
  sms_balance_checked_at: longtext('sms_balance_checked_at'),
  sms_balance_alerts: longtext('sms_balance_alerts'), // Alerts already sent: 'low', 'expiry'
  sms_sender_id: longtext('sms_sender_id'),
  sms_sandbox_mode: int('sms_sandbox_mode').notNull().default(0),
  sms_connection_status: longtext('sms_connection_status').notNull().default(sql`('disconnected')`),
  sms_last_tested_at: longtext('sms_last_tested_at'),
  sms_last_error: longtext('sms_last_error'),
  email_enabled: int('email_enabled').notNull().default(0),
  email_provider: longtext('email_provider').notNull().default(sql`('custom_smtp')`),
  email_smtp_host: longtext('email_smtp_host'),
  email_smtp_port: int('email_smtp_port').default(587),
  email_smtp_secure: int('email_smtp_secure').notNull().default(0),
  email_smtp_user: longtext('email_smtp_user'),
  email_smtp_pass_enc: longtext('email_smtp_pass_enc'),
  email_api_url: longtext('email_api_url'),
  email_api_key_enc: longtext('email_api_key_enc'),
  email_domain: longtext('email_domain'),
  email_sender_address: longtext('email_sender_address'),
  email_sender_name: longtext('email_sender_name').notNull().default(sql`('AR Market BD')`),
  email_sandbox_mode: int('email_sandbox_mode').notNull().default(0),
  email_connection_status: longtext('email_connection_status').notNull().default(sql`('disconnected')`),
  email_last_tested_at: longtext('email_last_tested_at'),
  email_last_error: longtext('email_last_error'),
  updated_by: longtext('updated_by'),
  updated_at: longtext('updated_at').notNull(),
});

export const otpVerificationsTable = mysqlTable('otp_verifications', {
  id: varchar('id', { length: 255 }).primaryKey(),
  user_id: longtext('user_id'),
  phone_normalized: varchar('phone_normalized', { length: 255 }).notNull(),
  purpose: varchar('purpose', { length: 255 }).notNull(), // 'registration' | 'password_reset'
  otp_salt: longtext('otp_salt').notNull(),
  otp_hash: longtext('otp_hash').notNull(),
  attempts: int('attempts').notNull().default(0),
  resend_count: int('resend_count').notNull().default(0),
  last_sent_at: longtext('last_sent_at').notNull(),
  expires_at: varchar('expires_at', { length: 255 }).notNull(),
  consumed_at: longtext('consumed_at'),
  blocked_until: longtext('blocked_until'),
  reset_token_hash: varchar('reset_token_hash', { length: 255 }),
  reset_token_expires_at: longtext('reset_token_expires_at'),
  reset_token_consumed_at: longtext('reset_token_consumed_at'),
  ip_address: longtext('ip_address'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_otp_expires').on(table.expires_at),
  index('idx_otp_phone_purpose').on(table.phone_normalized, table.purpose, table.created_at),
  index('idx_otp_reset_hash').on(table.reset_token_hash),
]);

export const notificationJobsTable = mysqlTable('notification_jobs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  idempotency_key: varchar('idempotency_key', { length: 255 }).notNull().unique(),
  channel: longtext('channel').notNull(), // 'email' | 'sms'
  category: longtext('category').notNull(), // 'order_status' | 'seller_status' | 'ticket_status' | 'otp' | 'system'
  recipient_address: longtext('recipient_address').notNull(),
  recipient_user_id: longtext('recipient_user_id'),
  subject: longtext('subject'),
  payload_json: longtext('payload_json').notNull(),
  status: varchar('status', { length: 255 }).notNull().default('pending'), // 'pending' | 'processing' | 'sent' | 'skipped' | 'failed' | 'permanent_failure'
  attempts: int('attempts').notNull().default(0),
  max_attempts: int('max_attempts').notNull().default(3),
  next_run_at: varchar('next_run_at', { length: 255 }).notNull(),
  last_error: longtext('last_error'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_notification_jobs_poll').on(table.status, table.next_run_at),
]);

export const communicationLogsTable = mysqlTable('communication_logs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  channel: varchar('channel', { length: 255 }).notNull(), // 'sms' | 'email' | 'in_app'
  category: varchar('category', { length: 255 }).notNull(), // 'otp_registration' | 'otp_password_reset' | 'order_status' | 'seller_status' | 'ticket_status' | 'connection_test'
  provider: longtext('provider').notNull(),
  recipient_masked: longtext('recipient_masked').notNull(),
  status: longtext('status').notNull(), // 'sent' | 'queued' | 'retrying' | 'failed' | 'permanent_failure' | 'sandbox'
  error_message: longtext('error_message'),
  retry_count: int('retry_count').notNull().default(0),
  metadata_json: longtext('metadata_json'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_comm_logs_channel_cat').on(table.channel, table.category, table.created_at),
  index('idx_comm_logs_created').on(table.created_at),
]);


export const reviewsTable = mysqlTable('reviews', {
  id: varchar('id', { length: 255 }).primaryKey(),
  user_id: longtext('user_id').notNull(),
  user_name: longtext('user_name'),
  product_id: longtext('product_id').notNull(),
  product_title: longtext('product_title'),
  seller_id: longtext('seller_id'),
  order_id: longtext('order_id').notNull(),
  rating: int('rating').notNull(),
  comment: longtext('comment'),
  image_urls: longtext('image_urls'), // JSON array
  status: longtext('status').default(sql`('published')`), // 'published' | 'unpublished'
  seller_reply: longtext('seller_reply'),
  seller_reply_at: longtext('seller_reply_at'),
  admin_reply: longtext('admin_reply'),
  admin_reply_at: longtext('admin_reply_at'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
});

export const ticketsTable = mysqlTable('tickets', {
  id: varchar('id', { length: 255 }).primaryKey(),
  user_id: longtext('user_id').notNull(),
  user_name: longtext('user_name').notNull(),
  user_email: longtext('user_email').notNull(),
  subject: longtext('subject').notNull(),
  category: longtext('category').default(sql`('General')`),
  message: longtext('message').notNull(),
  attachment_url: longtext('attachment_url'),
  status: longtext('status').notNull().default(sql`('pending')`), // 'pending' | 'resolved'
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
});

export const sellerWithdrawalsTable = mysqlTable('seller_withdrawals', {
  id: varchar('id', { length: 255 }).primaryKey(),
  request_code: longtext('request_code'),
  seller_id: longtext('seller_id').notNull(),
  seller_name: longtext('seller_name'),
  shop_id: longtext('shop_id'),
  amount: double('amount').notNull(),
  status: varchar('status', { length: 255 }).notNull().default('pending'), // 'pending' | 'approved' | 'completed' | 'rejected'
  payment_method_id: longtext('payment_method_id').notNull(),
  payment_provider: longtext('payment_provider').notNull(),
  account_type: longtext('account_type'),
  account_number: longtext('account_number').notNull(),
  account_holder_name: longtext('account_holder_name'),
  bank_name: longtext('bank_name'),
  branch_name: longtext('branch_name'),
  routing_code: longtext('routing_code'),
  note: longtext('note'),
  admin_note: longtext('admin_note'),
  paid_at: longtext('paid_at'),
  processed_at: longtext('processed_at'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_withdrawals_status_created').on(table.status, table.created_at),
]);

export const blogCategoriesTable = mysqlTable('blog_categories', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: longtext('name').notNull(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
});

export const blogsTable = mysqlTable('blogs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  title: longtext('title').notNull(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  short_description: longtext('short_description').notNull(),
  content_html: longtext('content_html').notNull(),
  featured_image: longtext('featured_image'),
  category_id: varchar('category_id', { length: 255 }).references(() => blogCategoriesTable.id, { onDelete: 'set null' }),
  category_name: longtext('category_name').notNull(),
  author_name: longtext('author_name').notNull(),
  status: varchar('status', { length: 255 }).notNull().default('unpublished'), // 'published' | 'unpublished'
  seo_title: longtext('seo_title'),
  meta_description: longtext('meta_description'),
  published_at: varchar('published_at', { length: 255 }),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_blogs_category_status').on(table.category_id, table.status),
  index('idx_blogs_status_published').on(table.status, table.published_at, table.created_at),
]);

export const feedCommentsTable = mysqlTable('feed_comments', {
  id: varchar('id', { length: 255 }).primaryKey(),
  post_id: varchar('post_id', { length: 255 }).notNull(),
  user_id: longtext('user_id'),
  author_name: longtext('author_name').notNull(),
  author_role: longtext('author_role'),
  author_avatar: longtext('author_avatar'),
  author_phone: longtext('author_phone'),
  author_email: longtext('author_email'),
  content: longtext('content').notNull(),
  status: varchar('status', { length: 255 }).notNull().default('published'), // 'published' | 'removed' | 'suspended'
  moderated_at: longtext('moderated_at'),
  moderated_by: longtext('moderated_by'),
  moderation_reason: longtext('moderation_reason'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_feed_comments_post').on(table.post_id, table.created_at),
  index('idx_feed_comments_status').on(table.status),
]);

export const feedReportsTable = mysqlTable('feed_reports', {
  id: varchar('id', { length: 255 }).primaryKey(),
  report_type: varchar('report_type', { length: 255 }).notNull(), // 'post' | 'comment'
  reason: longtext('reason').notNull(),
  details: longtext('details'),
  status: varchar('status', { length: 255 }).notNull().default('pending'), // 'pending' | 'resolved' | 'dismissed' | 'escalated'
  reporter_user_id: longtext('reporter_user_id'),
  reporter_name: longtext('reporter_name').notNull(),
  reporter_phone: longtext('reporter_phone'),
  reporter_email: longtext('reporter_email'),
  reported_user_id: longtext('reported_user_id'),
  reported_name: longtext('reported_name').notNull(),
  reported_phone: longtext('reported_phone'),
  reported_email: longtext('reported_email'),
  post_id: varchar('post_id', { length: 255 }).notNull(),
  comment_id: varchar('comment_id', { length: 255 }),
  content_title: longtext('content_title'),
  content_snapshot: longtext('content_snapshot').notNull(),
  content_media_json: longtext('content_media_json'),
  content_status: longtext('content_status').notNull().default(sql`('published')`), // 'published' | 'removed' | 'suspended' | 'deleted'
  last_action: longtext('last_action'),
  admin_notes: longtext('admin_notes'),
  escalation_note: longtext('escalation_note'),
  reviewed_by: longtext('reviewed_by'),
  reviewed_at: longtext('reviewed_at'),
  action_history_json: longtext('action_history_json'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_feed_reports_status_created').on(table.status, table.created_at),
  index('idx_feed_reports_target').on(table.post_id, table.comment_id),
  index('idx_feed_reports_type_created').on(table.report_type, table.created_at),
]);

export const feedContentOverridesTable = mysqlTable('feed_content_overrides', {
  target_key: varchar('target_key', { length: 255 }).primaryKey(), // '<post|comment>:<id>'
  target_type: longtext('target_type').notNull(),
  target_id: longtext('target_id').notNull(),
  status: longtext('status').notNull().default(sql`('published')`), /// 'published' | 'removed' | 'suspended' | 'deleted'
  moderated_by: longtext('moderated_by'),
  reason: longtext('reason'),
  updated_at: longtext('updated_at').notNull(),
});

export const kycDocumentsTable = mysqlTable('kyc_documents', {
  id: varchar('id', { length: 255 }).primaryKey(),
  seller_id: varchar('seller_id', { length: 255 }).notNull(),
  field_type: longtext('field_type').notNull().default(sql`('general')`), // 'nid_front' | 'nid_back' | 'trade_license' | 'photo' | 'general'
  sha256: varchar('sha256', { length: 255 }).notNull(),
  status: varchar('status', { length: 255 }).notNull().default('pending'), // 'pending' | 'processing' | 'ready' | 'failed'
  avif_path: longtext('avif_path'),
  webp_path: longtext('webp_path'),
  thumb_avif_path: longtext('thumb_avif_path'),
  thumb_webp_path: longtext('thumb_webp_path'),
  width: int('width'),
  height: int('height'),
  quality: int('quality').notNull().default(85),
  size_bytes: int('size_bytes'),
  thumb_size_bytes: int('thumb_size_bytes'),
  error_message: longtext('error_message'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_kyc_docs_seller').on(table.seller_id, table.created_at),
  index('idx_kyc_docs_sha256').on(table.sha256, table.status),
]);

export const kycJobsTable = mysqlTable('kyc_jobs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  doc_id: longtext('doc_id').notNull(),
  seller_id: longtext('seller_id').notNull(),
  sha256: longtext('sha256').notNull(),
  temp_path: longtext('temp_path').notNull(),
  status: varchar('status', { length: 255 }).notNull().default('pending'), // 'pending' | 'processing' | 'completed' | 'failed'
  attempts: int('attempts').notNull().default(0),
  error_message: longtext('error_message'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_kyc_jobs_status').on(table.status, table.created_at),
]);

export const platformExpensesTable = mysqlTable('platform_expenses', {
  id: varchar('id', { length: 255 }).primaryKey(),
  category: varchar('category', { length: 255 }).notNull(), // 'operational' | 'marketing' | 'refund' | 'other'
  title: longtext('title').notNull(),
  amount: double('amount').notNull(),
  expense_date: varchar('expense_date', { length: 255 }).notNull(), // YYYY-MM-DD (BST UTC+6)
  notes: longtext('notes'),
  created_by: longtext('created_by'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_expenses_date_cat').on(table.expense_date, table.category),
]);

export const analyticsEventsTable = mysqlTable('analytics_events', {
  id: varchar('id', { length: 255 }).primaryKey(),
  event_type: varchar('event_type', { length: 255 }).notNull(), // 'product_view' | 'page_view' | 'checkout_start'
  product_id: varchar('product_id', { length: 255 }),
  seller_id: longtext('seller_id'),
  category: longtext('category'),
  page_path: longtext('page_path'),
  referrer_source: longtext('referrer_source').notNull().default(sql`('direct')`), // 'direct' | 'search' | 'social' | 'referral' | 'campaign'
  device_type: longtext('device_type').notNull().default(sql`('desktop')`), // 'desktop' | 'mobile' | 'tablet'
  session_id: longtext('session_id'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_analytics_events_type_created').on(table.event_type, table.created_at, table.product_id),
]);

export const levelConfigsTable = mysqlTable('level_configs', {
  id: varchar('id', { length: 255 }).primaryKey(), // 'seller' | 'customer'
  config_json: longtext('config_json').notNull(),
  updated_by: longtext('updated_by'),
  updated_at: longtext('updated_at').notNull(),
});

export const userLevelStatesTable = mysqlTable('user_level_states', {
  user_id: varchar('user_id', { length: 255 }).primaryKey(),
  role_scope: varchar('role_scope', { length: 255 }).notNull(), // 'seller' | 'customer'
  current_level: varchar('current_level', { length: 255 }).notNull().default('unqualified'), // 'unqualified' | 'bronze' | 'silver' | 'gold'
  eligible_level: longtext('eligible_level').notNull().default(sql`('unqualified')`),
  is_manual_override: int('is_manual_override').notNull().default(0),
  manual_reason: longtext('manual_reason'),
  grace_started_at: longtext('grace_started_at'),
  grace_expires_at: longtext('grace_expires_at'),
  metrics_json: longtext('metrics_json'),
  last_evaluated_at: longtext('last_evaluated_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_user_level_states_scope_level').on(table.role_scope, table.current_level),
]);

export const levelHistoryTable = mysqlTable('level_history', {
  id: varchar('id', { length: 255 }).primaryKey(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  user_name: longtext('user_name'),
  user_role: varchar('user_role', { length: 255 }).notNull(), // 'seller' | 'customer'
  previous_level: longtext('previous_level').notNull(),
  new_level: longtext('new_level').notNull(),
  change_type: longtext('change_type').notNull(), // 'auto_upgrade' | 'auto_downgrade' | 'manual_change'
  reason: longtext('reason'),
  changed_by_id: longtext('changed_by_id'),
  changed_by_name: longtext('changed_by_name'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_level_history_role_created').on(table.user_role, table.created_at),
  index('idx_level_history_user').on(table.user_id, table.created_at),
]);

export const lowStockNotificationsTable = mysqlTable('low_stock_notifications', {
  product_id: varchar('product_id', { length: 255 }).primaryKey(),
  seller_id: varchar('seller_id', { length: 255 }).notNull(),
  last_notified_stock: int('last_notified_stock').notNull().default(0),
  last_notified_at: longtext('last_notified_at').notNull(),
  last_notified_by: longtext('last_notified_by'),
  last_source: longtext('last_source').notNull().default(sql`('auto')`), // 'auto' | 'admin_manual'
  notification_count: int('notification_count').notNull().default(1),
  updated_at: varchar('updated_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_low_stock_notifications_seller').on(table.seller_id, table.updated_at),
]);

export const siteBrandingTable = mysqlTable('site_branding', {
  id: varchar('id', { length: 255 }).primaryKey(),
  dashboard_logo_url: longtext('dashboard_logo_url'),
  storefront_logo_url: longtext('storefront_logo_url'),
  invoice_logo_url: longtext('invoice_logo_url'),
  favicon_url: longtext('favicon_url'),
  marketplace_active: int('marketplace_active').notNull().default(1),
  marketplace_primary_value: longtext('marketplace_primary_value').notNull().default(sql`('16 Active Taxonomy Categories')`),
  marketplace_audit_notes: longtext('marketplace_audit_notes').notNull().default(sql`('Verified multi-vendor marketplace governance & brand identity settings.')`),
  footer_legal_links_json: longtext('footer_legal_links_json'),
  footer_copyright_text: longtext('footer_copyright_text'),
  footer_brand_description: longtext('footer_brand_description'),
  footer_company_address: longtext('footer_company_address'),
  footer_contact_phone: longtext('footer_contact_phone'),
  footer_contact_email: longtext('footer_contact_email'),
  footer_contact_hours: longtext('footer_contact_hours'),
  footer_social_links_json: longtext('footer_social_links_json'),
  updated_by: longtext('updated_by'),
  updated_at: longtext('updated_at').notNull(),
});

export const countriesTable = mysqlTable('countries', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  code: varchar('code', { length: 255 }).notNull(),
  is_active: int('is_active').notNull().default(1),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_countries_code_ci').on(sql`(UPPER(${table.code}))`),
  uniqueIndex('idx_countries_name_ci').on(sql`(LOWER(${table.name}))`),
]);

export const districtsTable = mysqlTable('districts', {
  id: varchar('id', { length: 255 }).primaryKey(),
  country_id: varchar('country_id', { length: 255 })
    .notNull()
    .references(() => countriesTable.id, { onDelete: 'restrict' }),
  name: varchar('name', { length: 255 }).notNull(),
  bn_name: longtext('bn_name'),
  division: longtext('division'),
  is_inside_dhaka: int('is_inside_dhaka').notNull().default(0),
  is_active: int('is_active').notNull().default(1),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_districts_country_id').on(table.country_id),
  uniqueIndex('idx_districts_country_name_ci').on(table.country_id, sql`(LOWER(${table.name}))`),
]);

export const thanasTable = mysqlTable('thanas', {
  id: varchar('id', { length: 255 }).primaryKey(),
  district_id: varchar('district_id', { length: 255 })
    .notNull()
    .references(() => districtsTable.id, { onDelete: 'restrict' }),
  name: varchar('name', { length: 255 }).notNull(),
  is_active: int('is_active').notNull().default(1),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_thanas_district_id').on(table.district_id),
  uniqueIndex('idx_thanas_district_name_ci').on(table.district_id, sql`(LOWER(${table.name}))`),
]);

export const locationDisplaySettingsTable = mysqlTable('location_display_settings', {
  page_key: varchar('page_key', { length: 255 }).primaryKey(),
  label: longtext('label').notNull(),
  show_country: int('show_country').notNull().default(1),
  show_district: int('show_district').notNull().default(1),
  show_thana: int('show_thana').notNull().default(0),
  updated_at: longtext('updated_at').notNull(),
});

export const chatSettingsTable = mysqlTable('chat_settings', {
  id: varchar('id', { length: 255 }).primaryKey(), // 'singleton'
  assistant_name: longtext('assistant_name').notNull().default(sql`('Sobai AI')`),
  subtitle: longtext('subtitle').notNull().default(sql`('Your Smart Shopping Assistant')`),
  welcome_message: longtext('welcome_message')
    .notNull().default(sql`('Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.')`),
  theme_color: longtext('theme_color').notNull().default(sql`('#008080')`),
  logo_url: longtext('logo_url'),
  updated_by: longtext('updated_by'),
  updated_at: longtext('updated_at').notNull(),
});

export const chatFaqsTable = mysqlTable('chat_faqs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  question: longtext('question').notNull(),
  answer: longtext('answer').notNull(),
  sort_order: int('sort_order').notNull().default(0),
  is_active: int('is_active').notNull().default(1),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_chat_faqs_order').on(table.sort_order, table.created_at),
]);

export const chatSessionsTable = mysqlTable('chat_sessions', {
  id: varchar('id', { length: 255 }).primaryKey(),
  session_type: longtext('session_type').notNull(), // 'guest' | 'registered'
  user_id: varchar('user_id', { length: 255 }),
  guest_token_hash: longtext('guest_token_hash'),
  customer_name: longtext('customer_name').notNull(),
  customer_phone: longtext('customer_phone'),
  customer_email: longtext('customer_email'),
  customer_avatar: longtext('customer_avatar'),
  guest_problem: longtext('guest_problem'),
  status: varchar('status', { length: 255 }).notNull().default('active'), // 'active' | 'closed'
  assigned_employee_id: varchar('assigned_employee_id', { length: 255 }),
  assigned_employee_name: longtext('assigned_employee_name'),
  assigned_employee_designation: longtext('assigned_employee_designation'),
  assigned_at: longtext('assigned_at'),
  unread_staff_count: int('unread_staff_count').notNull().default(0),
  unread_customer_count: int('unread_customer_count').notNull().default(0),
  last_message_preview: longtext('last_message_preview'),
  last_message_at: varchar('last_message_at', { length: 255 }).notNull(),
  closed_at: longtext('closed_at'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_chat_sessions_assigned').on(table.assigned_employee_id, table.status),
  index('idx_chat_sessions_status_last').on(table.status, table.last_message_at),
  index('idx_chat_sessions_user').on(table.user_id, table.last_message_at),
]);

export const chatMessagesTable = mysqlTable('chat_messages', {
  id: varchar('id', { length: 255 }).primaryKey(),
  session_id: varchar('session_id', { length: 255 })
    .notNull()
    .references(() => chatSessionsTable.id, { onDelete: 'cascade' }),
  sender_role: longtext('sender_role').notNull(), // 'guest' | 'customer' | 'admin' | 'employee' | 'system'
  sender_id: longtext('sender_id'),
  sender_name: longtext('sender_name').notNull(),
  sender_avatar: longtext('sender_avatar'),
  sender_designation: longtext('sender_designation'),
  content: longtext('content').notNull(),
  is_read: int('is_read').notNull().default(0),
  edited_at: longtext('edited_at'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_chat_messages_session').on(table.session_id, table.created_at),
]);

export const rbacRolesTable = mysqlTable('rbac_roles', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: longtext('description'),
  is_system_protected: int('is_system_protected').notNull().default(0),
  is_template: int('is_template').notNull().default(0),
  permissions_json: longtext('permissions_json').notNull(), // JSON array
  created_by: longtext('created_by'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_rbac_roles_name_ci').on(sql`(LOWER(${table.name}))`),
]);

export const employeeIdSequenceTable = mysqlTable('employee_id_sequence', {
  id: varchar('id', { length: 255 }).primaryKey(), // 'employee'
  last_seq: int('last_seq').notNull().default(0),
  updated_at: longtext('updated_at').notNull(),
});

export const employeeProfilesTable = mysqlTable('employee_profiles', {
  user_id: varchar('user_id', { length: 255 }).primaryKey(),
  employee_id: varchar('employee_id', { length: 255 }).notNull().unique(),
  role_id: varchar('role_id', { length: 255 }),
  nid_number: longtext('nid_number').notNull(),
  nid_front_doc_id: longtext('nid_front_doc_id'),
  nid_back_doc_id: longtext('nid_back_doc_id'),
  photo_doc_id: longtext('photo_doc_id'),
  account_status: varchar('account_status', { length: 255 }).notNull().default('active'), // 'active' | 'suspended' | 'banned'
  suspended_at: longtext('suspended_at'),
  suspended_until: varchar('suspended_until', { length: 255 }),
  suspension_reason: longtext('suspension_reason'),
  ban_reason: longtext('ban_reason'),
  banned_at: longtext('banned_at'),
  created_by: longtext('created_by'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_employee_profiles_emp_id').on(table.employee_id),
  index('idx_employee_profiles_role_id').on(table.role_id),
  index('idx_employee_profiles_status').on(table.account_status, table.suspended_until),
]);

export const employeeDocumentsTable = mysqlTable('employee_documents', {
  id: varchar('id', { length: 255 }).primaryKey(),
  employee_user_id: varchar('employee_user_id', { length: 255 }).notNull(),
  doc_type: varchar('doc_type', { length: 255 }).notNull(), // 'nid_front' | 'nid_back' | 'photo'
  webp_rel_path: longtext('webp_rel_path').notNull(),
  size_bytes: int('size_bytes').notNull(),
  width: int('width'),
  height: int('height'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_employee_docs_user').on(table.employee_user_id, table.doc_type),
]);

export const employeeAuditLogsTable = mysqlTable('employee_audit_logs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  actor_id: longtext('actor_id'),
  actor_name: longtext('actor_name'),
  actor_email: longtext('actor_email'),
  target_user_id: varchar('target_user_id', { length: 255 }),
  target_employee_id: longtext('target_employee_id'),
  target_name: longtext('target_name'),
  action_type: longtext('action_type').notNull(),
  previous_value_json: longtext('previous_value_json'),
  new_value_json: longtext('new_value_json'),
  reason: longtext('reason'),
  ip_address: longtext('ip_address'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_employee_audit_created').on(table.created_at),
  index('idx_employee_audit_target').on(table.target_user_id, table.created_at),
]);

export const feedPostsTable = mysqlTable('feed_posts', {
  id: varchar('id', { length: 255 }).primaryKey(),
  author_id: varchar('author_id', { length: 255 }).notNull(),
  author_role: longtext('author_role').notNull().default(sql`('buyer')`),
  content_type: varchar('content_type', { length: 255 }).notNull().default('general'),
  title: longtext('title'),
  content: longtext('content').notNull().default(sql`('')`),
  tag: longtext('tag').notNull().default(sql`('Community Feed')`),
  group_id: varchar('group_id', { length: 255 }),
  group_name: longtext('group_name'),
  linked_product_id: longtext('linked_product_id'),
  product_segment: longtext('product_segment'),
  media_type: longtext('media_type').notNull().default(sql`('none')`),
  media_urls_json: longtext('media_urls_json'),
  video_url: longtext('video_url'),
  poll_question: longtext('poll_question'),
  poll_options_json: longtext('poll_options_json'),
  poll_duration_label: longtext('poll_duration_label'),
  poll_starts_at: longtext('poll_starts_at'),
  poll_ends_at: varchar('poll_ends_at', { length: 255 }),
  poll_closed_at: longtext('poll_closed_at'),
  is_closed: int('is_closed').notNull().default(0),
  quality_score: double('quality_score').notNull().default(0.5),
  engagement_score: double('engagement_score').notNull().default(0),
  likes_count: int('likes_count').notNull().default(0),
  comments_count: int('comments_count').notNull().default(0),
  shares_count: int('shares_count').notNull().default(0),
  saves_count: int('saves_count').notNull().default(0),
  views_count: int('views_count').notNull().default(0),
  status: varchar('status', { length: 255 }).notNull().default('published'),
  moderation_status: varchar('moderation_status', { length: 255 }).notNull().default('published'),
  is_pinned: int('is_pinned').notNull().default(0),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_feed_posts_author').on(table.author_id, table.created_at),
  index('idx_feed_posts_group').on(table.group_id, table.created_at),
  index('idx_feed_posts_poll_expiry').on(table.is_closed, table.poll_ends_at),
  index('idx_feed_posts_status_created').on(table.status, table.moderation_status, table.created_at),
  index('idx_feed_posts_type').on(table.content_type, table.created_at),
]);

export const feedReactionsTable = mysqlTable('feed_reactions', {
  post_id: varchar('post_id', { length: 255 }).notNull(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  reaction_type: longtext('reaction_type').notNull().default(sql`('like')`),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
  index('idx_feed_reactions_user').on(table.user_id, table.created_at),
]);

export const feedSavesTable = mysqlTable('feed_saves', {
  post_id: varchar('post_id', { length: 255 }).notNull(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
  index('idx_feed_saves_user').on(table.user_id, table.created_at),
]);

export const feedSharesTable = mysqlTable('feed_shares', {
  id: varchar('id', { length: 255 }).primaryKey(),
  post_id: varchar('post_id', { length: 255 }).notNull(),
  user_id: longtext('user_id').notNull(),
  channel: longtext('channel').notNull().default(sql`('copy_link')`),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_feed_shares_post').on(table.post_id, table.created_at),
]);

export const feedHidesTable = mysqlTable('feed_hides', {
  post_id: varchar('post_id', { length: 255 }).notNull(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  created_at: longtext('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
]);

export const feedImpressionsTable = mysqlTable('feed_impressions', {
  user_id: varchar('user_id', { length: 255 }).notNull(),
  post_id: varchar('post_id', { length: 255 }).notNull(),
  view_count: int('view_count').notNull().default(1),
  last_seen_at: varchar('last_seen_at', { length: 255 }).notNull(),
  clicked: int('clicked').notNull().default(0),
  dwell_ms: int('dwell_ms').notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.user_id, table.post_id] }),
  index('idx_feed_impressions_user').on(table.user_id, table.last_seen_at),
]);

export const userFollowsTable = mysqlTable('user_follows', {
  follower_id: varchar('follower_id', { length: 255 }).notNull(),
  following_id: varchar('following_id', { length: 255 }).notNull(),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.follower_id, table.following_id] }),
  index('idx_user_follows_following').on(table.following_id, table.created_at),
]);

export const profileViewsTable = mysqlTable('profile_views', {
  id: varchar('id', { length: 255 }).primaryKey(),
  profile_user_id: varchar('profile_user_id', { length: 255 }).notNull(),
  viewer_id: longtext('viewer_id'),
  session_key: longtext('session_key'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_profile_views_target').on(table.profile_user_id, table.created_at),
]);

export const userInterestsTable = mysqlTable('user_interests', {
  user_id: varchar('user_id', { length: 255 }).notNull(),
  interest_type: varchar('interest_type', { length: 255 }).notNull(),
  interest_key: varchar('interest_key', { length: 255 }).notNull(),
  weight: double('weight').notNull().default(1),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.user_id, table.interest_type, table.interest_key] }),
  index('idx_user_interests_user').on(table.user_id, table.weight),
]);

export const feedGroupsTable = mysqlTable('feed_groups', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: longtext('name').notNull(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  description: longtext('description'),
  category: longtext('category'),
  image_url: longtext('image_url'),
  privacy: varchar('privacy', { length: 255 }).notNull().default('public'),
  status: varchar('status', { length: 255 }).notNull().default('active'),
  is_blocked: int('is_blocked').notNull().default(0),
  members_count: int('members_count').notNull().default(1),
  created_by: longtext('created_by'),
  created_by_name: longtext('created_by_name'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_feed_groups_public').on(table.privacy, table.status, table.is_blocked),
]);

export const feedGroupMembersTable = mysqlTable('feed_group_members', {
  group_id: varchar('group_id', { length: 255 }).notNull(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  role: longtext('role').notNull().default(sql`('member')`),
  joined_at: varchar('joined_at', { length: 255 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.group_id, table.user_id] }),
  index('idx_feed_group_members_user').on(table.user_id, table.joined_at),
]);

export const feedNotificationsTable = mysqlTable('feed_notifications', {
  id: varchar('id', { length: 255 }).primaryKey(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  actor_id: longtext('actor_id'),
  actor_name: longtext('actor_name'),
  actor_avatar: longtext('actor_avatar'),
  event_type: longtext('event_type').notNull(),
  title: longtext('title').notNull(),
  body: longtext('body').notNull(),
  target_type: longtext('target_type').notNull(),
  target_id: longtext('target_id').notNull(),
  target_url: longtext('target_url').notNull(),
  post_id: longtext('post_id'),
  group_id: longtext('group_id'),
  is_read: int('is_read').notNull().default(0),
  idempotency_key: varchar('idempotency_key', { length: 255 }).unique(),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_feed_notif_user_read_created').on(table.user_id, table.is_read, table.created_at),
]);

export const feedRankingConfigTable = mysqlTable('feed_ranking_config', {
  id: varchar('id', { length: 255 }).primaryKey(),
  weights_json: longtext('weights_json').notNull(),
  recycling_config_json: longtext('recycling_config_json').notNull(),
  carousel_config_json: longtext('carousel_config_json').notNull(),
  updated_by: longtext('updated_by'),
  updated_at: longtext('updated_at').notNull(),
});

/** SMS waiting for a delivery report. Rows, and the phone numbers in them, are deleted after the final result. */
export const smsDeliveryChecksTable = mysqlTable('sms_delivery_checks', {
  log_id: varchar('log_id', { length: 255 }).primaryKey(),
  tracking_id: longtext('tracking_id').notNull(),
  recipient_enc: longtext('recipient_enc').notNull(),
  attempts: int('attempts').notNull().default(0),
  next_check_at: varchar('next_check_at', { length: 255 }).notNull(),
  created_at: longtext('created_at').notNull(),
}, (table) => [
  index('idx_sms_delivery_checks_due').on(table.next_check_at),
]);

/** The courier's own list of places, imported by an admin. */
export const courierAreasTable = mysqlTable('courier_areas', {
  provider: varchar('provider', { length: 255 }).notNull(),
  district: varchar('district', { length: 255 }).notNull(),
  thana: varchar('thana', { length: 255 }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.provider, table.district, table.thana] }),
]);

/** Phone calls. Only a masked number is kept, and call audio is never stored. */
export const callLogsTable = mysqlTable('call_logs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  provider_call_id: varchar('provider_call_id', { length: 255 }),
  direction: longtext('direction').notNull(), // 'outbound' | 'inbound'
  purpose: longtext('purpose').notNull(), // 'confirmation' | 'retry' | 'test' | 'inbound'
  order_id: varchar('order_id', { length: 255 }),
  phone_masked: longtext('phone_masked').notNull(),
  status: longtext('status').notNull(), // See CallStatus in app/Services/callLogService.ts
  digits: longtext('digits'),
  duration_seconds: int('duration_seconds'),
  error: longtext('error'),
  initiated_by: longtext('initiated_by'),
  answered_at: longtext('answered_at'),
  ended_at: longtext('ended_at'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_call_logs_created').on(table.created_at),
  index('idx_call_logs_order').on(table.order_id, table.created_at),
  index('idx_call_logs_provider').on(table.provider_call_id),
]);

/** Webhook events already handled, so a repeated one changes nothing. */
export const callEventsTable = mysqlTable('call_events', {
  call_id: varchar('call_id', { length: 255 }).notNull().references(() => callLogsTable.id, { onDelete: 'cascade' }),
  event_key: varchar('event_key', { length: 255 }).notNull(),
  created_at: longtext('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.call_id, table.event_key] }),
]);

export const homepageBannersTable = mysqlTable('homepage_banners', {
  id: varchar('id', { length: 255 }).primaryKey(),
  kind: longtext('kind').notNull(), // 'main' | 'side' | 'category'
  badge: longtext('badge').notNull().default(sql`('')`),
  title: longtext('title').notNull().default(sql`('')`),
  desktop_title: longtext('desktop_title').notNull().default(sql`('')`),
  subheading: longtext('subheading').notNull().default(sql`('')`),
  description: longtext('description').notNull().default(sql`('')`),
  image_url: longtext('image_url').notNull(), // Uploaded path, https URL, or 'default:<name>' for a bundled image
  cta_text: longtext('cta_text').notNull().default(sql`('')`),
  cta_link: longtext('cta_link').notNull().default(sql`('')`),
  badge_color: longtext('badge_color').notNull().default(sql`('')`),
  is_active: int('is_active').notNull().default(1),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  check('chk_homepage_banners_kind', sql`kind IN ('main', 'side', 'category')`),
]);

export const courierSettingsTable = mysqlTable('courier_settings', {
  id: varchar('id', { length: 255 }).primaryKey(),
  provider: longtext('provider').notNull().default(sql`('paperfly')`),
  is_enabled: int('is_enabled').notNull().default(0),
  api_base_url: longtext('api_base_url'),
  username_enc: longtext('username_enc'),
  password_enc: longtext('password_enc'),
  api_key_enc: longtext('api_key_enc'),
  merchant_code: longtext('merchant_code'), // Main merchant, used for warehouse pickups
  warehouse_contact_name: longtext('warehouse_contact_name'),
  warehouse_phone: longtext('warehouse_phone'),
  warehouse_address: longtext('warehouse_address'),
  warehouse_district: longtext('warehouse_district'),
  warehouse_thana: longtext('warehouse_thana'),
  payout_mode: longtext('payout_mode'), // 'beftn' | 'cash' | 'bkash' | 'rocket' | 'nagad'
  payout_account_name: longtext('payout_account_name'),
  payout_account_number_enc: longtext('payout_account_number_enc'),
  payout_bank_name: longtext('payout_bank_name'),
  payout_bank_branch: longtext('payout_bank_branch'),
  payout_routing_number: longtext('payout_routing_number'),
  connection_status: longtext('connection_status').notNull().default(sql`('disconnected')`),
  last_tested_at: longtext('last_tested_at'),
  last_error: longtext('last_error'),
  updated_by: longtext('updated_by'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
});

export const courierMerchantsTable = mysqlTable('courier_merchants', {
  id: varchar('id', { length: 255 }).primaryKey(),
  provider: varchar('provider', { length: 255 }).notNull().default('paperfly'),
  seller_id: varchar('seller_id', { length: 255 }).notNull(),
  merchant_code: longtext('merchant_code'),
  product_nature: longtext('product_nature'),
  contact_name: longtext('contact_name'),
  contact_phone: longtext('contact_phone'),
  pickup_address: longtext('pickup_address'),
  pickup_district: longtext('pickup_district'),
  pickup_thana: longtext('pickup_thana'),
  pickup_changed: int('pickup_changed').notNull().default(0), // Changed after registration, so orders must carry the address
  status: longtext('status').notNull().default(sql`('pending')`), // 'pending' | 'registered' | 'needs_code' | 'failed'
  attempts: int('attempts').notNull().default(0),
  next_run_at: longtext('next_run_at'),
  last_error: longtext('last_error'),
  registered_at: longtext('registered_at'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_merchants_seller').on(table.provider, table.seller_id),
]);

export const courierShipmentsTable = mysqlTable('courier_shipments', {
  id: varchar('id', { length: 255 }).primaryKey(),
  provider: varchar('provider', { length: 255 }).notNull().default('paperfly'),
  order_id: varchar('order_id', { length: 255 }).notNull(),
  seller_id: varchar('seller_id', { length: 255 }).notNull(),
  merchant_code: longtext('merchant_code'),
  merchant_order_ref: varchar('merchant_order_ref', { length: 255 }).notNull(), // Unique order reference sent to the courier
  tracking_number: varchar('tracking_number', { length: 255 }),
  pickup_type: longtext('pickup_type').notNull().default(sql`('seller')`), // 'seller' | 'warehouse'
  product_size: longtext('product_size').notNull().default(sql`('standard')`), // 'standard' | 'large' | 'special'
  delivery_option: longtext('delivery_option').notNull().default(sql`('regular')`), // 'regular' | 'express'
  cod_amount: double('cod_amount').notNull().default(0),
  status: varchar('status', { length: 255 }).notNull().default('pending'), // 'pending' | 'processing' | 'submitted' | 'picked' | 'in_transit' | 'out_for_delivery' | 'on_hold' | 'delivered' | 'partial' | 'returned' | 'cancelled' | 'failed'
  attempts: int('attempts').notNull().default(0),
  max_attempts: int('max_attempts').notNull().default(5),
  next_run_at: varchar('next_run_at', { length: 255 }),
  last_error: longtext('last_error'),
  error_code: longtext('error_code'), // Why a shipment is blocked, so it can be released when that is fixed
  needs_check: int('needs_check').notNull().default(0), // The courier may already have this order
  cancel_state: longtext('cancel_state'), // 'requested' | 'failed'
  cancel_attempts: int('cancel_attempts').notNull().default(0),
  review_status: longtext('review_status'), // 'pending' | 'resolved', for returned and partly delivered parcels
  review_outcome: longtext('review_outcome'), // 'delivered' | 'returned'
  review_note: longtext('review_note'),
  reviewed_by: longtext('reviewed_by'),
  reviewed_at: longtext('reviewed_at'),
  submitted_at: longtext('submitted_at'),
  last_synced_at: longtext('last_synced_at'),
  delivered_at: longtext('delivered_at'),
  cancelled_at: longtext('cancelled_at'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_shipments_active').on(sql`(CASE WHEN status <> 'cancelled' THEN order_id END)`, table.seller_id),
  index('idx_courier_shipments_poll').on(table.status, table.next_run_at),
  uniqueIndex('idx_courier_shipments_ref').on(table.provider, table.merchant_order_ref),
  index('idx_courier_shipments_tracking').on(table.tracking_number),
]);

export const courierShipmentEventsTable = mysqlTable('courier_shipment_events', {
  id: varchar('id', { length: 255 }).primaryKey(),
  shipment_id: varchar('shipment_id', { length: 255 }).notNull().references(() => courierShipmentsTable.id, { onDelete: 'cascade' }),
  event_type: varchar('event_type', { length: 255 }).notNull(),
  message: longtext('message'),
  occurred_at: varchar('occurred_at', { length: 255 }).notNull(),
  created_at: longtext('created_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_events_dedup').on(table.shipment_id, table.event_type, table.occurred_at),
]);

export const courierThanaMapTable = mysqlTable('courier_thana_map', {
  id: varchar('id', { length: 255 }).primaryKey(),
  provider: varchar('provider', { length: 255 }).notNull().default('paperfly'),
  thana_id: varchar('thana_id', { length: 255 }).notNull().references(() => thanasTable.id, { onDelete: 'cascade' }),
  courier_district: longtext('courier_district').notNull(),
  courier_thana: longtext('courier_thana').notNull(),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_thana_map_thana').on(table.provider, table.thana_id),
]);

export const imageAssetsTable = mysqlTable('image_assets', {
  id: varchar('id', { length: 255 }).primaryKey(),
  public_url: varchar('public_url', { length: 700 }).notNull().unique(),
  sha256: varchar('sha256', { length: 255 }).notNull(),
  original_path: longtext('original_path').notNull().default(sql`('')`),
  mime_type: longtext('mime_type').notNull(),
  width: int('width'),
  height: int('height'),
  has_alpha: int('has_alpha').default(0),
  is_animated: int('is_animated').default(0),
  is_svg: int('is_svg').default(0),
  skip_optimization: int('skip_optimization').default(0),
  quality_version: int('quality_version').default(1),
  status: varchar('status', { length: 255 }).notNull().default('pending'),
  variants_json: longtext('variants_json'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_image_assets_sha256').on(table.sha256),
  index('idx_image_assets_status').on(table.status),
]);

export const imageJobsTable = mysqlTable('image_jobs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  asset_id: longtext('asset_id').notNull(),
  sha256: varchar('sha256', { length: 255 }).notNull(),
  quality_version: int('quality_version').notNull().default(1),
  temp_path: longtext('temp_path').default(sql`('')`),
  status: varchar('status', { length: 255 }).notNull().default('pending'),
  attempts: int('attempts').notNull().default(0),
  error_message: longtext('error_message'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  index('idx_image_jobs_dedup').on(table.sha256, table.quality_version, table.status),
  index('idx_image_jobs_status').on(table.status, table.created_at),
]);

export const feedPollVotesTable = mysqlTable('feed_poll_votes', {
  post_id: varchar('post_id', { length: 255 }).notNull(),
  user_id: varchar('user_id', { length: 255 }).notNull(),
  option_id: varchar('option_id', { length: 255 }).notNull(),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
  index('idx_feed_poll_votes_post').on(table.post_id, table.option_id),
]);

export const sellerDeductionSettingsTable = mysqlTable('seller_deduction_settings', {
  id: varchar('id', { length: 255 }).primaryKey(),
  name: longtext('name').notNull(),
  trigger_type: longtext('trigger_type').notNull().default(sql`('order_confirmed')`),
  duration_value: int('duration_value').notNull().default(30),
  duration_unit: longtext('duration_unit').notNull().default(sql`('days')`),
  amount: double('amount').notNull().default(0),
  reason: longtext('reason').notNull(),
  is_active: int('is_active').notNull().default(1),
  cancel_on_completed: int('cancel_on_completed').notNull().default(0),
  created_by: longtext('created_by').notNull().default(sql`('Super Admin')`),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
});

export const sellerDeductionSchedulesTable = mysqlTable('seller_deduction_schedules', {
  id: varchar('id', { length: 255 }).primaryKey(),
  setting_id: varchar('setting_id', { length: 255 }).notNull(),
  setting_name: longtext('setting_name').notNull(),
  order_id: varchar('order_id', { length: 255 }).notNull(),
  seller_id: longtext('seller_id').notNull(),
  seller_name: longtext('seller_name').notNull(),
  amount: double('amount').notNull(),
  reason: longtext('reason').notNull(),
  trigger_time: longtext('trigger_time').notNull(),
  scheduled_execution_time: varchar('scheduled_execution_time', { length: 255 }).notNull(),
  status: varchar('status', { length: 255 }).notNull().default('pending'),
  executed_deduction_id: longtext('executed_deduction_id'),
  cancellation_reason: longtext('cancellation_reason'),
  is_held: int('is_held').notNull().default(0),
  hold_reason: longtext('hold_reason'),
  retry_count: int('retry_count').notNull().default(0),
  max_retries: int('max_retries').notNull().default(3),
  last_error: longtext('last_error'),
  last_reverified_at: longtext('last_reverified_at'),
  created_at: longtext('created_at').notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_deduction_schedule_order_setting').on(table.setting_id, table.order_id),
  index('idx_deduction_schedules_status_time').on(table.status, table.scheduled_execution_time),
]);

export const sellerDeductionRecordsTable = mysqlTable('seller_deduction_records', {
  id: varchar('id', { length: 255 }).primaryKey(),
  transaction_id: varchar('transaction_id', { length: 255 }).notNull().unique(),
  idempotency_key: varchar('idempotency_key', { length: 255 }).unique(),
  seller_id: varchar('seller_id', { length: 255 }).notNull(),
  seller_shop_id: longtext('seller_shop_id'),
  seller_name: longtext('seller_name').notNull(),
  seller_store_name: longtext('seller_store_name').notNull(),
  seller_type: longtext('seller_type').notNull().default(sql`('Retailer')`),
  seller_phone: longtext('seller_phone'),
  seller_email: longtext('seller_email'),
  deduction_type: varchar('deduction_type', { length: 255 }).notNull(),
  setting_id: varchar('setting_id', { length: 255 }),
  setting_name: longtext('setting_name'),
  related_order_id: varchar('related_order_id', { length: 255 }),
  category: longtext('category').notNull(),
  total_amount: double('total_amount').notNull(),
  deducted_from_balance: double('deducted_from_balance').notNull(),
  outstanding_amount_created: double('outstanding_amount_created').notNull(),
  adjusted_amount_applied: double('adjusted_amount_applied').notNull().default(0),
  previous_balance: double('previous_balance').notNull(),
  new_balance: double('new_balance').notNull(),
  reason: longtext('reason').notNull(),
  description: longtext('description'),
  reference_doc: longtext('reference_doc'),
  deduction_date: longtext('deduction_date'),
  status: varchar('status', { length: 255 }).notNull().default('completed'),
  invoice_number: varchar('invoice_number', { length: 255 }).notNull().unique(),
  created_by_user_id: longtext('created_by_user_id').notNull(),
  created_by_name: longtext('created_by_name').notNull(),
  reversed_at: longtext('reversed_at'),
  reversed_by_name: longtext('reversed_by_name'),
  reversed_reason: longtext('reversed_reason'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
  updated_at: longtext('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_deduction_auto_order_setting').on(sql`(CASE WHEN deduction_type = 'automatic' AND setting_id IS NOT NULL AND related_order_id IS NOT NULL AND status != 'reversed' THEN setting_id END)`, table.related_order_id),
  uniqueIndex('idx_deduction_idempotency_key').on(sql`(CASE WHEN idempotency_key IS NOT NULL THEN idempotency_key END)`),
  index('idx_deduction_records_seller_created').on(table.seller_id, table.created_at),
]);

export const sellerOutstandingBalancesTable = mysqlTable('seller_outstanding_balances', {
  seller_id: varchar('seller_id', { length: 255 }).primaryKey(),
  total_outstanding: double('total_outstanding').notNull().default(0),
  total_deductions_count: int('total_deductions_count').notNull().default(0),
  total_deducted_amount: double('total_deducted_amount').notNull().default(0),
  total_adjusted_amount: double('total_adjusted_amount').notNull().default(0),
  last_deduction_at: longtext('last_deduction_at'),
  updated_at: longtext('updated_at').notNull(),
});

export const sellerDeductionAdjustmentsTable = mysqlTable('seller_deduction_adjustments', {
  id: varchar('id', { length: 255 }).primaryKey(),
  adjustment_code: varchar('adjustment_code', { length: 255 }).notNull().unique(),
  seller_id: longtext('seller_id').notNull(),
  seller_name: longtext('seller_name').notNull(),
  deduction_record_id: longtext('deduction_record_id'),
  trigger_type: longtext('trigger_type').notNull(),
  source_order_id: longtext('source_order_id'),
  adjusted_amount: double('adjusted_amount').notNull(),
  previous_outstanding: double('previous_outstanding').notNull(),
  remaining_outstanding: double('remaining_outstanding').notNull(),
  statement_invoice_number: varchar('statement_invoice_number', { length: 255 }).notNull().unique(),
  note: longtext('note'),
  created_by_name: longtext('created_by_name'),
  created_at: longtext('created_at').notNull(),
});

export const sellerDeductionInvoicesTable = mysqlTable('seller_deduction_invoices', {
  id: varchar('id', { length: 255 }).primaryKey(),
  invoice_number: varchar('invoice_number', { length: 255 }).notNull().unique(),
  deduction_id: longtext('deduction_id').notNull(),
  seller_id: longtext('seller_id').notNull(),
  seller_name: longtext('seller_name').notNull(),
  invoice_type: longtext('invoice_type').notNull(),
  amount: double('amount').notNull(),
  details_json: longtext('details_json').notNull(),
  created_at: longtext('created_at').notNull(),
});

export const sellerDeductionExemptionsTable = mysqlTable('seller_deduction_exemptions', {
  seller_id: varchar('seller_id', { length: 255 }).primaryKey(),
  is_exempt: int('is_exempt').notNull().default(0),
  is_held: int('is_held').notNull().default(0),
  reason: longtext('reason'),
  updated_by: longtext('updated_by'),
  updated_at: longtext('updated_at').notNull(),
});

export const sellerDeductionAuditLogsTable = mysqlTable('seller_deduction_audit_logs', {
  id: varchar('id', { length: 255 }).primaryKey(),
  action_type: longtext('action_type').notNull(),
  entity_type: longtext('entity_type').notNull(),
  entity_id: longtext('entity_id'),
  seller_id: longtext('seller_id'),
  seller_name: longtext('seller_name'),
  order_id: longtext('order_id'),
  actor_id: longtext('actor_id'),
  actor_name: longtext('actor_name').notNull(),
  previous_value_json: longtext('previous_value_json'),
  new_value_json: longtext('new_value_json'),
  reason: longtext('reason'),
  created_at: varchar('created_at', { length: 255 }).notNull(),
}, (table) => [
  index('idx_deduction_audit_created').on(table.created_at),
]);

export const trendingMetricsTable = mysqlTable('trending_metrics', {
  product_id: varchar('product_id', { length: 255 }).primaryKey(),
  sales_score: double('sales_score').notNull().default(0),
  views_score: double('views_score').notNull().default(0),
  cart_score: double('cart_score').notNull().default(0),
  search_click_score: double('search_click_score').notNull().default(0),
  wishlist_score: double('wishlist_score').notNull().default(0),
  total_trend_score: double('total_trend_score').notNull().default(0),
  observation_days: int('observation_days').notNull().default(7),
  updated_at: longtext('updated_at').notNull(),
});
