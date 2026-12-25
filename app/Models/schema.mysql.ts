import { sql } from 'drizzle-orm';
import { mysqlTable as sqliteTable, text, varchar, int as integer, double as real } from 'drizzle-orm/mysql-core';

export const usersTable = sqliteTable('users', {
  id: varchar('id', { length: 191 }).primaryKey(),
  name: text('name').notNull(),
  email: varchar('email', { length: 320 }).notNull().unique(),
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
  seller_status: text('seller_status').default(sql`('unverified')`),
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
  seller_commission_percent: real('seller_commission_percent'),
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
  cashback_balance: real('cashback_balance').default(0),
  reward_points: integer('reward_points').default(0),
  withdrawn_amount: real('withdrawn_amount').default(0),
  mobile_verified: integer('mobile_verified').notNull().default(1),
  account_active: integer('account_active').notNull().default(1),
  mobile_verified_at: text('mobile_verified_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const productsTable = sqliteTable('products', {
  id: varchar('id', { length: 191 }).primaryKey(),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name'),
  title: text('title').notNull(),
  description: text('description').notNull(),
  price: real('price').notNull(),
  old_price: real('old_price'),
  category: text('category').notNull(),
  stock: integer('stock').notNull().default(0),
  status: text('status').notNull().default(sql`('active')`),
  image_url: text('image_url'),
  image_urls: text('image_urls'),
  video_url: text('video_url'),
  vendor_type: text('vendor_type'),
  sku: text('sku'),
  brand: text('brand'),
  badge: text('badge'),
  is_featured: integer('is_featured').default(0),
  special_offer_id: text('special_offer_id'),
  weight_kg: real('weight_kg'),
  moq: integer('moq'),
  country_source: text('country_source'),
  import_cost_bdt: real('import_cost_bdt'),
  origin_country: text('origin_country'),
  packaging_type: text('packaging_type').default(sql`('per_piece')`),
  unit_weight: real('unit_weight'),
  carton_weight: real('carton_weight'),
  pieces_per_carton: integer('pieces_per_carton'),
  unit_cbm: real('unit_cbm'),
  carton_cbm: real('carton_cbm'),
  cbm_input_mode: text('cbm_input_mode').default(sql`('direct')`),
  dim_length_cm: real('dim_length_cm'),
  dim_width_cm: real('dim_width_cm'),
  dim_height_cm: real('dim_height_cm'),
  minimum_order_quantity: integer('minimum_order_quantity').default(1),
  minimum_order_unit: text('minimum_order_unit').default(sql`('pieces')`),
  air_shipping_enabled: integer('air_shipping_enabled').default(0),
  air_calculation_method: text('air_calculation_method'),
  air_rate_per_kg: real('air_rate_per_kg'),
  air_rate_per_cbm: real('air_rate_per_cbm'),
  air_fixed_cost: real('air_fixed_cost'),
  sea_shipping_enabled: integer('sea_shipping_enabled').default(0),
  sea_calculation_method: text('sea_calculation_method'),
  sea_rate_per_kg: real('sea_rate_per_kg'),
  sea_rate_per_cbm: real('sea_rate_per_cbm'),
  sea_fixed_cost: real('sea_fixed_cost'),
  supplier_location: text('supplier_location'),
  meta_title: text('meta_title'),
  meta_keywords: text('meta_keywords'),
  meta_description: text('meta_description'),
  courier_status: text('courier_status').default(sql`('locked')`),
  attributes_enabled: integer('attributes_enabled').default(0),
  colors_json: text('colors_json'),
  sizes_json: text('sizes_json'),
  views_count: integer('views_count').notNull().default(0),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const ordersTable = sqliteTable('orders', {
  id: varchar('id', { length: 191 }).primaryKey(),
  buyer_id: text('buyer_id').notNull(),
  buyer_name: text('buyer_name').notNull(),
  buyer_customer_id: text('buyer_customer_id'),
  buyer_phone: text('buyer_phone'),
  buyer_address: text('buyer_address'),
  buyer_district: text('buyer_district'),
  buyer_thana: text('buyer_thana'),
  items: text('items').notNull(), // JSON array of OrderItem
  total_amount: real('total_amount').notNull(),
  total_product_price: real('total_product_price'),
  total_import_shipping_cost: real('total_import_shipping_cost'),
  total_bd_delivery_charge: real('total_bd_delivery_charge'),
  grand_total: real('grand_total'),
  sale_amount: real('sale_amount'),
  marketplace_commission_type: text('marketplace_commission_type'),
  marketplace_commission_percent: real('marketplace_commission_percent'),
  marketplace_commission_amount: real('marketplace_commission_amount'),
  commission_free_applied: integer('commission_free_applied').default(0),
  cod_fee: real('cod_fee'),
  cod_commission_amount: real('cod_commission_amount'),
  seller_earnings: real('seller_earnings'),
  is_cod: integer('is_cod').default(0),
  payment_method: text('payment_method'),
  payment_gateway: text('payment_gateway'),
  is_advance_paid: integer('is_advance_paid').default(0),
  requires_advance: integer('requires_advance').default(0),
  advance_percent: real('advance_percent'),
  advance_amount: real('advance_amount'),
  paid_amount: real('paid_amount'),
  due_amount: real('due_amount'),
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
  coupon_discount: real('coupon_discount'),
  applied_discount: real('applied_discount'),
  is_free_shipping: integer('is_free_shipping').default(0),
  coupon_funded_by: text('coupon_funded_by'),
  commission_rate: real('commission_rate'),
  commission_amount: real('commission_amount'),
  status: text('status').notNull().default(sql`('pending')`),
  status_history: text('status_history'), // JSON object
  invoice_number: text('invoice_number'),
  invoice_url: text('invoice_url'),
  delivery_partner: text('delivery_partner'),
  tracking_code: text('tracking_code'),
  estimated_delivery: text('estimated_delivery'),
  shipping_cost: real('shipping_cost'),
  shipping_address: text('shipping_address'),
  idempotency_key: text('idempotency_key'),
  courier_dispatch: text('courier_dispatch'), // JSON summary for order lists; courier_shipments holds the real data
  call_state: text('call_state'), // JSON with the confirmation call fields (ivr_*) and the cancellation reason
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const categoriesTable = sqliteTable('categories', {
  id: varchar('id', { length: 191 }).primaryKey(),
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

export const brandsTable = sqliteTable('brands', {
  id: varchar('id', { length: 191 }).primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  logo_url: text('logo_url'),
  is_active: integer('is_active').default(1),
  created_at: text('created_at'),
  updated_at: text('updated_at'),
});

export const couponsTable = sqliteTable('coupons', {
  id: varchar('id', { length: 191 }).primaryKey(),
  code: varchar('code', { length: 191 }).notNull().unique(),
  discount_type: text('discount_type').notNull(),
  value: real('value').notNull(),
  first_order_only: integer('first_order_only').default(0),
  giftable_system: integer('giftable_system').default(0),
  intention_strategy: text('intention_strategy').default(sql`('Manual Usage')`),
  funded_by: text('funded_by').default(sql`('platform')`),
  category_restriction: text('category_restriction'),
  min_purchase: real('min_purchase').default(0),
  max_discount: real('max_discount'),
  total_usage_limit: integer('total_usage_limit').default(1000),
  per_user_limit: integer('per_user_limit').default(1),
  start_date: text('start_date'),
  expiry_date: text('expiry_date'),
  popup_deadline_hours: integer('popup_deadline_hours'),
  promote_banner_popup: integer('promote_banner_popup').default(0),
  banner_image: text('banner_image'),
  status: text('status').default(sql`('active')`),
  times_used: integer('times_used').default(0),
  seller_type: text('seller_type'),
  created_at: text('created_at'),
  updated_at: text('updated_at'),
});

export const commissionSettingsTable = sqliteTable('commission_settings', {
  id: varchar('id', { length: 191 }).primaryKey(), // singleton
  platform_commission_enabled: integer('platform_commission_enabled').default(1),
  category_commission_enabled: integer('category_commission_enabled').default(1),
  seller_commission_enabled: integer('seller_commission_enabled').default(1),
  retailer_commission_percent: real('retailer_commission_percent').default(3.0),
  wholesaler_commission_percent: real('wholesaler_commission_percent').default(2.0),
  importer_commission_percent: real('importer_commission_percent').default(1.5),
  cod_commission_percent: real('cod_commission_percent').default(2.0),
  cod_fee: real('cod_fee').default(0),
  category_commissions: text('category_commissions'), // JSON array
  seller_commissions: text('seller_commissions'), // JSON array
  new_seller_commission_free_enabled: integer('new_seller_commission_free_enabled').default(0),
  new_seller_commission_free_duration: integer('new_seller_commission_free_duration').default(30),
  new_seller_commission_free_unit: text('new_seller_commission_free_unit').default(sql`('days')`),
  updated_at: text('updated_at'),
});

export const activityLogsTable = sqliteTable('activity_logs', {
  id: varchar('id', { length: 191 }).primaryKey(),
  action: text('action').notNull(),
  category: text('category').notNull(),
  actor_id: text('actor_id'),
  actor_name: text('actor_name'),
  actor_email: text('actor_email'),
  actor_role: text('actor_role'),
  ip: text('ip'),
  status: text('status').notNull().default(sql`('success')`),
  details: text('details').notNull(),
  metadata: text('metadata'),
  created_at: text('created_at').notNull(),
});

export const communicationSettingsTable = sqliteTable('communication_settings', {
  id: varchar('id', { length: 191 }).primaryKey(), // 'default'
  sms_enabled: integer('sms_enabled').notNull().default(0),
  sms_provider: text('sms_provider').notNull().default(sql`('ssl_wireless')`),
  sms_api_url: text('sms_api_url'),
  sms_api_key_enc: text('sms_api_key_enc'),
  sms_api_secret_enc: text('sms_api_secret_enc'),
  sms_username: text('sms_username'), // Account login for providers that need one (MiMSMS)
  sms_order_updates_enabled: integer('sms_order_updates_enabled').notNull().default(0),
  sms_balance: real('sms_balance'),
  sms_balance_expires_at: text('sms_balance_expires_at'),
  sms_balance_checked_at: text('sms_balance_checked_at'),
  sms_balance_alerts: text('sms_balance_alerts'), // Alerts already sent: 'low', 'expiry'
  sms_sender_id: text('sms_sender_id'),
  sms_sandbox_mode: integer('sms_sandbox_mode').notNull().default(0),
  sms_connection_status: text('sms_connection_status').notNull().default(sql`('disconnected')`),
  sms_last_tested_at: text('sms_last_tested_at'),
  sms_last_error: text('sms_last_error'),
  email_enabled: integer('email_enabled').notNull().default(0),
  email_provider: text('email_provider').notNull().default(sql`('custom_smtp')`),
  email_smtp_host: text('email_smtp_host'),
  email_smtp_port: integer('email_smtp_port').default(587),
  email_smtp_secure: integer('email_smtp_secure').notNull().default(0),
  email_smtp_user: text('email_smtp_user'),
  email_smtp_pass_enc: text('email_smtp_pass_enc'),
  email_api_url: text('email_api_url'),
  email_api_key_enc: text('email_api_key_enc'),
  email_domain: text('email_domain'),
  email_sender_address: text('email_sender_address'),
  email_sender_name: text('email_sender_name').notNull().default(sql`('AR Market BD')`),
  email_sandbox_mode: integer('email_sandbox_mode').notNull().default(0),
  email_connection_status: text('email_connection_status').notNull().default(sql`('disconnected')`),
  email_last_tested_at: text('email_last_tested_at'),
  email_last_error: text('email_last_error'),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const otpVerificationsTable = sqliteTable('otp_verifications', {
  id: varchar('id', { length: 191 }).primaryKey(),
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
});

export const notificationJobsTable = sqliteTable('notification_jobs', {
  id: varchar('id', { length: 191 }).primaryKey(),
  idempotency_key: varchar('idempotency_key', { length: 191 }).notNull().unique(),
  channel: text('channel').notNull(), // 'email' | 'sms'
  category: text('category').notNull(), // 'order_status' | 'seller_status' | 'otp' | 'system'
  recipient_address: text('recipient_address').notNull(),
  recipient_user_id: text('recipient_user_id'),
  subject: text('subject'),
  payload_json: text('payload_json').notNull(),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'processing' | 'sent' | 'failed' | 'permanent_failure'
  attempts: integer('attempts').notNull().default(0),
  max_attempts: integer('max_attempts').notNull().default(3),
  next_run_at: text('next_run_at').notNull(),
  last_error: text('last_error'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const communicationLogsTable = sqliteTable('communication_logs', {
  id: varchar('id', { length: 191 }).primaryKey(),
  channel: text('channel').notNull(), // 'sms' | 'email' | 'in_app'
  category: text('category').notNull(), // 'otp_registration' | 'otp_password_reset' | 'order_status' | 'seller_status' | 'connection_test'
  provider: text('provider').notNull(),
  recipient_masked: text('recipient_masked').notNull(),
  status: text('status').notNull(), // 'sent' | 'queued' | 'retrying' | 'failed' | 'permanent_failure' | 'sandbox'
  error_message: text('error_message'),
  retry_count: integer('retry_count').notNull().default(0),
  metadata_json: text('metadata_json'),
  created_at: text('created_at').notNull(),
});


export const reviewsTable = sqliteTable('reviews', {
  id: varchar('id', { length: 191 }).primaryKey(),
  user_id: text('user_id').notNull(),
  user_name: text('user_name'),
  product_id: text('product_id').notNull(),
  product_title: text('product_title'),
  seller_id: text('seller_id'),
  order_id: text('order_id').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  image_urls: text('image_urls'), // JSON array
  status: text('status').default(sql`('published')`), // 'published' | 'unpublished'
  seller_reply: text('seller_reply'),
  seller_reply_at: text('seller_reply_at'),
  admin_reply: text('admin_reply'),
  admin_reply_at: text('admin_reply_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const ticketsTable = sqliteTable('tickets', {
  id: varchar('id', { length: 191 }).primaryKey(),
  user_id: text('user_id').notNull(),
  user_name: text('user_name').notNull(),
  user_email: text('user_email').notNull(),
  subject: text('subject').notNull(),
  category: text('category').default(sql`('General')`),
  message: text('message').notNull(),
  attachment_url: text('attachment_url'),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'resolved'
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const sellerWithdrawalsTable = sqliteTable('seller_withdrawals', {
  id: varchar('id', { length: 191 }).primaryKey(),
  request_code: text('request_code'),
  seller_id: text('seller_id').notNull(),
  seller_name: text('seller_name'),
  shop_id: text('shop_id'),
  amount: real('amount').notNull(),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'approved' | 'completed' | 'rejected'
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
});

export const blogCategoriesTable = sqliteTable('blog_categories', {
  id: varchar('id', { length: 191 }).primaryKey(),
  name: text('name').notNull(),
  slug: varchar('slug', { length: 191 }).notNull().unique(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const blogsTable = sqliteTable('blogs', {
  id: varchar('id', { length: 191 }).primaryKey(),
  title: text('title').notNull(),
  slug: varchar('slug', { length: 191 }).notNull().unique(),
  short_description: text('short_description').notNull(),
  content_html: text('content_html').notNull(),
  featured_image: text('featured_image'),
  category_id: text('category_id'),
  category_name: text('category_name').notNull(),
  author_name: text('author_name').notNull(),
  status: text('status').notNull().default(sql`('unpublished')`), // 'published' | 'unpublished'
  seo_title: text('seo_title'),
  meta_description: text('meta_description'),
  published_at: text('published_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const feedCommentsTable = sqliteTable('feed_comments', {
  id: varchar('id', { length: 191 }).primaryKey(),
  post_id: text('post_id').notNull(),
  user_id: text('user_id'),
  author_name: text('author_name').notNull(),
  author_role: text('author_role'),
  author_avatar: text('author_avatar'),
  author_phone: text('author_phone'),
  author_email: text('author_email'),
  content: text('content').notNull(),
  status: text('status').notNull().default(sql`('published')`), // 'published' | 'removed' | 'suspended'
  moderated_at: text('moderated_at'),
  moderated_by: text('moderated_by'),
  moderation_reason: text('moderation_reason'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const feedReportsTable = sqliteTable('feed_reports', {
  id: varchar('id', { length: 191 }).primaryKey(),
  report_type: text('report_type').notNull(), // 'post' | 'comment'
  reason: text('reason').notNull(),
  details: text('details'),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'resolved' | 'dismissed' | 'escalated'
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
  content_status: text('content_status').notNull().default(sql`('published')`), // 'published' | 'removed' | 'suspended' | 'deleted'
  last_action: text('last_action'),
  admin_notes: text('admin_notes'),
  escalation_note: text('escalation_note'),
  reviewed_by: text('reviewed_by'),
  reviewed_at: text('reviewed_at'),
  action_history_json: text('action_history_json'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const feedContentOverridesTable = sqliteTable('feed_content_overrides', {
  target_key: varchar('target_key', { length: 191 }).primaryKey(), // '<post|comment>:<id>'
  target_type: text('target_type').notNull(),
  target_id: text('target_id').notNull(),
  status: text('status').notNull().default(sql`('published')`), // 'published' | 'removed' | 'suspended' | 'deleted'
  moderated_by: text('moderated_by'),
  reason: text('reason'),
  updated_at: text('updated_at').notNull(),
});

export const kycDocumentsTable = sqliteTable('kyc_documents', {
  id: varchar('id', { length: 191 }).primaryKey(),
  seller_id: text('seller_id').notNull(),
  field_type: text('field_type').notNull().default(sql`('general')`), // 'nid_front' | 'nid_back' | 'trade_license' | 'photo' | 'general'
  sha256: text('sha256').notNull(),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'processing' | 'ready' | 'failed'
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
});

export const kycJobsTable = sqliteTable('kyc_jobs', {
  id: varchar('id', { length: 191 }).primaryKey(),
  doc_id: text('doc_id').notNull(),
  seller_id: text('seller_id').notNull(),
  sha256: text('sha256').notNull(),
  temp_path: text('temp_path').notNull(),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'processing' | 'completed' | 'failed'
  attempts: integer('attempts').notNull().default(0),
  error_message: text('error_message'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const platformExpensesTable = sqliteTable('platform_expenses', {
  id: varchar('id', { length: 191 }).primaryKey(),
  category: text('category').notNull(), // 'operational' | 'marketing' | 'refund' | 'other'
  title: text('title').notNull(),
  amount: real('amount').notNull(),
  expense_date: text('expense_date').notNull(), // YYYY-MM-DD (BST UTC+6)
  notes: text('notes'),
  created_by: text('created_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const analyticsEventsTable = sqliteTable('analytics_events', {
  id: varchar('id', { length: 191 }).primaryKey(),
  event_type: text('event_type').notNull(), // 'product_view' | 'page_view' | 'checkout_start'
  product_id: text('product_id'),
  seller_id: text('seller_id'),
  category: text('category'),
  page_path: text('page_path'),
  referrer_source: text('referrer_source').notNull().default(sql`('direct')`), // 'direct' | 'search' | 'social' | 'referral' | 'campaign'
  device_type: text('device_type').notNull().default(sql`('desktop')`), // 'desktop' | 'mobile' | 'tablet'
  session_id: text('session_id'),
  created_at: text('created_at').notNull(),
});

export const levelConfigsTable = sqliteTable('level_configs', {
  id: varchar('id', { length: 191 }).primaryKey(), // 'seller' | 'customer'
  config_json: text('config_json').notNull(),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const userLevelStatesTable = sqliteTable('user_level_states', {
  user_id: varchar('user_id', { length: 191 }).primaryKey(),
  role_scope: text('role_scope').notNull(), // 'seller' | 'customer'
  current_level: text('current_level').notNull().default(sql`('unqualified')`), // 'unqualified' | 'bronze' | 'silver' | 'gold'
  eligible_level: text('eligible_level').notNull().default(sql`('unqualified')`),
  is_manual_override: integer('is_manual_override').notNull().default(0),
  manual_reason: text('manual_reason'),
  grace_started_at: text('grace_started_at'),
  grace_expires_at: text('grace_expires_at'),
  metrics_json: text('metrics_json'),
  last_evaluated_at: text('last_evaluated_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const levelHistoryTable = sqliteTable('level_history', {
  id: varchar('id', { length: 191 }).primaryKey(),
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
});

export const lowStockNotificationsTable = sqliteTable('low_stock_notifications', {
  product_id: varchar('product_id', { length: 191 }).primaryKey(),
  seller_id: text('seller_id').notNull(),
  last_notified_stock: integer('last_notified_stock').notNull().default(0),
  last_notified_at: text('last_notified_at').notNull(),
  last_notified_by: text('last_notified_by'),
  last_source: text('last_source').notNull().default(sql`('auto')`), // 'auto' | 'admin_manual'
  notification_count: integer('notification_count').notNull().default(1),
  updated_at: text('updated_at').notNull(),
});

export const siteBrandingTable = sqliteTable('site_branding', {
  id: varchar('id', { length: 191 }).primaryKey(),
  dashboard_logo_url: text('dashboard_logo_url'),
  storefront_logo_url: text('storefront_logo_url'),
  invoice_logo_url: text('invoice_logo_url'),
  favicon_url: text('favicon_url'),
  marketplace_active: integer('marketplace_active').notNull().default(1),
  marketplace_primary_value: text('marketplace_primary_value').notNull(),
  marketplace_audit_notes: text('marketplace_audit_notes').notNull(),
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

export const countriesTable = sqliteTable('countries', {
  id: varchar('id', { length: 191 }).primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull(),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const districtsTable = sqliteTable('districts', {
  id: varchar('id', { length: 191 }).primaryKey(),
  country_id: varchar('country_id', { length: 191 })
    .notNull()
    .references(() => countriesTable.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  bn_name: text('bn_name'),
  division: text('division'),
  is_inside_dhaka: integer('is_inside_dhaka').notNull().default(0),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const thanasTable = sqliteTable('thanas', {
  id: varchar('id', { length: 191 }).primaryKey(),
  district_id: varchar('district_id', { length: 191 })
    .notNull()
    .references(() => districtsTable.id, { onDelete: 'restrict' }),
  name: text('name').notNull(),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const locationDisplaySettingsTable = sqliteTable('location_display_settings', {
  page_key: varchar('page_key', { length: 191 }).primaryKey(),
  label: text('label').notNull(),
  show_country: integer('show_country').notNull().default(1),
  show_district: integer('show_district').notNull().default(1),
  show_thana: integer('show_thana').notNull().default(0),
  updated_at: text('updated_at').notNull(),
});

export const chatSettingsTable = sqliteTable('chat_settings', {
  id: varchar('id', { length: 191 }).primaryKey(), // 'singleton'
  assistant_name: text('assistant_name').notNull().default(sql`('Sobai AI')`),
  subtitle: text('subtitle').notNull().default(sql`('Your Smart Shopping Assistant')`),
  welcome_message: text('welcome_message')
    .notNull()
    .default('Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.'),
  theme_color: text('theme_color').notNull().default(sql`('#008080')`),
  logo_url: text('logo_url'),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

export const chatFaqsTable = sqliteTable('chat_faqs', {
  id: varchar('id', { length: 191 }).primaryKey(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const chatSessionsTable = sqliteTable('chat_sessions', {
  id: varchar('id', { length: 191 }).primaryKey(),
  session_type: text('session_type').notNull(), // 'guest' | 'registered'
  user_id: text('user_id'),
  guest_token_hash: text('guest_token_hash'),
  customer_name: text('customer_name').notNull(),
  customer_phone: text('customer_phone'),
  customer_email: text('customer_email'),
  customer_avatar: text('customer_avatar'),
  guest_problem: text('guest_problem'),
  status: text('status').notNull().default(sql`('active')`), // 'active' | 'closed'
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
});

export const chatMessagesTable = sqliteTable('chat_messages', {
  id: varchar('id', { length: 191 }).primaryKey(),
  session_id: varchar('session_id', { length: 191 })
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
});

export const rbacRolesTable = sqliteTable('rbac_roles', {
  id: varchar('id', { length: 191 }).primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  is_system_protected: integer('is_system_protected').notNull().default(0),
  is_template: integer('is_template').notNull().default(0),
  permissions_json: text('permissions_json').notNull(), // JSON array
  created_by: text('created_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const employeeIdSequenceTable = sqliteTable('employee_id_sequence', {
  id: varchar('id', { length: 191 }).primaryKey(), // 'employee'
  last_seq: integer('last_seq').notNull().default(0),
  updated_at: text('updated_at').notNull(),
});

export const employeeProfilesTable = sqliteTable('employee_profiles', {
  user_id: varchar('user_id', { length: 191 }).primaryKey(),
  employee_id: varchar('employee_id', { length: 64 }).notNull().unique(),
  role_id: text('role_id'),
  nid_number: text('nid_number').notNull(),
  nid_front_doc_id: text('nid_front_doc_id'),
  nid_back_doc_id: text('nid_back_doc_id'),
  photo_doc_id: text('photo_doc_id'),
  account_status: text('account_status').notNull().default(sql`('active')`), // 'active' | 'suspended' | 'banned'
  suspended_at: text('suspended_at'),
  suspended_until: text('suspended_until'),
  suspension_reason: text('suspension_reason'),
  ban_reason: text('ban_reason'),
  banned_at: text('banned_at'),
  created_by: text('created_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const employeeDocumentsTable = sqliteTable('employee_documents', {
  id: varchar('id', { length: 191 }).primaryKey(),
  employee_user_id: text('employee_user_id').notNull(),
  doc_type: text('doc_type').notNull(), // 'nid_front' | 'nid_back' | 'photo'
  webp_rel_path: text('webp_rel_path').notNull(),
  size_bytes: integer('size_bytes').notNull(),
  width: integer('width'),
  height: integer('height'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const employeeAuditLogsTable = sqliteTable('employee_audit_logs', {
  id: varchar('id', { length: 191 }).primaryKey(),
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
});

export const feedPostsTable = sqliteTable('feed_posts', {
  id: varchar('id', { length: 191 }).primaryKey(),
  author_id: text('author_id').notNull(),
  author_role: text('author_role').notNull().default(sql`('buyer')`),
  content_type: text('content_type').notNull().default(sql`('general')`),
  title: text('title'),
  content: text('content').notNull().default(sql`('')`),
  tag: text('tag').notNull().default(sql`('Community Feed')`),
  group_id: text('group_id'),
  group_name: text('group_name'),
  linked_product_id: text('linked_product_id'),
  product_segment: text('product_segment'),
  media_type: text('media_type').notNull().default(sql`('none')`),
  media_urls_json: text('media_urls_json'),
  video_url: text('video_url'),
  poll_question: text('poll_question'),
  poll_options_json: text('poll_options_json'),
  poll_duration_label: text('poll_duration_label'),
  poll_starts_at: text('poll_starts_at'),
  poll_ends_at: text('poll_ends_at'),
  poll_closed_at: text('poll_closed_at'),
  is_closed: integer('is_closed').notNull().default(0),
  quality_score: real('quality_score').notNull().default(0.5),
  engagement_score: real('engagement_score').notNull().default(0),
  likes_count: integer('likes_count').notNull().default(0),
  comments_count: integer('comments_count').notNull().default(0),
  shares_count: integer('shares_count').notNull().default(0),
  saves_count: integer('saves_count').notNull().default(0),
  views_count: integer('views_count').notNull().default(0),
  status: text('status').notNull().default(sql`('published')`),
  moderation_status: text('moderation_status').notNull().default(sql`('published')`),
  is_pinned: integer('is_pinned').notNull().default(0),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const feedReactionsTable = sqliteTable('feed_reactions', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  reaction_type: text('reaction_type').notNull().default(sql`('like')`),
  created_at: text('created_at').notNull(),
});

export const feedSavesTable = sqliteTable('feed_saves', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  created_at: text('created_at').notNull(),
});

export const feedSharesTable = sqliteTable('feed_shares', {
  id: varchar('id', { length: 191 }).primaryKey(),
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  channel: text('channel').notNull().default(sql`('copy_link')`),
  created_at: text('created_at').notNull(),
});

export const feedHidesTable = sqliteTable('feed_hides', {
  post_id: text('post_id').notNull(),
  user_id: text('user_id').notNull(),
  created_at: text('created_at').notNull(),
});

export const feedImpressionsTable = sqliteTable('feed_impressions', {
  user_id: text('user_id').notNull(),
  post_id: text('post_id').notNull(),
  view_count: integer('view_count').notNull().default(1),
  last_seen_at: text('last_seen_at').notNull(),
  clicked: integer('clicked').notNull().default(0),
  dwell_ms: integer('dwell_ms').notNull().default(0),
});

export const userFollowsTable = sqliteTable('user_follows', {
  follower_id: text('follower_id').notNull(),
  following_id: text('following_id').notNull(),
  created_at: text('created_at').notNull(),
});

export const profileViewsTable = sqliteTable('profile_views', {
  id: varchar('id', { length: 191 }).primaryKey(),
  profile_user_id: text('profile_user_id').notNull(),
  viewer_id: text('viewer_id'),
  session_key: text('session_key'),
  created_at: text('created_at').notNull(),
});

export const userInterestsTable = sqliteTable('user_interests', {
  user_id: text('user_id').notNull(),
  interest_type: text('interest_type').notNull(),
  interest_key: text('interest_key').notNull(),
  weight: real('weight').notNull().default(1),
  updated_at: text('updated_at').notNull(),
});

export const feedGroupsTable = sqliteTable('feed_groups', {
  id: varchar('id', { length: 191 }).primaryKey(),
  name: text('name').notNull(),
  slug: varchar('slug', { length: 191 }).notNull().unique(),
  description: text('description'),
  category: text('category'),
  image_url: text('image_url'),
  privacy: text('privacy').notNull().default(sql`('public')`),
  status: text('status').notNull().default(sql`('active')`),
  is_blocked: integer('is_blocked').notNull().default(0),
  members_count: integer('members_count').notNull().default(1),
  created_by: text('created_by'),
  created_by_name: text('created_by_name'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const feedGroupMembersTable = sqliteTable('feed_group_members', {
  group_id: text('group_id').notNull(),
  user_id: text('user_id').notNull(),
  role: text('role').notNull().default(sql`('member')`),
  joined_at: text('joined_at').notNull(),
});

export const feedNotificationsTable = sqliteTable('feed_notifications', {
  id: varchar('id', { length: 191 }).primaryKey(),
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
  idempotency_key: varchar('idempotency_key', { length: 191 }).unique(),
  created_at: text('created_at').notNull(),
});

export const feedRankingConfigTable = sqliteTable('feed_ranking_config', {
  id: varchar('id', { length: 191 }).primaryKey(),
  weights_json: text('weights_json').notNull(),
  recycling_config_json: text('recycling_config_json').notNull(),
  carousel_config_json: text('carousel_config_json').notNull(),
  updated_by: text('updated_by'),
  updated_at: text('updated_at').notNull(),
});

/** SMS waiting for a delivery report. Rows, and the phone numbers in them, are deleted after the final result. */
export const smsDeliveryChecksTable = sqliteTable('sms_delivery_checks', {
  log_id: varchar('log_id', { length: 191 }).primaryKey(),
  tracking_id: text('tracking_id').notNull(),
  recipient_enc: text('recipient_enc').notNull(),
  attempts: integer('attempts').notNull().default(0),
  next_check_at: text('next_check_at').notNull(),
  created_at: text('created_at').notNull(),
});

/** The courier's own list of places, imported by an admin. */
export const courierAreasTable = sqliteTable('courier_areas', {
  provider: text('provider').notNull(),
  district: text('district').notNull(),
  thana: text('thana').notNull(),
});

/** Phone calls. Only a masked number is kept, and call audio is never stored. */
export const callLogsTable = sqliteTable('call_logs', {
  id: varchar('id', { length: 191 }).primaryKey(),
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
});

/** Webhook events already handled, so a repeated one changes nothing. */
export const callEventsTable = sqliteTable('call_events', {
  call_id: text('call_id').notNull(),
  event_key: text('event_key').notNull(),
  created_at: text('created_at').notNull(),
});

export const homepageBannersTable = sqliteTable('homepage_banners', {
  id: varchar('id', { length: 191 }).primaryKey(),
  kind: text('kind').notNull(), // 'main' | 'side' | 'category'
  badge: text('badge').notNull().default(sql`('')`),
  title: text('title').notNull().default(sql`('')`),
  desktop_title: text('desktop_title').notNull().default(sql`('')`),
  subheading: text('subheading').notNull().default(sql`('')`),
  description: text('description').notNull().default(sql`('')`),
  image_url: text('image_url').notNull(), // Uploaded path, https URL, or 'default:<name>' for a bundled image
  cta_text: text('cta_text').notNull().default(sql`('')`),
  cta_link: text('cta_link').notNull().default(sql`('')`),
  badge_color: text('badge_color').notNull().default(sql`('')`),
  is_active: integer('is_active').notNull().default(1),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const courierSettingsTable = sqliteTable('courier_settings', {
  id: varchar('id', { length: 191 }).primaryKey(),
  provider: text('provider').notNull().default(sql`('paperfly')`),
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
  connection_status: text('connection_status').notNull().default(sql`('disconnected')`),
  last_tested_at: text('last_tested_at'),
  last_error: text('last_error'),
  updated_by: text('updated_by'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const courierMerchantsTable = sqliteTable('courier_merchants', {
  id: varchar('id', { length: 191 }).primaryKey(),
  provider: text('provider').notNull().default(sql`('paperfly')`),
  seller_id: text('seller_id').notNull(),
  merchant_code: text('merchant_code'),
  product_nature: text('product_nature'),
  contact_name: text('contact_name'),
  contact_phone: text('contact_phone'),
  pickup_address: text('pickup_address'),
  pickup_district: text('pickup_district'),
  pickup_thana: text('pickup_thana'),
  pickup_changed: integer('pickup_changed').notNull().default(0), // Changed after registration, so orders must carry the address
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'registered' | 'needs_code' | 'failed'
  attempts: integer('attempts').notNull().default(0),
  next_run_at: text('next_run_at'),
  last_error: text('last_error'),
  registered_at: text('registered_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const courierShipmentsTable = sqliteTable('courier_shipments', {
  id: varchar('id', { length: 191 }).primaryKey(),
  provider: text('provider').notNull().default(sql`('paperfly')`),
  order_id: text('order_id').notNull(),
  seller_id: text('seller_id').notNull(),
  merchant_code: text('merchant_code'),
  merchant_order_ref: text('merchant_order_ref').notNull(), // Unique order reference sent to the courier
  tracking_number: text('tracking_number'),
  pickup_type: text('pickup_type').notNull().default(sql`('seller')`), // 'seller' | 'warehouse'
  product_size: text('product_size').notNull().default(sql`('standard')`), // 'standard' | 'large' | 'special'
  delivery_option: text('delivery_option').notNull().default(sql`('regular')`), // 'regular' | 'express'
  cod_amount: real('cod_amount').notNull().default(0),
  status: text('status').notNull().default(sql`('pending')`), // 'pending' | 'processing' | 'submitted' | 'picked' | 'in_transit' | 'out_for_delivery' | 'on_hold' | 'delivered' | 'partial' | 'returned' | 'cancelled' | 'failed'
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
});

export const courierShipmentEventsTable = sqliteTable('courier_shipment_events', {
  id: varchar('id', { length: 191 }).primaryKey(),
  shipment_id: varchar('shipment_id', { length: 191 }).notNull().references(() => courierShipmentsTable.id, { onDelete: 'cascade' }),
  event_type: text('event_type').notNull(),
  message: text('message'),
  occurred_at: text('occurred_at').notNull(),
  created_at: text('created_at').notNull(),
});

export const courierThanaMapTable = sqliteTable('courier_thana_map', {
  id: varchar('id', { length: 191 }).primaryKey(),
  provider: text('provider').notNull().default(sql`('paperfly')`),
  thana_id: varchar('thana_id', { length: 191 }).notNull().references(() => thanasTable.id, { onDelete: 'cascade' }),
  courier_district: text('courier_district').notNull(),
  courier_thana: text('courier_thana').notNull(),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});
