import React, { useState, useEffect } from 'react';
import {
  Menu,
  Shield,
  Key,
  LogOut,
  ExternalLink,
  ChevronDown,
  Bell,
  CheckCheck,
  ShoppingBag,
  BadgeCheck,
  AlertTriangle,
  CreditCard,
  ArrowRight,
  MessagesSquare,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AdminViewKey } from './AdminSidebar';
import { adminApi } from '../../services/adminApi';
import { staffRbacApi } from '../../services/staffRbacApi';
import {
  canSeeSidebarModule,
  isFullAdminSubject,
  mapViewKeyToModule,
} from '../../utils/rbacCatalog';
import { Button } from '../ui/button';
import { ThemeToggle } from '../ThemeToggle';

interface AdminNotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  unread: boolean;
  category: 'order' | 'verification' | 'alert' | 'payment' | 'live_chat';
  targetView?: AdminViewKey;
  sessionId?: string;
}

interface AdminHeaderProps {
  activeView: AdminViewKey;
  onOpenMobileSidebar: () => void;
  onOpenProfileSecurity: () => void;
  onOpenMailbox?: () => void;
  onExitDashboard: () => void;
  onNavigateHome: () => void;
  onNavigateView?: (view: AdminViewKey) => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  activeView,
  onOpenMobileSidebar,
  onOpenProfileSecurity,
  onExitDashboard,
  onNavigateHome,
  onNavigateView,
}) => {
  const { user } = useAuth();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [avatarObjectUrl, setAvatarObjectUrl] = useState<string | null>(null);
  // Pure Real-Time live notifications (Zero mock/fake data)
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);

  useEffect(() => {
    let active = true;
    let createdBlob: string | null = null;
    if (!user?.photo_url) {
      setAvatarObjectUrl(null);
      return;
    }
    staffRbacApi
      .fetchProtectedImageObjectUrl(user.photo_url)
      .then((url) => {
        if (!active) {
          if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        if (url && url.startsWith('blob:')) createdBlob = url;
        setAvatarObjectUrl(url);
      })
      .catch(() => {
        if (active) setAvatarObjectUrl(null);
      });
    return () => {
      active = false;
      if (createdBlob) URL.revokeObjectURL(createdBlob);
    };
  }, [user?.photo_url]);

  const loadLiveNotifications = async () => {
    try {
      const res = await adminApi.getNotifications();
      if (res.success && res.notifications) {
        const formatted: AdminNotificationItem[] = res.notifications.map((n: any) => {
          let title = n.title;
          let description = n.description || n.message || '';

          // Normalize any legacy non-English notification text to standard English:
          // Format: "Order #[order_id] status updated to: [STATUS]"
          if (/[\u0980-\u09F2\u09F4-\u09FF]/.test(description)) {
            const orderMatch = description.match(/#([A-Za-z0-9_-]+)/);
            const orderId = orderMatch ? `#${orderMatch[1]}` : '';
            const statusMatch = description.match(/:\s*([A-Za-z0-9_]+)/);
            const status = statusMatch ? statusMatch[1].toUpperCase() : 'UPDATED';
            title = `Order Status: ${status}`;
            description = orderId
              ? `Order ${orderId} status updated to: ${status}`
              : `Order status updated to: ${status}`;
          }

          if (!title) {
            title = 'Order Status Updated';
          }

          return {
            id: n.id,
            title,
            description,
            time: n.created_at
              ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : (n.time || 'Just now'),
            unread: !(Boolean(n.read) || n.unread === false),
            category: n.category || 'order',
            targetView: (n.targetView === 'orders'
              ? 'order-management'
              : n.targetView === 'seller-withdrawals'
              ? 'payment-requests'
              : n.targetView === 'contact-support' || n.category === 'ticket'
              ? 'support-tickets'
              : n.category === 'live_chat'
              ? 'live-chat'
              : (n.targetView || 'order-management')) as AdminViewKey,
            sessionId: n.sessionId || undefined,
          };
        });

        setNotifications(formatted);
      }
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadLiveNotifications();
    const interval = setInterval(loadLiveNotifications, 3500);

    const handleSync = () => {
      loadLiveNotifications();
    };

    window.addEventListener('admin-notifications-refresh', handleSync);
    return () => {
      clearInterval(interval);
      window.removeEventListener('admin-notifications-refresh', handleSync);
    };
  }, []);

  const visibleNotifications = React.useMemo(() => {
    return notifications.filter((item) => {
      if (isFullAdminSubject(user)) return true;
      const targetMod = mapViewKeyToModule(item.targetView || '') || 'overview';
      return canSeeSidebarModule(user, targetMod);
    });
  }, [notifications, user]);

  const unreadCount = visibleNotifications.filter((n) => n.unread).length;
  const canViewActivityLogs = canSeeSidebarModule(user, 'activity-logs');
  const isFullAdmin = isFullAdminSubject(user);
  const roleBadgeLabel = isFullAdmin
    ? 'Super Admin'
    : user?.role_name || user?.designation || 'Staff';

  const handleMarkAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    await adminApi.markNotificationsRead();
    window.dispatchEvent(new CustomEvent('admin-notifications-read-all'));
  };

  const handleNotificationClick = async (item: AdminNotificationItem) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
    );
    setNotificationOpen(false);
    await adminApi.markNotificationsRead(item.id);
    window.dispatchEvent(
      new CustomEvent('admin-notification-read-single', {
        detail: {
          id: item.id,
          targetView: item.targetView,
          category: item.category,
          sessionId: item.sessionId,
        },
      })
    );
    if (item.category === 'live_chat' || item.targetView === 'live-chat') {
      if (item.sessionId) {
        window.dispatchEvent(
          new CustomEvent('open-live-chat-session', {
            detail: { sessionId: item.sessionId },
          })
        );
      }
      onNavigateView?.('live-chat');
      return;
    }
    if (item.targetView && onNavigateView) {
      onNavigateView(item.targetView);
    } else if (onNavigateView) {
      onNavigateView('seller-verification');
    }
  };

  // Helper to format breadcrumb from active view key
  const formatBreadcrumb = (key: AdminViewKey): { category: string; page: string } => {
    switch (key) {
      case 'overview':
        return { category: 'Core Analytics', page: 'Dashboard Overview' };
      case 'analytics-reports':
        return { category: 'Core Analytics', page: 'Analytics & Reports' };
      case 'activity-logs':
        return { category: 'Core Analytics', page: 'Activity Logs' };

      case 'advance-payment':
        return { category: 'Marketplace & E-commerce', page: 'Advance Payment' };
      case 'order-management':
        return { category: 'Marketplace & E-commerce', page: 'Order Management' };
      case 'manage-feed-post':
        return { category: 'Marketplace & E-commerce', page: 'Manage Feed Post' };
      case 'manage-market-feed':
        return { category: 'Marketplace & E-commerce', page: 'Manage Market Feed' };
      case 'special-offers':
        return { category: 'Marketplace & E-commerce', page: 'Special Offers' };
      case 'seller-verification':
        return { category: 'Marketplace & E-commerce', page: 'Seller Verification' };
      case 'commission-settings':
        return { category: 'Marketplace & E-commerce', page: 'Commission Settings' };
      case 'delivery-settings':
        return { category: 'Marketplace & E-commerce', page: 'Delivery Settings' };
      case 'location-management':
      case 'location-management-countries':
        return { category: 'Marketplace & E-commerce', page: 'Location Management / Country' };
      case 'location-management-districts':
        return { category: 'Marketplace & E-commerce', page: 'Location Management / District' };
      case 'location-management-thanas':
        return { category: 'Marketplace & E-commerce', page: 'Location Management / Thana' };
      case 'location-management-display':
        return { category: 'Marketplace & E-commerce', page: 'Location Management / Display Settings' };
      case 'manage-courier':
        return { category: 'Marketplace & E-commerce', page: 'Manage Courier' };
      case 'confirmation-calls':
        return { category: 'Marketplace & E-commerce', page: 'Confirmation Calls' };
      case 'category':
        return { category: 'Marketplace & E-commerce', page: 'Category Management' };
      case 'brand':
        return { category: 'Marketplace & E-commerce', page: 'Brand Management' };
      case 'coupon':
        return { category: 'Marketplace & E-commerce', page: 'Coupon Management' };
      case 'manage-product':
        return { category: 'Marketplace & E-commerce', page: 'Manage Product' };
      case 'low-stock-products':
        return { category: 'Marketplace & E-commerce', page: 'Low Stock Products' };
      case 'blog-management':
        return { category: 'Marketplace & E-commerce', page: 'Blog Management' };
      case 'marketplace-settings':
        return { category: 'Marketplace & E-commerce', page: 'Marketplace Settings' };
      case 'level-management':
        return { category: 'Marketplace & E-commerce', page: 'Level Management Overview' };
      case 'level-management-seller':
        return { category: 'Marketplace & E-commerce', page: 'Level Management / Seller Level' };
      case 'level-management-customer':
        return { category: 'Marketplace & E-commerce', page: 'Level Management / Customer Level' };
      case 'level-management-settings':
        return { category: 'Marketplace & E-commerce', page: 'Level Management / Level Setting' };
      case 'seller-deduction-management':
      case 'seller-deduction-dashboard':
        return { category: 'Marketplace & E-commerce', page: 'Seller Deduction Management / Dashboard' };
      case 'seller-deduction-auto':
        return { category: 'Marketplace & E-commerce', page: 'Seller Deduction Management / Automatic Settings' };
      case 'seller-deduction-manual':
        return { category: 'Marketplace & E-commerce', page: 'Seller Deduction Management / Manual Penalty' };
      case 'seller-deduction-records':
        return { category: 'Marketplace & E-commerce', page: 'Seller Deduction Management / Seller Records' };
      case 'seller-deduction-history':
        return { category: 'Marketplace & E-commerce', page: 'Seller Deduction Management / Deduction History' };
      case 'seller-deduction-invoices':
        return { category: 'Marketplace & E-commerce', page: 'Seller Deduction Management / Deduction Invoices' };

      case 'manage-sellers':
        return { category: 'User & Admin Management', page: 'Manage Sellers' };
      case 'manage-customers':
        return { category: 'User & Admin Management', page: 'Manage Customers' };
      case 'role-permission':
        return { category: 'User & Admin Management', page: 'Roles & Permissions' };
      case 'admin-management':
        return { category: 'User & Admin Management', page: 'Staff Management' };

      case 'website-seo':
      case 'seo-general-identity':
        return { category: 'Platform & System Settings', page: 'Website & SEO / General Identity' };
      case 'seo-xml-sitemap':
        return { category: 'Platform & System Settings', page: 'Website & SEO / XML Sitemap' };
      case 'seo-robots-txt':
        return { category: 'Platform & System Settings', page: 'Website & SEO / Robots.txt Protocol' };

      case 'payment-requests':
      case 'seller-withdrawals':
        return { category: 'Platform & System Settings', page: 'Payment Requests' };
      case 'ip-number-api':
        return { category: 'Platform & System Settings', page: 'IP Number API' };
      case 'live-chat':
        return { category: 'Support & Live Chat', page: 'Live Chat' };
      case 'chat-settings':
        return { category: 'Platform & System Settings', page: 'Chat Settings' };
      case 'social-footer':
      case 'social-footer-links':
        return { category: 'Platform & System Settings', page: 'Social & Footer Links' };
      case 'slider-settings':
        return { category: 'Platform & System Settings', page: 'Slider Settings' };
      case 'review-rating':
        return { category: 'Platform & System Settings', page: 'Review & Rating Settings' };
      case 'support-tickets':
        return { category: 'Platform & System Settings', page: 'Support Ticket' };
      case 'communication-settings':
      case 'communication-sms':
        return { category: 'Platform & System Settings', page: 'Communication Settings / SMS Gateway' };
      case 'communication-email':
        return { category: 'Platform & System Settings', page: 'Communication Settings / Email Gateway' };
      case 'communication-logs':
        return { category: 'Platform & System Settings', page: 'Communication Settings / Logs' };
      default:
        return { category: 'Admin Panel', page: 'Dashboard Overview' };
    }
  };

  const breadcrumb = formatBreadcrumb(activeView);

  return (
    <header className="sticky top-0 z-30 h-16 bg-card border-b border-border px-4 sm:px-6 flex items-center justify-between shadow-xs">
      {/* Left: Mobile Toggle & Breadcrumb */}
      <div className="flex items-center gap-3">
        <Button
          type="button"
          onClick={onOpenMobileSidebar}
          variant="ghost" size="icon" aria-label="Open menu" className="-ml-2 lg:hidden"
          title="Open menu"
        >
          <Menu />
        </Button>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground font-medium hidden sm:inline">{breadcrumb.category}</span>
          <span className="text-muted-foreground hidden sm:inline">/</span>
          <h1 className="font-bold text-foreground text-sm tracking-tight truncate max-w-[200px] sm:max-w-none">
            {breadcrumb.page}
          </h1>
        </div>
      </div>

      {/* Right: Notification Bell & Admin Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        <ThemeToggle />

        {/* Notification Bell Button & Dropdown Panel */}
        <div className="relative">
          <Button
            type="button"
            onClick={() => {
              setNotificationOpen(!notificationOpen);
              setProfileDropdownOpen(false);
            }}
            variant="outline"
            title="System & Marketplace Notifications"
            aria-label="View notifications"
          >
            <Bell data-icon="inline-start" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-destructive text-destructive-foreground font-black text-[9px] shadow-xs">
                <span className="absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75 animate-ping" />
                <span className="relative z-10">{unreadCount}</span>
              </span>
            )}
          </Button>

          {/* Notification Popover Panel */}
          {notificationOpen && (
            <>
              <div
                onClick={() => setNotificationOpen(false)}
                className="fixed inset-0 z-40"
              />
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-card rounded-2xl shadow-2xl border border-border z-50 animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
                {/* Panel Header */}
                <div className="px-4 py-3 bg-card border-b border-border flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-black text-foreground uppercase tracking-wider font-display">
                      Notifications
                    </h3>
                    {unreadCount > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-destructive/8 text-destructive border border-destructive/30">
                        {unreadCount} Unread
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground">
                        All Read
                      </span>
                    )}
                  </div>

                  {unreadCount > 0 && (
                    <Button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      variant="link" size="sm"
                    >
                      <CheckCheck data-icon="inline-start" />
                      <span>Mark all as read</span>
                    </Button>
                  )}
                </div>

                {/* Notification Items List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-border scrollbar-thin scrollbar-thumb-slate-200">
                  {visibleNotifications.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      No notifications at this time
                    </div>
                  ) : (
                    visibleNotifications.map((item) => {
                      return (
                        <div
                          key={item.id}
                          onClick={() => handleNotificationClick(item)}
                          className={`p-3 sm:p-3.5 transition-colors cursor-pointer flex items-start gap-3 hover:bg-muted ${
                            item.unread ? 'bg-primary/5' : 'bg-card'
                          }`}
                        >
                          {/* Category Icon */}
                          <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center mt-0.5 ${
                            item.category === 'live_chat'
                              ? 'bg-primary/10 text-primary border border-primary/30'
                              : item.category === 'verification'
                              ? 'bg-warning/8 text-warning border border-warning/30'
                              : item.category === 'order'
                              ? 'bg-info/8 text-info border border-info/30'
                              : item.category === 'payment'
                              ? 'bg-success/8 text-success border border-success/30'
                              : 'bg-destructive/8 text-destructive border border-destructive/30'
                          }`}>
                            {item.category === 'live_chat' && <MessagesSquare className="w-4 h-4" />}
                            {item.category === 'verification' && <BadgeCheck className="w-4 h-4" />}
                            {item.category === 'order' && <ShoppingBag className="w-4 h-4" />}
                            {item.category === 'payment' && <CreditCard className="w-4 h-4" />}
                            {item.category === 'alert' && <AlertTriangle className="w-4 h-4" />}
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <h4 className={`text-xs font-bold truncate ${item.unread ? 'text-foreground' : 'text-foreground'}`}>
                                {item.title}
                              </h4>
                              <span className="text-[10px] text-muted-foreground shrink-0 font-medium">
                                {item.time}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                              {item.description}
                            </p>
                          </div>

                          {/* Unread Dot Indicator */}
                          {item.unread && (
                            <span className="w-2 h-2 rounded-full bg-primary shrink-0 mt-2" />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Panel Footer: View All Notifications */}
                {canViewActivityLogs && (
                  <div className="p-2.5 bg-muted border-t border-border flex items-center justify-center">
                    <Button
                      type="button"
                      onClick={() => {
                        setNotificationOpen(false);
                        if (onNavigateView) {
                          onNavigateView('activity-logs');
                        }
                      }}
                      variant="ghost" size="sm"
                    >
                      <span>View All Notifications</span>
                      <ArrowRight data-icon="inline-end" />
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Admin Account Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
            className="flex items-center gap-2 p-1 sm:p-1.5 rounded-xl hover:bg-muted transition-colors cursor-pointer border border-transparent hover:border-border"
          >
            <div className="w-8 h-8 rounded-lg bg-brand text-brand-foreground/80 flex items-center justify-center font-bold text-xs shadow-xs overflow-hidden">
              {avatarObjectUrl ? (
                <img src={avatarObjectUrl} alt={user?.name || 'Staff'} className="w-full h-full object-cover" />
              ) : (
                user?.name ? user.name.charAt(0).toUpperCase() : 'A'
              )}
            </div>
            <div className="hidden md:flex flex-col text-left">
              <span className="text-xs font-semibold text-foreground leading-tight">
                {user?.name || 'AR Super Admin'}
              </span>
              <span className="text-[10px] text-muted-foreground font-mono leading-tight">
                {user?.employee_id ? `${user.employee_id} · ${user.email}` : (user?.email || 'Administrator')}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground hidden sm:block" />
          </button>

          {profileDropdownOpen && (
            <>
              <div
                onClick={() => setProfileDropdownOpen(false)}
                className="fixed inset-0 z-40"
              />
              <div className="absolute right-0 mt-2 w-64 bg-card rounded-xl shadow-xl border border-border py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                <div className="px-3.5 py-2 border-b border-border">
                  <p className="text-xs font-bold text-foreground">{user?.name || 'AR Super Admin'}</p>
                  <p className="text-[11px] text-muted-foreground font-mono truncate">{user?.email || 'Administrator'}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary/14 text-primary">
                      {roleBadgeLabel}
                    </span>
                    {user?.employee_id ? (
                      <span className="text-[10px] font-mono text-muted-foreground">{user.employee_id}</span>
                    ) : isFullAdmin ? (
                      <span className="text-[10px] text-muted-foreground">Full Access</span>
                    ) : null}
                  </div>
                </div>

                <div className="py-1">
                  <Button
                    type="button"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      onOpenProfileSecurity();
                    }}
                    variant="ghost" className="w-full justify-start"
                  >
                    <Key data-icon="inline-start" />
                    Edit Profile / Security Settings
                  </Button>

                  <Button
                    type="button"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      onNavigateHome();
                    }}
                    variant="ghost" className="w-full justify-start"
                  >
                    <ExternalLink data-icon="inline-start" />
                    Visit Marketplace Storefront
                  </Button>
                </div>

                <div className="border-t border-border pt-1">
                  <Button
                    type="button"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      onExitDashboard();
                    }}
                    variant="destructive" className="w-full justify-start"
                  >
                    <LogOut data-icon="inline-start" />
                    Exit Dashboard (Logout)
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
