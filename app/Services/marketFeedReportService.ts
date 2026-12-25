import { mapAsync } from '../Support/asyncCollections';
import crypto from 'crypto';
import type { Response } from 'express';
import { database } from '../../database/drizzle';
import { db, User } from '../Repositories/db';
import {
  validateFeedPostText,
  FeedLinkValidationContext,
  POST_RESTRICTION_ERROR,
} from '../../src/utils/feedPostValidation';
import { createFeedNotification } from './marketFeedNotificationService';
import {
  deleteFeedPostRecord,
  updatePostEngagementCounters,
} from './marketFeedSyncService';
import { invalidateFeedRankingCache, recordUserInterestSignal } from './marketFeedRankingService';

export type ReportType = 'post' | 'comment';
export type ReportStatus = 'pending' | 'resolved' | 'dismissed' | 'escalated';
export type ContentModerationStatus = 'published' | 'removed' | 'suspended' | 'deleted';

export type ModerationActionName =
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

export const REPORT_REASONS = [
  'Spam or Scam Content',
  'Counterfeit or Illegal Products',
  'Harassment or Hate Speech',
  'Impersonation or False Identity',
  'Other Violation of Community Guidelines',
] as const;

export interface ActionHistoryEntry {
  id: string;
  action: string;
  label: string;
  note?: string;
  admin_id: string;
  admin_name: string;
  created_at: string;
}

export interface FeedCommentRecord {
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
  moderated_at?: string | null;
  moderated_by?: string | null;
  moderation_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FeedReportRecord {
  id: string;
  report_type: ReportType;
  reason: string;
  details: string;
  status: ReportStatus;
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
  content_status: ContentModerationStatus;
  last_action: string | null;
  admin_notes: string;
  escalation_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  action_history: ActionHistoryEntry[];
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

interface SseClient {
  id: string;
  res: Response;
}

const sseClients = new Set<SseClient>();
const userStatusSseClients = new Map<string, Set<SseClient>>();
let heartbeatInterval: ReturnType<typeof setInterval> | null = null;

function ensureHeartbeatRunning() {
  if (heartbeatInterval) return;
  heartbeatInterval = setInterval(() => {
    if (sseClients.size === 0 && userStatusSseClients.size === 0) {
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
      }
      return;
    }
    for (const client of Array.from(sseClients)) {
      try {
        client.res.write(': heartbeat\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
    for (const [uid, clients] of Array.from(userStatusSseClients.entries())) {
      for (const client of Array.from(clients)) {
        try {
          client.res.write(': heartbeat\n\n');
        } catch {
          clients.delete(client);
        }
      }
      if (clients.size === 0) {
        userStatusSseClients.delete(uid);
      }
    }
  }, 25000);
}

function buildUserStatusPayload(user: User) {
  return {
    id: user.id,
    is_locked: Boolean(user.is_locked),
    lock_reason: user.lock_reason || '',
    is_suspended: Boolean(user.is_suspended),
    suspension_reason: user.suspension_reason || '',
    suspended_at: user.suspended_at || null,
    suspended_until: user.suspended_until || null,
    is_banned: Boolean(user.is_banned),
    ban_reason: user.ban_reason || '',
    banned_at: user.banned_at || null,
    feed_restricted: Boolean(user.feed_restricted),
    feed_restriction_reason: user.feed_restriction_reason || '',
  };
}

export async function subscribeUserStatusSseClient(userId: string, res: Response): Promise<() => void> {
  const clientId = `usst_${crypto.randomUUID()}`;
  const client: SseClient = { id: clientId, res };

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof (res as any).flushHeaders === 'function') {
    (res as any).flushHeaders();
  }

  let clients = userStatusSseClients.get(userId);
  if (!clients) {
    clients = new Set<SseClient>();
    userStatusSseClients.set(userId, clients);
  }
  clients.add(client);
  ensureHeartbeatRunning();

  const currentUser = await db.findUserById(userId);
  try {
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        clientId,
        timestamp: new Date().toISOString(),
      })}\n\n`
    );
    if (currentUser) {
      res.write(
        `event: user:status\ndata: ${JSON.stringify(buildUserStatusPayload(currentUser))}\n\n`
      );
    }
  } catch {
    clients.delete(client);
  }

  return () => {
    const existing = userStatusSseClients.get(userId);
    if (existing) {
      existing.delete(client);
      if (existing.size === 0) {
        userStatusSseClients.delete(userId);
      }
    }
  };
}

export async function broadcastUserStatus(userId: string): Promise<void> {
  const clients = userStatusSseClients.get(userId);
  if (!clients || clients.size === 0) return;
  const user = await db.findUserById(userId);
  if (!user) return;
  const serialized = `event: user:status\ndata: ${JSON.stringify(buildUserStatusPayload(user))}\n\n`;
  for (const client of Array.from(clients)) {
    try {
      client.res.write(serialized);
    } catch {
      clients.delete(client);
    }
  }
  if (clients.size === 0) {
    userStatusSseClients.delete(userId);
  }
}

export async function publishUserStatusEvent(
  userId: string,
  extraPayload?: Record<string, any>
): Promise<void> {
  const clients = userStatusSseClients.get(userId);
  if (!clients || clients.size === 0) return;
  const user = await db.findUserById(userId);
  const basePayload = user
    ? buildUserStatusPayload(user)
    : { user_id: userId, is_banned: true, is_suspended: false };
  const payload = extraPayload ? { ...basePayload, ...extraPayload } : basePayload;
  const serialized = `event: user:status\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of Array.from(clients)) {
    try {
      client.res.write(serialized);
    } catch {
      clients.delete(client);
    }
  }
  if (clients.size === 0) {
    userStatusSseClients.delete(userId);
  }
}

export function subscribeReportSseClient(res: Response): () => void {
  const clientId = `sse_${crypto.randomUUID()}`;
  const client: SseClient = { id: clientId, res };

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof (res as any).flushHeaders === 'function') {
    (res as any).flushHeaders();
  }

  sseClients.add(client);
  ensureHeartbeatRunning();

  try {
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        clientId,
        timestamp: new Date().toISOString(),
      })}\n\n`
    );
  } catch {
    sseClients.delete(client);
  }

  return () => {
    sseClients.delete(client);
  };
}

export function broadcastReportSseEvent(
  eventName: 'report:created' | 'report:updated' | 'content:moderated',
  payload: unknown
): void {
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of Array.from(sseClients)) {
    try {
      client.res.write(serialized);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function getActiveSseClientCount(): number {
  return sseClients.size;
}

function safeJsonParse<T>(raw: any, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function resolveUserByIdOrSnapshot(
  userId?: string | null,
  email?: string | null,
  name?: string | null
): Promise<User | undefined> {
  if (userId) {
    const byId = await db.findUserById(String(userId));
    if (byId) return byId;
  }
  const allUsers = db.getAllUsers();
  if (email && email.trim()) {
    const lowerEmail = email.trim().toLowerCase();
    const byEmail = allUsers.find((u) => u.email.toLowerCase() === lowerEmail);
    if (byEmail) return byEmail;
  }
  if (name && name.trim()) {
    const lowerName = name.trim().toLowerCase();
    const byName = allUsers.find((u) => u.name.toLowerCase() === lowerName);
    if (byName) return byName;
  }
  return undefined;
}

async function getTargetOverride(targetType: ReportType, targetId: string): Promise<ContentModerationStatus | null> {
  const key = `${targetType}:${targetId}`;
  const row = await database
    .prepare('SELECT status FROM feed_content_overrides WHERE target_key = ?')
    .get(key) as { status?: string } | undefined;
  if (!row?.status) return null;
  if (
    row.status === 'published' ||
    row.status === 'removed' ||
    row.status === 'suspended' ||
    row.status === 'deleted'
  ) {
    return row.status;
  }
  return null;
}

async function setTargetOverride(
  targetType: ReportType,
  targetId: string,
  status: ContentModerationStatus,
  moderatedBy: string,
  reason?: string
): Promise<void> {
  const key = `${targetType}:${targetId}`;
  const now = new Date().toISOString();
  await database
    .prepare(
      `INSERT INTO feed_content_overrides (target_key, target_type, target_id, status, moderated_by, reason, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(target_key) DO UPDATE SET
         status = excluded.status,
         moderated_by = excluded.moderated_by,
         reason = excluded.reason,
         updated_at = excluded.updated_at`
    )
    .run(key, targetType, targetId, status, moderatedBy, reason || null, now);
}

async function parseReportRow(row: any): Promise<FeedReportRecord> {
  const targetId = row.report_type === 'comment' ? String(row.comment_id || '') : String(row.post_id || '');
  const overrideStatus = targetId ? await getTargetOverride(row.report_type as ReportType, targetId) : null;

  let liveContentStatus: ContentModerationStatus =
    (row.content_status as ContentModerationStatus) || 'published';

  if (row.report_type === 'post') {
    const postFound = db.findPostById(String(row.post_id));
    if (overrideStatus === 'deleted') {
      liveContentStatus = 'deleted';
    } else if (postFound) {
      const p = postFound.post as any;
      if (p.moderation_status === 'suspended') liveContentStatus = 'suspended';
      else if (p.status === 'unpublished' || p.is_hidden) liveContentStatus = 'removed';
      else liveContentStatus = 'published';
    } else if (overrideStatus) {
      liveContentStatus = overrideStatus;
    }
  } else if (row.comment_id) {
    const commentRow = await database
      .prepare('SELECT status FROM feed_comments WHERE id = ?')
      .get(String(row.comment_id)) as { status?: string } | undefined;
    if (overrideStatus === 'deleted') {
      liveContentStatus = 'deleted';
    } else if (commentRow?.status) {
      liveContentStatus =
        commentRow.status === 'suspended'
          ? 'suspended'
          : commentRow.status === 'removed'
          ? 'removed'
          : 'published';
    } else if (overrideStatus) {
      liveContentStatus = overrideStatus;
    }
  }

  const reportedUser = await resolveUserByIdOrSnapshot(
    row.reported_user_id,
    row.reported_email,
    row.reported_name
  );

  return {
    id: row.id,
    report_type: row.report_type === 'comment' ? 'comment' : 'post',
    reason: row.reason,
    details: row.details || '',
    status: (row.status as ReportStatus) || 'pending',
    reporter_user_id: row.reporter_user_id || null,
    reporter_name: row.reporter_name || 'Unknown User',
    reporter_phone: row.reporter_phone || 'Not provided',
    reporter_email: row.reporter_email || 'Not provided',
    reported_user_id: reportedUser?.id || row.reported_user_id || null,
    reported_name: reportedUser?.name || row.reported_name || 'Community Member',
    reported_phone: reportedUser?.phone || row.reported_phone || 'Not provided',
    reported_email: reportedUser?.email || row.reported_email || 'Not provided',
    post_id: row.post_id,
    comment_id: row.comment_id || null,
    content_title: row.content_title || '',
    content_snapshot: row.content_snapshot || '',
    content_media: safeJsonParse<string[]>(row.content_media_json, []),
    content_status: liveContentStatus,
    last_action: row.last_action || null,
    admin_notes: row.admin_notes || '',
    escalation_note: row.escalation_note || '',
    reviewed_by: row.reviewed_by || null,
    reviewed_at: row.reviewed_at || null,
    action_history: safeJsonParse<ActionHistoryEntry[]>(row.action_history_json, []),
    created_at: row.created_at,
    updated_at: row.updated_at,
    reported_user_state: reportedUser
      ? {
          exists: true,
          role: reportedUser.role,
          is_locked: Boolean(reportedUser.is_locked),
          is_suspended: Boolean(reportedUser.is_suspended),
          is_banned: Boolean(reportedUser.is_banned),
          feed_restricted: Boolean(reportedUser.feed_restricted),
          warnings_count: Array.isArray(reportedUser.moderation_warnings)
            ? reportedUser.moderation_warnings.length
            : 0,
        }
      : {
          exists: false,
          is_locked: false,
          is_suspended: false,
          is_banned: false,
          feed_restricted: false,
          warnings_count: 0,
        },
  };
}

function appendHistory(
  existingHistory: ActionHistoryEntry[],
  entry: Omit<ActionHistoryEntry, 'id' | 'created_at'>
): ActionHistoryEntry[] {
  const next: ActionHistoryEntry = {
    id: `act_${crypto.randomUUID().slice(0, 8)}`,
    created_at: new Date().toISOString(),
    ...entry,
  };
  return [next, ...existingHistory].slice(0, 50);
}

export const marketFeedReportService = {
  // ==========================================
  // COMMENT PERSISTENCE & PUBLIC MODERATION STATE
  // ==========================================
  async createComment(params: {
    postId: string;
    user: User;
    content: string;
    linkContext?: FeedLinkValidationContext;
  }): Promise<FeedCommentRecord> {
    return database.transaction(async () => {
      const cleanPostId = String(params.postId || '').trim();
      const cleanContent = String(params.content || '').trim();

      if (!cleanPostId) {
        throw new Error('Post ID is required.');
      }
      if (!cleanContent) {
        throw new Error('Comment cannot be empty.');
      }
      if (cleanContent.length > 2000) {
        throw new Error('Comment must be 2000 characters or fewer.');
      }

      const contentCheck = validateFeedPostText(cleanContent, params.linkContext);
      if (!contentCheck.valid) {
        const err: any = new Error(contentCheck.error || POST_RESTRICTION_ERROR);
        err.statusCode = 400;
        err.code = 'CONTENT_POLICY_VIOLATION';
        err.reason = contentCheck.reason;
        throw err;
      }

      if (params.user.is_banned) {
        const err: any = new Error('Your account has been permanently banned.');
        err.statusCode = 403;
        err.code = 'ACCOUNT_BANNED';
        throw err;
      }
      if (params.user.is_suspended) {
        const err: any = new Error(
          params.user.suspension_reason
            ? `Your Market Feed access is suspended: ${params.user.suspension_reason}`
            : 'Your account is temporarily suspended from creating Market Feed posts and comments.'
        );
        err.statusCode = 403;
        err.code = 'ACCOUNT_SUSPENDED';
        throw err;
      }
      if (params.user.feed_restricted) {
        const err: any = new Error(
          params.user.feed_restriction_reason
            ? `Your account is restricted from creating Market Feed posts and comments: ${params.user.feed_restriction_reason}`
            : 'Your account is restricted from creating Market Feed posts and comments.'
        );
        err.statusCode = 403;
        err.code = 'FEED_RESTRICTED';
        throw err;
      }

      const now = new Date().toISOString();
      const id = `fc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const roleLabel =
        params.user.store_name
          ? `${params.user.store_name} · ${params.user.business_type || 'Verified Merchant'}`
          : params.user.role === 'admin'
          ? 'Super Admin · AR Market BD'
          : params.user.role === 'seller'
          ? `${params.user.business_type || 'Seller'} · AR Market BD`
          : 'AR Market Bd · Community Member';

      await database
        .prepare(
          `INSERT INTO feed_comments (
          id, post_id, user_id, author_name, author_role, author_avatar, author_phone, author_email,
          content, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)`
        )
        .run(
          id,
          cleanPostId,
          params.user.id,
          params.user.name,
          roleLabel,
          params.user.avatar || '',
          params.user.phone || '',
          params.user.email || '',
          cleanContent,
          now,
          now
        );

      await updatePostEngagementCounters(cleanPostId);
      const postOwner = db.findPostById(cleanPostId);
      await recordUserInterestSignal(params.user.id, 'interaction', 'comment', 1.5);
      if (postOwner?.post?.tag) {
        await recordUserInterestSignal(params.user.id, 'tag', String(postOwner.post.tag), 1.4);
      }
      if (postOwner?.user?.id) {
        await recordUserInterestSignal(params.user.id, 'seller', `seller:${postOwner.user.id}`, 1.2);
      }
      invalidateFeedRankingCache(params.user.id);

      if (postOwner?.user && postOwner.user.id !== params.user.id) {
        const actorDisplay =
          params.user.role === 'seller' ? params.user.store_name || params.user.name : params.user.name;
        const isGroupPost = Boolean(postOwner.post.group && String(postOwner.post.group).trim() !== 'General Discussion');
        await createFeedNotification({
          userId: postOwner.user.id,
          actorId: params.user.id,
          actorName: actorDisplay,
          actorAvatar: params.user.avatar || null,
          eventType: isGroupPost ? 'group_post_interaction' : 'comment',
          title: isGroupPost ? 'New Comment on Group Post' : 'New Comment on Your Post',
          body: `${actorDisplay} commented: "${cleanContent.slice(0, 90)}"`,
          targetType: 'post',
          targetId: cleanPostId,
          targetUrl: `/market-feed#post-${encodeURIComponent(cleanPostId)}`,
          postId: cleanPostId,
        });
      }

      return (await this.getCommentById(id))!;
    });
  },

  async getCommentById(commentId: string): Promise<FeedCommentRecord | null> {
    const row = await database
      .prepare('SELECT * FROM feed_comments WHERE id = ?')
      .get(String(commentId)) as any;
    if (!row) return null;
    return {
      ...row,
      status: row.status || 'published',
    };
  },

  async getPublishedCommentsMap(): Promise<Record<string, FeedCommentRecord[]>> {
    const rows = await database
      .prepare(
        `SELECT * FROM feed_comments WHERE status = 'published' ORDER BY created_at ASC`
      )
      .all() as any[];

    const grouped: Record<string, FeedCommentRecord[]> = {};
    for (const row of rows) {
      if (!grouped[row.post_id]) grouped[row.post_id] = [];
      grouped[row.post_id].push(row);
    }
    return grouped;
  },

  async deleteOwnComment(commentId: string, requester: User): Promise<boolean> {
    const existing = await this.getCommentById(commentId);
    if (!existing) return false;
    if (existing.user_id !== requester.id && requester.role !== 'admin') {
      const err: any = new Error('Forbidden: You can only delete your own comments.');
      err.statusCode = 403;
      throw err;
    }
    const result = await database
      .prepare('DELETE FROM feed_comments WHERE id = ?')
      .run(String(commentId));
    if ((result?.changes || 0) > 0) {
      await updatePostEngagementCounters(existing.post_id);
      invalidateFeedRankingCache();
      return true;
    }
    return false;
  },

  async getPublicModerationState(): Promise<{
    hiddenPostIds: string[];
    hiddenCommentIds: string[];
    commentsByPost: Record<string, FeedCommentRecord[]>;
  }> {
    const overrides = await database
      .prepare('SELECT target_type, target_id, status FROM feed_content_overrides')
      .all() as Array<{ target_type: string; target_id: string; status: string }>;

    const hiddenPostIds: string[] = [];
    const hiddenCommentIds: string[] = [];

    for (const item of overrides) {
      if (item.status === 'removed' || item.status === 'suspended' || item.status === 'deleted') {
        if (item.target_type === 'post') {
          hiddenPostIds.push(item.target_id);
        } else if (item.target_type === 'comment') {
          hiddenCommentIds.push(item.target_id);
        }
      }
    }

    const dbHiddenComments = await database
      .prepare(
        `SELECT id FROM feed_comments WHERE status IN ('removed', 'suspended')`
      )
      .all() as Array<{ id: string }>;
    for (const c of dbHiddenComments) {
      if (!hiddenCommentIds.includes(c.id)) {
        hiddenCommentIds.push(c.id);
      }
    }

    return {
      hiddenPostIds,
      hiddenCommentIds,
      commentsByPost: await this.getPublishedCommentsMap(),
    };
  },

  // ==========================================
  // REPORT SUBMISSION
  // ==========================================
  async submitReport(params: {
    reporterUser: User;
    reportType: ReportType;
    postId: string;
    commentId?: string | null;
    reason: string;
    details?: string;
    targetSnapshot?: {
      reported_user_id?: string;
      reported_name?: string;
      reported_phone?: string;
      reported_email?: string;
      content_title?: string;
      content_snapshot?: string;
      content_media?: string[];
    };
  }): Promise<FeedReportRecord> {
    return database.transaction(async () => {
      const reportType: ReportType = params.reportType === 'comment' ? 'comment' : 'post';
      const cleanPostId = String(params.postId || '').trim();
      const cleanCommentId = params.commentId ? String(params.commentId).trim() : null;
      const cleanReason = String(params.reason || '').trim();
      const cleanDetails = String(params.details || '').trim();

      if (!cleanPostId) {
        const err: any = new Error('Post ID is required to submit a report.');
        err.statusCode = 400;
        throw err;
      }
      if (reportType === 'comment' && !cleanCommentId) {
        const err: any = new Error('Comment ID is required for comment reports.');
        err.statusCode = 400;
        throw err;
      }
      if (!cleanReason) {
        const err: any = new Error('Please select a report reason.');
        err.statusCode = 400;
        throw err;
      }

      // Resolve target metadata from DB first, falling back to snapshot for seeded feed items
      let reportedUserId: string | null = params.targetSnapshot?.reported_user_id || null;
      let reportedName = params.targetSnapshot?.reported_name || 'Community Member';
      let reportedPhone = params.targetSnapshot?.reported_phone || '';
      let reportedEmail = params.targetSnapshot?.reported_email || '';
      let contentTitle = params.targetSnapshot?.content_title || '';
      let contentSnapshot = params.targetSnapshot?.content_snapshot || '';
      let contentMedia: string[] = Array.isArray(params.targetSnapshot?.content_media)
        ? params.targetSnapshot!.content_media.filter((u) => typeof u === 'string' && u.trim())
        : [];
      let contentStatus: ContentModerationStatus = 'published';

      if (reportType === 'post') {
        const postFound = db.findPostById(cleanPostId);
        if (postFound) {
          const p = postFound.post as any;
          reportedUserId = postFound.user.id;
          reportedName = postFound.user.name || reportedName;
          reportedPhone = postFound.user.phone || '';
          reportedEmail = postFound.user.email || '';
          contentTitle = p.article_title || contentTitle;
          contentSnapshot = p.content || contentSnapshot || '[Media Post]';
          const imgs = Array.isArray(p.image_urls)
            ? p.image_urls
            : p.image_url
            ? [p.image_url]
            : [];
          if (imgs.length > 0) contentMedia = imgs;
          contentStatus =
            p.moderation_status === 'suspended'
              ? 'suspended'
              : p.status === 'unpublished' || p.is_hidden
              ? 'removed'
              : 'published';
        } else {
          const override = await getTargetOverride('post', cleanPostId);
          if (override) contentStatus = override;
        }
      } else if (cleanCommentId) {
        const commentRecord = await this.getCommentById(cleanCommentId);
        if (commentRecord) {
          reportedUserId = commentRecord.user_id || reportedUserId;
          reportedName = commentRecord.author_name || reportedName;
          reportedPhone = commentRecord.author_phone || '';
          reportedEmail = commentRecord.author_email || '';
          contentSnapshot = commentRecord.content || contentSnapshot;
          contentStatus =
            commentRecord.status === 'suspended'
              ? 'suspended'
              : commentRecord.status === 'removed'
              ? 'removed'
              : 'published';
        } else {
          const override = await getTargetOverride('comment', cleanCommentId);
          if (override) contentStatus = override;
        }
      }

      // Enrich reported user info from users table if available
      const matchedReportedUser = await resolveUserByIdOrSnapshot(
        reportedUserId,
        reportedEmail,
        reportedName
      );
      if (matchedReportedUser) {
        reportedUserId = matchedReportedUser.id;
        reportedName = matchedReportedUser.name || reportedName;
        reportedPhone = matchedReportedUser.phone || reportedPhone;
        reportedEmail = matchedReportedUser.email || reportedEmail;
      }

      if (!contentSnapshot.trim()) {
        contentSnapshot =
          reportType === 'comment'
            ? 'Reported comment content'
            : contentTitle || 'Reported Market Feed post';
      }

      const now = new Date().toISOString();
      const id = `mfr_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const initialHistory: ActionHistoryEntry[] = [
        {
          id: `act_${crypto.randomUUID().slice(0, 8)}`,
          action: 'report_submitted',
          label: 'Report Submitted',
          note: cleanDetails || cleanReason,
          admin_id: params.reporterUser.id,
          admin_name: params.reporterUser.name,
          created_at: now,
        },
      ];

      await database
        .prepare(
          `INSERT INTO feed_reports (
          id, report_type, reason, details, status,
          reporter_user_id, reporter_name, reporter_phone, reporter_email,
          reported_user_id, reported_name, reported_phone, reported_email,
          post_id, comment_id, content_title, content_snapshot, content_media_json, content_status,
          last_action, admin_notes, escalation_note, reviewed_by, reviewed_at, action_history_json,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, 'pending',
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          NULL, '', '', NULL, NULL, ?,
          ?, ?
        )`
        )
        .run(
          id,
          reportType,
          cleanReason,
          cleanDetails,
          params.reporterUser.id,
          params.reporterUser.name || 'Member',
          params.reporterUser.phone || '',
          params.reporterUser.email || '',
          reportedUserId,
          reportedName,
          reportedPhone,
          reportedEmail,
          cleanPostId,
          cleanCommentId,
          contentTitle,
          contentSnapshot,
          JSON.stringify(contentMedia),
          contentStatus,
          JSON.stringify(initialHistory),
          now,
          now
        );

      const created = (await this.getReportById(id))!;
      broadcastReportSseEvent('report:created', { report: created });
      return created;
    });
  },

  // ==========================================
  // ADMIN QUERIES
  // ==========================================
  async listReports(filters?: {
    reportType?: 'all' | ReportType;
    status?: 'all' | ReportStatus;
    search?: string;
  }): Promise<{
    reports: FeedReportRecord[];
    counts: {
      total: number;
      postTotal: number;
      commentTotal: number;
      postPending: number;
      commentPending: number;
      escalated: number;
      resolved: number;
      dismissed: number;
    };
  }> {
    const allRows = await database
      .prepare('SELECT * FROM feed_reports ORDER BY created_at DESC')
      .all() as any[];

    const parsedAll = await mapAsync(allRows, parseReportRow);

    const counts = {
      total: parsedAll.length,
      postTotal: parsedAll.filter((r) => r.report_type === 'post').length,
      commentTotal: parsedAll.filter((r) => r.report_type === 'comment').length,
      postPending: parsedAll.filter((r) => r.report_type === 'post' && r.status === 'pending').length,
      commentPending: parsedAll.filter((r) => r.report_type === 'comment' && r.status === 'pending').length,
      escalated: parsedAll.filter((r) => r.status === 'escalated').length,
      resolved: parsedAll.filter((r) => r.status === 'resolved').length,
      dismissed: parsedAll.filter((r) => r.status === 'dismissed').length,
    };

    let filtered = parsedAll;
    if (filters?.reportType && filters.reportType !== 'all') {
      filtered = filtered.filter((r) => r.report_type === filters.reportType);
    }
    if (filters?.status && filters.status !== 'all') {
      filtered = filtered.filter((r) => r.status === filters.status);
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter((r) =>
        [
          r.id,
          r.reason,
          r.details,
          r.reporter_name,
          r.reporter_phone,
          r.reporter_email,
          r.reported_name,
          r.reported_phone,
          r.reported_email,
          r.content_title,
          r.content_snapshot,
          r.post_id,
          r.comment_id,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    return { reports: filtered, counts };
  },

  async getReportById(id: string): Promise<FeedReportRecord | null> {
    const row = await database
      .prepare('SELECT * FROM feed_reports WHERE id = ?')
      .get(String(id)) as any;
    if (!row) return null;
    return await parseReportRow(row);
  },

  // ==========================================
  // ALL 12 ADMIN MODERATION ACTIONS
  // ==========================================
  async executeAction(params: {
    reportId: string;
    action: ModerationActionName;
    adminUser: User;
    note?: string;
    warningMessage?: string;
  }): Promise<{
    report: FeedReportRecord;
    message: string;
    targetContent?: any;
  }> {
    return database.transaction(async () => {
      const report = await this.getReportById(params.reportId);
      if (!report) {
        const err: any = new Error('Report not found.');
        err.statusCode = 404;
        throw err;
      }

      const now = new Date().toISOString();
      const note = String(params.note || '').trim();
      const adminName = params.adminUser.name || 'Super Admin';
      const adminId = params.adminUser.id;

      const targetType = report.report_type;
      const targetId = targetType === 'comment' ? String(report.comment_id || '') : String(report.post_id);

      const reportedUser = await resolveUserByIdOrSnapshot(
        report.reported_user_id,
        report.reported_email,
        report.reported_name
      );

      let nextStatus: ReportStatus = report.status;
      let nextContentStatus: ContentModerationStatus = report.content_status;
      let nextAdminNotes = report.admin_notes;
      let nextEscalationNote = report.escalation_note;
      let actionLabel = '';
      let resultMessage = '';
      let targetContent: any = null;

      if (note) {
        nextAdminNotes = note;
      }

      const syncMatchingTargetReportsContentStatus = async (newContentStatus: ContentModerationStatus) => {
        if (targetType === 'post') {
          await database
            .prepare(
              `UPDATE feed_reports SET content_status = ?, updated_at = ? WHERE report_type = 'post' AND post_id = ?`
            )
            .run(newContentStatus, now, report.post_id);
        } else if (report.comment_id) {
          await database
            .prepare(
              `UPDATE feed_reports SET content_status = ?, updated_at = ? WHERE report_type = 'comment' AND comment_id = ?`
            )
            .run(newContentStatus, now, report.comment_id);
        }
      };

      switch (params.action) {
        case 'view_content': {
          actionLabel = 'Viewed Content';
          resultMessage = 'Loaded reported content details.';
          if (targetType === 'post') {
            targetContent = db.findPostById(report.post_id)?.post || null;
          } else if (report.comment_id) {
            targetContent = await this.getCommentById(report.comment_id);
          }
          return { report, message: resultMessage, targetContent };
        }

        case 'remove_content': {
          if (report.content_status === 'deleted') {
            const err: any = new Error('Content was permanently deleted and cannot be modified.');
            err.statusCode = 400;
            throw err;
          }
          if (targetType === 'post') {
            await db.updatePostModeration(report.post_id, {
              status: 'unpublished',
              moderation_status: 'removed',
            });
            await setTargetOverride('post', report.post_id, 'removed', adminId, note || report.reason);
            await database
              .prepare("UPDATE feed_posts SET status = 'unpublished', moderation_status = 'removed', updated_at = ? WHERE id = ?")
              .run(now, report.post_id);
          } else if (targetId) {
            await database
              .prepare(
                `UPDATE feed_comments SET status = 'removed', moderated_at = ?, moderated_by = ?, moderation_reason = ?, updated_at = ? WHERE id = ?`
              )
              .run(now, adminId, note || report.reason, now, targetId);
            await setTargetOverride('comment', targetId, 'removed', adminId, note || report.reason);
            await updatePostEngagementCounters(report.post_id);
          }
          invalidateFeedRankingCache();
          nextContentStatus = 'removed';
          await syncMatchingTargetReportsContentStatus('removed');
          actionLabel = 'Removed Content';
          resultMessage =
            targetType === 'post'
              ? 'Post removed from public Market Feed (recoverable via Restore Content).'
              : 'Comment removed from public view (recoverable via Restore Content).';
          break;
        }

        case 'suspend_content': {
          if (report.content_status === 'deleted') {
            const err: any = new Error('Content was permanently deleted and cannot be suspended.');
            err.statusCode = 400;
            throw err;
          }
          if (targetType === 'post') {
            await db.updatePostModeration(report.post_id, {
              status: 'unpublished',
              moderation_status: 'suspended',
            });
            await setTargetOverride('post', report.post_id, 'suspended', adminId, note || report.reason);
            await database
              .prepare("UPDATE feed_posts SET status = 'unpublished', moderation_status = 'suspended', updated_at = ? WHERE id = ?")
              .run(now, report.post_id);
          } else if (targetId) {
            await database
              .prepare(
                `UPDATE feed_comments SET status = 'suspended', moderated_at = ?, moderated_by = ?, moderation_reason = ?, updated_at = ? WHERE id = ?`
              )
              .run(now, adminId, note || report.reason, now, targetId);
            await setTargetOverride('comment', targetId, 'suspended', adminId, note || report.reason);
            await updatePostEngagementCounters(report.post_id);
          }
          invalidateFeedRankingCache();
          nextContentStatus = 'suspended';
          await syncMatchingTargetReportsContentStatus('suspended');
          actionLabel = 'Suspended Content';
          resultMessage =
            targetType === 'post'
              ? 'Post temporarily suspended and hidden from public Market Feed.'
              : 'Comment temporarily suspended and hidden from public view.';
          break;
        }

        case 'restore_content': {
          if (report.content_status === 'deleted') {
            const err: any = new Error('Permanently deleted content cannot be restored.');
            err.statusCode = 400;
            throw err;
          }
          if (targetType === 'post') {
            await db.updatePostModeration(report.post_id, {
              status: 'published',
              moderation_status: 'published',
            });
            await setTargetOverride('post', report.post_id, 'published', adminId, note || 'Restored by Admin');
            await database
              .prepare("UPDATE feed_posts SET status = 'published', moderation_status = 'published', updated_at = ? WHERE id = ?")
              .run(now, report.post_id);
          } else if (targetId) {
            await database
              .prepare(
                `UPDATE feed_comments SET status = 'published', moderated_at = ?, moderated_by = ?, moderation_reason = NULL, updated_at = ? WHERE id = ?`
              )
              .run(now, adminId, now, targetId);
            await setTargetOverride('comment', targetId, 'published', adminId, note || 'Restored by Admin');
            await updatePostEngagementCounters(report.post_id);
          }
          invalidateFeedRankingCache();
          nextContentStatus = 'published';
          await syncMatchingTargetReportsContentStatus('published');
          actionLabel = 'Restored Content';
          resultMessage =
            targetType === 'post'
              ? 'Post restored to public Market Feed.'
              : 'Comment restored to public view.';
          break;
        }

        case 'delete_permanently': {
          if (targetType === 'post') {
            await db.deleteFeedPost(report.post_id);
            await database.prepare('DELETE FROM feed_comments WHERE post_id = ?').run(report.post_id);
            await deleteFeedPostRecord(report.post_id);
            await setTargetOverride('post', report.post_id, 'deleted', adminId, note || report.reason);
          } else if (targetId) {
            await database.prepare('DELETE FROM feed_comments WHERE id = ?').run(targetId);
            await setTargetOverride('comment', targetId, 'deleted', adminId, note || report.reason);
            await updatePostEngagementCounters(report.post_id);
          }
          invalidateFeedRankingCache();
          nextContentStatus = 'deleted';
          await syncMatchingTargetReportsContentStatus('deleted');
          actionLabel = 'Deleted Permanently';
          resultMessage =
            targetType === 'post'
              ? 'Post permanently deleted from the database.'
              : 'Comment permanently deleted from the database.';
          break;
        }

        case 'send_warning': {
          const warnMsg =
            String(params.warningMessage || note || '').trim() ||
            `Your ${targetType} was reported for "${report.reason}". Please follow AR Market BD Community Guidelines.`;
          if (reportedUser) {
            const existingWarnings = Array.isArray(reportedUser.moderation_warnings)
              ? reportedUser.moderation_warnings
              : [];
            const nextWarnings = [
              {
                id: `warn_${crypto.randomUUID().slice(0, 8)}`,
                reason: report.reason,
                message: warnMsg,
                report_id: report.id,
                admin_id: adminId,
                created_at: now,
              },
              ...existingWarnings,
            ];
            await db.updateUser(reportedUser.id, { moderation_warnings: nextWarnings });
            await db.addUserNotification(
              reportedUser.id,
              warnMsg,
              'warning',
              'Community Guidelines Warning'
            );
            resultMessage = `Official warning sent to ${reportedUser.name}.`;
          } else {
            resultMessage = `Warning recorded for ${report.reported_name} (external/sample profile).`;
          }
          actionLabel = 'Sent Warning';
          break;
        }

        case 'restrict_user': {
          if (!reportedUser) {
            const err: any = new Error('Target user account record could not be found to apply restriction.');
            err.statusCode = 404;
            throw err;
          }
          if (reportedUser.role === 'admin') {
            const err: any = new Error('Admin accounts cannot be restricted.');
            err.statusCode = 400;
            throw err;
          }
          const reasonText = note || `Restricted due to Market Feed report: ${report.reason}`;
          await db.updateUser(reportedUser.id, {
            feed_restricted: true,
            feed_restriction_reason: reasonText,
          });
          await db.addUserNotification(
            reportedUser.id,
            `Your account has been restricted from creating Market Feed posts and comments. Reason: ${reasonText}`,
            'warning',
            'Market Feed Posting Restricted'
          );
          await broadcastUserStatus(reportedUser.id);
          actionLabel = 'Restricted User (Feed Only)';
          resultMessage = `${reportedUser.name} is now restricted from creating Market Feed posts and comments.`;
          break;
        }

        case 'suspend_user': {
          if (!reportedUser) {
            const err: any = new Error('Target user account record could not be found to suspend.');
            err.statusCode = 404;
            throw err;
          }
          if (reportedUser.role === 'admin') {
            const err: any = new Error('Admin accounts cannot be suspended.');
            err.statusCode = 400;
            throw err;
          }
          const reasonText =
            note || `Market Feed posting and commenting suspended due to report: ${report.reason}`;
          await db.updateUser(reportedUser.id, {
            is_suspended: true,
            suspension_reason: reasonText,
          });
          await db.addUserNotification(
            reportedUser.id,
            `Your Market Feed access has been suspended. You cannot create new posts or comments, while login, shopping, orders, and dashboard access remain active. Reason: ${reasonText}`,
            'warning',
            'Market Feed Suspended'
          );
          await broadcastUserStatus(reportedUser.id);
          actionLabel = 'Suspended User (Feed Only)';
          resultMessage = `${reportedUser.name} is now suspended from creating Market Feed posts and comments.`;
          break;
        }

        case 'unsuspend_user': {
          if (!reportedUser) {
            const err: any = new Error('Target user account record could not be found to unsuspend.');
            err.statusCode = 404;
            throw err;
          }
          await db.updateUser(reportedUser.id, {
            is_suspended: false,
            suspension_reason: '',
          });
          await db.addUserNotification(
            reportedUser.id,
            'Your Market Feed suspension has been lifted by Admin. You can now create posts and comments again.',
            'success',
            'Market Feed Unsuspended'
          );
          await broadcastUserStatus(reportedUser.id);
          actionLabel = 'Unsuspended User';
          resultMessage = `${reportedUser.name}'s Market Feed access has been restored.`;
          break;
        }

        case 'ban_user': {
          if (!reportedUser) {
            const err: any = new Error('Target user account record could not be found to ban.');
            err.statusCode = 404;
            throw err;
          }
          if (reportedUser.role === 'admin') {
            const err: any = new Error('Admin accounts cannot be banned.');
            err.statusCode = 400;
            throw err;
          }
          const reasonText = note || `Account banned due to severe policy violation: ${report.reason}`;
          await db.updateUser(reportedUser.id, {
            is_banned: true,
            ban_reason: reasonText,
            is_locked: true,
            lock_reason: reasonText,
          });
          await db.addUserNotification(
            reportedUser.id,
            `Your account has been banned by Admin and your dashboard is locked. Reason: ${reasonText}`,
            'error',
            'Account Banned'
          );
          await broadcastUserStatus(reportedUser.id);
          actionLabel = 'Banned User';
          resultMessage = `${reportedUser.name}'s account has been banned and dashboard locked.`;
          break;
        }

        case 'unban_user': {
          if (!reportedUser) {
            const err: any = new Error('Target user account record could not be found to unban.');
            err.statusCode = 404;
            throw err;
          }
          await db.updateUser(reportedUser.id, {
            is_banned: false,
            ban_reason: '',
            is_locked: false,
            lock_reason: '',
            is_suspended: false,
            suspension_reason: '',
            feed_restricted: false,
            feed_restriction_reason: '',
          });
          await db.addUserNotification(
            reportedUser.id,
            'Your account has been unbanned by Admin. Full dashboard and marketplace access is now restored.',
            'success',
            'Account Unbanned'
          );
          await broadcastUserStatus(reportedUser.id);
          actionLabel = 'Unbanned User';
          resultMessage = `${reportedUser.name}'s account has been unbanned and access restored.`;
          break;
        }

        case 'dismiss_report': {
          nextStatus = 'dismissed';
          actionLabel = 'Dismissed Report';
          resultMessage = 'Report dismissed.';
          break;
        }

        case 'mark_resolved': {
          nextStatus = 'resolved';
          actionLabel = 'Marked as Resolved';
          resultMessage = 'Report marked as resolved.';
          break;
        }

        case 'escalate_report': {
          nextStatus = 'escalated';
          nextEscalationNote = note || 'Escalated to Higher Admin for review.';
          actionLabel = 'Escalated Report';
          resultMessage = 'Report escalated to Higher Admin.';
          break;
        }

        default: {
          const err: any = new Error('Unsupported moderation action.');
          err.statusCode = 400;
          throw err;
        }
      }

      const updatedHistory = appendHistory(report.action_history, {
        action: params.action,
        label: actionLabel,
        note: note || params.warningMessage || undefined,
        admin_id: adminId,
        admin_name: adminName,
      });

      await database
        .prepare(
          `UPDATE feed_reports
         SET status = ?,
             content_status = ?,
             last_action = ?,
             admin_notes = ?,
             escalation_note = ?,
             reviewed_by = ?,
             reviewed_at = ?,
             action_history_json = ?,
             updated_at = ?
         WHERE id = ?`
        )
        .run(
          nextStatus,
          nextContentStatus,
          actionLabel,
          nextAdminNotes,
          nextEscalationNote,
          adminName,
          now,
          JSON.stringify(updatedHistory),
          now,
          report.id
        );

      const updatedReport = (await this.getReportById(report.id))!;
      broadcastReportSseEvent('report:updated', {
        report: updatedReport,
        action: params.action,
        moderationState: await this.getPublicModerationState(),
      });

      return { report: updatedReport, message: resultMessage };
    });
  },
};
