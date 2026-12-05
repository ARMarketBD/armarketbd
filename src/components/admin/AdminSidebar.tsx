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
  Megaphone,
  Sparkles,
  Crown,
  Package,
  Store,
  Users,
  UserCheck,
  ShieldCheck,
  UserCog,
  Bot,
  Users2,
  Globe,
  Mail,
  MessagesSquare,
  Coins,
  ShieldAlert,
  Wrench,
  AlertTriangle,
  FileCheck2,
  Share2,
  FolderOpen,
  Database,
  BellRing,
  Star,
  Ban,
  HelpCircle,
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSiteBranding } from '../../hooks/useSiteBranding';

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
  | 'advertisement'
  | 'subscription-settings'
  | 'membership-settings'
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
  // User & Admin Management
  | 'manage-sellers'
  | 'manage-customers'
  | 'role-permission'
  | 'admin-management'
  | 'ai-moderation'
  | 'group-settings'
  // Platform & System Settings
  | 'website-seo'
  | 'seo-general-identity'
  | 'seo-xml-sitemap'
  | 'seo-robots-txt'
  | 'payment-requests'
  | 'ip-number-api'
  | 'email-sms'
  | 'chat-settings'
  | 'currency-settings'
  | 'security-backup'
  | 'system-utility'
  | 'maintenance-mode'
  | 'terms-privacy'
  | 'social-footer'
  | 'slider-settings'
  | 'social-footer-links'
  | 'file-manager'
  | 'database-management'
  | 'push-notifications'
  | 'review-rating'
  | 'spam-protection'
  | 'support-tickets'
  | 'contact-support';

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

  const { user } = useAuth();
  const normalizedPerms = useMemo(() => {
    return Array.isArray(user?.permissions)
      ? user.permissions.map((p: string) => String(p).toLowerCase().trim())
      : [];
  }, [user?.permissions]);

  const isSuperAdminOrGeneral = useMemo(() => {
    if (!user || user.role !== 'admin') return false;
    return !user.admin_type || user.admin_type === 'super_admin' || user.admin_type === 'general_admin';
  }, [user]);

  const canSeeAnalyticsMenu = useMemo(() => {
    if (!user || user.role !== 'admin') return false;
    if (isSuperAdminOrGeneral) return true;
    return (
      normalizedPerms.includes('all') ||
      normalizedPerms.includes('super_admin_access') ||
      normalizedPerms.includes('analytics-reports') ||
      normalizedPerms.includes('analytics-financial')
    );
  }, [user, isSuperAdminOrGeneral, normalizedPerms]);

  const canSeeCommissionSettings = useMemo(() => {
    if (!user || user.role !== 'admin') return false;
    if (
      normalizedPerms.includes('all') ||
      normalizedPerms.includes('super_admin_access') ||
      normalizedPerms.includes('commission-settings')
    ) {
      return true;
    }
    return !user.admin_type || user.admin_type === 'super_admin';
  }, [user, normalizedPerms]);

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
      normalizedPerms.includes('all') ||
      normalizedPerms.includes('super_admin_access')
    ) {
      return {
        canSeeMenu: true,
        canSeeOverview: true,
        canSeeSeller: true,
        canSeeCustomer: true,
        canSeeSettings: true,
      };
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
      normalizedPerms.includes('all') ||
      normalizedPerms.includes('super_admin_access') ||
      normalizedPerms.includes('location:manage') ||
      normalizedPerms.includes('location-management')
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

  // Define sidebar menu categories matching the user prompt exactly
  const categories: SidebarCategory[] = useMemo(() => [
    {
      title: 'Core Analytics',
      items: [
        { key: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
        ...(canSeeAnalyticsMenu
          ? [{ key: 'analytics-reports' as AdminViewKey, label: 'Analytics & Reports', icon: BarChart3 }]
          : []),
        { key: 'activity-logs', label: 'Activity Logs', icon: ScrollText },
      ],
    },
    {
      title: 'Marketplace & E-commerce',
      items: [
        { key: 'advance-payment-settings', label: 'Advance Payment Settings', icon: CreditCard },
        {
          key: 'advance-payment-orders',
          label: 'Advance Payment Orders',
          icon: ShieldCheck,
          badge: pendingAdvanceCount > 0 ? pendingAdvanceCount : undefined,
          badgeColor: 'bg-amber-400 text-slate-900 font-bold',
        },
        { key: 'order-management', label: 'Order Management', icon: ShoppingBag },
        { key: 'manage-feed-post', label: 'Manage Feed Post', icon: MessageSquareShare },
        {
          key: 'manage-market-feed',
          label: 'Manage Market Feed',
          icon: Rss,
          badge: pendingFeedReportsCount > 0 ? pendingFeedReportsCount : undefined,
          badgeColor: 'bg-rose-500 text-white font-bold',
        },
        { key: 'special-offers', label: 'Special Offers', icon: Flame },
        {
          key: 'seller-verification',
          label: 'Seller Verification',
          icon: BadgeCheck,
          badge: pendingVerificationsCount > 0 ? pendingVerificationsCount : undefined,
          badgeColor: 'bg-amber-400 text-slate-900 font-bold',
        },
        ...(canSeeCommissionSettings
          ? [{ key: 'commission-settings' as AdminViewKey, label: 'Commission Settings', icon: Percent }]
          : []),
        { key: 'delivery-settings', label: 'Delivery Settings', icon: Truck },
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
        { key: 'manage-courier', label: 'Manage Courier', icon: Send },
        {
          key: 'confirmation-calls',
          label: 'Confirmation Calls',
          icon: PhoneCall,
          badge: liveCallsCount > 0 ? liveCallsCount : undefined,
          badgeColor: 'bg-blue-600 text-white font-black animate-pulse shadow-xs',
        },
        { key: 'category', label: 'Category', icon: FolderTree },
        { key: 'brand', label: 'Brand Settings', icon: Tag },
        { key: 'coupon', label: 'Coupon', icon: TicketPercent },
        { key: 'advertisement', label: 'Advertisement', icon: Megaphone },
        { key: 'subscription-settings', label: 'Subscription Settings', icon: Sparkles },
        { key: 'membership-settings', label: 'Membership Settings', icon: Crown },
        { key: 'manage-product', label: 'Manage Product', icon: Package },
        {
          key: 'low-stock-products',
          label: 'Low Stock Products',
          icon: AlertTriangle,
          badge: lowStockProductsCount > 0 ? lowStockProductsCount : undefined,
          badgeColor: 'bg-amber-400 text-slate-900 font-bold',
        },
        { key: 'blog-management', label: 'Blog Management', icon: BookOpen },
        { key: 'marketplace-settings', label: 'Marketplace Settings', icon: Store },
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
      ],
    },
    {
      title: 'User & Admin Management',
      items: [
        {
          key: 'manage-sellers',
          label: 'Manage Sellers',
          icon: Users,
          badge: newSellersCount > 0 ? newSellersCount : undefined,
          badgeColor: 'bg-rose-500 text-white font-black animate-pulse shadow-xs',
        },
        {
          key: 'manage-customers',
          label: 'Manage Customers',
          icon: UserCheck,
          badge: newCustomersCount > 0 ? newCustomersCount : undefined,
          badgeColor: 'bg-rose-500 text-white font-black animate-pulse shadow-xs',
        },
        { key: 'role-permission', label: 'Role & Permission', icon: ShieldCheck },
        { key: 'admin-management', label: 'Admin Management', icon: UserCog },
        { key: 'ai-moderation', label: 'AI Moderation', icon: Bot },
        { key: 'group-settings', label: 'Group Settings', icon: Users2 },
      ],
    },
    {
      title: 'Platform & System Settings',
      items: [
        {
          key: 'website-seo',
          label: 'Website & SEO',
          icon: Globe,
          subItems: [
            { key: 'seo-general-identity', label: 'General Identity', icon: Compass },
            { key: 'seo-xml-sitemap', label: 'XML Sitemap', icon: FileCode },
            { key: 'seo-robots-txt', label: 'Robots.txt Protocol', icon: ScrollText },
          ],
        },
        {
          key: 'payment-requests',
          label: 'Payment Requests',
          icon: Wallet,
          badge: pendingWithdrawalsCount > 0 ? pendingWithdrawalsCount : undefined,
          badgeColor: 'bg-amber-400 text-slate-900 font-bold',
        },
        { key: 'ip-number-api', label: 'IP Number API', icon: PhoneCall },
        { key: 'email-sms', label: 'Email & SMS', icon: Mail },
        { key: 'chat-settings', label: 'Chat Settings', icon: MessagesSquare },
        { key: 'currency-settings', label: 'Currency Settings', icon: Coins },
        { key: 'security-backup', label: 'Security & Backup', icon: ShieldAlert },
        { key: 'system-utility', label: 'System Utility', icon: Wrench },
        { key: 'maintenance-mode', label: 'Maintenance Mode', icon: AlertTriangle },
        { key: 'terms-privacy', label: 'Terms & Privacy', icon: FileCheck2 },
        {
          key: 'social-footer',
          label: 'Social & Footer',
          icon: Share2,
          subItems: [
            { key: 'slider-settings', label: 'Slider Settings', icon: Sliders },
            { key: 'social-footer-links', label: 'Social & Footer Links', icon: Share2 },
          ],
        },
        { key: 'file-manager', label: 'File Manager', icon: FolderOpen },
        { key: 'database-management', label: 'Database Management', icon: Database },
        { key: 'push-notifications', label: 'Push Notification Settings', icon: BellRing },
        { key: 'review-rating', label: 'Review & Rating Settings', icon: Star },
        { key: 'spam-protection', label: 'Spam Protection & Auto Ban', icon: Ban },
        { key: 'support-tickets', label: 'Support Ticket', icon: Ticket },
        { key: 'contact-support', label: 'Contact & Support', icon: HelpCircle },
      ],
    },
  ], [canSeeAnalyticsMenu, canSeeCommissionSettings, levelPermissions, locationPermissions, pendingVerificationsCount, newSellersCount, newCustomersCount, liveCallsCount, pendingAdvanceCount, pendingWithdrawalsCount, pendingFeedReportsCount, lowStockProductsCount]);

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
              placeholder="Search 35+ settings..."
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
  const { dashboardLogoUrl } = useSiteBranding();
  const [logoError, setLogoError] = React.useState(false);

  React.useEffect(() => {
    setLogoError(false);
  }, [dashboardLogoUrl]);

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
                Admin
              </span>
            </div>
            <p className="text-[11px] text-teal-100 font-medium truncate">
              Super Admin Control Hub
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
                  Admin
                </span>
              </div>
              <p className="text-[11px] text-teal-100 font-medium truncate">
                Super Admin Control Hub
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

