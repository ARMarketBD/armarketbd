import crypto from 'crypto';
import { database } from '../../database/drizzle';
import { db } from '../Repositories/db';

export type FeedNotificationEventType =
  | 'like'
  | 'comment'
  | 'reply'
  | 'share'
  | 'follow'
  | 'poll_vote'
  | 'poll_ended_creator'
  | 'poll_ended_voter'
  | 'group_post_interaction'
  | 'group_activity';

export interface FeedNotificationRecord {
  id: string;
  user_id: string;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_avatar?: string | null;
  event_type: FeedNotificationEventType;
  title: string;
  body: string;
  target_type: 'post' | 'poll' | 'group' | 'profile';
  target_id: string;
  target_url: string;
  post_id?: string | null;
  group_id?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface CreateFeedNotificationInput {
  userId: string;
  actorId?: string | null;
  actorName?: string | null;
  actorAvatar?: string | null;
  eventType: FeedNotificationEventType;
  title: string;
  body: string;
  targetType: 'post' | 'poll' | 'group' | 'profile';
  targetId: string;
  targetUrl: string;
  postId?: string | null;
  groupId?: string | null;
  idempotencyKey?: string | null;
}

function mapRowToFeedNotification(row: any): FeedNotificationRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    actor_id: row.actor_id || null,
    actor_name: row.actor_name || null,
    actor_avatar: row.actor_avatar || null,
    event_type: String(row.event_type) as FeedNotificationEventType,
    title: String(row.title || ''),
    body: String(row.body || ''),
    target_type: (row.target_type || 'post') as FeedNotificationRecord['target_type'],
    target_id: String(row.target_id || ''),
    target_url: String(row.target_url || '/market-feed'),
    post_id: row.post_id || null,
    group_id: row.group_id || null,
    is_read: Boolean(row.is_read),
    created_at: String(row.created_at || ''),
  };
}

export async function createFeedNotification(
  input: CreateFeedNotificationInput
): Promise<FeedNotificationRecord | null> {
  const userId = String(input.userId || '').trim();
  if (!userId) return null;

  // Never send self-notifications for interactive actions unless explicitly a poll closure creator alert
  if (
    input.actorId &&
    String(input.actorId) === userId &&
    input.eventType !== 'poll_ended_creator'
  ) {
    return null;
  }

  const targetUser = await db.findUserById(userId);
  if (!targetUser || targetUser.is_banned) return null;

  const id = `fnotif_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  const idemKey = input.idempotencyKey ? String(input.idempotencyKey).trim() : null;

  try {
    const info = await database
      .prepare(
        `INSERT OR IGNORE INTO feed_notifications (
          id, user_id, actor_id, actor_name, actor_avatar,
          event_type, title, body, target_type, target_id,
          target_url, post_id, group_id, is_read, idempotency_key, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        id,
        userId,
        input.actorId || null,
        input.actorName || null,
        input.actorAvatar || null,
        input.eventType,
        String(input.title || '').trim().slice(0, 140),
        String(input.body || '').trim().slice(0, 280),
        input.targetType,
        String(input.targetId || '').trim(),
        String(input.targetUrl || '/market-feed').trim(),
        input.postId || null,
        input.groupId || null,
        idemKey,
        now
      );

    if (Number(info.changes || 0) === 0) {
      return null;
    }

    const row = await database
      .prepare('SELECT * FROM feed_notifications WHERE id = ?')
      .get(id);
    return row ? mapRowToFeedNotification(row) : null;
  } catch (err) {
    console.error('[FeedNotifications] Failed to create feed notification:', err);
    return null;
  }
}

export async function getFeedUnreadCount(userId: string): Promise<number> {
  if (!userId) return 0;
  try {
    const row = await database
      .prepare('SELECT COUNT(*) as cnt FROM feed_notifications WHERE user_id = ? AND is_read = 0')
      .get(userId) as { cnt?: number } | undefined;
    return Number(row?.cnt || 0);
  } catch {
    return 0;
  }
}

export async function listFeedNotifications(
  userId: string,
  options?: { limit?: number; cursor?: string | null; unreadOnly?: boolean }
): Promise<{
  notifications: FeedNotificationRecord[];
  unreadCount: number;
  nextCursor: string | null;
  hasMore: boolean;
}> {
  if (!userId) {
    return { notifications: [], unreadCount: 0, nextCursor: null, hasMore: false };
  }

  const limit = Math.min(50, Math.max(1, Number(options?.limit) || 15));
  const unreadOnly = Boolean(options?.unreadOnly);
  const rawCursor = options?.cursor ? String(options.cursor).trim() : '';

  try {
    let where = 'WHERE user_id = ?';
    const params: any[] = [userId];

    if (unreadOnly) {
      where += ' AND is_read = 0';
    }

    if (rawCursor && rawCursor.includes('|')) {
      const [cursorCreatedAt, cursorId] = rawCursor.split('|');
      if (cursorCreatedAt && cursorId) {
        where += ' AND (created_at < ? OR (created_at = ? AND id < ?))';
        params.push(cursorCreatedAt, cursorCreatedAt, cursorId);
      }
    }

    const rows = await database
      .prepare(
        `SELECT * FROM feed_notifications
         ${where}
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(...params, limit + 1) as any[];

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced[sliced.length - 1];
    const nextCursor = hasMore && last ? `${last.created_at}|${last.id}` : null;

    return {
      notifications: sliced.map(mapRowToFeedNotification),
      unreadCount: await getFeedUnreadCount(userId),
      nextCursor,
      hasMore,
    };
  } catch (err) {
    console.error('[FeedNotifications] Failed listing feed notifications:', err);
    return { notifications: [], unreadCount: 0, nextCursor: null, hasMore: false };
  }
}

export async function markFeedNotificationRead(userId: string, notificationId: string): Promise<boolean> {
  if (!userId || !notificationId) return false;
  try {
    const info = await database
      .prepare('UPDATE feed_notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .run(notificationId, userId);
    return Number(info.changes || 0) > 0;
  } catch {
    return false;
  }
}

export async function markAllFeedNotificationsRead(userId: string): Promise<number> {
  if (!userId) return 0;
  try {
    const info = await database
      .prepare('UPDATE feed_notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0')
      .run(userId);
    return Number(info.changes || 0);
  } catch {
    return 0;
  }
}

/**
 * Closes a specific expired poll (or sweeps all open polls whose poll_ends_at <= now),
 * locks future voting, updates users.posts + feed_posts, and emits at most 1 creator alert
 * plus 1 voter alert per distinct non-creator voter using idempotency keys.
 */
export async function processExpiredPollsSweep(specificPostId?: string): Promise<number> {
  const nowIso = new Date().toISOString();
  let closedCount = 0;

  try {
    const rows = specificPostId
      ? (await database
          .prepare(
            `SELECT id, author_id, poll_question, poll_ends_at, is_closed, status, moderation_status
             FROM feed_posts
             WHERE id = ? AND poll_question IS NOT NULL AND is_closed = 0 AND poll_ends_at IS NOT NULL AND poll_ends_at <= ?`
          )
          .all(specificPostId, nowIso) as any[])
      : (await database
          .prepare(
            `SELECT id, author_id, poll_question, poll_ends_at, is_closed, status, moderation_status
             FROM feed_posts
             WHERE poll_question IS NOT NULL AND is_closed = 0 AND poll_ends_at IS NOT NULL AND poll_ends_at <= ?
             LIMIT 100`
          )
          .all(nowIso) as any[]);

    for (const row of rows) {
      const postId = String(row.id);
      const authorId = String(row.author_id);
      const status = String(row.status || 'published').toLowerCase();
      const modStatus = String(row.moderation_status || 'published').toLowerCase();

      const updateInfo = await database
        .prepare(
          `UPDATE feed_posts
           SET is_closed = 1, poll_closed_at = COALESCE(poll_closed_at, ?), updated_at = ?
           WHERE id = ? AND is_closed = 0`
        )
        .run(nowIso, nowIso, postId);

      if (Number(updateInfo.changes || 0) === 0) {
        continue;
      }
      closedCount += 1;

      // Mirror closure state into user.posts JSON for backwards compatibility
      const found = db.findPostById(postId);
      if (found && found.user && Array.isArray(found.user.posts)) {
        if (found.user.posts[found.index]?.poll) {
          await db.changeUserList(found.user.id, 'posts', (current) =>
            current.map((post) =>
              String(post.id) === String(postId) && post.poll
                ? { ...post, poll: { ...post.poll, isClosed: true, closedAt: nowIso }, updated_at: nowIso }
                : post
            )
          );
        }
      }

      // Skip dispatching notifications for removed/suspended/deleted posts
      if (status !== 'published' || modStatus !== 'published') {
        continue;
      }

      const pollUrl = `/market-feed#post-${encodeURIComponent(postId)}`;

      // 1. Creator Notification (exactly once, even if creator also voted)
      await createFeedNotification({
        userId: authorId,
        actorId: authorId,
        eventType: 'poll_ended_creator',
        title: 'Poll Results Available',
        body: 'Your poll has ended. View the final results.',
        targetType: 'poll',
        targetId: postId,
        targetUrl: pollUrl,
        postId,
        idempotencyKey: `poll_ended:creator:${postId}:${authorId}`,
      });

      // 2. Distinct Voter Notifications (excluding creator to prevent double notification)
      const voterRows = await database
        .prepare(
          `SELECT DISTINCT user_id FROM feed_poll_votes WHERE post_id = ? AND user_id != ?`
        )
        .all(postId, authorId) as Array<{ user_id: string }>;

      for (const voter of voterRows) {
        const voterId = String(voter.user_id || '').trim();
        if (!voterId || voterId === authorId) continue;
        await createFeedNotification({
          userId: voterId,
          actorId: authorId,
          eventType: 'poll_ended_voter',
          title: 'Poll Results Published',
          body: 'The poll you voted in has ended. The final results are now available.',
          targetType: 'poll',
          targetId: postId,
          targetUrl: pollUrl,
          postId,
          idempotencyKey: `poll_ended:voter:${postId}:${voterId}`,
        });
      }
    }
  } catch (err) {
    console.error('[FeedNotifications] Error during expired polls sweep:', err);
  }

  return closedCount;
}

let pollSweepTimer: ReturnType<typeof setInterval> | null = null;

export async function startMarketFeedWorker(): Promise<void> {
  if (pollSweepTimer) return;
  // Immediate initial sweep, then every 30s
  try {
    await processExpiredPollsSweep();
  } catch {}
  pollSweepTimer = setInterval(() => {
    processExpiredPollsSweep().catch((err) => console.error('Poll sweep failed:', err?.message));
  }, 30000);
}

export function stopMarketFeedWorker(): void {
  if (pollSweepTimer) {
    clearInterval(pollSweepTimer);
    pollSweepTimer = null;
  }
}
