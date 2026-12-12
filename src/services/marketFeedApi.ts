import { secureFetch } from './authApi';
import type {
  DiscoverProductItem,
  FeedNotificationItem,
  ProfileConnectionItem,
  RankedFeedResponse,
} from '../types/marketplace';
import type { UnjoinedGroupItem } from '../components/DiscoverGroupsCarousel';

export type FeedStreamFilter = 'all' | 'sellers' | 'community' | 'own' | 'saved';

export function getGuestSessionId(): string {
  if (typeof window === 'undefined') return 'guest';
  try {
    const key = 'armarket_feed_guest_sid';
    let val = sessionStorage.getItem(key);
    if (!val) {
      val = `gs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(key, val);
    }
    return val;
  } catch {
    return 'guest';
  }
}

export const marketFeedApi = {
  async fetchRankedFeed(params: {
    filter?: FeedStreamFilter;
    tag?: string | null;
    search?: string;
    cursor?: string | null;
    limit?: number;
    userId?: string | null;
  }): Promise<RankedFeedResponse | null> {
    const query = new URLSearchParams();
    if (params.filter) query.set('filter', params.filter);
    if (params.tag) query.set('tag', params.tag);
    if (params.search && params.search.trim()) query.set('search', params.search.trim());
    if (params.cursor) query.set('cursor', params.cursor);
    query.set('limit', String(params.limit || 10));

    const headers: Record<string, string> = {
      'x-guest-session-id': getGuestSessionId(),
    };
    if (params.userId) headers['x-user-id'] = params.userId;

    try {
      const res = await fetch(`/api/market-feed?${query.toString()}`, {
        cache: 'no-store',
        credentials: 'include',
        headers,
      });
      if (!res.ok) {
        return null;
      }
      const json = await res.json().catch(() => null);
      if (!json?.success || !Array.isArray(json.posts)) {
        return null;
      }
      return json as RankedFeedResponse;
    } catch {
      return null;
    }
  },

  async fetchDiscoverProducts(limit = 12): Promise<DiscoverProductItem[]> {
    try {
      const res = await fetch(`/api/market-feed/discover-products?limit=${limit}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return [];
      const json = await res.json().catch(() => null);
      return json?.success && Array.isArray(json.products) ? json.products : [];
    } catch {
      return [];
    }
  },

  async fetchDiscoverGroups(): Promise<UnjoinedGroupItem[]> {
    try {
      const res = await fetch('/api/market-feed/discover-groups', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return [];
      const json = await res.json().catch(() => null);
      return json?.success && Array.isArray(json.groups) ? json.groups : [];
    } catch {
      return [];
    }
  },

  async trackSignals(payload: {
    impressions?: string[];
    signalType?: string;
    signalKey?: string;
    weight?: number;
    userId?: string;
  }): Promise<void> {
    try {
      const headers: Record<string, string> = {
        'x-guest-session-id': getGuestSessionId(),
      };
      if (payload.userId) headers['x-user-id'] = payload.userId;
      await secureFetch('/api/market-feed/track', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          impressions: payload.impressions,
          signalType: payload.signalType,
          signalKey: payload.signalKey,
          weight: payload.weight,
        }),
      });
    } catch {
      // Telemetry failures never block UI
    }
  },

  async toggleLike(postId: string, userId?: string): Promise<{ success: boolean; liked?: boolean; likesCount?: number }> {
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(postId)}/react`, {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) return { success: false };
      return {
        success: true,
        liked: Boolean(json.liked),
        likesCount: typeof json.likes_count === 'number' ? json.likes_count : undefined,
      };
    } catch {
      return { success: false };
    }
  },

  async toggleSave(postId: string, userId?: string): Promise<{ success: boolean; saved?: boolean }> {
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(postId)}/save`, {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) return { success: false };
      return { success: true, saved: Boolean(json.saved) };
    } catch {
      return { success: false };
    }
  },

  async recordShare(postId: string, userId?: string): Promise<{ success: boolean; sharesCount?: number }> {
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(postId)}/share`, {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) return { success: false };
      return {
        success: true,
        sharesCount: typeof json.shares_count === 'number' ? json.shares_count : undefined,
      };
    } catch {
      return { success: false };
    }
  },

  async hidePost(postId: string, userId?: string): Promise<boolean> {
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(postId)}/hide`, {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
      });
      const json = await res.json().catch(() => ({}));
      return Boolean(res.ok && json.success);
    } catch {
      return false;
    }
  },

  async followUser(targetId: string, userId?: string): Promise<{ success: boolean; following?: any[]; error?: string }> {
    try {
      const res = await secureFetch('/api/user/following', {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
        body: JSON.stringify({ targetId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        return { success: false, error: json.error || 'Failed to follow user.' };
      }
      return { success: true, following: json.following || [] };
    } catch {
      return { success: false, error: 'Network error updating follow status.' };
    }
  },

  async unfollowUser(targetId: string, userId?: string): Promise<{ success: boolean; following?: any[]; error?: string }> {
    try {
      const res = await secureFetch(`/api/user/following/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: userId ? { 'x-user-id': userId } : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        return { success: false, error: json.error || 'Failed to unfollow user.' };
      }
      return { success: true, following: json.following || [] };
    } catch {
      return { success: false, error: 'Network error updating follow status.' };
    }
  },

  async fetchProfileConnections(targetUserId: string): Promise<{
    success: boolean;
    user?: {
      id: string;
      name: string;
      store_name?: string;
      avatar?: string;
      role: string;
      business_type?: string;
      location?: string;
    };
    followers: ProfileConnectionItem[];
    following: ProfileConnectionItem[];
    stats?: { followersCount: number; followingCount: number; postsCount: number; profileViewsCount?: number };
    isFollowing?: boolean;
  }> {
    try {
      const res = await fetch(`/api/profile/${encodeURIComponent(targetUserId)}?trackView=0`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return { success: false, followers: [], following: [] };
      const json = await res.json().catch(() => ({}));
      if (!json.success) return { success: false, followers: [], following: [] };
      return {
        success: true,
        user: json.user,
        followers: Array.isArray(json.followers) ? json.followers : [],
        following: Array.isArray(json.following) ? json.following : [],
        stats: json.stats,
        isFollowing: Boolean(json.isFollowing),
      };
    } catch {
      return { success: false, followers: [], following: [] };
    }
  },

  async fetchSidebarSummary(userId?: string | null): Promise<{
    followersCount: number;
    followingCount: number;
    profileViewsCount: number;
    postImpressionsCount: number;
    savedItemsCount: number;
    joinedGroupsCount: number;
    topPost: {
      id: string;
      title: string;
      preview: string;
      likesCount: number;
      commentsCount: number;
      sharesCount: number;
      viewsCount: number;
    } | null;
  } | null> {
    try {
      const headers: Record<string, string> = {};
      if (userId) headers['x-user-id'] = userId;
      const res = await fetch('/api/market-feed/sidebar-summary', {
        cache: 'no-store',
        credentials: 'include',
        headers,
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      if (!json?.success || !json.summary) return null;
      return json.summary;
    } catch {
      return null;
    }
  },

  async fetchMarketTrends(limit = 6): Promise<Array<{ tag: string; label: string; postsCount: number }> | null> {
    try {
      const res = await fetch(`/api/market-feed/trends?limit=${limit}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      if (!json?.success || !Array.isArray(json.trends)) return null;
      return json.trends;
    } catch {
      return null;
    }
  },

  async fetchFeedNotifications(params?: {
    cursor?: string | null;
    limit?: number;
    unreadOnly?: boolean;
  }): Promise<{
    notifications: FeedNotificationItem[];
    unreadCount: number;
    nextCursor: string | null;
    hasMore: boolean;
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.cursor) query.set('cursor', params.cursor);
      if (params?.limit) query.set('limit', String(params.limit));
      if (params?.unreadOnly) query.set('unreadOnly', 'true');
      const qs = query.toString();
      const res = await secureFetch(`/api/market-feed/notifications${qs ? `?${qs}` : ''}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        return { notifications: [], unreadCount: 0, nextCursor: null, hasMore: false };
      }
      const json = await res.json().catch(() => ({}));
      return {
        notifications: Array.isArray(json.notifications) ? json.notifications : [],
        unreadCount: Number(json.unreadCount || 0),
        nextCursor: json.nextCursor || null,
        hasMore: Boolean(json.hasMore),
      };
    } catch {
      return { notifications: [], unreadCount: 0, nextCursor: null, hasMore: false };
    }
  },

  async fetchFeedUnreadCount(): Promise<number> {
    try {
      const res = await secureFetch('/api/market-feed/notifications/unread-count', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) return 0;
      const json = await res.json().catch(() => ({}));
      return Number(json.unreadCount || 0);
    } catch {
      return 0;
    }
  },

  async markFeedNotificationRead(id: string): Promise<{ updated: boolean; unreadCount: number }> {
    try {
      const res = await secureFetch(`/api/market-feed/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
      });
      if (!res.ok) return { updated: false, unreadCount: 0 };
      const json = await res.json().catch(() => ({}));
      return {
        updated: Boolean(json.updated),
        unreadCount: Number(json.unreadCount || 0),
      };
    } catch {
      return { updated: false, unreadCount: 0 };
    }
  },

  async markAllFeedNotificationsRead(): Promise<{ updatedCount: number; unreadCount: number }> {
    try {
      const res = await secureFetch('/api/market-feed/notifications/read-all', {
        method: 'POST',
      });
      if (!res.ok) return { updatedCount: 0, unreadCount: 0 };
      const json = await res.json().catch(() => ({}));
      return {
        updatedCount: Number(json.updatedCount || 0),
        unreadCount: 0,
      };
    } catch {
      return { updatedCount: 0, unreadCount: 0 };
    }
  },
};
