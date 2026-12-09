import React, { useState, useMemo } from 'react';
import {
  LayoutDashboard,
  BarChart3,
  ScrollText,
  CreditCard,
  ShoppingBag,
  MessageSquareShare,
  Rss,
  Flame,
  BadgeCheck,
  Percent,
  Truck,
  Send,
  PhoneCall,
  FolderTree,
  Tag,
  TicketPercent,
  Package,
  Store,
  Users,
  UserCheck,
  ShieldCheck,
  UserCog,
  Globe,
  MessagesSquare,
  AlertTriangle,
  Share2,
  Star,
  LogOut,
  ChevronDown,
  ChevronRight,
  Search,
  X,
  FileCode,
  Compass,
  Sliders,
  Ticket,
  Wallet,
  BookOpen,
  Trophy,
  MapPin,
  Building2,
  Navigation,
  MessageSquare,
  Mail,
  Receipt,
  History,
  FileSpreadsheet,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSiteBranding } from '../../hooks/useSiteBranding';
import {
  canSeeSidebarModule,
  hasDeductionPermission,
  hasModuleActionPermission,
  isFullAdminSubject,
  resolveEffectivePermissions,
  SidebarModuleKey,
} from '../../utils/rbacCatalog';

export type AdminViewKey =
  // Core Analytics
  | 'overview'
  | 'analytics-reports'
  | 'activity-logs'
  // Marketplace & E-commerce
  | 'advance-payment'
  | 'advance-payment-settings'
  | 'advance-payment-orders'
  | 'order-management'
  | 'manage-feed-post'
  | 'manage-market-feed'
  | 'special-offers'
  | 'seller-verification'
  | 'seller-withdrawals'
  | 'commission-settings'
  | 'delivery-settings'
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
  | 'level-management-seller'
  | 'level-management-customer'
  | 'level-management-settings'
  | 'location-management'
  | 'location-management-countries'
  | 'location-management-districts'
  | 'location-management-thanas'
  | 'location-management-display'
  | 'seller-deduction-management'
  | 'seller-deduction-dashboard'
  | 'seller-deduction-auto'
  | 'seller-deduction-manual'
  | 'seller-deduction-records'
  | 'seller-deduction-history'
  | 'seller-deduction-invoices'
  // User & Admin Management
  | 'manage-sellers'
  | 'manage-customers'
  | 'role-permission'
  | 'admin-management'
  // Platform & System Settings
  | 'website-seo'
  | 'seo-general-identity'
  | 'seo-xml-sitemap'
  | 'seo-robots-txt'
  | 'payment-requests'
  | 'ip-number-api'
  | 'live-chat'
  | 'chat-settings'
  | 'social-footer'
  | 'slider-settings'
  | 'social-footer-links'
  | 'review-rating'
  | 'support-tickets'
  | 'communication-settings'
  | 'communication-sms'
  | 'communication-email'
  | 'communication-logs';

interface SidebarMenuItem {
  key: AdminViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number | string;
  badgeColor?: string;
  subItems?: Array<{
    key: AdminViewKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

interface SidebarCategory {
  title: string;
  items: SidebarMenuItem[];
}

interface AdminSidebarProps {
  activeView: AdminViewKey;
  onSelectView: (view: AdminViewKey) => void;
  onExitDashboard: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  pendingVerificationsCount?: number;
  newSellersCount?: number;
  newCustomersCount?: number;
  liveCallsCount?: number;
  pendingAdvanceCount?: number;
  pendingWithdrawalsCount?: number;
  pendingFeedReportsCount?: number;
  lowStockProductsCount?: number;
  liveChatUnreadCount?: number;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  activeView,
  onSelectView,
  onExitDashboard,
  isOpenMobile,
  onCloseMobile,
  pendingVerificationsCount = 0,
  newSellersCount = 0,
  newCustomersCount = 0,
  liveCallsCount = 0,
  pendingAdvanceCount = 0,
  pendingWithdrawalsCount = 0,
  pendingFeedReportsCount = 0,
  lowStockProductsCount = 0,
  liveChatUnreadCount = 0,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [seoExpanded, setSeoExpanded] = useState(
    activeView.startsWith('seo-') || activeView === 'website-seo'
  );
  const [socialFooterExpanded, setSocialFooterExpanded] = useState(
    activeView === 'social-footer' ||
      activeView === 'slider-settings' ||
      activeView === 'social-footer-links'
  );
  const [levelExpanded, setLevelExpanded] = useState(
    activeView.startsWith('level-management')
  );
  const [locationExpanded, setLocationExpanded] = useState(
    activeView.startsWith('location-management')
  );
  const [communicationExpanded, setCommunicationExpanded] = useState(
    activeView.startsWith('communication-')
  );
  const [deductionExpanded, setDeductionExpanded] = useState(
    activeView.startsWith('seller-deduction-')
  );

  const { user } = useAuth();
  const normalizedPerms = useMemo(() => resolveEffectivePermissions(user), [user]);

  const isSuperAdminOrGeneral = useMemo(() => isFullAdminSubject(user), [user]);

  const levelPermissions = useMemo(() => {
    if (!user || user.role !== 'admin') {
      return {
        canSeeMenu: false,
        canSeeOverview: false,
        canSeeSeller: false,
        canSeeCustomer: false,
        canSeeSettings: false,
      };
    }
    if (
      isSuperAdminOrGeneral ||
      hasModuleActionPermission(user, 'level-management', 'view')
    ) {
      const hasGranularLegacy = normalizedPerms.some((p) => p.startsWith('level:'));
      const hasUnifiedModule = normalizedPerms.some((p) =>
        p.startsWith('module:level-management:')
      );
      if (isSuperAdminOrGeneral || hasUnifiedModule || !hasGranularLegacy) {
        return {
          canSeeMenu: true,
          canSeeOverview: true,
          canSeeSeller: true,
          canSeeCustomer: true,
          canSeeSettings: true,
        };
      }
    }
    const hasOverview =
      normalizedPerms.includes('level:view_dashboard') ||
      normalizedPerms.includes('level:view_reports');
    const hasSeller = normalizedPerms.some((p) =>
      [
        'level:view_seller',
        'level:manage_seller_requirements',
        'level:manage_badges',
        'level:manual_seller_change',
      ].includes(p)
    );
    const hasCustomer = normalizedPerms.some((p) =>
      ['level:manage_customer_requirements', 'level:manual_customer_change'].includes(p)
    );
    const hasSettings = normalizedPerms.some((p) =>
      [
        'level:manage_seller_requirements',
        'level:manage_customer_requirements',
        'level:manage_badges',
        'level:manage_grace_period',
      ].includes(p)
    );
    const hasAnyLevel = normalizedPerms.some((p) => p.startsWith('level:'));
    return {
      canSeeMenu: hasAnyLevel,
      canSeeOverview: hasOverview,
      canSeeSeller: hasSeller || hasOverview || normalizedPerms.includes('level:manage_grace_period'),
      canSeeCustomer: hasCustomer || hasOverview || normalizedPerms.includes('level:manage_grace_period'),
      canSeeSettings: hasSettings || hasOverview,
    };
  }, [user, isSuperAdminOrGeneral, normalizedPerms]);

  const locationPermissions = useMemo(() => {
    if (!user || user.role !== 'admin') {
      return {
        canSeeMenu: false,
        canCountries: false,
        canDistricts: false,
        canThanas: false,
        canDisplay: false,
      };
    }
    if (
      isSuperAdminOrGeneral ||
      normalizedPerms.includes('location:manage') ||
      normalizedPerms.includes('location-management') ||
      normalizedPerms.some((p) => p.startsWith('module:location-management:'))
    ) {
      return {
        canSeeMenu: true,
        canCountries: true,
        canDistricts: true,
        canThanas: true,
        canDisplay: true,
      };
    }
    const canCountries =
      normalizedPerms.includes('location:countries') ||
      normalizedPerms.includes('location-management-countries');
    const canDistricts =
      normalizedPerms.includes('location:districts') ||
      normalizedPerms.includes('location-management-districts');
    const canThanas =
      normalizedPerms.includes('location:thanas') ||
      normalizedPerms.includes('location-management-thanas');
    const canDisplay =
      normalizedPerms.includes('location:display_settings') ||
      normalizedPerms.includes('location-management-display');

    return {
      canSeeMenu: canCountries || canDistricts || canThanas || canDisplay,
      canCountries,
      canDistricts,
      canThanas,
      canDisplay,
    };
  }, [user, isSuperAdminOrGeneral, normalizedPerms]);

  const canShow = useMemo(
    () => (modKey: SidebarModuleKey) => canSeeSidebarModule(user, modKey),
    [user]
  );

  const deductionPermissions = useMemo(() => {
    if (!user || user.role !== 'admin') {
      return {
        canSeeMenu: false,
        canDashboard: false,
        canAuto: false,
        canManual: false,
        canRecords: false,
        canHistory: false,
        canInvoices: false,
      };
    }
    if (isSuperAdminOrGeneral || normalizedPerms.includes('seller-deduction-management')) {
      return {
        canSeeMenu: true,
        canDashboard: true,
        canAuto: true,
        canManual: true,
        canRecords: true,
        canHistory: true,
        canInvoices: true,
      };
    }
    const canDashboard = hasDeductionPermission(user, 'deduction:dashboard:view');
    const canAuto =
      hasDeductionPermission(user, 'deduction:auto_settings:view') ||
      hasDeductionPermission(user, 'deduction:auto_settings:create') ||
      hasDeductionPermission(user, 'deduction:auto_settings:edit') ||
      hasDeductionPermission(user, 'deduction:auto_settings:toggle');
    const canManual =
      hasDeductionPermission(user, 'deduction:manual:view') ||
      hasDeductionPermission(user, 'deduction:manual:create');
    const canRecords =
      hasDeductionPermission(user, 'deduction:records:view') ||
      hasDeductionPermission(user, 'deduction:financial_details:view') ||
      hasDeductionPermission(user, 'deduction:outstanding:view') ||
      hasDeductionPermission(user, 'deduction:outstanding:manage') ||
      hasDeductionPermission(user, 'deduction:reverse');
    const canHistory = hasDeductionPermission(user, 'deduction:history:view');
    const canInvoices =
      hasDeductionPermission(user, 'deduction:invoices:view') ||
      hasDeductionPermission(user, 'deduction:invoices:download');

    return {
      canSeeMenu:
        canDashboard || canAuto || canManual || canRecords || canHistory || canInvoices,
      canDashboard,
      canAuto,
      canManual,
      canRecords,
      canHistory,
      canInvoices,
    };
  }, [user, isSuperAdminOrGeneral, normalizedPerms]);

  // Define all 35 sidebar menu items across 4 categories, dynamically filtered by effective RBAC permissions
  const categories: SidebarCategory[] = useMemo(() => {
    const raw: SidebarCategory[] = [
      {
        title: 'Core Analytics',
        items: [
          ...(canShow('overview')
            ? [{ key: 'overview' as AdminViewKey, label: 'Dashboard Overview', icon: LayoutDashboard }]
            : []),
          ...(canShow('analytics-reports')
            ? [{ key: 'analytics-reports' as AdminViewKey, label: 'Analytics & Reports', icon: BarChart3 }]
            : []),
          ...(canShow('activity-logs')
            ? [{ key: 'activity-logs' as AdminViewKey, label: 'Activity Logs', icon: ScrollText }]
            : []),
        ],
      },
      {
        title: 'Marketplace & E-commerce',
        items: [
          ...(canShow('advance-payment-settings')
            ? [{ key: 'advance-payment-settings' as AdminViewKey, label: 'Advance Payment Settings', icon: CreditCard }]
            : []),
          ...(canShow('advance-payment-orders')
            ? [
                {
                  key: 'advance-payment-orders' as AdminViewKey,
                  label: 'Advance Payment Orders',
                  icon: ShieldCheck,
                  badge: pendingAdvanceCount > 0 ? pendingAdvanceCount : undefined,
                  badgeColor: 'bg-amber-400 text-slate-900 font-bold',
                },
              ]
            : []),
          ...(canShow('order-management')
            ? [{ key: 'order-management' as AdminViewKey, label: 'Order Management', icon: ShoppingBag }]
            : []),
          ...(canShow('manage-feed-post')
            ? [{ key: 'manage-feed-post' as AdminViewKey, label: 'Manage Feed Post', icon: MessageSquareShare }]
            : []),
          ...(canShow('manage-market-feed')
            ? [
                {
                  key: 'manage-market-feed' as AdminViewKey,
                  label: 'Manage Market Feed',
                  icon: Rss,
                  badge: pendingFeedReportsCount > 0 ? pendingFeedReportsCount : undefined,
                  badgeColor: 'bg-rose-500 text-white font-bold',
                },
              ]
            : []),
          ...(canShow('special-offers')
            ? [{ key: 'special-offers' as AdminViewKey, label: 'Special Offers', icon: Flame }]
            : []),
          ...(canShow('seller-verification')
            ? [
                {
                  key: 'seller-verification' as AdminViewKey,
                  label: 'Seller Verification',
                  icon: BadgeCheck,
                  badge: pendingVerificationsCount > 0 ? pendingVerificationsCount : undefined,
                  badgeColor: 'bg-amber-400 text-slate-900 font-bold',
                },
              ]
            : []),
          ...(canShow('commission-settings')
            ? [{ key: 'commission-settings' as AdminViewKey, label: 'Commission Settings', icon: Percent }]
            : []),
          ...(canShow('delivery-settings')
            ? [{ key: 'delivery-settings' as AdminViewKey, label: 'Delivery Settings', icon: Truck }]
            : []),
          ...(locationPermissions.canSeeMenu
            ? [
                {
                  key: 'location-management' as AdminViewKey,
                  label: 'Location Management',
                  icon: MapPin,
                  subItems: [
                    ...(locationPermissions.canCountries
                      ? [{ key: 'location-management-countries' as AdminViewKey, label: 'Country Management', icon: Globe }]
                      : []),
                    ...(locationPermissions.canDistricts
                      ? [{ key: 'location-management-districts' as AdminViewKey, label: 'District Management', icon: Building2 }]
                      : []),
                    ...(locationPermissions.canThanas
                      ? [{ key: 'location-management-thanas' as AdminViewKey, label: 'Thana Management', icon: Navigation }]
                      : []),
                    ...(locationPermissions.canDisplay
                      ? [{ key: 'location-management-display' as AdminViewKey, label: 'Location Display Settings', icon: Sliders }]
                      : []),
                  ],
                },
              ]
            : []),
          ...(canShow('manage-courier')
            ? [{ key: 'manage-courier' as AdminViewKey, label: 'Manage Courier', icon: Send }]
            : []),
          ...(canShow('confirmation-calls')
            ? [
                {
                  key: 'confirmation-calls' as AdminViewKey,
                  label: 'Confirmation Calls',
                  icon: PhoneCall,
                  badge: liveCallsCount > 0 ? liveCallsCount : undefined,
                  badgeColor: 'bg-blue-600 text-white font-black animate-pulse shadow-xs',
                },
              ]
            : []),
          ...(canShow('category')
            ? [{ key: 'category' as AdminViewKey, label: 'Category', icon: FolderTree }]
            : []),
          ...(canShow('brand')
            ? [{ key: 'brand' as AdminViewKey, label: 'Brand Settings', icon: Tag }]
            : []),
          ...(canShow('coupon')
            ? [{ key: 'coupon' as AdminViewKey, label: 'Coupon', icon: TicketPercent }]
            : []),
          ...(canShow('manage-product')
            ? [{ key: 'manage-product' as AdminViewKey, label: 'Manage Product', icon: Package }]
            : []),
          ...(canShow('low-stock-products')
            ? [
                {
                  key: 'low-stock-products' as AdminViewKey,
                  label: 'Low Stock Products',
                  icon: AlertTriangle,
                  badge: lowStockProductsCount > 0 ? lowStockProductsCount : undefined,
                  badgeColor: 'bg-amber-400 text-slate-900 font-bold',
                },
              ]
            : []),
          ...(canShow('blog-management')
            ? [{ key: 'blog-management' as AdminViewKey, label: 'Blog Management', icon: BookOpen }]
            : []),
          ...(canShow('marketplace-settings')
            ? [{ key: 'marketplace-settings' as AdminViewKey, label: 'Marketplace Settings', icon: Store }]
            : []),
          ...(levelPermissions.canSeeMenu
            ? [
                {
                  key: 'level-management' as AdminViewKey,
                  label: 'Level Management',
                  icon: Trophy,
                  subItems: [
                    ...(levelPermissions.canSeeOverview
                      ? [{ key: 'level-management' as AdminViewKey, label: 'Overview', icon: LayoutDashboard }]
                      : []),
                    ...(levelPermissions.canSeeSeller
                      ? [{ key: 'level-management-seller' as AdminViewKey, label: 'Seller Level', icon: Store }]
                      : []),
                    ...(levelPermissions.canSeeCustomer
                      ? [{ key: 'level-management-customer' as AdminViewKey, label: 'Customer Level', icon: Users }]
                      : []),
                    ...(levelPermissions.canSeeSettings
                      ? [{ key: 'level-management-settings' as AdminViewKey, label: 'Level Setting', icon: Sliders }]
                      : []),
                  ],
                },
              ]
            : []),
          ...(deductionPermissions.canSeeMenu
            ? [
                {
                  key: 'seller-deduction-management' as AdminViewKey,
                  label: 'Seller Deduction Management',
                  icon: Receipt,
                  subItems: [
                    ...(deductionPermissions.canDashboard
                      ? [{ key: 'seller-deduction-dashboard' as AdminViewKey, label: 'Deduction Dashboard', icon: LayoutDashboard }]
                      : []),
                    ...(deductionPermissions.canAuto
                      ? [{ key: 'seller-deduction-auto' as AdminViewKey, label: 'Automatic Deduction Settings', icon: SlidersHorizontal }]
                      : []),
                    ...(deductionPermissions.canManual
                      ? [{ key: 'seller-deduction-manual' as AdminViewKey, label: 'Manual Penalty Settings', icon: AlertTriangle }]
                      : []),
                    ...(deductionPermissions.canRecords
                      ? [{ key: 'seller-deduction-records' as AdminViewKey, label: 'Seller Deduction Records', icon: FileSpreadsheet }]
                      : []),
                    ...(deductionPermissions.canHistory
                      ? [{ key: 'seller-deduction-history' as AdminViewKey, label: 'Deduction History', icon: History }]
                      : []),
                    ...(deductionPermissions.canInvoices
                      ? [{ key: 'seller-deduction-invoices' as AdminViewKey, label: 'Deduction Invoices', icon: ScrollText }]
                      : []),
                  ],
                },
              ]
            : []),
        ],
      },
      {
        title: 'User & Admin Management',
        items: [
          ...(canShow('manage-sellers')
            ? [
                {
                  key: 'manage-sellers' as AdminViewKey,
                  label: 'Manage Sellers',
                  icon: Users,
                  badge: newSellersCount > 0 ? newSellersCount : undefined,
                  badgeColor: 'bg-rose-500 text-white font-black animate-pulse shadow-xs',
                },
              ]
            : []),
          ...(canShow('manage-customers')
            ? [
                {
                  key: 'manage-customers' as AdminViewKey,
                  label: 'Manage Customers',
                  icon: UserCheck,
                  badge: newCustomersCount > 0 ? newCustomersCount : undefined,
                  badgeColor: 'bg-rose-500 text-white font-black animate-pulse shadow-xs',
                },
              ]
            : []),
          ...(canShow('role-permission')
            ? [{ key: 'role-permission' as AdminViewKey, label: 'Roles & Permissions', icon: ShieldCheck }]
            : []),
          ...(canShow('admin-management')
            ? [{ key: 'admin-management' as AdminViewKey, label: 'Staff Management', icon: UserCog }]
            : []),
        ],
      },
      {
        title: 'Platform & System Settings',
        items: [
          ...(canShow('website-seo')
            ? [
                {
                  key: 'website-seo' as AdminViewKey,
                  label: 'Website & SEO',
                  icon: Globe,
                  subItems: [
                    { key: 'seo-general-identity' as AdminViewKey, label: 'General Identity', icon: Compass },
                    { key: 'seo-xml-sitemap' as AdminViewKey, label: 'XML Sitemap', icon: FileCode },
                    { key: 'seo-robots-txt' as AdminViewKey, label: 'Robots.txt Protocol', icon: ScrollText },
                  ],
                },
              ]
            : []),
          ...(canShow('payment-requests')
            ? [
                {
                  key: 'payment-requests' as AdminViewKey,
                  label: 'Payment Requests',
                  icon: Wallet,
                  badge: pendingWithdrawalsCount > 0 ? pendingWithdrawalsCount : undefined,
                  badgeColor: 'bg-amber-400 text-slate-900 font-bold',
                },
              ]
            : []),
          ...(canShow('ip-number-api')
            ? [{ key: 'ip-number-api' as AdminViewKey, label: 'IP Number API', icon: PhoneCall }]
            : []),
          ...(canShow('live-chat')
            ? [
                {
                  key: 'live-chat' as AdminViewKey,
                  label: 'Live Chat',
                  icon: MessagesSquare,
                  badge: liveChatUnreadCount > 0 ? liveChatUnreadCount : undefined,
                  badgeColor: 'bg-[#008080] text-white font-bold',
                },
              ]
            : []),
          ...(canShow('chat-settings')
            ? [{ key: 'chat-settings' as AdminViewKey, label: 'Chat Settings', icon: Sliders }]
            : []),
          ...(canShow('social-footer')
            ? [
                {
                  key: 'social-footer' as AdminViewKey,
                  label: 'Social & Footer',
                  icon: Share2,
                  subItems: [
                    { key: 'slider-settings' as AdminViewKey, label: 'Slider Settings', icon: Sliders },
                    { key: 'social-footer-links' as AdminViewKey, label: 'Social & Footer Links', icon: Share2 },
                  ],
                },
              ]
            : []),
          ...(canShow('review-rating')
            ? [{ key: 'review-rating' as AdminViewKey, label: 'Review & Rating Settings', icon: Star }]
            : []),
          ...(canShow('support-tickets')
            ? [{ key: 'support-tickets' as AdminViewKey, label: 'Support Ticket', icon: Ticket }]
            : []),
          ...(canShow('communication-settings') || canShow('communication-logs')
            ? [
                {
                  key: 'communication-settings' as AdminViewKey,
                  label: 'Communication Settings',
                  icon: MessageSquare,
                  subItems: [
                    ...(canShow('communication-settings')
                      ? [
                          { key: 'communication-sms' as AdminViewKey, label: 'SMS Gateway Settings', icon: MessageSquare },
                          { key: 'communication-email' as AdminViewKey, label: 'Email Gateway Settings', icon: Mail },
                        ]
                      : []),
                    ...(canShow('communication-logs') || canShow('communication-settings')
                      ? [{ key: 'communication-logs' as AdminViewKey, label: 'Communication Logs', icon: ScrollText }]
                      : []),
                  ],
                },
              ]
            : []),
        ],
      },
    ];

    return raw.filter((cat) => cat.items.length > 0);
  }, [
    canShow,
    levelPermissions,
    locationPermissions,
    deductionPermissions,
    pendingVerificationsCount,
    newSellersCount,
    newCustomersCount,
    liveCallsCount,
    pendingAdvanceCount,
    pendingWithdrawalsCount,
    pendingFeedReportsCount,
    lowStockProductsCount,
    liveChatUnreadCount,
  ]);

  // Filter items if user uses sidebar search
  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return categories;
    const query = searchQuery.toLowerCase();

    return categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => {
          const matchTitle = item.label.toLowerCase().includes(query);
          const matchSub = item.subItems?.some((sub) => sub.label.toLowerCase().includes(query));
          return matchTitle || matchSub;
        }),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, searchQuery]);

  const handleItemClick = (item: SidebarMenuItem) => {
    if (item.subItems && item.subItems.length > 0) {
      if (item.key === 'location-management') {
        const defaultTarget = item.subItems[0]?.key || 'location-management-countries';
        setLocationExpanded((prev) => (activeView.startsWith('location-management') ? !prev : true));
        onSelectView(defaultTarget);
        if (window.innerWidth < 1024) {
          onCloseMobile();
        }
      } else if (item.key === 'level-management') {
        const defaultTarget = levelPermissions.canSeeOverview
          ? 'level-management'
          : item.subItems[0]?.key || 'level-management';
        setLevelExpanded((prev) => (activeView === defaultTarget ? !prev : true));
        onSelectView(defaultTarget);
        if (window.innerWidth < 1024) {
          onCloseMobile();
        }
      } else if (item.key === 'website-seo') {
        const next = !seoExpanded;
        setSeoExpanded(next);
        if (next && !activeView.startsWith('seo-')) {
          onSelectView('seo-general-identity');
        }
      } else if (item.key === 'social-footer') {
        const next = !socialFooterExpanded;
        setSocialFooterExpanded(next);
        if (next && activeView !== 'slider-settings' && activeView !== 'social-footer-links') {
          onSelectView('slider-settings');
        }
      } else if (item.key === 'communication-settings') {
        const next = !communicationExpanded;
        setCommunicationExpanded(next);
        if (next && !activeView.startsWith('communication-')) {
          onSelectView(item.subItems[0]?.key || 'communication-sms');
        }
      } else if (item.key === 'seller-deduction-management') {
        const defaultTarget = item.subItems[0]?.key || 'seller-deduction-dashboard';
        setDeductionExpanded((prev) =>
          activeView.startsWith('seller-deduction-') ? !prev : true
        );
        if (!activeView.startsWith('seller-deduction-')) {
          onSelectView(defaultTarget);
        }
        if (window.innerWidth < 1024) {
          onCloseMobile();
        }
      }
    } else {
      onSelectView(item.key);
      if (window.innerWidth < 1024) {
        onCloseMobile();
      }
    }
  };

  const handleSubItemClick = (subKey: AdminViewKey) => {
    onSelectView(subKey);
    if (window.innerWidth < 1024) {
      onCloseMobile();
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      {/* Main Sidebar Drawer */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 bg-white text-slate-800 flex flex-col border-r border-slate-200 shadow-2xl transition-transform duration-200 lg:static lg:translate-x-0 h-screen shrink-0 overflow-hidden ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header: 1. Teal Accent Header */}
        <AdminSidebarBrandHeader onCloseMobile={onCloseMobile} />

        {/* Quick Menu Search */}
        <div className="px-3 pt-3 pb-2 bg-white border-b border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 text-slate-800 placeholder-slate-400 rounded-lg border border-slate-200 focus:outline-none focus:border-[#008080] focus:bg-white focus:ring-1 focus:ring-[#008080]/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Navigation List: 2. Light Sidebar Background */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5 bg-white scrollbar-thin scrollbar-thumb-slate-200 scrollbar-track-transparent">
          {filteredCategories.map((category) => (
            <div key={category.title}>
              {/* Category Heading in Light Cyan / Bluish Teal uppercase */}
              <h3 className="px-2.5 text-[10px] font-black uppercase tracking-wider text-[#008080] mb-1.5">
                {category.title}
              </h3>
              <div className="space-y-0.5">
                {category.items.map((item) => {
                  const Icon = item.icon;
                  const isExpanded =
                    item.key === 'location-management'
                      ? locationExpanded || activeView.startsWith('location-management')
                      : item.key === 'level-management'
                      ? levelExpanded || activeView.startsWith('level-management')
                      : item.key === 'website-seo'
                      ? seoExpanded
                      : item.key === 'social-footer'
                      ? socialFooterExpanded
                      : item.key === 'communication-settings'
                      ? communicationExpanded || activeView.startsWith('communication-')
                      : item.key === 'seller-deduction-management'
                      ? deductionExpanded || activeView.startsWith('seller-deduction-')
                      : false;

                  const isItemActive =
                    activeView === item.key ||
                    (item.subItems &&
                      (isExpanded || item.subItems.some((sub) => sub.key === activeView)));

                  return (
                    <div key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-medium transition-all group cursor-pointer ${
                          isItemActive
                            ? 'border-l-4 border-[#008080] bg-[#008080]/10 text-[#008080] font-bold shadow-2xs rounded-r-lg'
                            : 'border-l-4 border-transparent text-slate-700 hover:bg-slate-50 hover:text-[#008080] rounded-r-lg'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <Icon
                            className={`w-4 h-4 shrink-0 transition-colors ${
                              isItemActive
                                ? 'text-[#008080]'
                                : 'text-slate-400 group-hover:text-[#008080]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.badge !== undefined && Number(item.badge) > 0 && (
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                                item.badgeColor || 'bg-amber-400 text-slate-900'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}

                          {item.subItems && (
                            <span className={isItemActive ? 'text-[#008080]' : 'text-slate-400 group-hover:text-[#008080]'}>
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Expandable Sub-items (Website & SEO, Social & Footer) */}
                      {item.subItems && isExpanded && (
                        <div className="mt-1 ml-4 pl-2 border-l border-slate-200 space-y-0.5 animate-in slide-in-from-top-1 duration-150">
                          {item.subItems.map((sub) => {
                            const SubIcon = sub.icon;
                            const isSubActive = activeView === sub.key;

                            return (
                              <button
                                key={sub.key}
                                type="button"
                                onClick={() => handleSubItemClick(sub.key)}
                                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                  isSubActive
                                    ? 'border-l-2 border-[#008080] bg-[#008080]/10 text-[#008080] font-bold shadow-2xs'
                                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#008080]'
                                }`}
                              >
                                <SubIcon
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSubActive ? 'text-[#008080]' : 'text-slate-400'
                                  }`}
                                />
                                <span className="truncate">{sub.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Action: Exit Dashboard / Logout */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 shrink-0">
          <button
            type="button"
            onClick={onExitDashboard}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 hover:text-rose-800 text-xs font-bold border border-rose-200 transition-all cursor-pointer shadow-2xs"
            title="Clear secure session and return to store home"
          >
            <LogOut className="w-4 h-4 text-rose-600" />
            <span>Exit Dashboard (Logout)</span>
          </button>
        </div>
      </aside>
    </>
  );
};

const AdminSidebarBrandHeader: React.FC<{ onCloseMobile: () => void }> = ({ onCloseMobile }) => {
  const { user } = useAuth();
  const { dashboardLogoUrl } = useSiteBranding();
  const [logoError, setLogoError] = React.useState(false);

  React.useEffect(() => {
    setLogoError(false);
  }, [dashboardLogoUrl]);

  const isFullAdmin = isFullAdminSubject(user);
  const badgeText = isFullAdmin ? 'Admin' : 'Staff';
  const hubSubtitle = isFullAdmin
    ? 'Super Admin Control Hub'
    : user?.role_name || user?.designation || 'Staff Workspace';

  return (
    <div className="p-4 bg-[#008080] text-white flex items-center justify-between gap-2 shadow-xs">
      <div className="flex-1 min-w-0">
        {dashboardLogoUrl && !logoError ? (
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="bg-white/95 rounded-xl px-2.5 py-1 shadow-sm max-w-[162px] lg:max-w-[185px] min-w-0 flex items-center overflow-hidden">
                <img
                  src={dashboardLogoUrl}
                  alt="Admin Dashboard Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="max-h-7 w-auto max-w-full object-contain"
                />
              </div>
              <span className="text-[10px] px-1.5 py-0.5 font-bold bg-white/20 text-white rounded shrink-0 whitespace-nowrap">
                {badgeText}
              </span>
            </div>
            <p className="text-[11px] text-teal-100 font-medium truncate">
              {hubSubtitle}
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white text-[#008080] flex items-center justify-center font-black text-sm shadow-md shrink-0">
              AR
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-white text-sm tracking-tight font-display truncate">
                  AR Market BD
                </span>
                <span className="text-[10px] px-1.5 py-0.5 font-bold bg-white/20 text-white rounded shrink-0 whitespace-nowrap">
                  {badgeText}
                </span>
              </div>
              <p className="text-[11px] text-teal-100 font-medium truncate">
                {hubSubtitle}
              </p>
            </div>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onCloseMobile}
        className="p-1 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 lg:hidden cursor-pointer shrink-0"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
};

