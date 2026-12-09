export type RbacAction = 'view' | 'edit' | 'create' | 'delete' | 'export_csv' | 'reply';

export type RbacCategoryKey =
  | 'core-analytics'
  | 'marketplace-ecommerce'
  | 'user-admin-management'
  | 'platform-system-settings';

export type SidebarModuleKey =
  | 'overview'
  | 'analytics-reports'
  | 'activity-logs'
  | 'advance-payment-settings'
  | 'advance-payment-orders'
  | 'order-management'
  | 'manage-feed-post'
  | 'manage-market-feed'
  | 'special-offers'
  | 'seller-verification'
  | 'commission-settings'
  | 'delivery-settings'
  | 'location-management'
  | 'manage-courier'
  | 'confirmation-calls'
  | 'category'
  | 'brand'
  | 'coupon'
  | 'manage-product'
  | 'low-stock-products'
  | 'blog-management'
  | 'marketplace-settings'
  | 'level-management'
  | 'manage-sellers'
  | 'manage-customers'
  | 'role-permission'
  | 'admin-management'
  | 'website-seo'
  | 'payment-requests'
  | 'ip-number-api'
  | 'live-chat'
  | 'chat-settings'
  | 'social-footer'
  | 'review-rating'
  | 'support-tickets'
  | 'communication-settings'
  | 'communication-logs'
  | 'seller-deduction-management';

export interface OverviewCardPermissionItem {
  key: string; // e.g. overview:card:total_customers:view
  cardId: string;
  label: string;
  group: 'primary_metrics' | 'fulfillment_stages' | 'charts_alerts';
}

export interface AnalyticsModulePermissionItem {
  key: string; // e.g. analytics:module:business-overview:view
  moduleId: string;
  label: string;
  isFinancial?: boolean;
}

export interface DeductionPermissionItem {
  key: DeductionPermissionKey;
  label: string;
  group: 'dashboard_rules' | 'manual_records' | 'invoices_ledger';
}

export type DeductionPermissionKey =
  | 'deduction:dashboard:view'
  | 'deduction:auto_settings:view'
  | 'deduction:auto_settings:create'
  | 'deduction:auto_settings:edit'
  | 'deduction:auto_settings:toggle'
  | 'deduction:manual:view'
  | 'deduction:manual:create'
  | 'deduction:records:view'
  | 'deduction:financial_details:view'
  | 'deduction:history:view'
  | 'deduction:invoices:view'
  | 'deduction:invoices:download'
  | 'deduction:outstanding:view'
  | 'deduction:outstanding:manage'
  | 'deduction:reverse';

export interface RbacModuleDefinition {
  key: SidebarModuleKey;
  label: string;
  category: RbacCategoryKey;
  categoryLabel: string;
  actions: RbacAction[];
  hasGranularCards?: 'overview' | 'analytics' | 'deductions';
}

export const RBAC_ACTION_LABELS: Record<RbacAction, string> = {
  view: 'View',
  edit: 'Edit',
  create: 'Create',
  delete: 'Delete',
  export_csv: 'Export CSV',
  reply: 'Reply',
};

export const OVERVIEW_CARD_PERMISSIONS: OverviewCardPermissionItem[] = [
  // 17 Primary Performance Metric Cards
  { key: 'overview:card:total_customers:view', cardId: 'total_customers', label: 'Total Customers', group: 'primary_metrics' },
  { key: 'overview:card:total_sellers:view', cardId: 'total_sellers', label: 'Total Sellers', group: 'primary_metrics' },
  { key: 'overview:card:total_retailers:view', cardId: 'total_retailers', label: 'Total Retailers', group: 'primary_metrics' },
  { key: 'overview:card:total_wholesalers:view', cardId: 'total_wholesalers', label: 'Total Wholesalers', group: 'primary_metrics' },
  { key: 'overview:card:total_importers:view', cardId: 'total_importers', label: 'Total Importers', group: 'primary_metrics' },
  { key: 'overview:card:active_sellers:view', cardId: 'active_sellers', label: 'Active Sellers', group: 'primary_metrics' },
  { key: 'overview:card:verified_sellers:view', cardId: 'verified_sellers', label: 'Total Verified Sellers', group: 'primary_metrics' },
  { key: 'overview:card:top_rated_sellers:view', cardId: 'top_rated_sellers', label: 'Total Top-Rated Sellers', group: 'primary_metrics' },
  { key: 'overview:card:live_products:view', cardId: 'live_products', label: 'Live Products', group: 'primary_metrics' },
  { key: 'overview:card:total_orders:view', cardId: 'total_orders', label: 'Total Orders', group: 'primary_metrics' },
  { key: 'overview:card:out_of_stock_products:view', cardId: 'out_of_stock_products', label: 'Out of Stock Products', group: 'primary_metrics' },
  { key: 'overview:card:wholesale_orders:view', cardId: 'wholesale_orders', label: 'Wholesale Orders', group: 'primary_metrics' },
  { key: 'overview:card:importer_orders:view', cardId: 'importer_orders', label: 'Importer Orders', group: 'primary_metrics' },
  { key: 'overview:card:total_revenue:view', cardId: 'total_revenue', label: 'Total Revenue', group: 'primary_metrics' },
  { key: 'overview:card:direct_sales:view', cardId: 'direct_sales', label: 'Direct Sales', group: 'primary_metrics' },
  { key: 'overview:card:total_groups:view', cardId: 'total_groups', label: 'Total Groups', group: 'primary_metrics' },
  { key: 'overview:card:group_posts:view', cardId: 'group_posts', label: 'Group Posts', group: 'primary_metrics' },

  // 9 Order Fulfillment Tracking Cards
  { key: 'overview:card:pending_advance:view', cardId: 'pending_advance', label: 'Pending Advance', group: 'fulfillment_stages' },
  { key: 'overview:card:advance_paid:view', cardId: 'advance_paid', label: 'Advance Paid', group: 'fulfillment_stages' },
  { key: 'overview:card:hold_low_stock:view', cardId: 'hold_low_stock', label: 'Hold & Low Stock', group: 'fulfillment_stages' },
  { key: 'overview:card:processing:view', cardId: 'processing', label: 'Processing', group: 'fulfillment_stages' },
  { key: 'overview:card:shipped:view', cardId: 'shipped', label: 'Shipped', group: 'fulfillment_stages' },
  { key: 'overview:card:delivered:view', cardId: 'delivered', label: 'Delivered', group: 'fulfillment_stages' },
  { key: 'overview:card:cancelled_orders:view', cardId: 'cancelled_orders', label: 'Cancelled Orders', group: 'fulfillment_stages' },
  { key: 'overview:card:returns_refunds:view', cardId: 'returns_refunds', label: 'Returns & Refunds', group: 'fulfillment_stages' },
  { key: 'overview:card:exchange:view', cardId: 'exchange', label: 'Exchange', group: 'fulfillment_stages' },

  // 4 Charts + Real-Time Alerts
  { key: 'overview:card:chart_daily_sales:view', cardId: 'chart_daily_sales', label: 'Daily Sales Trend Chart', group: 'charts_alerts' },
  { key: 'overview:card:chart_monthly_revenue:view', cardId: 'chart_monthly_revenue', label: 'Monthly Revenue Chart', group: 'charts_alerts' },
  { key: 'overview:card:chart_user_growth:view', cardId: 'chart_user_growth', label: 'User Growth Chart', group: 'charts_alerts' },
  { key: 'overview:card:chart_platform_activity:view', cardId: 'chart_platform_activity', label: 'Platform Activity Chart', group: 'charts_alerts' },
  { key: 'overview:card:realtime_alerts:view', cardId: 'realtime_alerts', label: 'Real-Time System Alerts', group: 'charts_alerts' },
];

export const OVERVIEW_VIEW_KEYS = OVERVIEW_CARD_PERMISSIONS.map((c) => c.key);
export const OVERVIEW_EXPORT_CSV_KEY = 'overview:export_csv';

export const ANALYTICS_MODULE_PERMISSIONS: AnalyticsModulePermissionItem[] = [
  { key: 'analytics:module:business-overview:view', moduleId: 'business-overview', label: 'Business Overview' },
  { key: 'analytics:module:sales:view', moduleId: 'sales', label: 'Sales Analytics' },
  { key: 'analytics:module:revenue-profit:view', moduleId: 'revenue-profit', label: 'Revenue & Profit Analytics', isFinancial: true },
  { key: 'analytics:module:orders:view', moduleId: 'orders', label: 'Order Analytics' },
  { key: 'analytics:module:sellers:view', moduleId: 'sellers', label: 'Seller Analytics' },
  { key: 'analytics:module:customers:view', moduleId: 'customers', label: 'Customer Analytics' },
  { key: 'analytics:module:products-categories:view', moduleId: 'products-categories', label: 'Product & Category Analytics' },
  { key: 'analytics:module:payment-financial:view', moduleId: 'payment-financial', label: 'Payment & Financial Reports', isFinancial: true },
  { key: 'analytics:module:delivery-operations:view', moduleId: 'delivery-operations', label: 'Delivery & Operations Analytics' },
  { key: 'analytics:module:marketing-traffic:view', moduleId: 'marketing-traffic', label: 'Marketing & Traffic Analytics' },
];

export const ANALYTICS_VIEW_KEYS = ANALYTICS_MODULE_PERMISSIONS.map((m) => m.key);
export const ANALYTICS_EXPORT_CSV_KEY = 'analytics:export_csv';

export const DEDUCTION_PERMISSIONS: DeductionPermissionItem[] = [
  { key: 'deduction:dashboard:view', label: 'View Deduction Dashboard', group: 'dashboard_rules' },
  { key: 'deduction:auto_settings:view', label: 'View Automatic Deduction Settings', group: 'dashboard_rules' },
  { key: 'deduction:auto_settings:create', label: 'Create Automatic Deduction Settings', group: 'dashboard_rules' },
  { key: 'deduction:auto_settings:edit', label: 'Edit Automatic Deduction Settings', group: 'dashboard_rules' },
  { key: 'deduction:auto_settings:toggle', label: 'Enable / Disable Automatic Deduction', group: 'dashboard_rules' },
  { key: 'deduction:manual:view', label: 'View Manual Penalty Settings', group: 'manual_records' },
  { key: 'deduction:manual:create', label: 'Create Manual Penalty', group: 'manual_records' },
  { key: 'deduction:records:view', label: 'View Seller Deduction Records', group: 'manual_records' },
  { key: 'deduction:financial_details:view', label: 'View Seller Financial Details', group: 'manual_records' },
  { key: 'deduction:history:view', label: 'View Deduction History', group: 'manual_records' },
  { key: 'deduction:invoices:view', label: 'View Deduction Invoices', group: 'invoices_ledger' },
  { key: 'deduction:invoices:download', label: 'Download Deduction Invoices', group: 'invoices_ledger' },
  { key: 'deduction:outstanding:view', label: 'View Outstanding Deductions', group: 'invoices_ledger' },
  { key: 'deduction:outstanding:manage', label: 'Manage Outstanding Adjustments', group: 'invoices_ledger' },
  { key: 'deduction:reverse', label: 'Reverse / Cancel Deduction', group: 'invoices_ledger' },
];

export const DEDUCTION_PERMISSION_KEYS = DEDUCTION_PERMISSIONS.map((d) => d.key);

export const RBAC_MODULES: RbacModuleDefinition[] = [
  // 1. Core Analytics (3)
  {
    key: 'overview',
    label: 'Dashboard Overview',
    category: 'core-analytics',
    categoryLabel: 'Core Analytics',
    actions: ['export_csv'],
    hasGranularCards: 'overview',
  },
  {
    key: 'analytics-reports',
    label: 'Analytics & Reports',
    category: 'core-analytics',
    categoryLabel: 'Core Analytics',
    actions: ['export_csv'],
    hasGranularCards: 'analytics',
  },
  {
    key: 'activity-logs',
    label: 'Activity Logs',
    category: 'core-analytics',
    categoryLabel: 'Core Analytics',
    actions: ['view', 'delete', 'export_csv'],
  },

  // 2. Marketplace & E-commerce (20)
  {
    key: 'advance-payment-settings',
    label: 'Advance Payment Settings',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit'],
  },
  {
    key: 'advance-payment-orders',
    label: 'Advance Payment Orders',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit', 'export_csv'],
  },
  {
    key: 'order-management',
    label: 'Order Management',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit', 'delete', 'export_csv'],
  },
  {
    key: 'manage-feed-post',
    label: 'Manage Feed Post',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'manage-market-feed',
    label: 'Manage Market Feed',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit', 'delete'],
  },
  {
    key: 'special-offers',
    label: 'Special Offers',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'seller-verification',
    label: 'Seller Verification',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit'],
  },
  {
    key: 'commission-settings',
    label: 'Commission Settings',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit'],
  },
  {
    key: 'delivery-settings',
    label: 'Delivery Settings',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'location-management',
    label: 'Location Management',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'manage-courier',
    label: 'Manage Courier',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'confirmation-calls',
    label: 'Confirmation Calls',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit'],
  },
  {
    key: 'category',
    label: 'Category',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'brand',
    label: 'Brand Settings',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'coupon',
    label: 'Coupon',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'manage-product',
    label: 'Manage Product',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'low-stock-products',
    label: 'Low Stock Products',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit'],
  },
  {
    key: 'blog-management',
    label: 'Blog Management',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'marketplace-settings',
    label: 'Marketplace Settings',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit'],
  },
  {
    key: 'level-management',
    label: 'Level Management',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: ['view', 'edit', 'create', 'delete'],
  },
  {
    key: 'seller-deduction-management',
    label: 'Seller Deduction Management',
    category: 'marketplace-ecommerce',
    categoryLabel: 'Marketplace & E-commerce',
    actions: [],
    hasGranularCards: 'deductions',
  },

  // 3. User & Admin Management (4)
  {
    key: 'manage-sellers',
    label: 'Manage Sellers',
    category: 'user-admin-management',
    categoryLabel: 'User & Admin Management',
    actions: ['view', 'edit', 'delete', 'export_csv'],
  },
  {
    key: 'manage-customers',
    label: 'Manage Customers',
    category: 'user-admin-management',
    categoryLabel: 'User & Admin Management',
    actions: ['view', 'edit', 'delete', 'export_csv'],
  },
  {
    key: 'role-permission',
    label: 'Roles & Permissions',
    category: 'user-admin-management',
    categoryLabel: 'User & Admin Management',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'admin-management',
    label: 'Staff Management',
    category: 'user-admin-management',
    categoryLabel: 'User & Admin Management',
    actions: ['view', 'create', 'edit', 'delete'],
  },

  // 4. Platform & System Settings (8)
  {
    key: 'website-seo',
    label: 'Website & SEO',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'edit'],
  },
  {
    key: 'payment-requests',
    label: 'Payment Requests',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'edit'],
  },
  {
    key: 'ip-number-api',
    label: 'IP Number API',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'edit'],
  },
  {
    key: 'live-chat',
    label: 'Live Chat',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'reply', 'edit'],
  },
  {
    key: 'chat-settings',
    label: 'Chat Settings',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'social-footer',
    label: 'Social & Footer',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'edit'],
  },
  {
    key: 'review-rating',
    label: 'Review & Rating Settings',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'edit', 'delete', 'reply'],
  },
  {
    key: 'support-tickets',
    label: 'Support Ticket',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'reply', 'edit', 'delete'],
  },
  {
    key: 'communication-settings',
    label: 'Communication Settings',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'edit'],
  },
  {
    key: 'communication-logs',
    label: 'Communication Logs',
    category: 'platform-system-settings',
    categoryLabel: 'Platform & System Settings',
    actions: ['view', 'export_csv'],
  },
];

export const RBAC_CATEGORIES: Array<{ key: RbacCategoryKey; label: string }> = [
  { key: 'core-analytics', label: 'Core Analytics' },
  { key: 'marketplace-ecommerce', label: 'Marketplace & E-commerce' },
  { key: 'user-admin-management', label: 'User & Admin Management' },
  { key: 'platform-system-settings', label: 'Platform & System Settings' },
];

export function makeModulePermKey(moduleKey: SidebarModuleKey, action: RbacAction): string {
  if (moduleKey === 'overview' && action === 'export_csv') return OVERVIEW_EXPORT_CSV_KEY;
  if (moduleKey === 'analytics-reports' && action === 'export_csv') return ANALYTICS_EXPORT_CSV_KEY;
  return `module:${moduleKey}:${action}`;
}

export function getAllGranularPermissionKeys(): string[] {
  const keys = new Set<string>();
  for (const cardKey of OVERVIEW_VIEW_KEYS) keys.add(cardKey);
  keys.add(OVERVIEW_EXPORT_CSV_KEY);
  for (const modKey of ANALYTICS_VIEW_KEYS) keys.add(modKey);
  keys.add(ANALYTICS_EXPORT_CSV_KEY);
  for (const dedKey of DEDUCTION_PERMISSION_KEYS) keys.add(dedKey);
  for (const mod of RBAC_MODULES) {
    if (mod.key === 'overview' || mod.key === 'analytics-reports' || mod.key === 'seller-deduction-management') continue;
    for (const action of mod.actions) {
      keys.add(makeModulePermKey(mod.key, action));
    }
  }
  return Array.from(keys);
}

export const ALL_GRANULAR_PERMISSION_KEYS = getAllGranularPermissionKeys();

export const PROTECTED_SUPER_ADMIN_EMAIL = 'admin@armarket.com';
export const PROTECTED_SUPER_ADMIN_ID = 'usr_armarket_super_admin';

export interface RbacSubject {
  id?: string;
  email?: string;
  role?: string;
  admin_type?: string;
  role_id?: string | null;
  permissions?: string[];
  role_permissions?: string[];
  individual_permissions_add?: string[];
  individual_permissions_revoke?: string[];
  has_super_admin_access?: boolean;
}

export function isProtectedSuperAdminSubject(subject?: RbacSubject | null): boolean {
  if (!subject || subject.role !== 'admin') return false;
  const email = String(subject.email || '').toLowerCase().trim();
  if (email === PROTECTED_SUPER_ADMIN_EMAIL || subject.id === PROTECTED_SUPER_ADMIN_ID) {
    return true;
  }
  return !subject.admin_type || subject.admin_type === 'super_admin';
}

export function isFullAdminSubject(subject?: RbacSubject | null): boolean {
  if (!subject || subject.role !== 'admin') return false;
  if (isProtectedSuperAdminSubject(subject)) return true;
  if (subject.admin_type === 'general_admin' || subject.has_super_admin_access) return true;
  const perms = resolveEffectivePermissions(subject);
  return perms.includes('all') || perms.includes('super_admin_access');
}

export function resolveEffectivePermissions(subject?: RbacSubject | null): string[] {
  if (!subject) return [];
  const baseRolePerms = Array.isArray(subject.role_permissions) ? subject.role_permissions : [];
  const legacyDirect = Array.isArray(subject.permissions) ? subject.permissions : [];
  const addOverrides = Array.isArray(subject.individual_permissions_add) ? subject.individual_permissions_add : [];
  const revokeOverrides = new Set(
    (Array.isArray(subject.individual_permissions_revoke) ? subject.individual_permissions_revoke : []).map((p) =>
      String(p).toLowerCase().trim()
    )
  );

  const combined = new Set<string>();
  const source =
    baseRolePerms.length > 0 || addOverrides.length > 0
      ? [...baseRolePerms, ...addOverrides]
      : legacyDirect;

  for (const p of source) {
    const normalized = String(p).toLowerCase().trim();
    if (normalized && !revokeOverrides.has(normalized)) {
      combined.add(normalized);
    }
  }
  return Array.from(combined);
}

const LEGACY_FLAT_MODULE_ALIASES: Partial<Record<SidebarModuleKey, string[]>> = {
  'analytics-reports': ['analytics-reports', 'analytics-financial'],
  'order-management': ['order-management'],
  'seller-verification': ['seller-verification'],
  'manage-sellers': ['manage-sellers'],
  'manage-customers': ['manage-customers'],
  'manage-product': ['manage-product'],
  'low-stock-products': ['low-stock-products'],
  'manage-market-feed': ['manage-market-feed'],
  'payment-requests': ['payment-requests'],
  'commission-settings': ['commission-settings'],
  'marketplace-settings': ['marketplace-settings'],
  'live-chat': ['live-chat'],
  'chat-settings': ['chat-settings'],
  'location-management': ['location-management', 'location:manage'],
};

const SIDEBAR_VIEW_TO_MODULE_MAP: Record<string, SidebarModuleKey> = {
  overview: 'overview',
  'analytics-reports': 'analytics-reports',
  'activity-logs': 'activity-logs',
  'advance-payment': 'advance-payment-settings',
  'advance-payment-settings': 'advance-payment-settings',
  'advance-payment-orders': 'advance-payment-orders',
  'order-management': 'order-management',
  'manage-feed-post': 'manage-feed-post',
  'manage-market-feed': 'manage-market-feed',
  'special-offers': 'special-offers',
  'seller-verification': 'seller-verification',
  'commission-settings': 'commission-settings',
  'delivery-settings': 'delivery-settings',
  'location-management': 'location-management',
  'location-management-countries': 'location-management',
  'location-management-districts': 'location-management',
  'location-management-thanas': 'location-management',
  'location-management-display': 'location-management',
  'manage-courier': 'manage-courier',
  'confirmation-calls': 'confirmation-calls',
  category: 'category',
  brand: 'brand',
  coupon: 'coupon',
  'manage-product': 'manage-product',
  'low-stock-products': 'low-stock-products',
  'blog-management': 'blog-management',
  'marketplace-settings': 'marketplace-settings',
  'level-management': 'level-management',
  'level-management-seller': 'level-management',
  'level-management-customer': 'level-management',
  'level-management-settings': 'level-management',
  'manage-sellers': 'manage-sellers',
  'manage-customers': 'manage-customers',
  'role-permission': 'role-permission',
  'admin-management': 'admin-management',
  'website-seo': 'website-seo',
  'seo-general-identity': 'website-seo',
  'seo-xml-sitemap': 'website-seo',
  'seo-robots-txt': 'website-seo',
  'payment-requests': 'payment-requests',
  'seller-withdrawals': 'payment-requests',
  'ip-number-api': 'ip-number-api',
  'live-chat': 'live-chat',
  'chat-settings': 'chat-settings',
  'social-footer': 'social-footer',
  'slider-settings': 'social-footer',
  'social-footer-links': 'social-footer',
  'review-rating': 'review-rating',
  'support-tickets': 'support-tickets',
  'communication-settings': 'communication-settings',
  'communication-sms': 'communication-settings',
  'communication-email': 'communication-settings',
  'communication-logs': 'communication-logs',
  'seller-deduction-management': 'seller-deduction-management',
  'seller-deduction-dashboard': 'seller-deduction-management',
  'seller-deduction-auto': 'seller-deduction-management',
  'seller-deduction-manual': 'seller-deduction-management',
  'seller-deduction-records': 'seller-deduction-management',
  'seller-deduction-history': 'seller-deduction-management',
  'seller-deduction-invoices': 'seller-deduction-management',
};

export function mapViewKeyToModule(viewKey: string): SidebarModuleKey | null {
  return SIDEBAR_VIEW_TO_MODULE_MAP[viewKey] || null;
}

export function hasModuleActionPermission(
  subject: RbacSubject | null | undefined,
  moduleKey: SidebarModuleKey,
  action: RbacAction
): boolean {
  if (!subject || subject.role !== 'admin') return false;

  const perms = resolveEffectivePermissions(subject);

  if (moduleKey === 'commission-settings' && subject.admin_type === 'general_admin') {
    const allowed =
      Boolean(subject.has_super_admin_access) ||
      perms.includes('all') ||
      perms.includes('super_admin_access') ||
      perms.includes('commission-settings') ||
      perms.includes(`module:commission-settings:${action}`) ||
      (action === 'view' && perms.includes('module:commission-settings:edit'));
    if (!allowed) return false;
  }

  if (isFullAdminSubject(subject)) return true;

  if (moduleKey === 'overview') {
    if (action === 'export_csv') {
      return perms.includes(OVERVIEW_EXPORT_CSV_KEY) || perms.includes('overview');
    }
    return (
      perms.includes('overview') ||
      OVERVIEW_VIEW_KEYS.some((k) => perms.includes(k))
    );
  }

  if (moduleKey === 'analytics-reports') {
    if (action === 'export_csv') {
      return perms.includes(ANALYTICS_EXPORT_CSV_KEY) || perms.includes('analytics-reports');
    }
    return (
      perms.includes('analytics-reports') ||
      perms.includes('analytics-financial') ||
      ANALYTICS_VIEW_KEYS.some((k) => perms.includes(k))
    );
  }

  if (moduleKey === 'seller-deduction-management') {
    return (
      perms.includes('seller-deduction-management') ||
      DEDUCTION_PERMISSION_KEYS.some((k) => perms.includes(k))
    );
  }

  const explicitKey = makeModulePermKey(moduleKey, action);
  if (perms.includes(explicitKey)) return true;

  // Rule: Edit / Create / Delete / Reply grant read ('view') access to the module
  if (action === 'view') {
    const modDef = RBAC_MODULES.find((m) => m.key === moduleKey);
    if (modDef) {
      for (const act of modDef.actions) {
        if (act !== 'export_csv' && perms.includes(makeModulePermKey(moduleKey, act))) {
          return true;
        }
      }
    }
  }

  // Backward-compatible legacy flat permissions (e.g. 'live-chat', 'level:*', 'location:*')
  const legacyAliases = LEGACY_FLAT_MODULE_ALIASES[moduleKey] || [];
  if (legacyAliases.some((alias) => perms.includes(alias))) {
    return true;
  }

  if (moduleKey === 'level-management' && action === 'view' && perms.some((p) => p.startsWith('level:'))) {
    return true;
  }

  if (moduleKey === 'location-management' && perms.some((p) => p.startsWith('location:'))) {
    return true;
  }

  return false;
}

export function canSeeSidebarModule(subject: RbacSubject | null | undefined, moduleKey: SidebarModuleKey): boolean {
  return hasModuleActionPermission(subject, moduleKey, 'view');
}

export function hasOverviewCardPermission(subject: RbacSubject | null | undefined, cardId: string): boolean {
  if (!subject || subject.role !== 'admin') return false;
  if (isFullAdminSubject(subject)) return true;
  const perms = resolveEffectivePermissions(subject);
  if (perms.includes('overview')) return true;
  return perms.includes(`overview:card:${cardId}:view`);
}

export function hasAnalyticsModulePermission(subject: RbacSubject | null | undefined, moduleId: string): boolean {
  if (!subject || subject.role !== 'admin') return false;
  if (isFullAdminSubject(subject)) return true;
  const perms = resolveEffectivePermissions(subject);
  if (perms.includes(`analytics:module:${moduleId}:view`)) return true;
  if (moduleId === 'revenue-profit' || moduleId === 'payment-financial') {
    return perms.includes('analytics-financial');
  }
  return perms.includes('analytics-reports');
}

export function hasDeductionPermission(
  subject: RbacSubject | null | undefined,
  permKey: DeductionPermissionKey
): boolean {
  if (!subject || subject.role !== 'admin') return false;
  if (isFullAdminSubject(subject)) return true;
  const perms = resolveEffectivePermissions(subject);
  return perms.includes(permKey);
}

export interface StarterRoleTemplate {
  id: string;
  name: string;
  description: string;
  is_system_protected: boolean;
  is_template: boolean;
  permissions: string[];
}

export const STARTER_ROLE_TEMPLATES: StarterRoleTemplate[] = [
  {
    id: 'role_super_admin',
    name: 'Super Admin',
    description: 'Unrestricted system-protected platform governance across every module, card, and staff control.',
    is_system_protected: true,
    is_template: false,
    permissions: ['all', ...ALL_GRANULAR_PERMISSION_KEYS],
  },
  {
    id: 'role_order_ops_manager',
    name: 'Order Operations Manager',
    description: 'Manages order pipelines, advance payment verification, courier dispatch, and confirmation calls.',
    is_system_protected: false,
    is_template: true,
    permissions: [
      'overview:card:total_orders:view',
      'overview:card:pending_advance:view',
      'overview:card:advance_paid:view',
      'overview:card:hold_low_stock:view',
      'overview:card:processing:view',
      'overview:card:shipped:view',
      'overview:card:delivered:view',
      'overview:card:cancelled_orders:view',
      'overview:card:returns_refunds:view',
      'overview:card:exchange:view',
      'analytics:module:orders:view',
      'analytics:module:delivery-operations:view',
      'module:advance-payment-orders:view',
      'module:advance-payment-orders:edit',
      'module:advance-payment-orders:export_csv',
      'module:order-management:view',
      'module:order-management:edit',
      'module:order-management:export_csv',
      'module:manage-courier:view',
      'module:manage-courier:create',
      'module:manage-courier:edit',
      'module:confirmation-calls:view',
      'module:confirmation-calls:edit',
      'module:delivery-settings:view',
    ],
  },
  {
    id: 'role_support_chat_specialist',
    name: 'Support & Live Chat Specialist',
    description: 'Handles customer live chat, support tickets, chat FAQs, and review moderation.',
    is_system_protected: false,
    is_template: true,
    permissions: [
      'overview:card:total_customers:view',
      'overview:card:total_orders:view',
      'module:live-chat:view',
      'module:live-chat:reply',
      'module:live-chat:edit',
      'module:chat-settings:view',
      'module:chat-settings:create',
      'module:chat-settings:edit',
      'module:support-tickets:view',
      'module:support-tickets:reply',
      'module:support-tickets:edit',
      'module:review-rating:view',
      'module:review-rating:reply',
      'module:order-management:view',
    ],
  },
  {
    id: 'role_verification_compliance_officer',
    name: 'Verification & Compliance Officer',
    description: 'Reviews seller KYC applications, manages seller/customer accounts, and moderates market feed reports.',
    is_system_protected: false,
    is_template: true,
    permissions: [
      'overview:card:total_sellers:view',
      'overview:card:verified_sellers:view',
      'overview:card:active_sellers:view',
      'overview:card:realtime_alerts:view',
      'analytics:module:sellers:view',
      'analytics:module:customers:view',
      'module:seller-verification:view',
      'module:seller-verification:edit',
      'module:manage-sellers:view',
      'module:manage-sellers:edit',
      'module:manage-customers:view',
      'module:manage-market-feed:view',
      'module:manage-market-feed:edit',
      'module:manage-market-feed:delete',
      'module:activity-logs:view',
    ],
  },
  {
    id: 'role_catalog_marketing_coordinator',
    name: 'Catalog & Marketing Coordinator',
    description: 'Manages products, low-stock alerts, categories, brands, coupons, special offers, and blogs.',
    is_system_protected: false,
    is_template: true,
    permissions: [
      'overview:card:live_products:view',
      'overview:card:out_of_stock_products:view',
      'analytics:module:products-categories:view',
      'analytics:module:marketing-traffic:view',
      'module:manage-product:view',
      'module:manage-product:create',
      'module:manage-product:edit',
      'module:low-stock-products:view',
      'module:low-stock-products:edit',
      'module:category:view',
      'module:category:create',
      'module:category:edit',
      'module:brand:view',
      'module:brand:create',
      'module:brand:edit',
      'module:coupon:view',
      'module:coupon:create',
      'module:coupon:edit',
      'module:special-offers:view',
      'module:special-offers:create',
      'module:special-offers:edit',
      'module:blog-management:view',
      'module:blog-management:create',
      'module:blog-management:edit',
    ],
  },
];
