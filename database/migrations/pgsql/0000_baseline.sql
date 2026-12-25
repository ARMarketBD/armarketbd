CREATE TABLE "activity_logs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"action" text COLLATE "C" NOT NULL,
	"category" text COLLATE "C" DEFAULT 'system' NOT NULL,
	"actor_id" text COLLATE "C",
	"actor_name" text COLLATE "C",
	"actor_email" text COLLATE "C",
	"actor_role" text COLLATE "C",
	"ip" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'success' NOT NULL,
	"details" text COLLATE "C" NOT NULL,
	"metadata" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_events" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"event_type" text COLLATE "C" NOT NULL,
	"product_id" text COLLATE "C",
	"seller_id" text COLLATE "C",
	"category" text COLLATE "C",
	"page_path" text COLLATE "C",
	"referrer_source" text COLLATE "C" DEFAULT 'direct' NOT NULL,
	"device_type" text COLLATE "C" DEFAULT 'desktop' NOT NULL,
	"session_id" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blog_categories" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"slug" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "blog_categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "blogs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"title" text COLLATE "C" NOT NULL,
	"slug" text COLLATE "C" NOT NULL,
	"short_description" text COLLATE "C" NOT NULL,
	"content_html" text COLLATE "C" NOT NULL,
	"featured_image" text COLLATE "C",
	"category_id" text COLLATE "C",
	"category_name" text COLLATE "C" NOT NULL,
	"author_name" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'unpublished' NOT NULL,
	"seo_title" text COLLATE "C",
	"meta_description" text COLLATE "C",
	"published_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "blogs_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"slug" text COLLATE "C" NOT NULL,
	"logo_url" text COLLATE "C",
	"is_active" integer DEFAULT 1,
	"created_at" text COLLATE "C",
	"updated_at" text COLLATE "C"
);
--> statement-breakpoint
CREATE TABLE "call_events" (
	"call_id" text COLLATE "C" NOT NULL,
	"event_key" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "call_events_call_id_event_key_pk" PRIMARY KEY("call_id","event_key")
);
--> statement-breakpoint
CREATE TABLE "call_logs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"provider_call_id" text COLLATE "C",
	"direction" text COLLATE "C" NOT NULL,
	"purpose" text COLLATE "C" NOT NULL,
	"order_id" text COLLATE "C",
	"phone_masked" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" NOT NULL,
	"digits" text COLLATE "C",
	"duration_seconds" integer,
	"error" text COLLATE "C",
	"initiated_by" text COLLATE "C",
	"answered_at" text COLLATE "C",
	"ended_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"slug" text COLLATE "C" NOT NULL,
	"icon" text COLLATE "C",
	"image_url" text COLLATE "C",
	"banner_url" text COLLATE "C",
	"description" text COLLATE "C",
	"is_active" integer DEFAULT 1,
	"created_at" text COLLATE "C",
	"updated_at" text COLLATE "C"
);
--> statement-breakpoint
CREATE TABLE "chat_faqs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"question" text COLLATE "C" NOT NULL,
	"answer" text COLLATE "C" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"session_id" text COLLATE "C" NOT NULL,
	"sender_role" text COLLATE "C" NOT NULL,
	"sender_id" text COLLATE "C",
	"sender_name" text COLLATE "C" NOT NULL,
	"sender_avatar" text COLLATE "C",
	"sender_designation" text COLLATE "C",
	"content" text COLLATE "C" NOT NULL,
	"is_read" integer DEFAULT 0 NOT NULL,
	"edited_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_sessions" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"session_type" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C",
	"guest_token_hash" text COLLATE "C",
	"customer_name" text COLLATE "C" NOT NULL,
	"customer_phone" text COLLATE "C",
	"customer_email" text COLLATE "C",
	"customer_avatar" text COLLATE "C",
	"guest_problem" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'active' NOT NULL,
	"assigned_employee_id" text COLLATE "C",
	"assigned_employee_name" text COLLATE "C",
	"assigned_employee_designation" text COLLATE "C",
	"assigned_at" text COLLATE "C",
	"unread_staff_count" integer DEFAULT 0 NOT NULL,
	"unread_customer_count" integer DEFAULT 0 NOT NULL,
	"last_message_preview" text COLLATE "C",
	"last_message_at" text COLLATE "C" NOT NULL,
	"closed_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_settings" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"assistant_name" text COLLATE "C" DEFAULT 'Sobai AI' NOT NULL,
	"subtitle" text COLLATE "C" DEFAULT 'Your Smart Shopping Assistant' NOT NULL,
	"welcome_message" text COLLATE "C" DEFAULT 'Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.' NOT NULL,
	"theme_color" text COLLATE "C" DEFAULT '#008080' NOT NULL,
	"logo_url" text COLLATE "C",
	"updated_by" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commission_settings" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"platform_commission_enabled" integer DEFAULT 1,
	"category_commission_enabled" integer DEFAULT 1,
	"seller_commission_enabled" integer DEFAULT 1,
	"retailer_commission_percent" double precision DEFAULT 3,
	"wholesaler_commission_percent" double precision DEFAULT 2,
	"importer_commission_percent" double precision DEFAULT 1.5,
	"cod_commission_percent" double precision DEFAULT 2,
	"cod_fee" double precision DEFAULT 0,
	"category_commissions" text COLLATE "C",
	"seller_commissions" text COLLATE "C",
	"new_seller_commission_free_enabled" integer DEFAULT 0,
	"new_seller_commission_free_duration" integer DEFAULT 30,
	"new_seller_commission_free_unit" text COLLATE "C" DEFAULT 'days',
	"updated_at" text COLLATE "C"
);
--> statement-breakpoint
CREATE TABLE "communication_logs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"channel" text COLLATE "C" NOT NULL,
	"category" text COLLATE "C" NOT NULL,
	"provider" text COLLATE "C" NOT NULL,
	"recipient_masked" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" NOT NULL,
	"error_message" text COLLATE "C",
	"retry_count" integer DEFAULT 0 NOT NULL,
	"metadata_json" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "communication_settings" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"sms_enabled" integer DEFAULT 0 NOT NULL,
	"sms_provider" text COLLATE "C" DEFAULT 'ssl_wireless' NOT NULL,
	"sms_api_url" text COLLATE "C",
	"sms_api_key_enc" text COLLATE "C",
	"sms_api_secret_enc" text COLLATE "C",
	"sms_username" text COLLATE "C",
	"sms_order_updates_enabled" integer DEFAULT 0 NOT NULL,
	"sms_balance" double precision,
	"sms_balance_expires_at" text COLLATE "C",
	"sms_balance_checked_at" text COLLATE "C",
	"sms_balance_alerts" text COLLATE "C",
	"sms_sender_id" text COLLATE "C",
	"sms_sandbox_mode" integer DEFAULT 0 NOT NULL,
	"sms_connection_status" text COLLATE "C" DEFAULT 'disconnected' NOT NULL,
	"sms_last_tested_at" text COLLATE "C",
	"sms_last_error" text COLLATE "C",
	"email_enabled" integer DEFAULT 0 NOT NULL,
	"email_provider" text COLLATE "C" DEFAULT 'custom_smtp' NOT NULL,
	"email_smtp_host" text COLLATE "C",
	"email_smtp_port" integer DEFAULT 587,
	"email_smtp_secure" integer DEFAULT 0 NOT NULL,
	"email_smtp_user" text COLLATE "C",
	"email_smtp_pass_enc" text COLLATE "C",
	"email_api_url" text COLLATE "C",
	"email_api_key_enc" text COLLATE "C",
	"email_domain" text COLLATE "C",
	"email_sender_address" text COLLATE "C",
	"email_sender_name" text COLLATE "C" DEFAULT 'AR Market BD' NOT NULL,
	"email_sandbox_mode" integer DEFAULT 0 NOT NULL,
	"email_connection_status" text COLLATE "C" DEFAULT 'disconnected' NOT NULL,
	"email_last_tested_at" text COLLATE "C",
	"email_last_error" text COLLATE "C",
	"updated_by" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "countries" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"code" text COLLATE "C" NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"code" text COLLATE "C" NOT NULL,
	"discount_type" text COLLATE "C" NOT NULL,
	"value" double precision NOT NULL,
	"first_order_only" integer DEFAULT 0,
	"giftable_system" integer DEFAULT 0,
	"intention_strategy" text COLLATE "C" DEFAULT 'Manual Usage',
	"funded_by" text COLLATE "C" DEFAULT 'platform',
	"category_restriction" text COLLATE "C",
	"min_purchase" double precision DEFAULT 0,
	"max_discount" double precision,
	"total_usage_limit" integer DEFAULT 1000,
	"per_user_limit" integer DEFAULT 1,
	"start_date" text COLLATE "C",
	"expiry_date" text COLLATE "C",
	"popup_deadline_hours" integer,
	"promote_banner_popup" integer DEFAULT 0,
	"banner_image" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'active',
	"times_used" integer DEFAULT 0,
	"seller_type" text COLLATE "C" DEFAULT 'All Merchants',
	"created_at" text COLLATE "C",
	"updated_at" text COLLATE "C",
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "courier_areas" (
	"provider" text COLLATE "C" NOT NULL,
	"district" text COLLATE "C" NOT NULL,
	"thana" text COLLATE "C" NOT NULL,
	CONSTRAINT "courier_areas_provider_district_thana_pk" PRIMARY KEY("provider","district","thana")
);
--> statement-breakpoint
CREATE TABLE "courier_merchants" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"provider" text COLLATE "C" DEFAULT 'paperfly' NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"merchant_code" text COLLATE "C",
	"product_nature" text COLLATE "C",
	"contact_name" text COLLATE "C",
	"contact_phone" text COLLATE "C",
	"pickup_address" text COLLATE "C",
	"pickup_district" text COLLATE "C",
	"pickup_thana" text COLLATE "C",
	"pickup_changed" integer DEFAULT 0 NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_run_at" text COLLATE "C",
	"last_error" text COLLATE "C",
	"registered_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courier_settings" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"provider" text COLLATE "C" DEFAULT 'paperfly' NOT NULL,
	"is_enabled" integer DEFAULT 0 NOT NULL,
	"api_base_url" text COLLATE "C",
	"username_enc" text COLLATE "C",
	"password_enc" text COLLATE "C",
	"api_key_enc" text COLLATE "C",
	"merchant_code" text COLLATE "C",
	"warehouse_contact_name" text COLLATE "C",
	"warehouse_phone" text COLLATE "C",
	"warehouse_address" text COLLATE "C",
	"warehouse_district" text COLLATE "C",
	"warehouse_thana" text COLLATE "C",
	"payout_mode" text COLLATE "C",
	"payout_account_name" text COLLATE "C",
	"payout_account_number_enc" text COLLATE "C",
	"payout_bank_name" text COLLATE "C",
	"payout_bank_branch" text COLLATE "C",
	"payout_routing_number" text COLLATE "C",
	"connection_status" text COLLATE "C" DEFAULT 'disconnected' NOT NULL,
	"last_tested_at" text COLLATE "C",
	"last_error" text COLLATE "C",
	"updated_by" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courier_shipment_events" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"shipment_id" text COLLATE "C" NOT NULL,
	"event_type" text COLLATE "C" NOT NULL,
	"message" text COLLATE "C",
	"occurred_at" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courier_shipments" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"provider" text COLLATE "C" DEFAULT 'paperfly' NOT NULL,
	"order_id" text COLLATE "C" NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"merchant_code" text COLLATE "C",
	"merchant_order_ref" text COLLATE "C" NOT NULL,
	"tracking_number" text COLLATE "C",
	"pickup_type" text COLLATE "C" DEFAULT 'seller' NOT NULL,
	"product_size" text COLLATE "C" DEFAULT 'standard' NOT NULL,
	"delivery_option" text COLLATE "C" DEFAULT 'regular' NOT NULL,
	"cod_amount" double precision DEFAULT 0 NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"next_run_at" text COLLATE "C",
	"last_error" text COLLATE "C",
	"error_code" text COLLATE "C",
	"needs_check" integer DEFAULT 0 NOT NULL,
	"cancel_state" text COLLATE "C",
	"cancel_attempts" integer DEFAULT 0 NOT NULL,
	"review_status" text COLLATE "C",
	"review_outcome" text COLLATE "C",
	"review_note" text COLLATE "C",
	"reviewed_by" text COLLATE "C",
	"reviewed_at" text COLLATE "C",
	"submitted_at" text COLLATE "C",
	"last_synced_at" text COLLATE "C",
	"delivered_at" text COLLATE "C",
	"cancelled_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courier_thana_map" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"provider" text COLLATE "C" DEFAULT 'paperfly' NOT NULL,
	"thana_id" text COLLATE "C" NOT NULL,
	"courier_district" text COLLATE "C" NOT NULL,
	"courier_thana" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "districts" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"country_id" text COLLATE "C" NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"bn_name" text COLLATE "C",
	"division" text COLLATE "C",
	"is_inside_dhaka" integer DEFAULT 0 NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_audit_logs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"actor_id" text COLLATE "C",
	"actor_name" text COLLATE "C",
	"actor_email" text COLLATE "C",
	"target_user_id" text COLLATE "C",
	"target_employee_id" text COLLATE "C",
	"target_name" text COLLATE "C",
	"action_type" text COLLATE "C" NOT NULL,
	"previous_value_json" text COLLATE "C",
	"new_value_json" text COLLATE "C",
	"reason" text COLLATE "C",
	"ip_address" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_documents" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"employee_user_id" text COLLATE "C" NOT NULL,
	"doc_type" text COLLATE "C" NOT NULL,
	"webp_rel_path" text COLLATE "C" NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_id_sequence" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"last_seq" integer DEFAULT 0 NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_profiles" (
	"user_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"employee_id" text COLLATE "C" NOT NULL,
	"role_id" text COLLATE "C",
	"nid_number" text COLLATE "C" NOT NULL,
	"nid_front_doc_id" text COLLATE "C",
	"nid_back_doc_id" text COLLATE "C",
	"photo_doc_id" text COLLATE "C",
	"account_status" text COLLATE "C" DEFAULT 'active' NOT NULL,
	"suspended_at" text COLLATE "C",
	"suspended_until" text COLLATE "C",
	"suspension_reason" text COLLATE "C",
	"ban_reason" text COLLATE "C",
	"banned_at" text COLLATE "C",
	"created_by" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "employee_profiles_employee_id_unique" UNIQUE("employee_id")
);
--> statement-breakpoint
CREATE TABLE "feed_comments" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"post_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C",
	"author_name" text COLLATE "C" NOT NULL,
	"author_role" text COLLATE "C",
	"author_avatar" text COLLATE "C",
	"author_phone" text COLLATE "C",
	"author_email" text COLLATE "C",
	"content" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'published' NOT NULL,
	"moderated_at" text COLLATE "C",
	"moderated_by" text COLLATE "C",
	"moderation_reason" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_content_overrides" (
	"target_key" text COLLATE "C" PRIMARY KEY NOT NULL,
	"target_type" text COLLATE "C" NOT NULL,
	"target_id" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'published' NOT NULL,
	"moderated_by" text COLLATE "C",
	"reason" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_group_members" (
	"group_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"role" text COLLATE "C" DEFAULT 'member' NOT NULL,
	"joined_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_group_members_group_id_user_id_pk" PRIMARY KEY("group_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "feed_groups" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"slug" text COLLATE "C" NOT NULL,
	"description" text COLLATE "C",
	"category" text COLLATE "C",
	"image_url" text COLLATE "C",
	"privacy" text COLLATE "C" DEFAULT 'public' NOT NULL,
	"status" text COLLATE "C" DEFAULT 'active' NOT NULL,
	"is_blocked" integer DEFAULT 0 NOT NULL,
	"members_count" integer DEFAULT 1 NOT NULL,
	"created_by" text COLLATE "C",
	"created_by_name" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_groups_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "feed_hides" (
	"post_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_hides_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "feed_impressions" (
	"user_id" text COLLATE "C" NOT NULL,
	"post_id" text COLLATE "C" NOT NULL,
	"view_count" integer DEFAULT 1 NOT NULL,
	"last_seen_at" text COLLATE "C" NOT NULL,
	"clicked" integer DEFAULT 0 NOT NULL,
	"dwell_ms" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "feed_impressions_user_id_post_id_pk" PRIMARY KEY("user_id","post_id")
);
--> statement-breakpoint
CREATE TABLE "feed_notifications" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"actor_id" text COLLATE "C",
	"actor_name" text COLLATE "C",
	"actor_avatar" text COLLATE "C",
	"event_type" text COLLATE "C" NOT NULL,
	"title" text COLLATE "C" NOT NULL,
	"body" text COLLATE "C" NOT NULL,
	"target_type" text COLLATE "C" NOT NULL,
	"target_id" text COLLATE "C" NOT NULL,
	"target_url" text COLLATE "C" NOT NULL,
	"post_id" text COLLATE "C",
	"group_id" text COLLATE "C",
	"is_read" integer DEFAULT 0 NOT NULL,
	"idempotency_key" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_notifications_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "feed_poll_votes" (
	"post_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"option_id" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_poll_votes_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "feed_posts" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"author_id" text COLLATE "C" NOT NULL,
	"author_role" text COLLATE "C" DEFAULT 'buyer' NOT NULL,
	"content_type" text COLLATE "C" DEFAULT 'general' NOT NULL,
	"title" text COLLATE "C",
	"content" text COLLATE "C" DEFAULT '' NOT NULL,
	"tag" text COLLATE "C" DEFAULT 'Community Feed' NOT NULL,
	"group_id" text COLLATE "C",
	"group_name" text COLLATE "C",
	"linked_product_id" text COLLATE "C",
	"product_segment" text COLLATE "C",
	"media_type" text COLLATE "C" DEFAULT 'none' NOT NULL,
	"media_urls_json" text COLLATE "C",
	"video_url" text COLLATE "C",
	"poll_question" text COLLATE "C",
	"poll_options_json" text COLLATE "C",
	"poll_duration_label" text COLLATE "C",
	"poll_starts_at" text COLLATE "C",
	"poll_ends_at" text COLLATE "C",
	"poll_closed_at" text COLLATE "C",
	"is_closed" integer DEFAULT 0 NOT NULL,
	"quality_score" double precision DEFAULT 0.5 NOT NULL,
	"engagement_score" double precision DEFAULT 0 NOT NULL,
	"likes_count" integer DEFAULT 0 NOT NULL,
	"comments_count" integer DEFAULT 0 NOT NULL,
	"shares_count" integer DEFAULT 0 NOT NULL,
	"saves_count" integer DEFAULT 0 NOT NULL,
	"views_count" integer DEFAULT 0 NOT NULL,
	"status" text COLLATE "C" DEFAULT 'published' NOT NULL,
	"moderation_status" text COLLATE "C" DEFAULT 'published' NOT NULL,
	"is_pinned" integer DEFAULT 0 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_ranking_config" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"weights_json" text COLLATE "C" NOT NULL,
	"recycling_config_json" text COLLATE "C" NOT NULL,
	"carousel_config_json" text COLLATE "C" NOT NULL,
	"updated_by" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_reactions" (
	"post_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"reaction_type" text COLLATE "C" DEFAULT 'like' NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_reactions_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "feed_reports" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"report_type" text COLLATE "C" NOT NULL,
	"reason" text COLLATE "C" NOT NULL,
	"details" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"reporter_user_id" text COLLATE "C",
	"reporter_name" text COLLATE "C" NOT NULL,
	"reporter_phone" text COLLATE "C",
	"reporter_email" text COLLATE "C",
	"reported_user_id" text COLLATE "C",
	"reported_name" text COLLATE "C" NOT NULL,
	"reported_phone" text COLLATE "C",
	"reported_email" text COLLATE "C",
	"post_id" text COLLATE "C" NOT NULL,
	"comment_id" text COLLATE "C",
	"content_title" text COLLATE "C",
	"content_snapshot" text COLLATE "C" NOT NULL,
	"content_media_json" text COLLATE "C",
	"content_status" text COLLATE "C" DEFAULT 'published' NOT NULL,
	"last_action" text COLLATE "C",
	"admin_notes" text COLLATE "C",
	"escalation_note" text COLLATE "C",
	"reviewed_by" text COLLATE "C",
	"reviewed_at" text COLLATE "C",
	"action_history_json" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_saves" (
	"post_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "feed_saves_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "feed_shares" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"post_id" text COLLATE "C" NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"channel" text COLLATE "C" DEFAULT 'copy_link' NOT NULL,
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "homepage_banners" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"kind" text COLLATE "C" NOT NULL,
	"badge" text COLLATE "C" DEFAULT '' NOT NULL,
	"title" text COLLATE "C" DEFAULT '' NOT NULL,
	"desktop_title" text COLLATE "C" DEFAULT '' NOT NULL,
	"subheading" text COLLATE "C" DEFAULT '' NOT NULL,
	"description" text COLLATE "C" DEFAULT '' NOT NULL,
	"image_url" text COLLATE "C" NOT NULL,
	"cta_text" text COLLATE "C" DEFAULT '' NOT NULL,
	"cta_link" text COLLATE "C" DEFAULT '' NOT NULL,
	"badge_color" text COLLATE "C" DEFAULT '' NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "chk_homepage_banners_kind" CHECK (kind IN ('main', 'side', 'category'))
);
--> statement-breakpoint
CREATE TABLE "image_assets" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"public_url" text COLLATE "C" NOT NULL,
	"sha256" text COLLATE "C" NOT NULL,
	"original_path" text COLLATE "C" DEFAULT '' NOT NULL,
	"mime_type" text COLLATE "C" NOT NULL,
	"width" integer,
	"height" integer,
	"has_alpha" integer DEFAULT 0,
	"is_animated" integer DEFAULT 0,
	"is_svg" integer DEFAULT 0,
	"skip_optimization" integer DEFAULT 0,
	"quality_version" integer DEFAULT 1,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"variants_json" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "image_assets_public_url_unique" UNIQUE("public_url")
);
--> statement-breakpoint
CREATE TABLE "image_jobs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"asset_id" text COLLATE "C" NOT NULL,
	"sha256" text COLLATE "C" NOT NULL,
	"quality_version" integer DEFAULT 1 NOT NULL,
	"temp_path" text COLLATE "C" DEFAULT '',
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error_message" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kyc_documents" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"field_type" text COLLATE "C" DEFAULT 'general' NOT NULL,
	"sha256" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"avif_path" text COLLATE "C",
	"webp_path" text COLLATE "C",
	"thumb_avif_path" text COLLATE "C",
	"thumb_webp_path" text COLLATE "C",
	"width" integer,
	"height" integer,
	"quality" integer DEFAULT 85 NOT NULL,
	"size_bytes" integer,
	"thumb_size_bytes" integer,
	"error_message" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kyc_jobs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"doc_id" text COLLATE "C" NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"sha256" text COLLATE "C" NOT NULL,
	"temp_path" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error_message" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "level_configs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"config_json" text COLLATE "C" NOT NULL,
	"updated_by" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "level_history" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"user_name" text COLLATE "C",
	"user_role" text COLLATE "C" NOT NULL,
	"previous_level" text COLLATE "C" NOT NULL,
	"new_level" text COLLATE "C" NOT NULL,
	"change_type" text COLLATE "C" NOT NULL,
	"reason" text COLLATE "C",
	"changed_by_id" text COLLATE "C",
	"changed_by_name" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_display_settings" (
	"page_key" text COLLATE "C" PRIMARY KEY NOT NULL,
	"label" text COLLATE "C" NOT NULL,
	"show_country" integer DEFAULT 1 NOT NULL,
	"show_district" integer DEFAULT 1 NOT NULL,
	"show_thana" integer DEFAULT 0 NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "low_stock_notifications" (
	"product_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"last_notified_stock" integer DEFAULT 0 NOT NULL,
	"last_notified_at" text COLLATE "C" NOT NULL,
	"last_notified_by" text COLLATE "C",
	"last_source" text COLLATE "C" DEFAULT 'auto' NOT NULL,
	"notification_count" integer DEFAULT 1 NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_jobs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"idempotency_key" text COLLATE "C" NOT NULL,
	"channel" text COLLATE "C" NOT NULL,
	"category" text COLLATE "C" NOT NULL,
	"recipient_address" text COLLATE "C" NOT NULL,
	"recipient_user_id" text COLLATE "C",
	"subject" text COLLATE "C",
	"payload_json" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"next_run_at" text COLLATE "C" NOT NULL,
	"last_error" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "notification_jobs_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"buyer_id" text COLLATE "C" NOT NULL,
	"buyer_name" text COLLATE "C" NOT NULL,
	"buyer_customer_id" text COLLATE "C",
	"buyer_phone" text COLLATE "C",
	"buyer_address" text COLLATE "C",
	"buyer_district" text COLLATE "C",
	"buyer_thana" text COLLATE "C",
	"items" text COLLATE "C" NOT NULL,
	"total_amount" double precision NOT NULL,
	"total_product_price" double precision,
	"total_import_shipping_cost" double precision,
	"total_bd_delivery_charge" double precision,
	"grand_total" double precision,
	"sale_amount" double precision,
	"marketplace_commission_type" text COLLATE "C",
	"marketplace_commission_percent" double precision,
	"marketplace_commission_amount" double precision,
	"commission_free_applied" integer DEFAULT 0,
	"cod_fee" double precision,
	"cod_commission_amount" double precision,
	"seller_earnings" double precision,
	"is_cod" integer DEFAULT 0,
	"payment_method" text COLLATE "C",
	"payment_gateway" text COLLATE "C",
	"is_advance_paid" integer DEFAULT 0,
	"requires_advance" integer DEFAULT 0,
	"advance_percent" double precision,
	"advance_amount" double precision,
	"paid_amount" double precision,
	"due_amount" double precision,
	"payment_choice" text COLLATE "C",
	"sender_number" text COLLATE "C",
	"payment_sender_account" text COLLATE "C",
	"sender_phone" text COLLATE "C",
	"transaction_id" text COLLATE "C",
	"trx_id" text COLLATE "C",
	"payment_status" text COLLATE "C",
	"payment_verified_at" text COLLATE "C",
	"payment_verified_by" text COLLATE "C",
	"order_segment" text COLLATE "C",
	"coupon_code" text COLLATE "C",
	"coupon_discount" double precision,
	"applied_discount" double precision,
	"is_free_shipping" integer DEFAULT 0,
	"coupon_funded_by" text COLLATE "C",
	"commission_rate" double precision,
	"commission_amount" double precision,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"status_history" text COLLATE "C",
	"invoice_number" text COLLATE "C",
	"invoice_url" text COLLATE "C",
	"delivery_partner" text COLLATE "C",
	"tracking_code" text COLLATE "C",
	"estimated_delivery" text COLLATE "C",
	"shipping_cost" double precision,
	"shipping_address" text COLLATE "C",
	"idempotency_key" text COLLATE "C",
	"courier_dispatch" text COLLATE "C",
	"call_state" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_verifications" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"user_id" text COLLATE "C",
	"phone_normalized" text COLLATE "C" NOT NULL,
	"purpose" text COLLATE "C" NOT NULL,
	"otp_salt" text COLLATE "C" NOT NULL,
	"otp_hash" text COLLATE "C" NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"resend_count" integer DEFAULT 0 NOT NULL,
	"last_sent_at" text COLLATE "C" NOT NULL,
	"expires_at" text COLLATE "C" NOT NULL,
	"consumed_at" text COLLATE "C",
	"blocked_until" text COLLATE "C",
	"reset_token_hash" text COLLATE "C",
	"reset_token_expires_at" text COLLATE "C",
	"reset_token_consumed_at" text COLLATE "C",
	"ip_address" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_expenses" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"category" text COLLATE "C" NOT NULL,
	"title" text COLLATE "C" NOT NULL,
	"amount" double precision NOT NULL,
	"expense_date" text COLLATE "C" NOT NULL,
	"notes" text COLLATE "C",
	"created_by" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"seller_name" text COLLATE "C",
	"title" text COLLATE "C" NOT NULL,
	"description" text COLLATE "C" NOT NULL,
	"price" double precision NOT NULL,
	"old_price" double precision,
	"category" text COLLATE "C" NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"status" text COLLATE "C" DEFAULT 'active' NOT NULL,
	"image_url" text COLLATE "C",
	"image_urls" text COLLATE "C",
	"video_url" text COLLATE "C",
	"vendor_type" text COLLATE "C",
	"sku" text COLLATE "C",
	"brand" text COLLATE "C",
	"badge" text COLLATE "C",
	"is_featured" integer DEFAULT 0,
	"special_offer_id" text COLLATE "C",
	"weight_kg" double precision,
	"moq" integer,
	"country_source" text COLLATE "C",
	"import_cost_bdt" double precision,
	"origin_country" text COLLATE "C",
	"packaging_type" text COLLATE "C" DEFAULT 'per_piece',
	"unit_weight" double precision,
	"carton_weight" double precision,
	"pieces_per_carton" integer,
	"unit_cbm" double precision,
	"carton_cbm" double precision,
	"cbm_input_mode" text COLLATE "C" DEFAULT 'direct',
	"dim_length_cm" double precision,
	"dim_width_cm" double precision,
	"dim_height_cm" double precision,
	"minimum_order_quantity" integer DEFAULT 1,
	"minimum_order_unit" text COLLATE "C" DEFAULT 'pieces',
	"air_shipping_enabled" integer DEFAULT 0,
	"air_calculation_method" text COLLATE "C",
	"air_rate_per_kg" double precision,
	"air_rate_per_cbm" double precision,
	"air_fixed_cost" double precision,
	"sea_shipping_enabled" integer DEFAULT 0,
	"sea_calculation_method" text COLLATE "C",
	"sea_rate_per_kg" double precision,
	"sea_rate_per_cbm" double precision,
	"sea_fixed_cost" double precision,
	"supplier_location" text COLLATE "C",
	"meta_title" text COLLATE "C",
	"meta_keywords" text COLLATE "C",
	"meta_description" text COLLATE "C",
	"courier_status" text COLLATE "C" DEFAULT 'locked',
	"attributes_enabled" integer DEFAULT 0,
	"colors_json" text COLLATE "C",
	"sizes_json" text COLLATE "C",
	"views_count" integer DEFAULT 0 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "chk_products_packaging_type" CHECK (packaging_type IS NULL OR packaging_type IN ('per_piece', 'per_carton')),
	CONSTRAINT "chk_products_minimum_order" CHECK (minimum_order_quantity IS NULL OR minimum_order_quantity >= 1),
	CONSTRAINT "chk_products_air_method" CHECK (COALESCE(air_shipping_enabled, 0) <> 1 OR (air_calculation_method IS NOT NULL AND air_calculation_method IN ('kg', 'cbm', 'fixed'))),
	CONSTRAINT "chk_products_air_single_method" CHECK (COALESCE(air_shipping_enabled, 0) <> 1 OR ((air_rate_per_kg IS NULL OR air_calculation_method = 'kg') AND (air_rate_per_cbm IS NULL OR air_calculation_method = 'cbm') AND (air_fixed_cost IS NULL OR air_calculation_method = 'fixed'))),
	CONSTRAINT "chk_products_air_rates_positive" CHECK (COALESCE(air_rate_per_kg, 1) > 0 AND COALESCE(air_rate_per_cbm, 1) > 0 AND COALESCE(air_fixed_cost, 1) > 0),
	CONSTRAINT "chk_products_sea_method" CHECK (COALESCE(sea_shipping_enabled, 0) <> 1 OR (sea_calculation_method IS NOT NULL AND sea_calculation_method IN ('kg', 'cbm', 'fixed'))),
	CONSTRAINT "chk_products_sea_single_method" CHECK (COALESCE(sea_shipping_enabled, 0) <> 1 OR ((sea_rate_per_kg IS NULL OR sea_calculation_method = 'kg') AND (sea_rate_per_cbm IS NULL OR sea_calculation_method = 'cbm') AND (sea_fixed_cost IS NULL OR sea_calculation_method = 'fixed'))),
	CONSTRAINT "chk_products_sea_rates_positive" CHECK (COALESCE(sea_rate_per_kg, 1) > 0 AND COALESCE(sea_rate_per_cbm, 1) > 0 AND COALESCE(sea_fixed_cost, 1) > 0)
);
--> statement-breakpoint
CREATE TABLE "profile_views" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"profile_user_id" text COLLATE "C" NOT NULL,
	"viewer_id" text COLLATE "C",
	"session_key" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rbac_roles" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"description" text COLLATE "C",
	"is_system_protected" integer DEFAULT 0 NOT NULL,
	"is_template" integer DEFAULT 0 NOT NULL,
	"permissions_json" text COLLATE "C" NOT NULL,
	"created_by" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"user_name" text COLLATE "C",
	"product_id" text COLLATE "C" NOT NULL,
	"product_title" text COLLATE "C",
	"seller_id" text COLLATE "C",
	"order_id" text COLLATE "C" NOT NULL,
	"rating" integer NOT NULL,
	"comment" text COLLATE "C",
	"image_urls" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'published',
	"seller_reply" text COLLATE "C",
	"seller_reply_at" text COLLATE "C",
	"admin_reply" text COLLATE "C",
	"admin_reply_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_adjustments" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"adjustment_code" text COLLATE "C" NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"seller_name" text COLLATE "C" NOT NULL,
	"deduction_record_id" text COLLATE "C",
	"trigger_type" text COLLATE "C" NOT NULL,
	"source_order_id" text COLLATE "C",
	"adjusted_amount" double precision NOT NULL,
	"previous_outstanding" double precision NOT NULL,
	"remaining_outstanding" double precision NOT NULL,
	"statement_invoice_number" text COLLATE "C" NOT NULL,
	"note" text COLLATE "C",
	"created_by_name" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "seller_deduction_adjustments_adjustment_code_unique" UNIQUE("adjustment_code"),
	CONSTRAINT "seller_deduction_adjustments_statement_invoice_number_unique" UNIQUE("statement_invoice_number")
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_audit_logs" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"action_type" text COLLATE "C" NOT NULL,
	"entity_type" text COLLATE "C" NOT NULL,
	"entity_id" text COLLATE "C",
	"seller_id" text COLLATE "C",
	"seller_name" text COLLATE "C",
	"order_id" text COLLATE "C",
	"actor_id" text COLLATE "C",
	"actor_name" text COLLATE "C" NOT NULL,
	"previous_value_json" text COLLATE "C",
	"new_value_json" text COLLATE "C",
	"reason" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_exemptions" (
	"seller_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"is_exempt" integer DEFAULT 0 NOT NULL,
	"is_held" integer DEFAULT 0 NOT NULL,
	"reason" text COLLATE "C",
	"updated_by" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_invoices" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"invoice_number" text COLLATE "C" NOT NULL,
	"deduction_id" text COLLATE "C" NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"seller_name" text COLLATE "C" NOT NULL,
	"invoice_type" text COLLATE "C" NOT NULL,
	"amount" double precision NOT NULL,
	"details_json" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "seller_deduction_invoices_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_records" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"transaction_id" text COLLATE "C" NOT NULL,
	"idempotency_key" text COLLATE "C",
	"seller_id" text COLLATE "C" NOT NULL,
	"seller_shop_id" text COLLATE "C",
	"seller_name" text COLLATE "C" NOT NULL,
	"seller_store_name" text COLLATE "C" NOT NULL,
	"seller_type" text COLLATE "C" DEFAULT 'Retailer' NOT NULL,
	"seller_phone" text COLLATE "C",
	"seller_email" text COLLATE "C",
	"deduction_type" text COLLATE "C" NOT NULL,
	"setting_id" text COLLATE "C",
	"setting_name" text COLLATE "C",
	"related_order_id" text COLLATE "C",
	"category" text COLLATE "C" NOT NULL,
	"total_amount" double precision NOT NULL,
	"deducted_from_balance" double precision NOT NULL,
	"outstanding_amount_created" double precision NOT NULL,
	"adjusted_amount_applied" double precision DEFAULT 0 NOT NULL,
	"previous_balance" double precision NOT NULL,
	"new_balance" double precision NOT NULL,
	"reason" text COLLATE "C" NOT NULL,
	"description" text COLLATE "C",
	"reference_doc" text COLLATE "C",
	"deduction_date" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'completed' NOT NULL,
	"invoice_number" text COLLATE "C" NOT NULL,
	"created_by_user_id" text COLLATE "C" NOT NULL,
	"created_by_name" text COLLATE "C" NOT NULL,
	"reversed_at" text COLLATE "C",
	"reversed_by_name" text COLLATE "C",
	"reversed_reason" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "seller_deduction_records_transaction_id_unique" UNIQUE("transaction_id"),
	CONSTRAINT "seller_deduction_records_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "seller_deduction_records_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_schedules" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"setting_id" text COLLATE "C" NOT NULL,
	"setting_name" text COLLATE "C" NOT NULL,
	"order_id" text COLLATE "C" NOT NULL,
	"seller_id" text COLLATE "C" NOT NULL,
	"seller_name" text COLLATE "C" NOT NULL,
	"amount" double precision NOT NULL,
	"reason" text COLLATE "C" NOT NULL,
	"trigger_time" text COLLATE "C" NOT NULL,
	"scheduled_execution_time" text COLLATE "C" NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"executed_deduction_id" text COLLATE "C",
	"cancellation_reason" text COLLATE "C",
	"is_held" integer DEFAULT 0 NOT NULL,
	"hold_reason" text COLLATE "C",
	"retry_count" integer DEFAULT 0 NOT NULL,
	"max_retries" integer DEFAULT 3 NOT NULL,
	"last_error" text COLLATE "C",
	"last_reverified_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seller_deduction_settings" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"trigger_type" text COLLATE "C" DEFAULT 'order_confirmed' NOT NULL,
	"duration_value" integer DEFAULT 30 NOT NULL,
	"duration_unit" text COLLATE "C" DEFAULT 'days' NOT NULL,
	"amount" double precision DEFAULT 0 NOT NULL,
	"reason" text COLLATE "C" NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	"cancel_on_completed" integer DEFAULT 0 NOT NULL,
	"created_by" text COLLATE "C" DEFAULT 'Super Admin' NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seller_outstanding_balances" (
	"seller_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"total_outstanding" double precision DEFAULT 0 NOT NULL,
	"total_deductions_count" integer DEFAULT 0 NOT NULL,
	"total_deducted_amount" double precision DEFAULT 0 NOT NULL,
	"total_adjusted_amount" double precision DEFAULT 0 NOT NULL,
	"last_deduction_at" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seller_withdrawals" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"request_code" text COLLATE "C",
	"seller_id" text COLLATE "C" NOT NULL,
	"seller_name" text COLLATE "C",
	"shop_id" text COLLATE "C",
	"amount" double precision NOT NULL,
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"payment_method_id" text COLLATE "C" NOT NULL,
	"payment_provider" text COLLATE "C" NOT NULL,
	"account_type" text COLLATE "C",
	"account_number" text COLLATE "C" NOT NULL,
	"account_holder_name" text COLLATE "C",
	"bank_name" text COLLATE "C",
	"branch_name" text COLLATE "C",
	"routing_code" text COLLATE "C",
	"note" text COLLATE "C",
	"admin_note" text COLLATE "C",
	"paid_at" text COLLATE "C",
	"processed_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_branding" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"dashboard_logo_url" text COLLATE "C",
	"storefront_logo_url" text COLLATE "C",
	"invoice_logo_url" text COLLATE "C",
	"favicon_url" text COLLATE "C",
	"marketplace_active" integer DEFAULT 1 NOT NULL,
	"marketplace_primary_value" text COLLATE "C" DEFAULT '16 Active Taxonomy Categories' NOT NULL,
	"marketplace_audit_notes" text COLLATE "C" DEFAULT 'Verified multi-vendor marketplace governance & brand identity settings.' NOT NULL,
	"footer_legal_links_json" text COLLATE "C",
	"footer_copyright_text" text COLLATE "C",
	"footer_brand_description" text COLLATE "C",
	"footer_company_address" text COLLATE "C",
	"footer_contact_phone" text COLLATE "C",
	"footer_contact_email" text COLLATE "C",
	"footer_contact_hours" text COLLATE "C",
	"footer_social_links_json" text COLLATE "C",
	"updated_by" text COLLATE "C",
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sms_delivery_checks" (
	"log_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"tracking_id" text COLLATE "C" NOT NULL,
	"recipient_enc" text COLLATE "C" NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_check_at" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "thanas" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"district_id" text COLLATE "C" NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"is_active" integer DEFAULT 1 NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"user_id" text COLLATE "C" NOT NULL,
	"user_name" text COLLATE "C" NOT NULL,
	"user_email" text COLLATE "C" NOT NULL,
	"subject" text COLLATE "C" NOT NULL,
	"category" text COLLATE "C" DEFAULT 'General',
	"message" text COLLATE "C" NOT NULL,
	"attachment_url" text COLLATE "C",
	"status" text COLLATE "C" DEFAULT 'pending' NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trending_metrics" (
	"product_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"sales_score" double precision DEFAULT 0 NOT NULL,
	"views_score" double precision DEFAULT 0 NOT NULL,
	"cart_score" double precision DEFAULT 0 NOT NULL,
	"search_click_score" double precision DEFAULT 0 NOT NULL,
	"wishlist_score" double precision DEFAULT 0 NOT NULL,
	"total_trend_score" double precision DEFAULT 0 NOT NULL,
	"observation_days" integer DEFAULT 7 NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_follows" (
	"follower_id" text COLLATE "C" NOT NULL,
	"following_id" text COLLATE "C" NOT NULL,
	"created_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "user_follows_follower_id_following_id_pk" PRIMARY KEY("follower_id","following_id")
);
--> statement-breakpoint
CREATE TABLE "user_interests" (
	"user_id" text COLLATE "C" NOT NULL,
	"interest_type" text COLLATE "C" NOT NULL,
	"interest_key" text COLLATE "C" NOT NULL,
	"weight" double precision DEFAULT 1 NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL,
	CONSTRAINT "user_interests_user_id_interest_type_interest_key_pk" PRIMARY KEY("user_id","interest_type","interest_key")
);
--> statement-breakpoint
CREATE TABLE "user_level_states" (
	"user_id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"role_scope" text COLLATE "C" NOT NULL,
	"current_level" text COLLATE "C" DEFAULT 'unqualified' NOT NULL,
	"eligible_level" text COLLATE "C" DEFAULT 'unqualified' NOT NULL,
	"is_manual_override" integer DEFAULT 0 NOT NULL,
	"manual_reason" text COLLATE "C",
	"grace_started_at" text COLLATE "C",
	"grace_expires_at" text COLLATE "C",
	"metrics_json" text COLLATE "C",
	"last_evaluated_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text COLLATE "C" PRIMARY KEY NOT NULL,
	"name" text COLLATE "C" NOT NULL,
	"email" text COLLATE "C" NOT NULL,
	"password_hash" text COLLATE "C" NOT NULL,
	"role" text COLLATE "C" NOT NULL,
	"is_verified" integer DEFAULT 0 NOT NULL,
	"verification_token" text COLLATE "C",
	"verification_token_expires" text COLLATE "C",
	"reset_token_hash" text COLLATE "C",
	"reset_token_expires" text COLLATE "C",
	"refresh_token_hash" text COLLATE "C",
	"two_factor_secret" text COLLATE "C",
	"two_factor_temp_secret" text COLLATE "C",
	"two_factor_enabled" integer DEFAULT 0 NOT NULL,
	"seller_status" text COLLATE "C" DEFAULT 'unverified',
	"business_type" text COLLATE "C",
	"shop_id" text COLLATE "C",
	"customer_id" text COLLATE "C",
	"store_name" text COLLATE "C",
	"store_description" text COLLATE "C",
	"phone" text COLLATE "C",
	"avatar" text COLLATE "C",
	"cover_photo" text COLLATE "C",
	"address" text COLLATE "C",
	"bio" text COLLATE "C",
	"is_locked" integer DEFAULT 0,
	"lock_reason" text COLLATE "C",
	"is_suspended" integer DEFAULT 0,
	"suspension_reason" text COLLATE "C",
	"suspended_at" text COLLATE "C",
	"suspended_until" text COLLATE "C",
	"is_banned" integer DEFAULT 0,
	"ban_reason" text COLLATE "C",
	"banned_at" text COLLATE "C",
	"feed_restricted" integer DEFAULT 0,
	"feed_restriction_reason" text COLLATE "C",
	"moderation_warnings" text COLLATE "C",
	"admin_type" text COLLATE "C",
	"designation" text COLLATE "C",
	"employee_id" text COLLATE "C",
	"role_id" text COLLATE "C",
	"permissions" text COLLATE "C",
	"individual_permissions_add" text COLLATE "C",
	"individual_permissions_revoke" text COLLATE "C",
	"session_version" integer DEFAULT 1,
	"seller_commission_percent" double precision,
	"seller_commission_active" integer DEFAULT 1,
	"commission_free_start_at" text COLLATE "C",
	"commission_free_end_at" text COLLATE "C",
	"commission_free_duration_value" integer,
	"commission_free_duration_unit" text COLLATE "C",
	"kyc_data" text COLLATE "C",
	"notifications" text COLLATE "C",
	"addresses" text COLLATE "C",
	"payment_methods" text COLLATE "C",
	"tickets" text COLLATE "C",
	"following_sellers" text COLLATE "C",
	"reviews" text COLLATE "C",
	"joined_groups" text COLLATE "C",
	"posts" text COLLATE "C",
	"cart" text COLLATE "C",
	"wishlist" text COLLATE "C",
	"cashback_balance" double precision DEFAULT 0,
	"reward_points" integer DEFAULT 0,
	"withdrawn_amount" double precision DEFAULT 0,
	"mobile_verified" integer DEFAULT 1 NOT NULL,
	"account_active" integer DEFAULT 1 NOT NULL,
	"mobile_verified_at" text COLLATE "C",
	"created_at" text COLLATE "C" NOT NULL,
	"updated_at" text COLLATE "C" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blogs" ADD CONSTRAINT "blogs_category_id_blog_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."blog_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_call_id_call_logs_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."call_logs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_session_id_chat_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."chat_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courier_shipment_events" ADD CONSTRAINT "courier_shipment_events_shipment_id_courier_shipments_id_fk" FOREIGN KEY ("shipment_id") REFERENCES "public"."courier_shipments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courier_thana_map" ADD CONSTRAINT "courier_thana_map_thana_id_thanas_id_fk" FOREIGN KEY ("thana_id") REFERENCES "public"."thanas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "districts" ADD CONSTRAINT "districts_country_id_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."countries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "thanas" ADD CONSTRAINT "thanas_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_analytics_events_type_created" ON "analytics_events" USING btree ("event_type","created_at","product_id");--> statement-breakpoint
CREATE INDEX "idx_blogs_category_status" ON "blogs" USING btree ("category_id","status");--> statement-breakpoint
CREATE INDEX "idx_blogs_status_published" ON "blogs" USING btree ("status","published_at","created_at");--> statement-breakpoint
CREATE INDEX "idx_call_logs_created" ON "call_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_call_logs_order" ON "call_logs" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_call_logs_provider" ON "call_logs" USING btree ("provider_call_id");--> statement-breakpoint
CREATE INDEX "idx_chat_faqs_order" ON "chat_faqs" USING btree ("sort_order","created_at");--> statement-breakpoint
CREATE INDEX "idx_chat_messages_session" ON "chat_messages" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_chat_sessions_assigned" ON "chat_sessions" USING btree ("assigned_employee_id","status");--> statement-breakpoint
CREATE INDEX "idx_chat_sessions_status_last" ON "chat_sessions" USING btree ("status","last_message_at");--> statement-breakpoint
CREATE INDEX "idx_chat_sessions_user" ON "chat_sessions" USING btree ("user_id","last_message_at");--> statement-breakpoint
CREATE INDEX "idx_comm_logs_channel_cat" ON "communication_logs" USING btree ("channel","category","created_at");--> statement-breakpoint
CREATE INDEX "idx_comm_logs_created" ON "communication_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_countries_code_ci" ON "countries" USING btree (UPPER("code"));--> statement-breakpoint
CREATE UNIQUE INDEX "idx_countries_name_ci" ON "countries" USING btree (LOWER("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courier_merchants_seller" ON "courier_merchants" USING btree ("provider","seller_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courier_events_dedup" ON "courier_shipment_events" USING btree ("shipment_id","event_type","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courier_shipments_active" ON "courier_shipments" USING btree ("order_id","seller_id") WHERE status <> 'cancelled';--> statement-breakpoint
CREATE INDEX "idx_courier_shipments_poll" ON "courier_shipments" USING btree ("status","next_run_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courier_shipments_ref" ON "courier_shipments" USING btree ("provider","merchant_order_ref");--> statement-breakpoint
CREATE INDEX "idx_courier_shipments_tracking" ON "courier_shipments" USING btree ("tracking_number");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_courier_thana_map_thana" ON "courier_thana_map" USING btree ("provider","thana_id");--> statement-breakpoint
CREATE INDEX "idx_districts_country_id" ON "districts" USING btree ("country_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_districts_country_name_ci" ON "districts" USING btree ("country_id",LOWER("name"));--> statement-breakpoint
CREATE INDEX "idx_employee_audit_created" ON "employee_audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_employee_audit_target" ON "employee_audit_logs" USING btree ("target_user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_employee_docs_user" ON "employee_documents" USING btree ("employee_user_id","doc_type");--> statement-breakpoint
CREATE INDEX "idx_employee_profiles_emp_id" ON "employee_profiles" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_employee_profiles_role_id" ON "employee_profiles" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "idx_employee_profiles_status" ON "employee_profiles" USING btree ("account_status","suspended_until");--> statement-breakpoint
CREATE INDEX "idx_feed_comments_post" ON "feed_comments" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_comments_status" ON "feed_comments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_feed_group_members_user" ON "feed_group_members" USING btree ("user_id","joined_at");--> statement-breakpoint
CREATE INDEX "idx_feed_groups_public" ON "feed_groups" USING btree ("privacy","status","is_blocked");--> statement-breakpoint
CREATE INDEX "idx_feed_impressions_user" ON "feed_impressions" USING btree ("user_id","last_seen_at");--> statement-breakpoint
CREATE INDEX "idx_feed_notif_user_read_created" ON "feed_notifications" USING btree ("user_id","is_read","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_poll_votes_post" ON "feed_poll_votes" USING btree ("post_id","option_id");--> statement-breakpoint
CREATE INDEX "idx_feed_posts_author" ON "feed_posts" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_posts_group" ON "feed_posts" USING btree ("group_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_posts_poll_expiry" ON "feed_posts" USING btree ("is_closed","poll_ends_at");--> statement-breakpoint
CREATE INDEX "idx_feed_posts_status_created" ON "feed_posts" USING btree ("status","moderation_status","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_posts_type" ON "feed_posts" USING btree ("content_type","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_reactions_user" ON "feed_reactions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_reports_status_created" ON "feed_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_reports_target" ON "feed_reports" USING btree ("post_id","comment_id");--> statement-breakpoint
CREATE INDEX "idx_feed_reports_type_created" ON "feed_reports" USING btree ("report_type","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_saves_user" ON "feed_saves" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_feed_shares_post" ON "feed_shares" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_image_assets_sha256" ON "image_assets" USING btree ("sha256");--> statement-breakpoint
CREATE INDEX "idx_image_assets_status" ON "image_assets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_image_jobs_dedup" ON "image_jobs" USING btree ("sha256","quality_version","status");--> statement-breakpoint
CREATE INDEX "idx_image_jobs_status" ON "image_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_kyc_docs_seller" ON "kyc_documents" USING btree ("seller_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_kyc_docs_sha256" ON "kyc_documents" USING btree ("sha256","status");--> statement-breakpoint
CREATE INDEX "idx_kyc_jobs_status" ON "kyc_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_level_history_role_created" ON "level_history" USING btree ("user_role","created_at");--> statement-breakpoint
CREATE INDEX "idx_level_history_user" ON "level_history" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_low_stock_notifications_seller" ON "low_stock_notifications" USING btree ("seller_id","updated_at");--> statement-breakpoint
CREATE INDEX "idx_notification_jobs_poll" ON "notification_jobs" USING btree ("status","next_run_at");--> statement-breakpoint
CREATE INDEX "idx_orders_created_status" ON "orders" USING btree ("created_at","status","order_segment");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_orders_idempotency_key" ON "orders" USING btree ("idempotency_key") WHERE idempotency_key IS NOT NULL AND idempotency_key != '';--> statement-breakpoint
CREATE INDEX "idx_otp_expires" ON "otp_verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_otp_phone_purpose" ON "otp_verifications" USING btree ("phone_normalized","purpose","created_at");--> statement-breakpoint
CREATE INDEX "idx_otp_reset_hash" ON "otp_verifications" USING btree ("reset_token_hash");--> statement-breakpoint
CREATE INDEX "idx_expenses_date_cat" ON "platform_expenses" USING btree ("expense_date","category");--> statement-breakpoint
CREATE INDEX "idx_products_seller_cat_status" ON "products" USING btree ("seller_id","category","status");--> statement-breakpoint
CREATE INDEX "idx_profile_views_target" ON "profile_views" USING btree ("profile_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_rbac_roles_name_ci" ON "rbac_roles" USING btree (LOWER("name"));--> statement-breakpoint
CREATE INDEX "idx_deduction_audit_created" ON "seller_deduction_audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_deduction_auto_order_setting" ON "seller_deduction_records" USING btree ("setting_id","related_order_id") WHERE deduction_type = 'automatic' AND setting_id IS NOT NULL AND related_order_id IS NOT NULL AND status != 'reversed';--> statement-breakpoint
CREATE UNIQUE INDEX "idx_deduction_idempotency_key" ON "seller_deduction_records" USING btree ("idempotency_key") WHERE idempotency_key IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_deduction_records_seller_created" ON "seller_deduction_records" USING btree ("seller_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_deduction_schedule_order_setting" ON "seller_deduction_schedules" USING btree ("setting_id","order_id");--> statement-breakpoint
CREATE INDEX "idx_deduction_schedules_status_time" ON "seller_deduction_schedules" USING btree ("status","scheduled_execution_time");--> statement-breakpoint
CREATE INDEX "idx_withdrawals_status_created" ON "seller_withdrawals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_sms_delivery_checks_due" ON "sms_delivery_checks" USING btree ("next_check_at");--> statement-breakpoint
CREATE INDEX "idx_thanas_district_id" ON "thanas" USING btree ("district_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_thanas_district_name_ci" ON "thanas" USING btree ("district_id",LOWER("name"));--> statement-breakpoint
CREATE INDEX "idx_user_follows_following" ON "user_follows" USING btree ("following_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_user_interests_user" ON "user_interests" USING btree ("user_id","weight");--> statement-breakpoint
CREATE INDEX "idx_user_level_states_scope_level" ON "user_level_states" USING btree ("role_scope","current_level");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_email_role" ON "users" USING btree ("email","role");--> statement-breakpoint
CREATE INDEX "idx_users_role_created" ON "users" USING btree ("role","created_at");