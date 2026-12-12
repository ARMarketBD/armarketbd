import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell,
  CheckCheck,
  ThumbsUp,
  MessageSquare,
  Share2,
  UserPlus,
  BarChart3,
  Users,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';
import type { FeedNotificationItem } from '../types/marketplace';
import { marketFeedApi } from '../services/marketFeedApi';
import { OptimizedImage } from './OptimizedImage';

interface MarketFeedNotificationBellProps {
  userId?: string | null;
  onSelectNotification: (notification: FeedNotificationItem) => void;
  onOpenAuth?: () => void;
}

function formatNotifTime(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function getEventIcon(eventType: FeedNotificationItem['eventType']) {
  switch (eventType) {
    case 'like':
      return <ThumbsUp className="w-3.5 h-3.5 text-[#008080]" />;
    case 'comment':
    case 'reply':
      return <MessageSquare className="w-3.5 h-3.5 text-sky-600" />;
    case 'share':
      return <Share2 className="w-3.5 h-3.5 text-indigo-600" />;
    case 'follow':
      return <UserPlus className="w-3.5 h-3.5 text-emerald-600" />;
    case 'poll_vote':
    case 'poll_ended_creator':
    case 'poll_ended_voter':
      return <BarChart3 className="w-3.5 h-3.5 text-[#008080]" />;
    case 'group_post_interaction':
    case 'group_activity':
      return <Users className="w-3.5 h-3.5 text-amber-600" />;
    default:
      return <Bell className="w-3.5 h-3.5 text-[#008080]" />;
  }
}

export const MarketFeedNotificationBell: React.FC<MarketFeedNotificationBellProps> = ({
  userId,
  onSelectNotification,
  onOpenAuth,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<FeedNotificationItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const refreshUnread = useCallback(async () => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }
    const count = await marketFeedApi.fetchFeedUnreadCount();
    setUnreadCount(count);
  }, [userId]);

  const loadNotifications = useCallback(
    async (cursor?: string | null) => {
      if (!userId) return;
      if (cursor) setIsLoadingMore(true);
      else setIsLoading(true);

      try {
        const res = await marketFeedApi.fetchFeedNotifications({
          cursor: cursor || null,
          limit: 12,
        });
        setUnreadCount(res.unreadCount);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
        setNotifications((prev) =>
          cursor ? [...prev, ...res.notifications] : res.notifications
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    refreshUnread();
    const interval = window.setInterval(refreshUnread, 15000);
    return () => window.clearInterval(interval);
  }, [userId, refreshUnread]);

  useEffect(() => {
    if (isOpen && userId) {
      loadNotifications(null);
    }
  }, [isOpen, userId, loadNotifications]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  const handleNotificationClick = async (item: FeedNotificationItem) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      const res = await marketFeedApi.markFeedNotificationRead(item.id);
      setUnreadCount(res.unreadCount);
    }
    setIsOpen(false);
    onSelectNotification(item);
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await marketFeedApi.markAllFeedNotificationsRead();
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-label="Market Feed Notifications"
        aria-expanded={isOpen}
        onClick={() => {
          if (!userId) {
            onOpenAuth?.();
            return;
          }
          setIsOpen((prev) => !prev);
        }}
        className={`relative h-8 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
          isOpen
            ? 'bg-[#008080] text-white border-[#008080]'
            : 'bg-white text-slate-700 border-slate-200 hover:border-[#008080]/50 hover:text-[#008080]'
        }`}
        title="Market Feed Notifications"
      >
        <Bell className="w-3.5 h-3.5" />
        <span className="hidden md:inline">Feed Alerts</span>
        {unreadCount > 0 && (
          <span
            data-testid="market-feed-notif-badge"
            className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
              isOpen ? 'bg-white text-[#008080]' : 'bg-[#008080] text-white'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Market Feed Notification Center"
          className="absolute right-0 mt-2 w-[320px] sm:w-[370px] bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden"
        >
          {/* Dropdown Header */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
            <div>
              <h4 className="text-xs font-extrabold text-slate-900">
                Market Feed Notifications
              </h4>
              <p className="text-[10px] text-slate-500">
                Likes, comments, shares, polls, follows &amp; groups
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008080] hover:underline cursor-pointer px-1.5 py-0.5 rounded"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setIsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Notification Items List */}
          <div className="max-h-[380px] overflow-y-auto custom-scrollbar divide-y divide-slate-100">
            {isLoading && notifications.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-[#008080]" />
                <span>Loading Market Feed alerts...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-10 px-6 text-center space-y-1.5">
                <div className="w-10 h-10 rounded-full bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-slate-700">No Market Feed notifications yet</p>
                <p className="text-[11px] text-slate-400">
                  Interactions on your posts, polls, followers, and groups appear here.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNotificationClick(item)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                    item.isRead
                      ? 'bg-white hover:bg-slate-50'
                      : 'bg-teal-50/45 hover:bg-teal-50/75'
                  }`}
                >
                  <div className="relative shrink-0 mt-0.5">
                    {item.actorAvatar ? (
                      <OptimizedImage
                        src={item.actorAvatar}
                        alt={item.actorName || 'Activity'}
                        sizes="36px"
                        className="w-9 h-9 rounded-full object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-teal-50 border border-teal-200/70 flex items-center justify-center">
                        {getEventIcon(item.eventType)}
                      </div>
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                      {getEventIcon(item.eventType)}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] truncate ${
                          item.isRead
                            ? 'font-semibold text-slate-800'
                            : 'font-extrabold text-slate-900'
                        }`}
                      >
                        {item.title}
                      </span>
                      {!item.isRead && (
                        <span className="w-2 h-2 rounded-full bg-[#008080] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-snug">
                      {item.body}
                    </p>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      {formatNotifTime(item.createdAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Load More Footer */}
          {hasMore && nextCursor && (
            <div className="p-2.5 border-t border-slate-100 bg-slate-50/70 text-center">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => loadNotifications(nextCursor)}
                className="w-full py-1.5 rounded-xl text-[11px] font-bold text-[#008080] hover:bg-teal-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLoadingMore ? 'Loading more...' : 'Load older notifications'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
