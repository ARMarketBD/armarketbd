import { secureFetch } from './authApi';
import type { MarketFeedPoll } from '../types/marketplace';

export type FeedReportType = 'post' | 'comment';
export type FeedReportStatus = 'pending' | 'resolved' | 'dismissed' | 'escalated';
export type FeedContentStatus = 'published' | 'removed' | 'suspended' | 'deleted';

export type FeedModerationAction =
  | 'view_content'
  | 'remove_content'
  | 'restore_content'
  | 'send_warning'
  | 'restrict_user'
  | 'suspend_user'
  | 'unsuspend_user'
  | 'ban_user'
  | 'unban_user'
  | 'suspend_content'
  | 'delete_permanently'
  | 'dismiss_report'
  | 'mark_resolved'
  | 'escalate_report';

export const MARKET_FEED_REPORT_REASONS = [
  'Spam or Scam Content',
  'Counterfeit or Illegal Products',
  'Harassment or Hate Speech',
  'Impersonation or False Identity',
  'Other Violation of Community Guidelines',
] as const;

export interface FeedReportActionHistory {
  id: string;
  action: string;
  label: string;
  note?: string;
  admin_id: string;
  admin_name: string;
  created_at: string;
}

export interface FeedReportRecord {
  id: string;
  report_type: FeedReportType;
  reason: string;
  details: string;
  status: FeedReportStatus;
  reporter_user_id: string | null;
  reporter_name: string;
  reporter_phone: string;
  reporter_email: string;
  reported_user_id: string | null;
  reported_name: string;
  reported_phone: string;
  reported_email: string;
  post_id: string;
  comment_id: string | null;
  content_title: string;
  content_snapshot: string;
  content_media: string[];
  content_status: FeedContentStatus;
  last_action: string | null;
  admin_notes: string;
  escalation_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  action_history: FeedReportActionHistory[];
  created_at: string;
  updated_at: string;
  reported_user_state?: {
    exists: boolean;
    role?: string;
    is_locked: boolean;
    is_suspended: boolean;
    is_banned: boolean;
    feed_restricted: boolean;
    warnings_count: number;
  };
}

export interface FeedReportCounts {
  total: number;
  postTotal: number;
  commentTotal: number;
  postPending: number;
  commentPending: number;
  escalated: number;
  resolved: number;
  dismissed: number;
}

export interface PersistedFeedComment {
  id: string;
  post_id: string;
  user_id?: string | null;
  author_name: string;
  author_role?: string;
  author_avatar?: string;
  author_phone?: string;
  author_email?: string;
  content: string;
  status: 'published' | 'removed' | 'suspended';
  created_at: string;
  updated_at: string;
}

export interface PublicFeedModerationState {
  hiddenPostIds: string[];
  hiddenCommentIds: string[];
  commentsByPost: Record<string, PersistedFeedComment[]>;
}

export interface SubmitMarketFeedReportPayload {
  report_type: FeedReportType;
  post_id: string;
  comment_id?: string | null;
  reason: string;
  details?: string;
  reported_user_id?: string;
  reported_name?: string;
  reported_phone?: string;
  reported_email?: string;
  content_title?: string;
  content_snapshot?: string;
  content_media?: string[];
}

export const marketFeedReportApi = {
  async submitReport(
    payload: SubmitMarketFeedReportPayload,
    userId?: string
  ): Promise<{ success: boolean; report?: FeedReportRecord; message?: string; error?: string }> {
    try {
      const res = await secureFetch('/api/user/market-feed-reports', {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to submit report.' };
      }
      return {
        success: true,
        report: json.report,
        message: json.message || 'Report submitted successfully.',
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error submitting report.' };
    }
  },

  async createComment(
    postId: string,
    content: string,
    userId?: string
  ): Promise<{
    success: boolean;
    comment?: PersistedFeedComment;
    error?: string;
    code?: string;
  }> {
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(postId)}/comments`, {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
        body: JSON.stringify({ content }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: json.error || 'Failed to post comment.',
          code: json.code,
        };
      }
      return { success: true, comment: json.comment };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error posting comment.' };
    }
  },

  async deleteComment(
    postId: string,
    commentId: string,
    userId?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await secureFetch(
        `/api/user/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
        {
          method: 'DELETE',
          headers: userId ? { 'x-user-id': userId } : undefined,
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to delete comment.' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to delete comment.' };
    }
  },

  async voteOnPoll(
    postId: string,
    optionId: string,
    userId?: string
  ): Promise<{
    success: boolean;
    poll?: MarketFeedPoll;
    error?: string;
    code?: string;
  }> {
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(postId)}/poll-vote`, {
        method: 'POST',
        headers: userId ? { 'x-user-id': userId } : undefined,
        body: JSON.stringify({ optionId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: json.error || 'Failed to submit poll vote.',
          code: json.code,
        };
      }
      return {
        success: true,
        poll: json.poll,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Network error submitting poll vote.',
      };
    }
  },

  async fetchPublicModerationState(): Promise<PublicFeedModerationState | null> {
    try {
      const res = await fetch('/api/market-feed/moderation-state', {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) return null;
      const json = await res.json().catch(() => null);
      if (!json?.success) return null;
      return {
        hiddenPostIds: Array.isArray(json.hiddenPostIds) ? json.hiddenPostIds : [],
        hiddenCommentIds: Array.isArray(json.hiddenCommentIds) ? json.hiddenCommentIds : [],
        commentsByPost: json.commentsByPost || {},
      };
    } catch {
      return null;
    }
  },

  async listAdminReports(params?: {
    report_type?: 'all' | FeedReportType;
    status?: 'all' | FeedReportStatus;
    search?: string;
  }): Promise<{
    success: boolean;
    reports: FeedReportRecord[];
    counts: FeedReportCounts;
    error?: string;
  }> {
    try {
      const query = new URLSearchParams();
      if (params?.report_type) query.set('report_type', params.report_type);
      if (params?.status) query.set('status', params.status);
      if (params?.search) query.set('search', params.search);

      const qs = query.toString();
      const res = await secureFetch(`/api/admin/market-feed-reports${qs ? `?${qs}` : ''}`, {
        method: 'GET',
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          reports: [],
          counts: {
            total: 0,
            postTotal: 0,
            commentTotal: 0,
            postPending: 0,
            commentPending: 0,
            escalated: 0,
            resolved: 0,
            dismissed: 0,
          },
          error: json.error || 'Failed to load reports.',
        };
      }
      return {
        success: true,
        reports: Array.isArray(json.reports) ? json.reports : [],
        counts: json.counts,
      };
    } catch (err: any) {
      return {
        success: false,
        reports: [],
        counts: {
          total: 0,
          postTotal: 0,
          commentTotal: 0,
          postPending: 0,
          commentPending: 0,
          escalated: 0,
          resolved: 0,
          dismissed: 0,
        },
        error: err?.message || 'Failed to load reports.',
      };
    }
  },

  async executeAction(
    reportId: string,
    action: FeedModerationAction,
    options?: { note?: string; warningMessage?: string }
  ): Promise<{
    success: boolean;
    report?: FeedReportRecord;
    message?: string;
    targetContent?: any;
    error?: string;
  }> {
    try {
      const res = await secureFetch(
        `/api/admin/market-feed-reports/${encodeURIComponent(reportId)}/action`,
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            note: options?.note,
            warningMessage: options?.warningMessage,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to perform action.' };
      }
      return {
        success: true,
        report: json.report,
        message: json.message,
        targetContent: json.targetContent,
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to perform action.' };
    }
  },

  connectReportStream(handlers: {
    userId?: string;
    onConnected?: () => void;
    onReportCreated?: (report: FeedReportRecord) => void;
    onReportUpdated?: (report: FeedReportRecord) => void;
    onError?: () => void;
  }): () => void {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return () => {};
    }

    let uid = handlers.userId;
    if (!uid) {
      try {
        const stored =
          sessionStorage.getItem('armarket_auth_user') ||
          localStorage.getItem('armarket_auth_user');
        if (stored) uid = JSON.parse(stored)?.id;
      } catch {}
    }

    const url = uid
      ? `/api/admin/market-feed-reports/stream?uid=${encodeURIComponent(uid)}`
      : '/api/admin/market-feed-reports/stream';

    const source = new EventSource(url, { withCredentials: true });

    source.addEventListener('connected', () => {
      handlers.onConnected?.();
    });

    source.addEventListener('report:created', (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed?.report) {
          handlers.onReportCreated?.(parsed.report);
        }
      } catch {}
    });

    source.addEventListener('report:updated', (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed?.report) {
          handlers.onReportUpdated?.(parsed.report);
        }
      } catch {}
    });

    source.onerror = () => {
      handlers.onError?.();
    };

    return () => {
      source.close();
    };
  },
};
