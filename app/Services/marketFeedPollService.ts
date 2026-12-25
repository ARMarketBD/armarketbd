import type { Request } from 'express';
import { database } from '../../database/drizzle';
import { db, User } from '../Repositories/db';
import type { FeedLinkValidationContext } from '../../src/utils/feedPostValidation';
import { createFeedNotification, processExpiredPollsSweep } from './marketFeedNotificationService';
import { updatePostEngagementCounters } from './marketFeedSyncService';
import { invalidateFeedRankingCache, recordUserInterestSignal } from './marketFeedRankingService';

export interface StoredPollOption {
  id: string;
  text: string;
}

export interface StoredPollDefinition {
  question: string;
  options: StoredPollOption[];
  allowMultiple?: boolean;
  durationLabel?: string;
  startsAt?: string;
  endsAt?: string;
  closedAt?: string;
  isClosed?: boolean;
}

export interface HydratedPollOption {
  id: string;
  text: string;
  votesCount: number;
  percentage: number;
}

export interface HydratedPollState {
  question: string;
  options: HydratedPollOption[];
  totalVotes: number;
  userSelectedOptionId: string | null;
  allowMultiple: false;
  durationLabel?: string;
  startsAt?: string;
  endsAt?: string;
  closedAt?: string;
  isClosed: boolean;
}

/**
 * Dynamically extracts the active runtime website host(s) and origin from the incoming HTTP request
 * and optional environment configuration so own-site link allowlisting adapts automatically across
 * domain or brand renames without hardcoding any domain names.
 */
export function resolveAllowedLinkContextFromRequest(
  req: Pick<Request, 'headers' | 'get' | 'protocol'>
): FeedLinkValidationContext {
  const allowedHosts: string[] = [];

  const pushHost = (raw?: string | null) => {
    if (!raw) return;
    const parts = String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      try {
        if (/^https?:\/\//i.test(part)) {
          const parsed = new URL(part);
          if (parsed.hostname) allowedHosts.push(parsed.hostname.toLowerCase());
        } else {
          const hostOnly = part.split('/')[0].replace(/:\d+$/, '').toLowerCase();
          if (hostOnly && !hostOnly.includes(' ')) {
            allowedHosts.push(hostOnly);
          }
        }
      } catch {
        // Ignore malformed host/header values
      }
    }
  };

  pushHost(typeof req.get === 'function' ? req.get('x-forwarded-host') : (req.headers?.['x-forwarded-host'] as string));
  pushHost(typeof req.get === 'function' ? req.get('host') : (req.headers?.host as string));
  pushHost(typeof req.get === 'function' ? req.get('origin') : (req.headers?.origin as string));
  pushHost(typeof req.get === 'function' ? req.get('referer') : (req.headers?.referer as string));
  if (process.env.APP_URL) pushHost(process.env.APP_URL);
  if (process.env.SHARED_APP_URL) pushHost(process.env.SHARED_APP_URL);

  const uniqueHosts = Array.from(new Set(allowedHosts));
  const primaryHost = uniqueHosts[0];
  return {
    allowedHosts: uniqueHosts,
    host: primaryHost,
    origin: primaryHost ? `${req.protocol || 'https'}://${primaryHost}` : undefined,
  };
}

function buildHydratedPoll(
  rawPoll: any,
  countsByOption: Map<string, number>,
  userSelectedOptionId: string | null
): HydratedPollState | undefined {
  if (!rawPoll || typeof rawPoll !== 'object') return undefined;
  const question = String(rawPoll.question || '').trim();
  const rawOptions = Array.isArray(rawPoll.options) ? rawPoll.options : [];
  if (!question || rawOptions.length < 2) return undefined;

  const normalizedOptions = rawOptions
    .map((opt: any, idx: number) => ({
      id: String(opt?.id || `opt_${idx + 1}`).trim(),
      text: String(opt?.text || '').trim(),
    }))
    .filter((o: StoredPollOption) => Boolean(o.id && o.text));

  if (normalizedOptions.length < 2) return undefined;

  let totalVotes = 0;
  for (const opt of normalizedOptions) {
    totalVotes += countsByOption.get(opt.id) || 0;
  }

  const options: HydratedPollOption[] = normalizedOptions.map((opt: StoredPollOption) => {
    const votesCount = countsByOption.get(opt.id) || 0;
    const percentage =
      totalVotes > 0 ? Math.round((votesCount / totalVotes) * 100) : 0;
    return {
      id: opt.id,
      text: opt.text,
      votesCount,
      percentage,
    };
  });

  const validSelected =
    userSelectedOptionId && options.some((o) => o.id === userSelectedOptionId)
      ? userSelectedOptionId
      : null;

  const startsAt = rawPoll.startsAt ? String(rawPoll.startsAt) : undefined;
  const endsAt = rawPoll.endsAt ? String(rawPoll.endsAt) : undefined;
  const expiredByTime = Boolean(
    endsAt && Number.isFinite(new Date(endsAt).getTime()) && new Date(endsAt).getTime() <= Date.now()
  );
  const isClosed = Boolean(rawPoll.isClosed) || expiredByTime;

  return {
    question,
    options,
    totalVotes,
    userSelectedOptionId: validSelected,
    allowMultiple: false,
    ...(rawPoll.durationLabel ? { durationLabel: String(rawPoll.durationLabel) } : {}),
    ...(startsAt ? { startsAt } : {}),
    ...(endsAt ? { endsAt } : {}),
    ...(rawPoll.closedAt ? { closedAt: String(rawPoll.closedAt) } : {}),
    isClosed,
  };
}

export async function hydratePollStateForPosts<T extends Record<string, any>>(
  posts: T[],
  viewerUserId?: string | null
): Promise<T[]> {
  const pollPosts = posts.filter((p) => p && p.poll && typeof p.poll === 'object');
  if (pollPosts.length === 0) return posts;

  const postIds = pollPosts.map((p) => String(p.id));
  const countsByPost = new Map<string, Map<string, number>>();
  const userSelectionByPost = new Map<string, string>();

  try {
    const placeholders = postIds.map(() => '?').join(', ');
    const aggRows = await database
      .prepare(
        `SELECT post_id, option_id, COUNT(*) as vote_count
         FROM feed_poll_votes
         WHERE post_id IN (${placeholders})
         GROUP BY post_id, option_id`
      )
      .all(...postIds) as Array<{ post_id: string; option_id: string; vote_count: number }>;

    for (const row of aggRows) {
      const pid = String(row.post_id);
      let optMap = countsByPost.get(pid);
      if (!optMap) {
        optMap = new Map<string, number>();
        countsByPost.set(pid, optMap);
      }
      optMap.set(String(row.option_id), Number(row.vote_count || 0));
    }

    if (viewerUserId) {
      const userRows = await database
        .prepare(
          `SELECT post_id, option_id
           FROM feed_poll_votes
           WHERE user_id = ? AND post_id IN (${placeholders})`
        )
        .all(viewerUserId, ...postIds) as Array<{ post_id: string; option_id: string }>;

      for (const row of userRows) {
        userSelectionByPost.set(String(row.post_id), String(row.option_id));
      }
    }
  } catch (err) {
    console.error('Error hydrating poll votes:', err);
  }

  return posts.map((post) => {
    if (!post?.poll) return post;
    const pid = String(post.id);
    const hydrated = buildHydratedPoll(
      post.poll,
      countsByPost.get(pid) || new Map<string, number>(),
      userSelectionByPost.get(pid) || null
    );
    return hydrated ? { ...post, poll: hydrated } : post;
  });
}

export async function castPollVote(params: {
  postId: string;
  user: User;
  optionId: string;
}): Promise<HydratedPollState> {
  return database.transaction(async () => {
    const cleanPostId = String(params.postId || '').trim();
    const cleanOptionId = String(params.optionId || '').trim();

    if (!cleanPostId || !cleanOptionId) {
      const err: any = new Error('Post ID and poll option ID are required.');
      err.statusCode = 400;
      throw err;
    }

    if (params.user.is_banned) {
      const err: any = new Error(params.user.ban_reason || 'Your account has been permanently banned.');
      err.statusCode = 403;
      err.code = 'ACCOUNT_BANNED';
      throw err;
    }
    if (params.user.is_suspended) {
      const err: any = new Error(
        params.user.suspension_reason
          ? `Your Market Feed access is suspended: ${params.user.suspension_reason}`
          : 'Your account is temporarily suspended from Market Feed interactions.'
      );
      err.statusCode = 403;
      err.code = 'ACCOUNT_SUSPENDED';
      throw err;
    }
    if (params.user.feed_restricted) {
      const err: any = new Error(
        params.user.feed_restriction_reason
          ? `Your account is restricted from participating in Market Feed polls: ${params.user.feed_restriction_reason}`
          : 'Your account is restricted from participating in Market Feed polls.'
      );
      err.statusCode = 403;
      err.code = 'FEED_RESTRICTED';
      throw err;
    }

    await processExpiredPollsSweep(cleanPostId);

    const found = db.findPostById(cleanPostId);
    if (!found || !found.post?.poll) {
      const err: any = new Error('Poll not found for this post.');
      err.statusCode = 404;
      throw err;
    }

    const rawPoll = found.post.poll as StoredPollDefinition;
    const endMs = rawPoll.endsAt ? new Date(rawPoll.endsAt).getTime() : NaN;
    const feedRow = await database
      .prepare('SELECT is_closed, poll_ends_at FROM feed_posts WHERE id = ?')
      .get(cleanPostId) as { is_closed?: number; poll_ends_at?: string } | undefined;
    const dbEndMs = feedRow?.poll_ends_at ? new Date(feedRow.poll_ends_at).getTime() : NaN;

    if (
      rawPoll.isClosed ||
      Boolean(feedRow?.is_closed) ||
      (Number.isFinite(endMs) && endMs <= Date.now()) ||
      (Number.isFinite(dbEndMs) && dbEndMs <= Date.now())
    ) {
      await processExpiredPollsSweep(cleanPostId);
      const err: any = new Error('This poll has ended and is now closed to new votes.');
      err.statusCode = 400;
      err.code = 'POLL_CLOSED';
      throw err;
    }

    const options = Array.isArray(rawPoll.options) ? rawPoll.options : [];
    const validOption = options.find((opt) => String(opt?.id) === cleanOptionId);
    if (!validOption) {
      const err: any = new Error('Selected poll option does not exist.');
      err.statusCode = 400;
      throw err;
    }

    const now = new Date().toISOString();
    await database
      .prepare(
        `INSERT INTO feed_poll_votes (post_id, user_id, option_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(post_id, user_id) DO UPDATE SET
         option_id = excluded.option_id,
         updated_at = excluded.updated_at`
      )
      .run(cleanPostId, params.user.id, cleanOptionId, now, now);

    await updatePostEngagementCounters(cleanPostId);
    await recordUserInterestSignal(params.user.id, 'content_type', 'poll', 1.2);
    if (found.post.tag) {
      await recordUserInterestSignal(params.user.id, 'tag', String(found.post.tag), 1.0);
    }
    invalidateFeedRankingCache(params.user.id);

    if (found.user && found.user.id !== params.user.id) {
      await createFeedNotification({
        userId: found.user.id,
        actorId: params.user.id,
        actorName: params.user.role === 'seller' ? params.user.store_name || params.user.name : params.user.name,
        actorAvatar: params.user.avatar || null,
        eventType: 'poll_vote',
        title: 'New Vote on Your Poll',
        body: `${params.user.role === 'seller' ? params.user.store_name || params.user.name : params.user.name} voted on "${rawPoll.question.slice(0, 70)}".`,
        targetType: 'poll',
        targetId: cleanPostId,
        targetUrl: `/market-feed#post-${encodeURIComponent(cleanPostId)}`,
        postId: cleanPostId,
        idempotencyKey: `poll_vote:${cleanPostId}:${params.user.id}`,
      });
    }

    const aggRows = await database
      .prepare(
        `SELECT option_id, COUNT(*) as vote_count
       FROM feed_poll_votes
       WHERE post_id = ?
       GROUP BY option_id`
      )
      .all(cleanPostId) as Array<{ option_id: string; vote_count: number }>;

    const countsMap = new Map<string, number>();
    for (const row of aggRows) {
      countsMap.set(String(row.option_id), Number(row.vote_count || 0));
    }

    const hydrated = buildHydratedPoll(rawPoll, countsMap, cleanOptionId);
    if (!hydrated) {
      const err: any = new Error('Failed to build updated poll results.');
      err.statusCode = 500;
      throw err;
    }
    return hydrated;
  });
}
