// Generated from schema.ts by scripts/generate-dialect-schemas.ts. Do not edit by hand.
import { sql } from 'drizzle-orm';
import { check, doublePrecision, index, integer, pgTable, primaryKey, text, uniqueIndex } from 'drizzle-orm/pg-core';

export const usersTable = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  password_hash: text('password_hash').notNull(),
  role: text('role').notNull(), // 'buyer' | 'seller' | 'admin'
  is_verified: integer('is_verified').notNull().default(0),
  verification_token: text('verification_token'),
  verification_token_expires: text('verification_token_expires'),
  reset_token_hash: text('reset_token_hash'),
  reset_token_expires: text('reset_token_expires'),
  refresh_token_hash: text('refresh_token_hash'),
  two_factor_secret: text('two_factor_secret'),
  two_factor_temp_secret: text('two_factor_temp_secret'),
  two_factor_enabled: integer('two_factor_enabled').notNull().default(0),
  seller_status: text('seller_status').default('unverified'),
  business_type: text('business_type'),
  shop_id: text('shop_id'),
  customer_id: text('customer_id'),
  store_name: text('store_name'),
  store_description: text('store_description'),
  phone: text('phone'),
  avatar: text('avatar'),
  cover_photo: text('cover_photo'),
  address: text('address'),
  bio: text('bio'),
  is_locked: integer('is_locked').default(0),
  lock_reason: text('lock_reason'),
  is_suspended: integer('is_suspended').default(0),
  suspension_reason: text('suspension_reason'),
  suspended_at: text('suspended_at'),
  suspended_until: text('suspended_until'),
  is_banned: integer('is_banned').default(0),
  ban_reason: text('ban_reason'),
  banned_at: text('banned_at'),
  feed_restricted: integer('feed_restricted').default(0),
  feed_restriction_reason: text('feed_restriction_reason'),
  moderation_warnings: text('moderation_warnings'), // JSON array
  admin_type: text('admin_type'),
  designation: text('designation'),
  employee_id: text('employee_id'),
  role_id: text('role_id'),
  permissions: text('permissions'), // JSON array
  individual_permissions_add: text('individual_permissions_add'), // JSON array
  individual_permissions_revoke: text('individual_permissions_revoke'), // JSON array
  session_version: integer('session_version').default(1),
  seller_commission_percent: doublePrecision('seller_commission_percent'),
  seller_commission_active: integer('seller_commission_active').default(1),
  commission_free_start_at: text('commission_free_start_at'),
  commission_free_end_at: text('commission_free_end_at'),
  commission_free_duration_value: integer('commission_free_duration_value'),
  commission_free_duration_unit: text('commission_free_duration_unit'),
  kyc_data: text('kyc_data'), // JSON object
  notifications: text('notifications'), // JSON array
  addresses: text('addresses'), // JSON array
  payment_methods: text('payment_methods'), // JSON array
  tickets: text('tickets'), // JSON array
  following_sellers: text('following_sellers'), // JSON array
  reviews: text('reviews'), // JSON array
  joined_groups: text('joined_groups'), // JSON array
  posts: text('posts'), // JSON array
  cart: text('cart'), // JSON array
  wishlist: text('wishlist'), // JSON array
  cashback_balance: doublePrecision('cashback_balance').default(0),
  reward_points: integer('reward_points').default(0),
  withdrawn_amount: doublePrecision('withdrawn_amount').default(0),
  mobile_verified: integer('mobile_verified').notNull().default(1),
  account_active: integer('account_active').notNull().default(1),
  mobile_verified_at: text('mobile_verified_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('uq_users_email_role').on(table.email, table.role),
  index('idx_users_role_created').on(table.role, table.created_at),
]);

export const productsTable = pgTable('products', {
  id: text('id').primaryKey(),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name'),
  title: text('title').notNull(),
  description: text('description').notNull(),
  price: doublePrecision('price').notNull(),
  old_price: doublePrecision('old_price'),
  category: text('category').notNull(),
  stock: integer('stock').notNull().default(0),
  status: text('status').notNull().default('active'),
  image_url: text('image_url'),
  image_urls: text('image_urls'),
  video_url: text('video_url'),
  vendor_type: text('vendor_type'),
  sku: text('sku'),
  brand: text('brand'),
  badge: text('badge'),
  is_featured: integer('is_featured').default(0),
  special_offer_id: text('special_offer_id'),
  weight_kg: doublePrecision('weight_kg'),
  moq: integer('moq'),
  country_source: text('country_source'),
  import_cost_bdt: doublePrecision('import_cost_bdt'),
  origin_country: text('origin_country'),
  packaging_type: text('packaging_type').default('per_piece'),
  unit_weight: doublePrecision('unit_weight'),
  carton_weight: doublePrecision('carton_weight'),
  pieces_per_carton: integer('pieces_per_carton'),
  unit_cbm: doublePrecision('unit_cbm'),
  carton_cbm: doublePrecision('carton_cbm'),
  cbm_input_mode: text('cbm_input_mode').default('direct'),
  dim_length_cm: doublePrecision('dim_length_cm'),
  dim_width_cm: doublePrecision('dim_width_cm'),
  dim_height_cm: doublePrecision('dim_height_cm'),
  minimum_order_quantity: integer('minimum_order_quantity').default(1),
  minimum_order_unit: text('minimum_order_unit').default('pieces'),
  air_shipping_enabled: integer('air_shipping_enabled').default(0),
  air_calculation_method: text('air_calculation_method'),
  air_rate_per_kg: doublePrecision('air_rate_per_kg'),
  air_rate_per_cbm: doublePrecision('air_rate_per_cbm'),
  air_fixed_cost: doublePrecision('air_fixed_cost'),
  sea_shipping_enabled: integer('sea_shipping_enabled').default(0),
  sea_calculation_method: text('sea_calculation_method'),
  sea_rate_per_kg: doublePrecision('sea_rate_per_kg'),
  sea_rate_per_cbm: doublePrecision('sea_rate_per_cbm'),
  sea_fixed_cost: doublePrecision('sea_fixed_cost'),
  supplier_location: text('supplier_location'),
  meta_title: text('meta_title'),
  meta_keywords: text('meta_keywords'),
  meta_description: text('meta_description'),
  courier_status: text('courier_status').default('locked'),
  attributes_enabled: integer('attributes_enabled').default(0),
  colors_json: text('colors_json'),
  sizes_json: text('sizes_json'),
  views_count: integer('views_count').notNull().default(0),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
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

export const ordersTable = pgTable('orders', {
  id: text('id').primaryKey(),
  buyer_id: text('buyer_id').notNull(),
  buyer_name: text('buyer_name').notNull(),
  buyer_customer_id: text('buyer_customer_id'),
  buyer_phone: text('buyer_phone'),
  buyer_address: text('buyer_address'),
  buyer_district: text('buyer_district'),
  buyer_thana: text('buyer_thana'),
  items: text('items').notNull(), // JSON array of OrderItem
  total_amount: doublePrecision('total_amount').notNull(),
  total_product_price: doublePrecision('total_product_price'),
  total_import_shipping_cost: doublePrecision('total_import_shipping_cost'),
  total_bd_delivery_charge: doublePrecision('total_bd_delivery_charge'),
  grand_total: doublePrecision('grand_total'),
  sale_amount: doublePrecision('sale_amount'),
  marketplace_commission_type: text('marketplace_commission_type'),
  marketplace_commission_percent: doublePrecision('marketplace_commission_percent'),
  marketplace_commission_amount: doublePrecision('marketplace_commission_amount'),
  commission_free_applied: integer('commission_free_applied').default(0),
  cod_fee: doublePrecision('cod_fee'),
  cod_commission_amount: doublePrecision('cod_commission_amount'),
  seller_earnings: doublePrecision('seller_earnings'),
  is_cod: integer('is_cod').default(0),
  payment_method: text('payment_method'),
  payment_gateway: text('payment_gateway'),
  is_advance_paid: integer('is_advance_paid').default(0),
  requires_advance: integer('requires_advance').default(0),
  advance_percent: doublePrecision('advance_percent'),
  advance_amount: doublePrecision('advance_amount'),
  paid_amount: doublePrecision('paid_amount'),
  due_amount: doublePrecision('due_amount'),
  payment_choice: text('payment_choice'),
  sender_number: text('sender_number'),
  payment_sender_account: text('payment_sender_account'),
  sender_phone: text('sender_phone'),
  transaction_id: text('transaction_id'),
  trx_id: text('trx_id'),
  payment_status: text('payment_status'),
  payment_verified_at: text('payment_verified_at'),
  payment_verified_by: text('payment_verified_by'),
  order_segment: text('order_segment'),
  coupon_code: text('coupon_code'),
  coupon_discount: doublePrecision('coupon_discount'),
  applied_discount: doublePrecision('applied_discount'),
  is_free_shipping: integer('is_free_shipping').default(0),
  coupon_funded_by: text('coupon_funded_by'),
  commission_rate: doublePrecision('commission_rate'),
  commission_amount: doublePrecision('commission_amount'),
  status: text('status').notNull().default('pending'),
  status_history: text('status_history'), // JSON object
  invoice_number: text('invoice_number'),
  invoice_url: text('invoice_url'),
  delivery_partner: text('delivery_partner'),
  tracking_code: text('tracking_code'),
  estimated_delivery: text('estimated_delivery'),
  shipping_cost: doublePrecision('shipping_cost'),
  shipping_address: text('shipping_address'),
  idempotency_key: text('idempotency_key'),
  courier_dispatch: text('courier_dispatch'), // JSON summary for order lists; courier_shipments holds the real data
  call_state: text('call_state'), // JSON with the confirmation call fields (ivr_*) and the cancellation reason
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_orders_created_status').on(table.created_at, table.status, table.order_segment),
  uniqueIndex('idx_orders_idempotency_key').on(table.idempotency_key).where(sql`idempotency_key IS NOT NULL AND idempotency_key != ''`),
]);

export const categoriesTable = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  icon: text('icon'),
  image_url: text('image_url'),
  banner_url: text('banner_url'),
  description: text('description'),
  is_active: integer('is_active').default(1),
  created_at: text('created_at'),
  updated_at: text('updated_at'),
});

export const brandsTable = pgTable('brands', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  logo_url: text('logo_url'),
  is_active: integer('is_active').default(1),
  created_at: text('created_at'),
  updated_at: text('updated_at'),
});

export const couponsTable = pgTable('coupons', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  discount_type: text('discount_type').notNull(),
  value: doublePrecision('value').notNull(),
  first_order_only: integer('first_order_only').default(0),
  giftable_system: integer('giftable_system').default(0),
  intention_strategy: text('intention_strategy').default('Manual Usage'),
  funded_by: text('funded_by').default('platform'),
  category_restriction: text('category_restriction'),
  min_purchase: doublePrecision('min_purchase').default(0),
  max_discount: doublePrecision('max_discount'),
  total_usage_limit: integer('total_usage_limit').default(1000),
  per_user_limit: integer('per_user_limit').default(1),
  start_date: text('start_date'),
  expiry_date: text('expiry_date'),
  popup_deadline_hours: integer('popup_deadline_hours'),
  promote_banner_popup: integer('promote_banner_popup').default(0),
  banner_image: text('banner_image'),
  status: text('status').default('active'),
  times_used: integer('times_used').default(0),
  seller_type: text('seller_type').default('All Merchants'),
  created_at: text('created_at'),
  updated_at: text('updated_at'),
});

export const commissionSettingsTable = pgTable('commission_settings', {
  id: text('id').primaryKey(), // singleton
  platform_commission_enabled: integer('platform_commission_enabled').default(1),
  category_commission_enabled: integer('category_commission_enabled').default(1),
  seller_commission_enabled: integer('seller_commission_enabled').default(1),
  retailer_commission_percent: doublePrecision('retailer_commission_percent').default(3.0),
  wholesaler_commission_percent: doublePrecision('wholesaler_commission_percent').default(2.0),
  importer_commission_percent: doublePrecision('importer_commission_percent').default(1.5),
  cod_commission_percent: doublePrecision('cod_commission_percent').default(2.0),
  cod_fee: doublePrecision('cod_fee').default(0),
  category_commissions: text('category_commissions'), // JSON array
  seller_commissions: text('seller_commissions'), // JSON array
  new_seller_commission_free_enabled: integer('new_seller_commission_free_enabled').default(0),
  new_seller_commission_free_duration: integer('new_seller_commission_free_duration').default(30),
  new_seller_commission_free_unit: text('new_seller_commission_free_unit').default('days'),
  updated_at: text('updated_at'),
});

export const activityLogsTable = pgTable('activity_logs', {
  id: text('id').primaryKey(),
  action: text('action').notNull(),
  category: text('category').notNull().default('system'),
  actor_id: text('actor_id'),
  actor_name: text('actor_name'),
  actor_email: text('actor_email'),
  actor_role: text('actor_role'),
  ip: text('ip'),
  status: text('status').notNull().default('success'),
  details: text('details').notNull(),
  metadata: text('metadata'),
  created_at: text('created_at').notNull(),
});

export const communicationSettingsTable = pgTable('communication_settings', {
  id: text('id').primaryKey(), // 'default'
  sms_enabled: integer('sms_enabled').notNull().default(0),
  sms_provider: text('sms_provider').notNull().default('ssl_wireless'),
  sms_api_url: text('sms_api_url'),
  sms_api_key_enc: text('sms_api_key_enc'),
  sms_api_secret_enc: text('sms_api_secret_enc'),
  sms_username: text('sms_username'), // Account login for providers that need one (MiMSMS)
  sms_order_updates_enabled: integer('sms_order_updates_enabled').notNull().default(0),
  sms_balance: doublePrecision('sms_balance'),
  sms_balance_expires_at: text('sms_balance_expires_at'),
  sms_balance_checked_at: text('sms_balance_checked_at'),
  sms_balance_alerts: text('sms_balance_alerts'), // Alerts already sent: 'low', 'expiry'
  sms_sender_id: text('sms_sender_id'),
  sms_sandbox_mode: integer('sms_sandbox_mode').notNull().default(0),
  sms_connection_status: text('sms_connection_status').notNull().default('disconnected'),
  sms_last_tested_at: text('sms_last_tested_at'),
  sms_last_error: text('sms_last_error'),
  email_enabled: integer('email_enabled').notNull().default(0),
  email_provider: text('email_provider').notNull().default('custom_smtp'),
  email_smtp_host: text('email_smtp_host'),
  email_smtp_port: integer('email_smtp_port').default(587),
  email_smtp_secure: integer('email_smtp_secure').notNull().default(0),
  email_smtp_user: text('email_smtp_user'),
  email_smtp_pass_enc: text('email_smtp_pass_enc'),
  email_api_url: text('email_api_url'),
  email_api_key_enc: text('email_api_key_enc'),
  email_domain: text('email_domain'),
  email_sender_address: text('email_sender_address'),
  email_sender_name: text('email_sender_name').notNull().default('AR Market BD'),
  email_sandbox_mode: integer('email_sandbox_mode').notNull().default(0),
  email_connection_status: text('email_connection_status').notNull().default('disconnected'),
  email_last_tested_at: text('email_last_tested_at'),
  email_last_error: text('email_last_error'),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const otpVerificationsTable = pgTable('otp_verifications', {
  id: text('id').primaryKey(),
  user_id: text('user_id'),
  phone_normalized: text('phone_normalized').notNull(),
  purpose: text('purpose').notNull(), // 'registration' | 'password_reset'
  otp_salt: text('otp_salt').notNull(),
  otp_hash: text('otp_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  resend_count: integer('resend_count').notNull().default(0),
  last_sent_at: text('last_sent_at').notNull(),
  expires_at: text('expires_at').notNull(),
  consumed_at: text('consumed_at'),
  blocked_until: text('blocked_until'),
  reset_token_hash: text('reset_token_hash'),
  reset_token_expires_at: text('reset_token_expires_at'),
  reset_token_consumed_at: text('reset_token_consumed_at'),
  ip_address: text('ip_address'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_otp_expires').on(table.expires_at),
  index('idx_otp_phone_purpose').on(table.phone_normalized, table.purpose, table.created_at),
  index('idx_otp_reset_hash').on(table.reset_token_hash),
]);

export const notificationJobsTable = pgTable('notification_jobs', {
  id: text('id').primaryKey(),
  idempotency_key: text('idempotency_key').notNull().unique(),
  channel: text('channel').notNull(), // 'email' | 'sms'
  category: text('category').notNull(), // 'order_status' | 'seller_status' | 'ticket_status' | 'otp' | 'system'
  recipient_address: text('recipient_address').notNull(),
  recipient_user_id: text('recipient_user_id'),
  subject: text('subject'),
  payload_json: text('payload_json').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'processing' | 'sent' | 'skipped' | 'failed' | 'permanent_failure'
  attempts: integer('attempts').notNull().default(0),
  max_attempts: integer('max_attempts').notNull().default(3),
  next_run_at: text('next_run_at').notNull(),
  last_error: text('last_error'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_notification_jobs_poll').on(table.status, table.next_run_at),
]);

export const communicationLogsTable = pgTable('communication_logs', {
  id: text('id').primaryKey(),
  channel: text('channel').notNull(), // 'sms' | 'email' | 'in_app'
  category: text('category').notNull(), // 'otp_registration' | 'otp_password_reset' | 'order_status' | 'seller_status' | 'ticket_status' | 'connection_test'
  provider: text('provider').notNull(),
  recipient_masked: text('recipient_masked').notNull(),
  status: text('status').notNull(), // 'sent' | 'queued' | 'retrying' | 'failed' | 'permanent_failure' | 'sandbox'
  error_message: text('error_message'),
  retry_count: integer('retry_count').notNull().default(0),
  metadata_json: text('metadata_json'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_comm_logs_channel_cat').on(table.channel, table.category, table.created_at),
  index('idx_comm_logs_created').on(table.created_at),
]);


export const reviewsTable = pgTable('reviews', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  user_name: text('user_name'),
  product_id: text('product_id').notNull(),
  product_title: text('product_title'),
  seller_id: text('seller_id'),
  order_id: text('order_id').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  image_urls: text('image_urls'), // JSON array
  status: text('status').default('published'), // 'published' | 'unpublished'
  seller_reply: text('seller_reply'),
  seller_reply_at: text('seller_reply_at'),
  admin_reply: text('admin_reply'),
  admin_reply_at: text('admin_reply_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const ticketsTable = pgTable('tickets', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  user_name: text('user_name').notNull(),
  user_email: text('user_email').notNull(),
  subject: text('subject').notNull(),
  category: text('category').default('General'),
  message: text('message').notNull(),
  attachment_url: text('attachment_url'),
  status: text('status').notNull().default('pending'), // 'pending' | 'resolved'
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const sellerWithdrawalsTable = pgTable('seller_withdrawals', {
  id: text('id').primaryKey(),
  request_code: text('request_code'),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name'),
  shop_id: text('shop_id'),
  amount: doublePrecision('amount').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'completed' | 'rejected'
  payment_method_id: text('payment_method_id').notNull(),
  payment_provider: text('payment_provider').notNull(),
  account_type: text('account_type'),
  account_number: text('account_number').notNull(),
  account_holder_name: text('account_holder_name'),
  bank_name: text('bank_name'),
  branch_name: text('branch_name'),
  routing_code: text('routing_code'),
  note: text('note'),
  admin_note: text('admin_note'),
  paid_at: text('paid_at'),
  processed_at: text('processed_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_withdrawals_status_created').on(table.status, table.created_at),
]);

export const blogCategoriesTable = pgTable('blog_categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const blogsTable = pgTable('blogs', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  short_description: text('short_description').notNull(),
  content_html: text('content_html').notNull(),
  featured_image: text('featured_image'),
  category_id: text('category_id').references(() => blogCategoriesTable.id, { onDelete: 'set null' }),
  category_name: text('category_name').notNull(),
  author_name: text('author_name').notNull(),
  status: text('status').notNull().default('unpublished'), // 'published' | 'unpublished'
  seo_title: text('seo_title'),
  meta_description: text('meta_description'),
  published_at: text('published_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_blogs_category_status').on(table.category_id, table.status),
  index('idx_blogs_status_published').on(table.status, table.published_at, table.created_at),
]);

export const feedCommentsTable = pgTable('feed_comments', {
  id: text('id').primaryKey(),
  post_id: text('post_id').notNull(),
  user_id: text('user_id'),
  author_name: text('author_name').notNull(),
  author_role: text('author_role'),
  author_avatar: text('author_avatar'),
  author_phone: text('author_phone'),
  author_email: text('author_email'),
  content: text('content').notNull(),
  status: text('status').notNull().default('published'), // 'published' | 'removed' | 'suspended'
  moderated_at: text('moderated_at'),
  moderated_by: text('moderated_by'),
  moderation_reason: text('moderation_reason'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_feed_comments_post').on(table.post_id, table.created_at),
  index('idx_feed_comments_status').on(table.status),
]);

export const feedReportsTable = pgTable('feed_reports', {
  id: text('id').primaryKey(),
  report_type: text('report_type').notNull(), // 'post' | 'comment'
  reason: text('reason').notNull(),
  details: text('details'),
  status: text('status').notNull().default('pending'), // 'pending' | 'resolved' | 'dismissed' | 'escalated'
  reporter_user_id: text('reporter_user_id'),
  reporter_name: text('reporter_name').notNull(),
  reporter_phone: text('reporter_phone'),
  reporter_email: text('reporter_email'),
  reported_user_id: text('reported_user_id'),
  reported_name: text('reported_name').notNull(),
  reported_phone: text('reported_phone'),
  reported_email: text('reported_email'),
  post_id: text('post_id').notNull(),
  comment_id: text('comment_id'),
  content_title: text('content_title'),
  content_snapshot: text('content_snapshot').notNull(),
  content_media_json: text('content_media_json'),
  content_status: text('content_status').notNull().default('published'), // 'published' | 'removed' | 'suspended' | 'deleted'
  last_action: text('last_action'),
  admin_notes: text('admin_notes'),
  escalation_note: text('escalation_note'),
  reviewed_by: text('reviewed_by'),
  reviewed_at: text('reviewed_at'),
  action_history_json: text('action_history_json'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_feed_reports_status_created').on(table.status, table.created_at),
  index('idx_feed_reports_target').on(table.post_id, table.comment_id),
  index('idx_feed_reports_type_created').on(table.report_type, table.created_at),
]);

export const feedContentOverridesTable = pgTable('feed_content_overrides', {
  target_key: text('target_key').primaryKey(), // '<post|comment>:<id>'
  target_type: text('target_type').notNull(),
  target_id: text('target_id').notNull(),
  status: text('status').notNull().default('published'), /// 'published' | 'removed' | 'suspended' | 'deleted'
  moderated_by: text('moderated_by'),
  reason: text('reason'),
  updated_at: text('updated_at').notNull(),
});

export const kycDocumentsTable = pgTable('kyc_documents', {
  id: text('id').primaryKey(),
  seller_id: text('seller_id').notNull(),
  field_type: text('field_type').notNull().default('general'), // 'nid_front' | 'nid_back' | 'trade_license' | 'photo' | 'general'
  sha256: text('sha256').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'processing' | 'ready' | 'failed'
  avif_path: text('avif_path'),
  webp_path: text('webp_path'),
  thumb_avif_path: text('thumb_avif_path'),
  thumb_webp_path: text('thumb_webp_path'),
  width: integer('width'),
  height: integer('height'),
  quality: integer('quality').notNull().default(85),
  size_bytes: integer('size_bytes'),
  thumb_size_bytes: integer('thumb_size_bytes'),
  error_message: text('error_message'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_kyc_docs_seller').on(table.seller_id, table.created_at),
  index('idx_kyc_docs_sha256').on(table.sha256, table.status),
]);

export const kycJobsTable = pgTable('kyc_jobs', {
  id: text('id').primaryKey(),
  doc_id: text('doc_id').notNull(),
  seller_id: text('seller_id').notNull(),
  sha256: text('sha256').notNull(),
  temp_path: text('temp_path').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'processing' | 'completed' | 'failed'
  attempts: integer('attempts').notNull().default(0),
  error_message: text('error_message'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_kyc_jobs_status').on(table.status, table.created_at),
]);

export const platformExpensesTable = pgTable('platform_expenses', {
  id: text('id').primaryKey(),
  category: text('category').notNull(), // 'operational' | 'marketing' | 'refund' | 'other'
  title: text('title').notNull(),
  amount: doublePrecision('amount').notNull(),
  expense_date: text('expense_date').notNull(), // YYYY-MM-DD (BST UTC+6)
  notes: text('notes'),
  created_by: text('created_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_expenses_date_cat').on(table.expense_date, table.category),
]);

export const analyticsEventsTable = pgTable('analytics_events', {
  id: text('id').primaryKey(),
  event_type: text('event_type').notNull(), // 'product_view' | 'page_view' | 'checkout_start'
  product_id: text('product_id'),
  seller_id: text('seller_id'),
  category: text('category'),
  page_path: text('page_path'),
  referrer_source: text('referrer_source').notNull().default('direct'), // 'direct' | 'search' | 'social' | 'referral' | 'campaign'
  device_type: text('device_type').notNull().default('desktop'), // 'desktop' | 'mobile' | 'tablet'
  session_id: text('session_id'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_analytics_events_type_created').on(table.event_type, table.created_at, table.product_id),
]);

export const levelConfigsTable = pgTable('level_configs', {
  id: text('id').primaryKey(), // 'seller' | 'customer'
  config_json: text('config_json').notNull(),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const userLevelStatesTable = pgTable('user_level_states', {
  user_id: text('user_id').primaryKey(),
  role_scope: text('role_scope').notNull(), // 'seller' | 'customer'
  current_level: text('current_level').notNull().default('unqualified'), // 'unqualified' | 'bronze' | 'silver' | 'gold'
  eligible_level: text('eligible_level').notNull().default('unqualified'),
  is_manual_override: integer('is_manual_override').notNull().default(0),
  manual_reason: text('manual_reason'),
  grace_started_at: text('grace_started_at'),
  grace_expires_at: text('grace_expires_at'),
  metrics_json: text('metrics_json'),
  last_evaluated_at: text('last_evaluated_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_user_level_states_scope_level').on(table.role_scope, table.current_level),
]);

export const levelHistoryTable = pgTable('level_history', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  user_name: text('user_name'),
  user_role: text('user_role').notNull(), // 'seller' | 'customer'
  previous_level: text('previous_level').notNull(),
  new_level: text('new_level').notNull(),
  change_type: text('change_type').notNull(), // 'auto_upgrade' | 'auto_downgrade' | 'manual_change'
  reason: text('reason'),
  changed_by_id: text('changed_by_id'),
  changed_by_name: text('changed_by_name'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_level_history_role_created').on(table.user_role, table.created_at),
  index('idx_level_history_user').on(table.user_id, table.created_at),
]);

export const lowStockNotificationsTable = pgTable('low_stock_notifications', {
  product_id: text('product_id').primaryKey(),
  seller_id: text('seller_id').notNull(),
  last_notified_stock: integer('last_notified_stock').notNull().default(0),
  last_notified_at: text('last_notified_at').notNull(),
  last_notified_by: text('last_notified_by'),
  last_source: text('last_source').notNull().default('auto'), // 'auto' | 'admin_manual'
  notification_count: integer('notification_count').notNull().default(1),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_low_stock_notifications_seller').on(table.seller_id, table.updated_at),
]);

export const siteBrandingTable = pgTable('site_branding', {
  id: text('id').primaryKey(),
  dashboard_logo_url: text('dashboard_logo_url'),
  storefront_logo_url: text('storefront_logo_url'),
  invoice_logo_url: text('invoice_logo_url'),
  favicon_url: text('favicon_url'),
  marketplace_active: integer('marketplace_active').notNull().default(1),
  marketplace_primary_value: text('marketplace_primary_value').notNull().default('16 Active Taxonomy Categories'),
  marketplace_audit_notes: text('marketplace_audit_notes').notNull().default('Verified multi-vendor marketplace governance & brand identity settings.'),
  footer_legal_links_json: text('footer_legal_links_json'),
  footer_copyright_text: text('footer_copyright_text'),
  footer_brand_description: text('footer_brand_description'),
  footer_company_address: text('footer_company_address'),
  footer_contact_phone: text('footer_contact_phone'),
  footer_contact_email: text('footer_contact_email'),
  footer_contact_hours: text('footer_contact_hours'),
  footer_social_links_json: text('footer_social_links_json'),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const countriesTable = pgTable('countries', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_countries_code_ci').on(sql`UPPER(${table.code})`),
  uniqueIndex('idx_countries_name_ci').on(sql`LOWER(${table.name})`),
]);

export const districtsTable = pgTable('districts', {
  id: text('id').primaryKey(),
  country_id: text('country_id')
    .notNull()
    .references(() => countriesTable.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  bn_name: text('bn_name'),
  division: text('division'),
  is_inside_dhaka: integer('is_inside_dhaka').notNull().default(0),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_districts_country_id').on(table.country_id),
  uniqueIndex('idx_districts_country_name_ci').on(table.country_id, sql`LOWER(${table.name})`),
]);

export const thanasTable = pgTable('thanas', {
  id: text('id').primaryKey(),
  district_id: text('district_id')
    .notNull()
    .references(() => districtsTable.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_thanas_district_id').on(table.district_id),
  uniqueIndex('idx_thanas_district_name_ci').on(table.district_id, sql`LOWER(${table.name})`),
]);

export const locationDisplaySettingsTable = pgTable('location_display_settings', {
  page_key: text('page_key').primaryKey(),
  label: text('label').notNull(),
  show_country: integer('show_country').notNull().default(1),
  show_district: integer('show_district').notNull().default(1),
  show_thana: integer('show_thana').notNull().default(0),
  updated_at: text('updated_at').notNull(),
});

export const chatSettingsTable = pgTable('chat_settings', {
  id: text('id').primaryKey(), // 'singleton'
  assistant_name: text('assistant_name').notNull().default('Sobai AI'),
  subtitle: text('subtitle').notNull().default('Your Smart Shopping Assistant'),
  welcome_message: text('welcome_message')
    .notNull()
    .default('Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.'),
  theme_color: text('theme_color').notNull().default('#008080'),
  logo_url: text('logo_url'),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const chatFaqsTable = pgTable('chat_faqs', {
  id: text('id').primaryKey(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_chat_faqs_order').on(table.sort_order, table.created_at),
]);

export const chatSessionsTable = pgTable('chat_sessions', {
  id: text('id').primaryKey(),
  session_type: text('session_type').notNull(), // 'guest' | 'registered'
  user_id: text('user_id'),
  guest_token_hash: text('guest_token_hash'),
  customer_name: text('customer_name').notNull(),
  customer_phone: text('customer_phone'),
  customer_email: text('customer_email'),
  customer_avatar: text('customer_avatar'),
  guest_problem: text('guest_problem'),
  status: text('status').notNull().default('active'), // 'active' | 'closed'
  assigned_employee_id: text('assigned_employee_id'),
  assigned_employee_name: text('assigned_employee_name'),
  assigned_employee_designation: text('assigned_employee_designation'),
  assigned_at: text('assigned_at'),
  unread_staff_count: integer('unread_staff_count').notNull().default(0),
  unread_customer_count: integer('unread_customer_count').notNull().default(0),
  last_message_preview: text('last_message_preview'),
  last_message_at: text('last_message_at').notNull(),
  closed_at: text('closed_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_chat_sessions_assigned').on(table.assigned_employee_id, table.status),
  index('idx_chat_sessions_status_last').on(table.status, table.last_message_at),
  index('idx_chat_sessions_user').on(table.user_id, table.last_message_at),
]);

export const chatMessagesTable = pgTable('chat_messages', {
  id: text('id').primaryKey(),
  session_id: text('session_id')
    .notNull()
    .references(() => chatSessionsTable.id, { onDelete: 'cascade' }),
  sender_role: text('sender_role').notNull(), // 'guest' | 'customer' | 'admin' | 'employee' | 'system'
  sender_id: text('sender_id'),
  sender_name: text('sender_name').notNull(),
  sender_avatar: text('sender_avatar'),
  sender_designation: text('sender_designation'),
  content: text('content').notNull(),
  is_read: integer('is_read').notNull().default(0),
  edited_at: text('edited_at'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_chat_messages_session').on(table.session_id, table.created_at),
]);

export const rbacRolesTable = pgTable('rbac_roles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  is_system_protected: integer('is_system_protected').notNull().default(0),
  is_template: integer('is_template').notNull().default(0),
  permissions_json: text('permissions_json').notNull(), // JSON array
  created_by: text('created_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_rbac_roles_name_ci').on(sql`LOWER(${table.name})`),
]);

export const employeeIdSequenceTable = pgTable('employee_id_sequence', {
  id: text('id').primaryKey(), // 'employee'
  last_seq: integer('last_seq').notNull().default(0),
  updated_at: text('updated_at').notNull(),
});

export const employeeProfilesTable = pgTable('employee_profiles', {
  user_id: text('user_id').primaryKey(),
  employee_id: text('employee_id').notNull().unique(),
  role_id: text('role_id'),
  nid_number: text('nid_number').notNull(),
  nid_front_doc_id: text('nid_front_doc_id'),
  nid_back_doc_id: text('nid_back_doc_id'),
  photo_doc_id: text('photo_doc_id'),
  account_status: text('account_status').notNull().default('active'), // 'active' | 'suspended' | 'banned'
  suspended_at: text('suspended_at'),
  suspended_until: text('suspended_until'),
  suspension_reason: text('suspension_reason'),
  ban_reason: text('ban_reason'),
  banned_at: text('banned_at'),
  created_by: text('created_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_employee_profiles_emp_id').on(table.employee_id),
  index('idx_employee_profiles_role_id').on(table.role_id),
  index('idx_employee_profiles_status').on(table.account_status, table.suspended_until),
]);

export const employeeDocumentsTable = pgTable('employee_documents', {
  id: text('id').primaryKey(),
  employee_user_id: text('employee_user_id').notNull(),
  doc_type: text('doc_type').notNull(), // 'nid_front' | 'nid_back' | 'photo'
  webp_rel_path: text('webp_rel_path').notNull(),
  size_bytes: integer('size_bytes').notNull(),
  width: integer('width'),
  height: integer('height'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_employee_docs_user').on(table.employee_user_id, table.doc_type),
]);

export const employeeAuditLogsTable = pgTable('employee_audit_logs', {
  id: text('id').primaryKey(),
  actor_id: text('actor_id'),
  actor_name: text('actor_name'),
  actor_email: text('actor_email'),
  target_user_id: text('target_user_id'),
  target_employee_id: text('target_employee_id'),
  target_name: text('target_name'),
  action_type: text('action_type').notNull(),
  previous_value_json: text('previous_value_json'),
  new_value_json: text('new_value_json'),
  reason: text('reason'),
  ip_address: text('ip_address'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_employee_audit_created').on(table.created_at),
  index('idx_employee_audit_target').on(table.target_user_id, table.created_at),
]);

export const feedPostsTable = pgTable('feed_posts', {
  id: text('id').primaryKey(),
  author_id: text('author_id').notNull(),
  author_role: text('author_role').notNull().default('buyer'),
  content_type: text('content_type').notNull().default('general'),
  title: text('title'),
  content: text('content').notNull().default(''),
  tag: text('tag').notNull().default('Community Feed'),
  group_id: text('group_id'),
  group_name: text('group_name'),
  linked_product_id: text('linked_product_id'),
  product_segment: text('product_segment'),
  media_type: text('media_type').notNull().default('none'),
  media_urls_json: text('media_urls_json'),
  video_url: text('video_url'),
  poll_question: text('poll_question'),
  poll_options_json: text('poll_options_json'),
  poll_duration_label: text('poll_duration_label'),
  poll_starts_at: text('poll_starts_at'),
  poll_ends_at: text('poll_ends_at'),
  poll_closed_at: text('poll_closed_at'),
  is_closed: integer('is_closed').notNull().default(0),
  quality_score: doublePrecision('quality_score').notNull().default(0.5),
  engagement_score: doublePrecision('engagement_score').notNull().default(0),
  likes_count: integer('likes_count').notNull().default(0),
  comments_count: integer('comments_count').notNull().default(0),
  shares_count: integer('shares_count').notNull().default(0),
  saves_count: integer('saves_count').notNull().default(0),
  views_count: integer('views_count').notNull().default(0),
  status: text('status').notNull().default('published'),
  moderation_status: text('moderation_status').notNull().default('published'),
  is_pinned: integer('is_pinned').notNull().default(0),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_feed_posts_author').on(table.author_id, table.created_at),
  index('idx_feed_posts_group').on(table.group_id, table.created_at),
  index('idx_feed_posts_poll_expiry').on(table.is_closed, table.poll_ends_at),
  index('idx_feed_posts_status_created').on(table.status, table.moderation_status, table.created_at),
  index('idx_feed_posts_type').on(table.content_type, table.created_at),
]);

export const feedReactionsTable = pgTable('feed_reactions', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  reaction_type: text('reaction_type').notNull().default('like'),
  created_at: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
  index('idx_feed_reactions_user').on(table.user_id, table.created_at),
]);

export const feedSavesTable = pgTable('feed_saves', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  created_at: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
  index('idx_feed_saves_user').on(table.user_id, table.created_at),
]);

export const feedSharesTable = pgTable('feed_shares', {
  id: text('id').primaryKey(),
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  channel: text('channel').notNull().default('copy_link'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_feed_shares_post').on(table.post_id, table.created_at),
]);

export const feedHidesTable = pgTable('feed_hides', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  created_at: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
]);

export const feedImpressionsTable = pgTable('feed_impressions', {
  user_id: text('user_id').notNull(),
  post_id: text('post_id').notNull(),
  view_count: integer('view_count').notNull().default(1),
  last_seen_at: text('last_seen_at').notNull(),
  clicked: integer('clicked').notNull().default(0),
  dwell_ms: integer('dwell_ms').notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.user_id, table.post_id] }),
  index('idx_feed_impressions_user').on(table.user_id, table.last_seen_at),
]);

export const userFollowsTable = pgTable('user_follows', {
  follower_id: text('follower_id').notNull(),
  following_id: text('following_id').notNull(),
  created_at: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.follower_id, table.following_id] }),
  index('idx_user_follows_following').on(table.following_id, table.created_at),
]);

export const profileViewsTable = pgTable('profile_views', {
  id: text('id').primaryKey(),
  profile_user_id: text('profile_user_id').notNull(),
  viewer_id: text('viewer_id'),
  session_key: text('session_key'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_profile_views_target').on(table.profile_user_id, table.created_at),
]);

export const userInterestsTable = pgTable('user_interests', {
  user_id: text('user_id').notNull(),
  interest_type: text('interest_type').notNull(),
  interest_key: text('interest_key').notNull(),
  weight: doublePrecision('weight').notNull().default(1),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.user_id, table.interest_type, table.interest_key] }),
  index('idx_user_interests_user').on(table.user_id, table.weight),
]);

export const feedGroupsTable = pgTable('feed_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  category: text('category'),
  image_url: text('image_url'),
  privacy: text('privacy').notNull().default('public'),
  status: text('status').notNull().default('active'),
  is_blocked: integer('is_blocked').notNull().default(0),
  members_count: integer('members_count').notNull().default(1),
  created_by: text('created_by'),
  created_by_name: text('created_by_name'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_feed_groups_public').on(table.privacy, table.status, table.is_blocked),
]);

export const feedGroupMembersTable = pgTable('feed_group_members', {
  group_id: text('group_id').notNull(),
  user_id: text('user_id').notNull(),
  role: text('role').notNull().default('member'),
  joined_at: text('joined_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.group_id, table.user_id] }),
  index('idx_feed_group_members_user').on(table.user_id, table.joined_at),
]);

export const feedNotificationsTable = pgTable('feed_notifications', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  actor_id: text('actor_id'),
  actor_name: text('actor_name'),
  actor_avatar: text('actor_avatar'),
  event_type: text('event_type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  target_type: text('target_type').notNull(),
  target_id: text('target_id').notNull(),
  target_url: text('target_url').notNull(),
  post_id: text('post_id'),
  group_id: text('group_id'),
  is_read: integer('is_read').notNull().default(0),
  idempotency_key: text('idempotency_key').unique(),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_feed_notif_user_read_created').on(table.user_id, table.is_read, table.created_at),
]);

export const feedRankingConfigTable = pgTable('feed_ranking_config', {
  id: text('id').primaryKey(),
  weights_json: text('weights_json').notNull(),
  recycling_config_json: text('recycling_config_json').notNull(),
  carousel_config_json: text('carousel_config_json').notNull(),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

/** SMS waiting for a delivery report. Rows, and the phone numbers in them, are deleted after the final result. */
export const smsDeliveryChecksTable = pgTable('sms_delivery_checks', {
  log_id: text('log_id').primaryKey(),
  tracking_id: text('tracking_id').notNull(),
  recipient_enc: text('recipient_enc').notNull(),
  attempts: integer('attempts').notNull().default(0),
  next_check_at: text('next_check_at').notNull(),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_sms_delivery_checks_due').on(table.next_check_at),
]);

/** The courier's own list of places, imported by an admin. */
export const courierAreasTable = pgTable('courier_areas', {
  provider: text('provider').notNull(),
  district: text('district').notNull(),
  thana: text('thana').notNull(),
}, (table) => [
  primaryKey({ columns: [table.provider, table.district, table.thana] }),
]);

/** Phone calls. Only a masked number is kept, and call audio is never stored. */
export const callLogsTable = pgTable('call_logs', {
  id: text('id').primaryKey(),
  provider_call_id: text('provider_call_id'),
  direction: text('direction').notNull(), // 'outbound' | 'inbound'
  purpose: text('purpose').notNull(), // 'confirmation' | 'retry' | 'test' | 'inbound'
  order_id: text('order_id'),
  phone_masked: text('phone_masked').notNull(),
  status: text('status').notNull(), // See CallStatus in app/Services/callLogService.ts
  digits: text('digits'),
  duration_seconds: integer('duration_seconds'),
  error: text('error'),
  initiated_by: text('initiated_by'),
  answered_at: text('answered_at'),
  ended_at: text('ended_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_call_logs_created').on(table.created_at),
  index('idx_call_logs_order').on(table.order_id, table.created_at),
  index('idx_call_logs_provider').on(table.provider_call_id),
]);

/** Webhook events already handled, so a repeated one changes nothing. */
export const callEventsTable = pgTable('call_events', {
  call_id: text('call_id').notNull().references(() => callLogsTable.id, { onDelete: 'cascade' }),
  event_key: text('event_key').notNull(),
  created_at: text('created_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.call_id, table.event_key] }),
]);

export const homepageBannersTable = pgTable('homepage_banners', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(), // 'main' | 'side' | 'category'
  badge: text('badge').notNull().default(''),
  title: text('title').notNull().default(''),
  desktop_title: text('desktop_title').notNull().default(''),
  subheading: text('subheading').notNull().default(''),
  description: text('description').notNull().default(''),
  image_url: text('image_url').notNull(), // Uploaded path, https URL, or 'default:<name>' for a bundled image
  cta_text: text('cta_text').notNull().default(''),
  cta_link: text('cta_link').notNull().default(''),
  badge_color: text('badge_color').notNull().default(''),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  check('chk_homepage_banners_kind', sql`kind IN ('main', 'side', 'category')`),
]);

export const courierSettingsTable = pgTable('courier_settings', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().default('paperfly'),
  is_enabled: integer('is_enabled').notNull().default(0),
  api_base_url: text('api_base_url'),
  username_enc: text('username_enc'),
  password_enc: text('password_enc'),
  api_key_enc: text('api_key_enc'),
  merchant_code: text('merchant_code'), // Main merchant, used for warehouse pickups
  warehouse_contact_name: text('warehouse_contact_name'),
  warehouse_phone: text('warehouse_phone'),
  warehouse_address: text('warehouse_address'),
  warehouse_district: text('warehouse_district'),
  warehouse_thana: text('warehouse_thana'),
  payout_mode: text('payout_mode'), // 'beftn' | 'cash' | 'bkash' | 'rocket' | 'nagad'
  payout_account_name: text('payout_account_name'),
  payout_account_number_enc: text('payout_account_number_enc'),
  payout_bank_name: text('payout_bank_name'),
  payout_bank_branch: text('payout_bank_branch'),
  payout_routing_number: text('payout_routing_number'),
  connection_status: text('connection_status').notNull().default('disconnected'),
  last_tested_at: text('last_tested_at'),
  last_error: text('last_error'),
  updated_by: text('updated_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const courierMerchantsTable = pgTable('courier_merchants', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().default('paperfly'),
  seller_id: text('seller_id').notNull(),
  merchant_code: text('merchant_code'),
  product_nature: text('product_nature'),
  contact_name: text('contact_name'),
  contact_phone: text('contact_phone'),
  pickup_address: text('pickup_address'),
  pickup_district: text('pickup_district'),
  pickup_thana: text('pickup_thana'),
  pickup_changed: integer('pickup_changed').notNull().default(0), // Changed after registration, so orders must carry the address
  status: text('status').notNull().default('pending'), // 'pending' | 'registered' | 'needs_code' | 'failed'
  attempts: integer('attempts').notNull().default(0),
  next_run_at: text('next_run_at'),
  last_error: text('last_error'),
  registered_at: text('registered_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_merchants_seller').on(table.provider, table.seller_id),
]);

export const courierShipmentsTable = pgTable('courier_shipments', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().default('paperfly'),
  order_id: text('order_id').notNull(),
  seller_id: text('seller_id').notNull(),
  merchant_code: text('merchant_code'),
  merchant_order_ref: text('merchant_order_ref').notNull(), // Unique order reference sent to the courier
  tracking_number: text('tracking_number'),
  pickup_type: text('pickup_type').notNull().default('seller'), // 'seller' | 'warehouse'
  product_size: text('product_size').notNull().default('standard'), // 'standard' | 'large' | 'special'
  delivery_option: text('delivery_option').notNull().default('regular'), // 'regular' | 'express'
  cod_amount: doublePrecision('cod_amount').notNull().default(0),
  status: text('status').notNull().default('pending'), // 'pending' | 'processing' | 'submitted' | 'picked' | 'in_transit' | 'out_for_delivery' | 'on_hold' | 'delivered' | 'partial' | 'returned' | 'cancelled' | 'failed'
  attempts: integer('attempts').notNull().default(0),
  max_attempts: integer('max_attempts').notNull().default(5),
  next_run_at: text('next_run_at'),
  last_error: text('last_error'),
  error_code: text('error_code'), // Why a shipment is blocked, so it can be released when that is fixed
  needs_check: integer('needs_check').notNull().default(0), // The courier may already have this order
  cancel_state: text('cancel_state'), // 'requested' | 'failed'
  cancel_attempts: integer('cancel_attempts').notNull().default(0),
  review_status: text('review_status'), // 'pending' | 'resolved', for returned and partly delivered parcels
  review_outcome: text('review_outcome'), // 'delivered' | 'returned'
  review_note: text('review_note'),
  reviewed_by: text('reviewed_by'),
  reviewed_at: text('reviewed_at'),
  submitted_at: text('submitted_at'),
  last_synced_at: text('last_synced_at'),
  delivered_at: text('delivered_at'),
  cancelled_at: text('cancelled_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_shipments_active').on(table.order_id, table.seller_id).where(sql`status <> 'cancelled'`),
  index('idx_courier_shipments_poll').on(table.status, table.next_run_at),
  uniqueIndex('idx_courier_shipments_ref').on(table.provider, table.merchant_order_ref),
  index('idx_courier_shipments_tracking').on(table.tracking_number),
]);

export const courierShipmentEventsTable = pgTable('courier_shipment_events', {
  id: text('id').primaryKey(),
  shipment_id: text('shipment_id').notNull().references(() => courierShipmentsTable.id, { onDelete: 'cascade' }),
  event_type: text('event_type').notNull(),
  message: text('message'),
  occurred_at: text('occurred_at').notNull(),
  created_at: text('created_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_events_dedup').on(table.shipment_id, table.event_type, table.occurred_at),
]);

export const courierThanaMapTable = pgTable('courier_thana_map', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull().default('paperfly'),
  thana_id: text('thana_id').notNull().references(() => thanasTable.id, { onDelete: 'cascade' }),
  courier_district: text('courier_district').notNull(),
  courier_thana: text('courier_thana').notNull(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_courier_thana_map_thana').on(table.provider, table.thana_id),
]);

export const imageAssetsTable = pgTable('image_assets', {
  id: text('id').primaryKey(),
  public_url: text('public_url').notNull().unique(),
  sha256: text('sha256').notNull(),
  original_path: text('original_path').notNull().default(''),
  mime_type: text('mime_type').notNull(),
  width: integer('width'),
  height: integer('height'),
  has_alpha: integer('has_alpha').default(0),
  is_animated: integer('is_animated').default(0),
  is_svg: integer('is_svg').default(0),
  skip_optimization: integer('skip_optimization').default(0),
  quality_version: integer('quality_version').default(1),
  status: text('status').notNull().default('pending'),
  variants_json: text('variants_json'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_image_assets_sha256').on(table.sha256),
  index('idx_image_assets_status').on(table.status),
]);

export const imageJobsTable = pgTable('image_jobs', {
  id: text('id').primaryKey(),
  asset_id: text('asset_id').notNull(),
  sha256: text('sha256').notNull(),
  quality_version: integer('quality_version').notNull().default(1),
  temp_path: text('temp_path').default(''),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  error_message: text('error_message'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  index('idx_image_jobs_dedup').on(table.sha256, table.quality_version, table.status),
  index('idx_image_jobs_status').on(table.status, table.created_at),
]);

export const feedPollVotesTable = pgTable('feed_poll_votes', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  option_id: text('option_id').notNull(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.post_id, table.user_id] }),
  index('idx_feed_poll_votes_post').on(table.post_id, table.option_id),
]);

export const sellerDeductionSettingsTable = pgTable('seller_deduction_settings', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  trigger_type: text('trigger_type').notNull().default('order_confirmed'),
  duration_value: integer('duration_value').notNull().default(30),
  duration_unit: text('duration_unit').notNull().default('days'),
  amount: doublePrecision('amount').notNull().default(0),
  reason: text('reason').notNull(),
  is_active: integer('is_active').notNull().default(1),
  cancel_on_completed: integer('cancel_on_completed').notNull().default(0),
  created_by: text('created_by').notNull().default('Super Admin'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const sellerDeductionSchedulesTable = pgTable('seller_deduction_schedules', {
  id: text('id').primaryKey(),
  setting_id: text('setting_id').notNull(),
  setting_name: text('setting_name').notNull(),
  order_id: text('order_id').notNull(),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name').notNull(),
  amount: doublePrecision('amount').notNull(),
  reason: text('reason').notNull(),
  trigger_time: text('trigger_time').notNull(),
  scheduled_execution_time: text('scheduled_execution_time').notNull(),
  status: text('status').notNull().default('pending'),
  executed_deduction_id: text('executed_deduction_id'),
  cancellation_reason: text('cancellation_reason'),
  is_held: integer('is_held').notNull().default(0),
  hold_reason: text('hold_reason'),
  retry_count: integer('retry_count').notNull().default(0),
  max_retries: integer('max_retries').notNull().default(3),
  last_error: text('last_error'),
  last_reverified_at: text('last_reverified_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_deduction_schedule_order_setting').on(table.setting_id, table.order_id),
  index('idx_deduction_schedules_status_time').on(table.status, table.scheduled_execution_time),
]);

export const sellerDeductionRecordsTable = pgTable('seller_deduction_records', {
  id: text('id').primaryKey(),
  transaction_id: text('transaction_id').notNull().unique(),
  idempotency_key: text('idempotency_key').unique(),
  seller_id: text('seller_id').notNull(),
  seller_shop_id: text('seller_shop_id'),
  seller_name: text('seller_name').notNull(),
  seller_store_name: text('seller_store_name').notNull(),
  seller_type: text('seller_type').notNull().default('Retailer'),
  seller_phone: text('seller_phone'),
  seller_email: text('seller_email'),
  deduction_type: text('deduction_type').notNull(),
  setting_id: text('setting_id'),
  setting_name: text('setting_name'),
  related_order_id: text('related_order_id'),
  category: text('category').notNull(),
  total_amount: doublePrecision('total_amount').notNull(),
  deducted_from_balance: doublePrecision('deducted_from_balance').notNull(),
  outstanding_amount_created: doublePrecision('outstanding_amount_created').notNull(),
  adjusted_amount_applied: doublePrecision('adjusted_amount_applied').notNull().default(0),
  previous_balance: doublePrecision('previous_balance').notNull(),
  new_balance: doublePrecision('new_balance').notNull(),
  reason: text('reason').notNull(),
  description: text('description'),
  reference_doc: text('reference_doc'),
  deduction_date: text('deduction_date'),
  status: text('status').notNull().default('completed'),
  invoice_number: text('invoice_number').notNull().unique(),
  created_by_user_id: text('created_by_user_id').notNull(),
  created_by_name: text('created_by_name').notNull(),
  reversed_at: text('reversed_at'),
  reversed_by_name: text('reversed_by_name'),
  reversed_reason: text('reversed_reason'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('idx_deduction_auto_order_setting').on(table.setting_id, table.related_order_id).where(sql`deduction_type = 'automatic' AND setting_id IS NOT NULL AND related_order_id IS NOT NULL AND status != 'reversed'`),
  uniqueIndex('idx_deduction_idempotency_key').on(table.idempotency_key).where(sql`idempotency_key IS NOT NULL`),
  index('idx_deduction_records_seller_created').on(table.seller_id, table.created_at),
]);

export const sellerOutstandingBalancesTable = pgTable('seller_outstanding_balances', {
  seller_id: text('seller_id').primaryKey(),
  total_outstanding: doublePrecision('total_outstanding').notNull().default(0),
  total_deductions_count: integer('total_deductions_count').notNull().default(0),
  total_deducted_amount: doublePrecision('total_deducted_amount').notNull().default(0),
  total_adjusted_amount: doublePrecision('total_adjusted_amount').notNull().default(0),
  last_deduction_at: text('last_deduction_at'),
  updated_at: text('updated_at').notNull(),
});

export const sellerDeductionAdjustmentsTable = pgTable('seller_deduction_adjustments', {
  id: text('id').primaryKey(),
  adjustment_code: text('adjustment_code').notNull().unique(),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name').notNull(),
  deduction_record_id: text('deduction_record_id'),
  trigger_type: text('trigger_type').notNull(),
  source_order_id: text('source_order_id'),
  adjusted_amount: doublePrecision('adjusted_amount').notNull(),
  previous_outstanding: doublePrecision('previous_outstanding').notNull(),
  remaining_outstanding: doublePrecision('remaining_outstanding').notNull(),
  statement_invoice_number: text('statement_invoice_number').notNull().unique(),
  note: text('note'),
  created_by_name: text('created_by_name'),
  created_at: text('created_at').notNull(),
});

export const sellerDeductionInvoicesTable = pgTable('seller_deduction_invoices', {
  id: text('id').primaryKey(),
  invoice_number: text('invoice_number').notNull().unique(),
  deduction_id: text('deduction_id').notNull(),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name').notNull(),
  invoice_type: text('invoice_type').notNull(),
  amount: doublePrecision('amount').notNull(),
  details_json: text('details_json').notNull(),
  created_at: text('created_at').notNull(),
});

export const sellerDeductionExemptionsTable = pgTable('seller_deduction_exemptions', {
  seller_id: text('seller_id').primaryKey(),
  is_exempt: integer('is_exempt').notNull().default(0),
  is_held: integer('is_held').notNull().default(0),
  reason: text('reason'),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const sellerDeductionAuditLogsTable = pgTable('seller_deduction_audit_logs', {
  id: text('id').primaryKey(),
  action_type: text('action_type').notNull(),
  entity_type: text('entity_type').notNull(),
  entity_id: text('entity_id'),
  seller_id: text('seller_id'),
  seller_name: text('seller_name'),
  order_id: text('order_id'),
  actor_id: text('actor_id'),
  actor_name: text('actor_name').notNull(),
  previous_value_json: text('previous_value_json'),
  new_value_json: text('new_value_json'),
  reason: text('reason'),
  created_at: text('created_at').notNull(),
}, (table) => [
  index('idx_deduction_audit_created').on(table.created_at),
]);

export const trendingMetricsTable = pgTable('trending_metrics', {
  product_id: text('product_id').primaryKey(),
  sales_score: doublePrecision('sales_score').notNull().default(0),
  views_score: doublePrecision('views_score').notNull().default(0),
  cart_score: doublePrecision('cart_score').notNull().default(0),
  search_click_score: doublePrecision('search_click_score').notNull().default(0),
  wishlist_score: doublePrecision('wishlist_score').notNull().default(0),
  total_trend_score: doublePrecision('total_trend_score').notNull().default(0),
  observation_days: integer('observation_days').notNull().default(7),
  updated_at: text('updated_at').notNull(),
});
