CREATE TABLE `activity_logs` (
	`id` varchar(255) NOT NULL,
	`action` longtext NOT NULL,
	`category` longtext NOT NULL DEFAULT ('system'),
	`actor_id` longtext,
	`actor_name` longtext,
	`actor_email` longtext,
	`actor_role` longtext,
	`ip` longtext,
	`status` longtext NOT NULL DEFAULT ('success'),
	`details` longtext NOT NULL,
	`metadata` longtext,
	`created_at` longtext NOT NULL,
	CONSTRAINT `activity_logs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `analytics_events` (
	`id` varchar(255) NOT NULL,
	`event_type` varchar(255) NOT NULL,
	`product_id` varchar(255),
	`seller_id` longtext,
	`category` longtext,
	`page_path` longtext,
	`referrer_source` longtext NOT NULL DEFAULT ('direct'),
	`device_type` longtext NOT NULL DEFAULT ('desktop'),
	`session_id` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `analytics_events_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `blog_categories` (
	`id` varchar(255) NOT NULL,
	`name` longtext NOT NULL,
	`slug` varchar(255) NOT NULL,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `blog_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `blog_categories_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `blogs` (
	`id` varchar(255) NOT NULL,
	`title` longtext NOT NULL,
	`slug` varchar(255) NOT NULL,
	`short_description` longtext NOT NULL,
	`content_html` longtext NOT NULL,
	`featured_image` longtext,
	`category_id` varchar(255),
	`category_name` longtext NOT NULL,
	`author_name` longtext NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'unpublished',
	`seo_title` longtext,
	`meta_description` longtext,
	`published_at` varchar(255),
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `blogs_id` PRIMARY KEY(`id`),
	CONSTRAINT `blogs_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `brands` (
	`id` varchar(255) NOT NULL,
	`name` longtext NOT NULL,
	`slug` longtext NOT NULL,
	`logo_url` longtext,
	`is_active` int DEFAULT 1,
	`created_at` longtext,
	`updated_at` longtext,
	CONSTRAINT `brands_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `call_events` (
	`call_id` varchar(255) NOT NULL,
	`event_key` varchar(255) NOT NULL,
	`created_at` longtext NOT NULL,
	CONSTRAINT `call_events_call_id_event_key_pk` PRIMARY KEY(`call_id`,`event_key`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `call_logs` (
	`id` varchar(255) NOT NULL,
	`provider_call_id` varchar(255),
	`direction` longtext NOT NULL,
	`purpose` longtext NOT NULL,
	`order_id` varchar(255),
	`phone_masked` longtext NOT NULL,
	`status` longtext NOT NULL,
	`digits` longtext,
	`duration_seconds` int,
	`error` longtext,
	`initiated_by` longtext,
	`answered_at` longtext,
	`ended_at` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `call_logs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` varchar(255) NOT NULL,
	`name` longtext NOT NULL,
	`slug` longtext NOT NULL,
	`icon` longtext,
	`image_url` longtext,
	`banner_url` longtext,
	`description` longtext,
	`is_active` int DEFAULT 1,
	`created_at` longtext,
	`updated_at` longtext,
	CONSTRAINT `categories_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `chat_faqs` (
	`id` varchar(255) NOT NULL,
	`question` longtext NOT NULL,
	`answer` longtext NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` int NOT NULL DEFAULT 1,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `chat_faqs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` varchar(255) NOT NULL,
	`session_id` varchar(255) NOT NULL,
	`sender_role` longtext NOT NULL,
	`sender_id` longtext,
	`sender_name` longtext NOT NULL,
	`sender_avatar` longtext,
	`sender_designation` longtext,
	`content` longtext NOT NULL,
	`is_read` int NOT NULL DEFAULT 0,
	`edited_at` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `chat_messages_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `chat_sessions` (
	`id` varchar(255) NOT NULL,
	`session_type` longtext NOT NULL,
	`user_id` varchar(255),
	`guest_token_hash` longtext,
	`customer_name` longtext NOT NULL,
	`customer_phone` longtext,
	`customer_email` longtext,
	`customer_avatar` longtext,
	`guest_problem` longtext,
	`status` varchar(255) NOT NULL DEFAULT 'active',
	`assigned_employee_id` varchar(255),
	`assigned_employee_name` longtext,
	`assigned_employee_designation` longtext,
	`assigned_at` longtext,
	`unread_staff_count` int NOT NULL DEFAULT 0,
	`unread_customer_count` int NOT NULL DEFAULT 0,
	`last_message_preview` longtext,
	`last_message_at` varchar(255) NOT NULL,
	`closed_at` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `chat_sessions_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `chat_settings` (
	`id` varchar(255) NOT NULL,
	`assistant_name` longtext NOT NULL DEFAULT ('Sobai AI'),
	`subtitle` longtext NOT NULL DEFAULT ('Your Smart Shopping Assistant'),
	`welcome_message` longtext NOT NULL DEFAULT ('Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.'),
	`theme_color` longtext NOT NULL DEFAULT ('#008080'),
	`logo_url` longtext,
	`updated_by` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `chat_settings_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `commission_settings` (
	`id` varchar(255) NOT NULL,
	`platform_commission_enabled` int DEFAULT 1,
	`category_commission_enabled` int DEFAULT 1,
	`seller_commission_enabled` int DEFAULT 1,
	`retailer_commission_percent` double DEFAULT 3,
	`wholesaler_commission_percent` double DEFAULT 2,
	`importer_commission_percent` double DEFAULT 1.5,
	`cod_commission_percent` double DEFAULT 2,
	`cod_fee` double DEFAULT 0,
	`category_commissions` longtext,
	`seller_commissions` longtext,
	`new_seller_commission_free_enabled` int DEFAULT 0,
	`new_seller_commission_free_duration` int DEFAULT 30,
	`new_seller_commission_free_unit` longtext DEFAULT ('days'),
	`updated_at` longtext,
	CONSTRAINT `commission_settings_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `communication_logs` (
	`id` varchar(255) NOT NULL,
	`channel` varchar(255) NOT NULL,
	`category` varchar(255) NOT NULL,
	`provider` longtext NOT NULL,
	`recipient_masked` longtext NOT NULL,
	`status` longtext NOT NULL,
	`error_message` longtext,
	`retry_count` int NOT NULL DEFAULT 0,
	`metadata_json` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `communication_logs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `communication_settings` (
	`id` varchar(255) NOT NULL,
	`sms_enabled` int NOT NULL DEFAULT 0,
	`sms_provider` longtext NOT NULL DEFAULT ('ssl_wireless'),
	`sms_api_url` longtext,
	`sms_api_key_enc` longtext,
	`sms_api_secret_enc` longtext,
	`sms_username` longtext,
	`sms_order_updates_enabled` int NOT NULL DEFAULT 0,
	`sms_balance` double,
	`sms_balance_expires_at` longtext,
	`sms_balance_checked_at` longtext,
	`sms_balance_alerts` longtext,
	`sms_sender_id` longtext,
	`sms_sandbox_mode` int NOT NULL DEFAULT 0,
	`sms_connection_status` longtext NOT NULL DEFAULT ('disconnected'),
	`sms_last_tested_at` longtext,
	`sms_last_error` longtext,
	`email_enabled` int NOT NULL DEFAULT 0,
	`email_provider` longtext NOT NULL DEFAULT ('custom_smtp'),
	`email_smtp_host` longtext,
	`email_smtp_port` int DEFAULT 587,
	`email_smtp_secure` int NOT NULL DEFAULT 0,
	`email_smtp_user` longtext,
	`email_smtp_pass_enc` longtext,
	`email_api_url` longtext,
	`email_api_key_enc` longtext,
	`email_domain` longtext,
	`email_sender_address` longtext,
	`email_sender_name` longtext NOT NULL DEFAULT ('AR Market BD'),
	`email_sandbox_mode` int NOT NULL DEFAULT 0,
	`email_connection_status` longtext NOT NULL DEFAULT ('disconnected'),
	`email_last_tested_at` longtext,
	`email_last_error` longtext,
	`updated_by` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `communication_settings_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `countries` (
	`id` varchar(255) NOT NULL,
	`name` varchar(255) NOT NULL,
	`code` varchar(255) NOT NULL,
	`is_active` int NOT NULL DEFAULT 1,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `countries_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_countries_code_ci` UNIQUE((UPPER(`code`))),
	CONSTRAINT `idx_countries_name_ci` UNIQUE((LOWER(`name`)))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` varchar(255) NOT NULL,
	`code` varchar(255) NOT NULL,
	`discount_type` longtext NOT NULL,
	`value` double NOT NULL,
	`first_order_only` int DEFAULT 0,
	`giftable_system` int DEFAULT 0,
	`intention_strategy` longtext DEFAULT ('Manual Usage'),
	`funded_by` longtext DEFAULT ('platform'),
	`category_restriction` longtext,
	`min_purchase` double DEFAULT 0,
	`max_discount` double,
	`total_usage_limit` int DEFAULT 1000,
	`per_user_limit` int DEFAULT 1,
	`start_date` longtext,
	`expiry_date` longtext,
	`popup_deadline_hours` int,
	`promote_banner_popup` int DEFAULT 0,
	`banner_image` longtext,
	`status` longtext DEFAULT ('active'),
	`times_used` int DEFAULT 0,
	`seller_type` longtext DEFAULT ('All Merchants'),
	`created_at` longtext,
	`updated_at` longtext,
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_unique` UNIQUE(`code`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `courier_areas` (
	`provider` varchar(255) NOT NULL,
	`district` varchar(255) NOT NULL,
	`thana` varchar(255) NOT NULL,
	CONSTRAINT `courier_areas_provider_district_thana_pk` PRIMARY KEY(`provider`,`district`,`thana`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `courier_merchants` (
	`id` varchar(255) NOT NULL,
	`provider` varchar(255) NOT NULL DEFAULT 'paperfly',
	`seller_id` varchar(255) NOT NULL,
	`merchant_code` longtext,
	`product_nature` longtext,
	`contact_name` longtext,
	`contact_phone` longtext,
	`pickup_address` longtext,
	`pickup_district` longtext,
	`pickup_thana` longtext,
	`pickup_changed` int NOT NULL DEFAULT 0,
	`status` longtext NOT NULL DEFAULT ('pending'),
	`attempts` int NOT NULL DEFAULT 0,
	`next_run_at` longtext,
	`last_error` longtext,
	`registered_at` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `courier_merchants_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_courier_merchants_seller` UNIQUE(`provider`,`seller_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `courier_settings` (
	`id` varchar(255) NOT NULL,
	`provider` longtext NOT NULL DEFAULT ('paperfly'),
	`is_enabled` int NOT NULL DEFAULT 0,
	`api_base_url` longtext,
	`username_enc` longtext,
	`password_enc` longtext,
	`api_key_enc` longtext,
	`merchant_code` longtext,
	`warehouse_contact_name` longtext,
	`warehouse_phone` longtext,
	`warehouse_address` longtext,
	`warehouse_district` longtext,
	`warehouse_thana` longtext,
	`payout_mode` longtext,
	`payout_account_name` longtext,
	`payout_account_number_enc` longtext,
	`payout_bank_name` longtext,
	`payout_bank_branch` longtext,
	`payout_routing_number` longtext,
	`connection_status` longtext NOT NULL DEFAULT ('disconnected'),
	`last_tested_at` longtext,
	`last_error` longtext,
	`updated_by` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `courier_settings_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `courier_shipment_events` (
	`id` varchar(255) NOT NULL,
	`shipment_id` varchar(255) NOT NULL,
	`event_type` varchar(255) NOT NULL,
	`message` longtext,
	`occurred_at` varchar(255) NOT NULL,
	`created_at` longtext NOT NULL,
	CONSTRAINT `courier_shipment_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_courier_events_dedup` UNIQUE(`shipment_id`,`event_type`,`occurred_at`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `courier_shipments` (
	`id` varchar(255) NOT NULL,
	`provider` varchar(255) NOT NULL DEFAULT 'paperfly',
	`order_id` varchar(255) NOT NULL,
	`seller_id` varchar(255) NOT NULL,
	`merchant_code` longtext,
	`merchant_order_ref` varchar(255) NOT NULL,
	`tracking_number` varchar(255),
	`pickup_type` longtext NOT NULL DEFAULT ('seller'),
	`product_size` longtext NOT NULL DEFAULT ('standard'),
	`delivery_option` longtext NOT NULL DEFAULT ('regular'),
	`cod_amount` double NOT NULL DEFAULT 0,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`max_attempts` int NOT NULL DEFAULT 5,
	`next_run_at` varchar(255),
	`last_error` longtext,
	`error_code` longtext,
	`needs_check` int NOT NULL DEFAULT 0,
	`cancel_state` longtext,
	`cancel_attempts` int NOT NULL DEFAULT 0,
	`review_status` longtext,
	`review_outcome` longtext,
	`review_note` longtext,
	`reviewed_by` longtext,
	`reviewed_at` longtext,
	`submitted_at` longtext,
	`last_synced_at` longtext,
	`delivered_at` longtext,
	`cancelled_at` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `courier_shipments_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_courier_shipments_active` UNIQUE((CASE WHEN status <> 'cancelled' THEN order_id END),`seller_id`),
	CONSTRAINT `idx_courier_shipments_ref` UNIQUE(`provider`,`merchant_order_ref`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `courier_thana_map` (
	`id` varchar(255) NOT NULL,
	`provider` varchar(255) NOT NULL DEFAULT 'paperfly',
	`thana_id` varchar(255) NOT NULL,
	`courier_district` longtext NOT NULL,
	`courier_thana` longtext NOT NULL,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `courier_thana_map_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_courier_thana_map_thana` UNIQUE(`provider`,`thana_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `districts` (
	`id` varchar(255) NOT NULL,
	`country_id` varchar(255) NOT NULL,
	`name` varchar(255) NOT NULL,
	`bn_name` longtext,
	`division` longtext,
	`is_inside_dhaka` int NOT NULL DEFAULT 0,
	`is_active` int NOT NULL DEFAULT 1,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `districts_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_districts_country_name_ci` UNIQUE(`country_id`,(LOWER(`name`)))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `employee_audit_logs` (
	`id` varchar(255) NOT NULL,
	`actor_id` longtext,
	`actor_name` longtext,
	`actor_email` longtext,
	`target_user_id` varchar(255),
	`target_employee_id` longtext,
	`target_name` longtext,
	`action_type` longtext NOT NULL,
	`previous_value_json` longtext,
	`new_value_json` longtext,
	`reason` longtext,
	`ip_address` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `employee_audit_logs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `employee_documents` (
	`id` varchar(255) NOT NULL,
	`employee_user_id` varchar(255) NOT NULL,
	`doc_type` varchar(255) NOT NULL,
	`webp_rel_path` longtext NOT NULL,
	`size_bytes` int NOT NULL,
	`width` int,
	`height` int,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `employee_documents_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `employee_id_sequence` (
	`id` varchar(255) NOT NULL,
	`last_seq` int NOT NULL DEFAULT 0,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `employee_id_sequence_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `employee_profiles` (
	`user_id` varchar(255) NOT NULL,
	`employee_id` varchar(255) NOT NULL,
	`role_id` varchar(255),
	`nid_number` longtext NOT NULL,
	`nid_front_doc_id` longtext,
	`nid_back_doc_id` longtext,
	`photo_doc_id` longtext,
	`account_status` varchar(255) NOT NULL DEFAULT 'active',
	`suspended_at` longtext,
	`suspended_until` varchar(255),
	`suspension_reason` longtext,
	`ban_reason` longtext,
	`banned_at` longtext,
	`created_by` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `employee_profiles_user_id` PRIMARY KEY(`user_id`),
	CONSTRAINT `employee_profiles_employee_id_unique` UNIQUE(`employee_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_comments` (
	`id` varchar(255) NOT NULL,
	`post_id` varchar(255) NOT NULL,
	`user_id` longtext,
	`author_name` longtext NOT NULL,
	`author_role` longtext,
	`author_avatar` longtext,
	`author_phone` longtext,
	`author_email` longtext,
	`content` longtext NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'published',
	`moderated_at` longtext,
	`moderated_by` longtext,
	`moderation_reason` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_comments_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_content_overrides` (
	`target_key` varchar(255) NOT NULL,
	`target_type` longtext NOT NULL,
	`target_id` longtext NOT NULL,
	`status` longtext NOT NULL DEFAULT ('published'),
	`moderated_by` longtext,
	`reason` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_content_overrides_target_key` PRIMARY KEY(`target_key`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_group_members` (
	`group_id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`role` longtext NOT NULL DEFAULT ('member'),
	`joined_at` varchar(255) NOT NULL,
	CONSTRAINT `feed_group_members_group_id_user_id_pk` PRIMARY KEY(`group_id`,`user_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_groups` (
	`id` varchar(255) NOT NULL,
	`name` longtext NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` longtext,
	`category` longtext,
	`image_url` longtext,
	`privacy` varchar(255) NOT NULL DEFAULT 'public',
	`status` varchar(255) NOT NULL DEFAULT 'active',
	`is_blocked` int NOT NULL DEFAULT 0,
	`members_count` int NOT NULL DEFAULT 1,
	`created_by` longtext,
	`created_by_name` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_groups_id` PRIMARY KEY(`id`),
	CONSTRAINT `feed_groups_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_hides` (
	`post_id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`created_at` longtext NOT NULL,
	CONSTRAINT `feed_hides_post_id_user_id_pk` PRIMARY KEY(`post_id`,`user_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_impressions` (
	`user_id` varchar(255) NOT NULL,
	`post_id` varchar(255) NOT NULL,
	`view_count` int NOT NULL DEFAULT 1,
	`last_seen_at` varchar(255) NOT NULL,
	`clicked` int NOT NULL DEFAULT 0,
	`dwell_ms` int NOT NULL DEFAULT 0,
	CONSTRAINT `feed_impressions_user_id_post_id_pk` PRIMARY KEY(`user_id`,`post_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_notifications` (
	`id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`actor_id` longtext,
	`actor_name` longtext,
	`actor_avatar` longtext,
	`event_type` longtext NOT NULL,
	`title` longtext NOT NULL,
	`body` longtext NOT NULL,
	`target_type` longtext NOT NULL,
	`target_id` longtext NOT NULL,
	`target_url` longtext NOT NULL,
	`post_id` longtext,
	`group_id` longtext,
	`is_read` int NOT NULL DEFAULT 0,
	`idempotency_key` varchar(255),
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `feed_notifications_id` PRIMARY KEY(`id`),
	CONSTRAINT `feed_notifications_idempotency_key_unique` UNIQUE(`idempotency_key`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_poll_votes` (
	`post_id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`option_id` varchar(255) NOT NULL,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_poll_votes_post_id_user_id_pk` PRIMARY KEY(`post_id`,`user_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_posts` (
	`id` varchar(255) NOT NULL,
	`author_id` varchar(255) NOT NULL,
	`author_role` longtext NOT NULL DEFAULT ('buyer'),
	`content_type` varchar(255) NOT NULL DEFAULT 'general',
	`title` longtext,
	`content` longtext NOT NULL DEFAULT (''),
	`tag` longtext NOT NULL DEFAULT ('Community Feed'),
	`group_id` varchar(255),
	`group_name` longtext,
	`linked_product_id` longtext,
	`product_segment` longtext,
	`media_type` longtext NOT NULL DEFAULT ('none'),
	`media_urls_json` longtext,
	`video_url` longtext,
	`poll_question` longtext,
	`poll_options_json` longtext,
	`poll_duration_label` longtext,
	`poll_starts_at` longtext,
	`poll_ends_at` varchar(255),
	`poll_closed_at` longtext,
	`is_closed` int NOT NULL DEFAULT 0,
	`quality_score` double NOT NULL DEFAULT 0.5,
	`engagement_score` double NOT NULL DEFAULT 0,
	`likes_count` int NOT NULL DEFAULT 0,
	`comments_count` int NOT NULL DEFAULT 0,
	`shares_count` int NOT NULL DEFAULT 0,
	`saves_count` int NOT NULL DEFAULT 0,
	`views_count` int NOT NULL DEFAULT 0,
	`status` varchar(255) NOT NULL DEFAULT 'published',
	`moderation_status` varchar(255) NOT NULL DEFAULT 'published',
	`is_pinned` int NOT NULL DEFAULT 0,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_posts_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_ranking_config` (
	`id` varchar(255) NOT NULL,
	`weights_json` longtext NOT NULL,
	`recycling_config_json` longtext NOT NULL,
	`carousel_config_json` longtext NOT NULL,
	`updated_by` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_ranking_config_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_reactions` (
	`post_id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`reaction_type` longtext NOT NULL DEFAULT ('like'),
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `feed_reactions_post_id_user_id_pk` PRIMARY KEY(`post_id`,`user_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_reports` (
	`id` varchar(255) NOT NULL,
	`report_type` varchar(255) NOT NULL,
	`reason` longtext NOT NULL,
	`details` longtext,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`reporter_user_id` longtext,
	`reporter_name` longtext NOT NULL,
	`reporter_phone` longtext,
	`reporter_email` longtext,
	`reported_user_id` longtext,
	`reported_name` longtext NOT NULL,
	`reported_phone` longtext,
	`reported_email` longtext,
	`post_id` varchar(255) NOT NULL,
	`comment_id` varchar(255),
	`content_title` longtext,
	`content_snapshot` longtext NOT NULL,
	`content_media_json` longtext,
	`content_status` longtext NOT NULL DEFAULT ('published'),
	`last_action` longtext,
	`admin_notes` longtext,
	`escalation_note` longtext,
	`reviewed_by` longtext,
	`reviewed_at` longtext,
	`action_history_json` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `feed_reports_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_saves` (
	`post_id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `feed_saves_post_id_user_id_pk` PRIMARY KEY(`post_id`,`user_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `feed_shares` (
	`id` varchar(255) NOT NULL,
	`post_id` varchar(255) NOT NULL,
	`user_id` longtext NOT NULL,
	`channel` longtext NOT NULL DEFAULT ('copy_link'),
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `feed_shares_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `homepage_banners` (
	`id` varchar(255) NOT NULL,
	`kind` longtext NOT NULL,
	`badge` longtext NOT NULL DEFAULT (''),
	`title` longtext NOT NULL DEFAULT (''),
	`desktop_title` longtext NOT NULL DEFAULT (''),
	`subheading` longtext NOT NULL DEFAULT (''),
	`description` longtext NOT NULL DEFAULT (''),
	`image_url` longtext NOT NULL,
	`cta_text` longtext NOT NULL DEFAULT (''),
	`cta_link` longtext NOT NULL DEFAULT (''),
	`badge_color` longtext NOT NULL DEFAULT (''),
	`is_active` int NOT NULL DEFAULT 1,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `homepage_banners_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_homepage_banners_kind` CHECK(kind IN ('main', 'side', 'category'))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `image_assets` (
	`id` varchar(255) NOT NULL,
	`public_url` varchar(700) NOT NULL,
	`sha256` varchar(255) NOT NULL,
	`original_path` longtext NOT NULL DEFAULT (''),
	`mime_type` longtext NOT NULL,
	`width` int,
	`height` int,
	`has_alpha` int DEFAULT 0,
	`is_animated` int DEFAULT 0,
	`is_svg` int DEFAULT 0,
	`skip_optimization` int DEFAULT 0,
	`quality_version` int DEFAULT 1,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`variants_json` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `image_assets_id` PRIMARY KEY(`id`),
	CONSTRAINT `image_assets_public_url_unique` UNIQUE(`public_url`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `image_jobs` (
	`id` varchar(255) NOT NULL,
	`asset_id` longtext NOT NULL,
	`sha256` varchar(255) NOT NULL,
	`quality_version` int NOT NULL DEFAULT 1,
	`temp_path` longtext DEFAULT (''),
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`error_message` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `image_jobs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `kyc_documents` (
	`id` varchar(255) NOT NULL,
	`seller_id` varchar(255) NOT NULL,
	`field_type` longtext NOT NULL DEFAULT ('general'),
	`sha256` varchar(255) NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`avif_path` longtext,
	`webp_path` longtext,
	`thumb_avif_path` longtext,
	`thumb_webp_path` longtext,
	`width` int,
	`height` int,
	`quality` int NOT NULL DEFAULT 85,
	`size_bytes` int,
	`thumb_size_bytes` int,
	`error_message` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `kyc_documents_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `kyc_jobs` (
	`id` varchar(255) NOT NULL,
	`doc_id` longtext NOT NULL,
	`seller_id` longtext NOT NULL,
	`sha256` longtext NOT NULL,
	`temp_path` longtext NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`error_message` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `kyc_jobs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `level_configs` (
	`id` varchar(255) NOT NULL,
	`config_json` longtext NOT NULL,
	`updated_by` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `level_configs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `level_history` (
	`id` varchar(255) NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`user_name` longtext,
	`user_role` varchar(255) NOT NULL,
	`previous_level` longtext NOT NULL,
	`new_level` longtext NOT NULL,
	`change_type` longtext NOT NULL,
	`reason` longtext,
	`changed_by_id` longtext,
	`changed_by_name` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `level_history_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `location_display_settings` (
	`page_key` varchar(255) NOT NULL,
	`label` longtext NOT NULL,
	`show_country` int NOT NULL DEFAULT 1,
	`show_district` int NOT NULL DEFAULT 1,
	`show_thana` int NOT NULL DEFAULT 0,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `location_display_settings_page_key` PRIMARY KEY(`page_key`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `low_stock_notifications` (
	`product_id` varchar(255) NOT NULL,
	`seller_id` varchar(255) NOT NULL,
	`last_notified_stock` int NOT NULL DEFAULT 0,
	`last_notified_at` longtext NOT NULL,
	`last_notified_by` longtext,
	`last_source` longtext NOT NULL DEFAULT ('auto'),
	`notification_count` int NOT NULL DEFAULT 1,
	`updated_at` varchar(255) NOT NULL,
	CONSTRAINT `low_stock_notifications_product_id` PRIMARY KEY(`product_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `notification_jobs` (
	`id` varchar(255) NOT NULL,
	`idempotency_key` varchar(255) NOT NULL,
	`channel` longtext NOT NULL,
	`category` longtext NOT NULL,
	`recipient_address` longtext NOT NULL,
	`recipient_user_id` longtext,
	`subject` longtext,
	`payload_json` longtext NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`max_attempts` int NOT NULL DEFAULT 3,
	`next_run_at` varchar(255) NOT NULL,
	`last_error` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `notification_jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_jobs_idempotency_key_unique` UNIQUE(`idempotency_key`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` varchar(255) NOT NULL,
	`buyer_id` longtext NOT NULL,
	`buyer_name` longtext NOT NULL,
	`buyer_customer_id` longtext,
	`buyer_phone` longtext,
	`buyer_address` longtext,
	`buyer_district` longtext,
	`buyer_thana` longtext,
	`items` longtext NOT NULL,
	`total_amount` double NOT NULL,
	`total_product_price` double,
	`total_import_shipping_cost` double,
	`total_bd_delivery_charge` double,
	`grand_total` double,
	`sale_amount` double,
	`marketplace_commission_type` longtext,
	`marketplace_commission_percent` double,
	`marketplace_commission_amount` double,
	`commission_free_applied` int DEFAULT 0,
	`cod_fee` double,
	`cod_commission_amount` double,
	`seller_earnings` double,
	`is_cod` int DEFAULT 0,
	`payment_method` longtext,
	`payment_gateway` longtext,
	`is_advance_paid` int DEFAULT 0,
	`requires_advance` int DEFAULT 0,
	`advance_percent` double,
	`advance_amount` double,
	`paid_amount` double,
	`due_amount` double,
	`payment_choice` longtext,
	`sender_number` longtext,
	`payment_sender_account` longtext,
	`sender_phone` longtext,
	`transaction_id` longtext,
	`trx_id` longtext,
	`payment_status` longtext,
	`payment_verified_at` longtext,
	`payment_verified_by` longtext,
	`order_segment` varchar(255),
	`coupon_code` longtext,
	`coupon_discount` double,
	`applied_discount` double,
	`is_free_shipping` int DEFAULT 0,
	`coupon_funded_by` longtext,
	`commission_rate` double,
	`commission_amount` double,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`status_history` longtext,
	`invoice_number` longtext,
	`invoice_url` longtext,
	`delivery_partner` longtext,
	`tracking_code` longtext,
	`estimated_delivery` longtext,
	`shipping_cost` double,
	`shipping_address` longtext,
	`idempotency_key` varchar(255),
	`courier_dispatch` longtext,
	`call_state` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_orders_idempotency_key` UNIQUE((CASE WHEN idempotency_key IS NOT NULL AND idempotency_key != '' THEN idempotency_key END))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `otp_verifications` (
	`id` varchar(255) NOT NULL,
	`user_id` longtext,
	`phone_normalized` varchar(255) NOT NULL,
	`purpose` varchar(255) NOT NULL,
	`otp_salt` longtext NOT NULL,
	`otp_hash` longtext NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`resend_count` int NOT NULL DEFAULT 0,
	`last_sent_at` longtext NOT NULL,
	`expires_at` varchar(255) NOT NULL,
	`consumed_at` longtext,
	`blocked_until` longtext,
	`reset_token_hash` varchar(255),
	`reset_token_expires_at` longtext,
	`reset_token_consumed_at` longtext,
	`ip_address` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `otp_verifications_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `platform_expenses` (
	`id` varchar(255) NOT NULL,
	`category` varchar(255) NOT NULL,
	`title` longtext NOT NULL,
	`amount` double NOT NULL,
	`expense_date` varchar(255) NOT NULL,
	`notes` longtext,
	`created_by` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `platform_expenses_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `products` (
	`id` varchar(255) NOT NULL,
	`seller_id` varchar(255) NOT NULL,
	`seller_name` longtext,
	`title` longtext NOT NULL,
	`description` longtext NOT NULL,
	`price` double NOT NULL,
	`old_price` double,
	`category` varchar(255) NOT NULL,
	`stock` int NOT NULL DEFAULT 0,
	`status` varchar(255) NOT NULL DEFAULT 'active',
	`image_url` longtext,
	`image_urls` longtext,
	`video_url` longtext,
	`vendor_type` longtext,
	`sku` longtext,
	`brand` longtext,
	`badge` longtext,
	`is_featured` int DEFAULT 0,
	`special_offer_id` longtext,
	`weight_kg` double,
	`moq` int,
	`country_source` longtext,
	`import_cost_bdt` double,
	`origin_country` longtext,
	`packaging_type` longtext DEFAULT ('per_piece'),
	`unit_weight` double,
	`carton_weight` double,
	`pieces_per_carton` int,
	`unit_cbm` double,
	`carton_cbm` double,
	`cbm_input_mode` longtext DEFAULT ('direct'),
	`dim_length_cm` double,
	`dim_width_cm` double,
	`dim_height_cm` double,
	`minimum_order_quantity` int DEFAULT 1,
	`minimum_order_unit` longtext DEFAULT ('pieces'),
	`air_shipping_enabled` int DEFAULT 0,
	`air_calculation_method` longtext,
	`air_rate_per_kg` double,
	`air_rate_per_cbm` double,
	`air_fixed_cost` double,
	`sea_shipping_enabled` int DEFAULT 0,
	`sea_calculation_method` longtext,
	`sea_rate_per_kg` double,
	`sea_rate_per_cbm` double,
	`sea_fixed_cost` double,
	`supplier_location` longtext,
	`meta_title` longtext,
	`meta_keywords` longtext,
	`meta_description` longtext,
	`courier_status` longtext DEFAULT ('locked'),
	`attributes_enabled` int DEFAULT 0,
	`colors_json` longtext,
	`sizes_json` longtext,
	`views_count` int NOT NULL DEFAULT 0,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `chk_products_packaging_type` CHECK(packaging_type IS NULL OR packaging_type IN ('per_piece', 'per_carton')),
	CONSTRAINT `chk_products_minimum_order` CHECK(minimum_order_quantity IS NULL OR minimum_order_quantity >= 1),
	CONSTRAINT `chk_products_air_method` CHECK(COALESCE(air_shipping_enabled, 0) <> 1 OR (air_calculation_method IS NOT NULL AND air_calculation_method IN ('kg', 'cbm', 'fixed'))),
	CONSTRAINT `chk_products_air_single_method` CHECK(COALESCE(air_shipping_enabled, 0) <> 1 OR ((air_rate_per_kg IS NULL OR air_calculation_method = 'kg') AND (air_rate_per_cbm IS NULL OR air_calculation_method = 'cbm') AND (air_fixed_cost IS NULL OR air_calculation_method = 'fixed'))),
	CONSTRAINT `chk_products_air_rates_positive` CHECK(COALESCE(air_rate_per_kg, 1) > 0 AND COALESCE(air_rate_per_cbm, 1) > 0 AND COALESCE(air_fixed_cost, 1) > 0),
	CONSTRAINT `chk_products_sea_method` CHECK(COALESCE(sea_shipping_enabled, 0) <> 1 OR (sea_calculation_method IS NOT NULL AND sea_calculation_method IN ('kg', 'cbm', 'fixed'))),
	CONSTRAINT `chk_products_sea_single_method` CHECK(COALESCE(sea_shipping_enabled, 0) <> 1 OR ((sea_rate_per_kg IS NULL OR sea_calculation_method = 'kg') AND (sea_rate_per_cbm IS NULL OR sea_calculation_method = 'cbm') AND (sea_fixed_cost IS NULL OR sea_calculation_method = 'fixed'))),
	CONSTRAINT `chk_products_sea_rates_positive` CHECK(COALESCE(sea_rate_per_kg, 1) > 0 AND COALESCE(sea_rate_per_cbm, 1) > 0 AND COALESCE(sea_fixed_cost, 1) > 0)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `profile_views` (
	`id` varchar(255) NOT NULL,
	`profile_user_id` varchar(255) NOT NULL,
	`viewer_id` longtext,
	`session_key` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `profile_views_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `rbac_roles` (
	`id` varchar(255) NOT NULL,
	`name` varchar(255) NOT NULL,
	`description` longtext,
	`is_system_protected` int NOT NULL DEFAULT 0,
	`is_template` int NOT NULL DEFAULT 0,
	`permissions_json` longtext NOT NULL,
	`created_by` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `rbac_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_rbac_roles_name_ci` UNIQUE((LOWER(`name`)))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` varchar(255) NOT NULL,
	`user_id` longtext NOT NULL,
	`user_name` longtext,
	`product_id` longtext NOT NULL,
	`product_title` longtext,
	`seller_id` longtext,
	`order_id` longtext NOT NULL,
	`rating` int NOT NULL,
	`comment` longtext,
	`image_urls` longtext,
	`status` longtext DEFAULT ('published'),
	`seller_reply` longtext,
	`seller_reply_at` longtext,
	`admin_reply` longtext,
	`admin_reply_at` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_adjustments` (
	`id` varchar(255) NOT NULL,
	`adjustment_code` varchar(255) NOT NULL,
	`seller_id` longtext NOT NULL,
	`seller_name` longtext NOT NULL,
	`deduction_record_id` longtext,
	`trigger_type` longtext NOT NULL,
	`source_order_id` longtext,
	`adjusted_amount` double NOT NULL,
	`previous_outstanding` double NOT NULL,
	`remaining_outstanding` double NOT NULL,
	`statement_invoice_number` varchar(255) NOT NULL,
	`note` longtext,
	`created_by_name` longtext,
	`created_at` longtext NOT NULL,
	CONSTRAINT `seller_deduction_adjustments_id` PRIMARY KEY(`id`),
	CONSTRAINT `seller_deduction_adjustments_adjustment_code_unique` UNIQUE(`adjustment_code`),
	CONSTRAINT `seller_deduction_adjustments_statement_invoice_number_unique` UNIQUE(`statement_invoice_number`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_audit_logs` (
	`id` varchar(255) NOT NULL,
	`action_type` longtext NOT NULL,
	`entity_type` longtext NOT NULL,
	`entity_id` longtext,
	`seller_id` longtext,
	`seller_name` longtext,
	`order_id` longtext,
	`actor_id` longtext,
	`actor_name` longtext NOT NULL,
	`previous_value_json` longtext,
	`new_value_json` longtext,
	`reason` longtext,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `seller_deduction_audit_logs_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_exemptions` (
	`seller_id` varchar(255) NOT NULL,
	`is_exempt` int NOT NULL DEFAULT 0,
	`is_held` int NOT NULL DEFAULT 0,
	`reason` longtext,
	`updated_by` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `seller_deduction_exemptions_seller_id` PRIMARY KEY(`seller_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_invoices` (
	`id` varchar(255) NOT NULL,
	`invoice_number` varchar(255) NOT NULL,
	`deduction_id` longtext NOT NULL,
	`seller_id` longtext NOT NULL,
	`seller_name` longtext NOT NULL,
	`invoice_type` longtext NOT NULL,
	`amount` double NOT NULL,
	`details_json` longtext NOT NULL,
	`created_at` longtext NOT NULL,
	CONSTRAINT `seller_deduction_invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `seller_deduction_invoices_invoice_number_unique` UNIQUE(`invoice_number`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_records` (
	`id` varchar(255) NOT NULL,
	`transaction_id` varchar(255) NOT NULL,
	`idempotency_key` varchar(255),
	`seller_id` varchar(255) NOT NULL,
	`seller_shop_id` longtext,
	`seller_name` longtext NOT NULL,
	`seller_store_name` longtext NOT NULL,
	`seller_type` longtext NOT NULL DEFAULT ('Retailer'),
	`seller_phone` longtext,
	`seller_email` longtext,
	`deduction_type` varchar(255) NOT NULL,
	`setting_id` varchar(255),
	`setting_name` longtext,
	`related_order_id` varchar(255),
	`category` longtext NOT NULL,
	`total_amount` double NOT NULL,
	`deducted_from_balance` double NOT NULL,
	`outstanding_amount_created` double NOT NULL,
	`adjusted_amount_applied` double NOT NULL DEFAULT 0,
	`previous_balance` double NOT NULL,
	`new_balance` double NOT NULL,
	`reason` longtext NOT NULL,
	`description` longtext,
	`reference_doc` longtext,
	`deduction_date` longtext,
	`status` varchar(255) NOT NULL DEFAULT 'completed',
	`invoice_number` varchar(255) NOT NULL,
	`created_by_user_id` longtext NOT NULL,
	`created_by_name` longtext NOT NULL,
	`reversed_at` longtext,
	`reversed_by_name` longtext,
	`reversed_reason` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `seller_deduction_records_id` PRIMARY KEY(`id`),
	CONSTRAINT `seller_deduction_records_transaction_id_unique` UNIQUE(`transaction_id`),
	CONSTRAINT `seller_deduction_records_idempotency_key_unique` UNIQUE(`idempotency_key`),
	CONSTRAINT `seller_deduction_records_invoice_number_unique` UNIQUE(`invoice_number`),
	CONSTRAINT `idx_deduction_auto_order_setting` UNIQUE((CASE WHEN deduction_type = 'automatic' AND setting_id IS NOT NULL AND related_order_id IS NOT NULL AND status != 'reversed' THEN setting_id END),`related_order_id`),
	CONSTRAINT `idx_deduction_idempotency_key` UNIQUE((CASE WHEN idempotency_key IS NOT NULL THEN idempotency_key END))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_schedules` (
	`id` varchar(255) NOT NULL,
	`setting_id` varchar(255) NOT NULL,
	`setting_name` longtext NOT NULL,
	`order_id` varchar(255) NOT NULL,
	`seller_id` longtext NOT NULL,
	`seller_name` longtext NOT NULL,
	`amount` double NOT NULL,
	`reason` longtext NOT NULL,
	`trigger_time` longtext NOT NULL,
	`scheduled_execution_time` varchar(255) NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`executed_deduction_id` longtext,
	`cancellation_reason` longtext,
	`is_held` int NOT NULL DEFAULT 0,
	`hold_reason` longtext,
	`retry_count` int NOT NULL DEFAULT 0,
	`max_retries` int NOT NULL DEFAULT 3,
	`last_error` longtext,
	`last_reverified_at` longtext,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `seller_deduction_schedules_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_deduction_schedule_order_setting` UNIQUE(`setting_id`,`order_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_deduction_settings` (
	`id` varchar(255) NOT NULL,
	`name` longtext NOT NULL,
	`trigger_type` longtext NOT NULL DEFAULT ('order_confirmed'),
	`duration_value` int NOT NULL DEFAULT 30,
	`duration_unit` longtext NOT NULL DEFAULT ('days'),
	`amount` double NOT NULL DEFAULT 0,
	`reason` longtext NOT NULL,
	`is_active` int NOT NULL DEFAULT 1,
	`cancel_on_completed` int NOT NULL DEFAULT 0,
	`created_by` longtext NOT NULL DEFAULT ('Super Admin'),
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `seller_deduction_settings_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_outstanding_balances` (
	`seller_id` varchar(255) NOT NULL,
	`total_outstanding` double NOT NULL DEFAULT 0,
	`total_deductions_count` int NOT NULL DEFAULT 0,
	`total_deducted_amount` double NOT NULL DEFAULT 0,
	`total_adjusted_amount` double NOT NULL DEFAULT 0,
	`last_deduction_at` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `seller_outstanding_balances_seller_id` PRIMARY KEY(`seller_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `seller_withdrawals` (
	`id` varchar(255) NOT NULL,
	`request_code` longtext,
	`seller_id` longtext NOT NULL,
	`seller_name` longtext,
	`shop_id` longtext,
	`amount` double NOT NULL,
	`status` varchar(255) NOT NULL DEFAULT 'pending',
	`payment_method_id` longtext NOT NULL,
	`payment_provider` longtext NOT NULL,
	`account_type` longtext,
	`account_number` longtext NOT NULL,
	`account_holder_name` longtext,
	`bank_name` longtext,
	`branch_name` longtext,
	`routing_code` longtext,
	`note` longtext,
	`admin_note` longtext,
	`paid_at` longtext,
	`processed_at` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `seller_withdrawals_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `site_branding` (
	`id` varchar(255) NOT NULL,
	`dashboard_logo_url` longtext,
	`storefront_logo_url` longtext,
	`invoice_logo_url` longtext,
	`favicon_url` longtext,
	`marketplace_active` int NOT NULL DEFAULT 1,
	`marketplace_primary_value` longtext NOT NULL DEFAULT ('16 Active Taxonomy Categories'),
	`marketplace_audit_notes` longtext NOT NULL DEFAULT ('Verified multi-vendor marketplace governance & brand identity settings.'),
	`footer_legal_links_json` longtext,
	`footer_copyright_text` longtext,
	`footer_brand_description` longtext,
	`footer_company_address` longtext,
	`footer_contact_phone` longtext,
	`footer_contact_email` longtext,
	`footer_contact_hours` longtext,
	`footer_social_links_json` longtext,
	`updated_by` longtext,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `site_branding_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `sms_delivery_checks` (
	`log_id` varchar(255) NOT NULL,
	`tracking_id` longtext NOT NULL,
	`recipient_enc` longtext NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`next_check_at` varchar(255) NOT NULL,
	`created_at` longtext NOT NULL,
	CONSTRAINT `sms_delivery_checks_log_id` PRIMARY KEY(`log_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `thanas` (
	`id` varchar(255) NOT NULL,
	`district_id` varchar(255) NOT NULL,
	`name` varchar(255) NOT NULL,
	`is_active` int NOT NULL DEFAULT 1,
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `thanas_id` PRIMARY KEY(`id`),
	CONSTRAINT `idx_thanas_district_name_ci` UNIQUE(`district_id`,(LOWER(`name`)))
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `tickets` (
	`id` varchar(255) NOT NULL,
	`user_id` longtext NOT NULL,
	`user_name` longtext NOT NULL,
	`user_email` longtext NOT NULL,
	`subject` longtext NOT NULL,
	`category` longtext DEFAULT ('General'),
	`message` longtext NOT NULL,
	`attachment_url` longtext,
	`status` longtext NOT NULL DEFAULT ('pending'),
	`created_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `tickets_id` PRIMARY KEY(`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `trending_metrics` (
	`product_id` varchar(255) NOT NULL,
	`sales_score` double NOT NULL DEFAULT 0,
	`views_score` double NOT NULL DEFAULT 0,
	`cart_score` double NOT NULL DEFAULT 0,
	`search_click_score` double NOT NULL DEFAULT 0,
	`wishlist_score` double NOT NULL DEFAULT 0,
	`total_trend_score` double NOT NULL DEFAULT 0,
	`observation_days` int NOT NULL DEFAULT 7,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `trending_metrics_product_id` PRIMARY KEY(`product_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `user_follows` (
	`follower_id` varchar(255) NOT NULL,
	`following_id` varchar(255) NOT NULL,
	`created_at` varchar(255) NOT NULL,
	CONSTRAINT `user_follows_follower_id_following_id_pk` PRIMARY KEY(`follower_id`,`following_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `user_interests` (
	`user_id` varchar(255) NOT NULL,
	`interest_type` varchar(255) NOT NULL,
	`interest_key` varchar(255) NOT NULL,
	`weight` double NOT NULL DEFAULT 1,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `user_interests_user_id_interest_type_interest_key_pk` PRIMARY KEY(`user_id`,`interest_type`,`interest_key`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `user_level_states` (
	`user_id` varchar(255) NOT NULL,
	`role_scope` varchar(255) NOT NULL,
	`current_level` varchar(255) NOT NULL DEFAULT 'unqualified',
	`eligible_level` longtext NOT NULL DEFAULT ('unqualified'),
	`is_manual_override` int NOT NULL DEFAULT 0,
	`manual_reason` longtext,
	`grace_started_at` longtext,
	`grace_expires_at` longtext,
	`metrics_json` longtext,
	`last_evaluated_at` longtext NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `user_level_states_user_id` PRIMARY KEY(`user_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(255) NOT NULL,
	`name` longtext NOT NULL,
	`email` varchar(255) NOT NULL,
	`password_hash` longtext NOT NULL,
	`role` varchar(255) NOT NULL,
	`is_verified` int NOT NULL DEFAULT 0,
	`verification_token` longtext,
	`verification_token_expires` longtext,
	`reset_token_hash` longtext,
	`reset_token_expires` longtext,
	`refresh_token_hash` longtext,
	`two_factor_secret` longtext,
	`two_factor_temp_secret` longtext,
	`two_factor_enabled` int NOT NULL DEFAULT 0,
	`seller_status` longtext DEFAULT ('unverified'),
	`business_type` longtext,
	`shop_id` longtext,
	`customer_id` longtext,
	`store_name` longtext,
	`store_description` longtext,
	`phone` longtext,
	`avatar` longtext,
	`cover_photo` longtext,
	`address` longtext,
	`bio` longtext,
	`is_locked` int DEFAULT 0,
	`lock_reason` longtext,
	`is_suspended` int DEFAULT 0,
	`suspension_reason` longtext,
	`suspended_at` longtext,
	`suspended_until` longtext,
	`is_banned` int DEFAULT 0,
	`ban_reason` longtext,
	`banned_at` longtext,
	`feed_restricted` int DEFAULT 0,
	`feed_restriction_reason` longtext,
	`moderation_warnings` longtext,
	`admin_type` longtext,
	`designation` longtext,
	`employee_id` longtext,
	`role_id` longtext,
	`permissions` longtext,
	`individual_permissions_add` longtext,
	`individual_permissions_revoke` longtext,
	`session_version` int DEFAULT 1,
	`seller_commission_percent` double,
	`seller_commission_active` int DEFAULT 1,
	`commission_free_start_at` longtext,
	`commission_free_end_at` longtext,
	`commission_free_duration_value` int,
	`commission_free_duration_unit` longtext,
	`kyc_data` longtext,
	`notifications` longtext,
	`addresses` longtext,
	`payment_methods` longtext,
	`tickets` longtext,
	`following_sellers` longtext,
	`reviews` longtext,
	`joined_groups` longtext,
	`posts` longtext,
	`cart` longtext,
	`wishlist` longtext,
	`cashback_balance` double DEFAULT 0,
	`reward_points` int DEFAULT 0,
	`withdrawn_amount` double DEFAULT 0,
	`mobile_verified` int NOT NULL DEFAULT 1,
	`account_active` int NOT NULL DEFAULT 1,
	`mobile_verified_at` longtext,
	`created_at` varchar(255) NOT NULL,
	`updated_at` longtext NOT NULL,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_users_email_role` UNIQUE(`email`,`role`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
--> statement-breakpoint
ALTER TABLE `blogs` ADD CONSTRAINT `blogs_category_id_blog_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `blog_categories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `call_events` ADD CONSTRAINT `call_events_call_id_call_logs_id_fk` FOREIGN KEY (`call_id`) REFERENCES `call_logs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD CONSTRAINT `chat_messages_session_id_chat_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `courier_shipment_events` ADD CONSTRAINT `courier_shipment_events_shipment_id_courier_shipments_id_fk` FOREIGN KEY (`shipment_id`) REFERENCES `courier_shipments`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `courier_thana_map` ADD CONSTRAINT `courier_thana_map_thana_id_thanas_id_fk` FOREIGN KEY (`thana_id`) REFERENCES `thanas`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `districts` ADD CONSTRAINT `districts_country_id_countries_id_fk` FOREIGN KEY (`country_id`) REFERENCES `countries`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `thanas` ADD CONSTRAINT `thanas_district_id_districts_id_fk` FOREIGN KEY (`district_id`) REFERENCES `districts`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_analytics_events_type_created` ON `analytics_events` (`event_type`,`created_at`,`product_id`);--> statement-breakpoint
CREATE INDEX `idx_blogs_category_status` ON `blogs` (`category_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_blogs_status_published` ON `blogs` (`status`,`published_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_call_logs_created` ON `call_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_call_logs_order` ON `call_logs` (`order_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_call_logs_provider` ON `call_logs` (`provider_call_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_faqs_order` ON `chat_faqs` (`sort_order`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_messages_session` ON `chat_messages` (`session_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_assigned` ON `chat_sessions` (`assigned_employee_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_status_last` ON `chat_sessions` (`status`,`last_message_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_user` ON `chat_sessions` (`user_id`,`last_message_at`);--> statement-breakpoint
CREATE INDEX `idx_comm_logs_channel_cat` ON `communication_logs` (`channel`,`category`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_comm_logs_created` ON `communication_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_courier_shipments_poll` ON `courier_shipments` (`status`,`next_run_at`);--> statement-breakpoint
CREATE INDEX `idx_courier_shipments_tracking` ON `courier_shipments` (`tracking_number`);--> statement-breakpoint
CREATE INDEX `idx_districts_country_id` ON `districts` (`country_id`);--> statement-breakpoint
CREATE INDEX `idx_employee_audit_created` ON `employee_audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_employee_audit_target` ON `employee_audit_logs` (`target_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_employee_docs_user` ON `employee_documents` (`employee_user_id`,`doc_type`);--> statement-breakpoint
CREATE INDEX `idx_employee_profiles_emp_id` ON `employee_profiles` (`employee_id`);--> statement-breakpoint
CREATE INDEX `idx_employee_profiles_role_id` ON `employee_profiles` (`role_id`);--> statement-breakpoint
CREATE INDEX `idx_employee_profiles_status` ON `employee_profiles` (`account_status`,`suspended_until`);--> statement-breakpoint
CREATE INDEX `idx_feed_comments_post` ON `feed_comments` (`post_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_comments_status` ON `feed_comments` (`status`);--> statement-breakpoint
CREATE INDEX `idx_feed_group_members_user` ON `feed_group_members` (`user_id`,`joined_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_groups_public` ON `feed_groups` (`privacy`,`status`,`is_blocked`);--> statement-breakpoint
CREATE INDEX `idx_feed_impressions_user` ON `feed_impressions` (`user_id`,`last_seen_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_notif_user_read_created` ON `feed_notifications` (`user_id`,`is_read`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_poll_votes_post` ON `feed_poll_votes` (`post_id`,`option_id`);--> statement-breakpoint
CREATE INDEX `idx_feed_posts_author` ON `feed_posts` (`author_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_posts_group` ON `feed_posts` (`group_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_posts_poll_expiry` ON `feed_posts` (`is_closed`,`poll_ends_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_posts_status_created` ON `feed_posts` (`status`,`moderation_status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_posts_type` ON `feed_posts` (`content_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_reactions_user` ON `feed_reactions` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_reports_status_created` ON `feed_reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_reports_target` ON `feed_reports` (`post_id`,`comment_id`);--> statement-breakpoint
CREATE INDEX `idx_feed_reports_type_created` ON `feed_reports` (`report_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_saves_user` ON `feed_saves` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_feed_shares_post` ON `feed_shares` (`post_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_image_assets_sha256` ON `image_assets` (`sha256`);--> statement-breakpoint
CREATE INDEX `idx_image_assets_status` ON `image_assets` (`status`);--> statement-breakpoint
CREATE INDEX `idx_image_jobs_dedup` ON `image_jobs` (`sha256`,`quality_version`,`status`);--> statement-breakpoint
CREATE INDEX `idx_image_jobs_status` ON `image_jobs` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_kyc_docs_seller` ON `kyc_documents` (`seller_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_kyc_docs_sha256` ON `kyc_documents` (`sha256`,`status`);--> statement-breakpoint
CREATE INDEX `idx_kyc_jobs_status` ON `kyc_jobs` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_level_history_role_created` ON `level_history` (`user_role`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_level_history_user` ON `level_history` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_low_stock_notifications_seller` ON `low_stock_notifications` (`seller_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_notification_jobs_poll` ON `notification_jobs` (`status`,`next_run_at`);--> statement-breakpoint
CREATE INDEX `idx_orders_created_status` ON `orders` (`created_at`,`status`,`order_segment`);--> statement-breakpoint
CREATE INDEX `idx_otp_expires` ON `otp_verifications` (`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_otp_phone_purpose` ON `otp_verifications` (`phone_normalized`,`purpose`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_otp_reset_hash` ON `otp_verifications` (`reset_token_hash`);--> statement-breakpoint
CREATE INDEX `idx_expenses_date_cat` ON `platform_expenses` (`expense_date`,`category`);--> statement-breakpoint
CREATE INDEX `idx_products_seller_cat_status` ON `products` (`seller_id`,`category`,`status`);--> statement-breakpoint
CREATE INDEX `idx_profile_views_target` ON `profile_views` (`profile_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_deduction_audit_created` ON `seller_deduction_audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_deduction_records_seller_created` ON `seller_deduction_records` (`seller_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_deduction_schedules_status_time` ON `seller_deduction_schedules` (`status`,`scheduled_execution_time`);--> statement-breakpoint
CREATE INDEX `idx_withdrawals_status_created` ON `seller_withdrawals` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_sms_delivery_checks_due` ON `sms_delivery_checks` (`next_check_at`);--> statement-breakpoint
CREATE INDEX `idx_thanas_district_id` ON `thanas` (`district_id`);--> statement-breakpoint
CREATE INDEX `idx_user_follows_following` ON `user_follows` (`following_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_user_interests_user` ON `user_interests` (`user_id`,`weight`);--> statement-breakpoint
CREATE INDEX `idx_user_level_states_scope_level` ON `user_level_states` (`role_scope`,`current_level`);--> statement-breakpoint
CREATE INDEX `idx_users_role_created` ON `users` (`role`,`created_at`);