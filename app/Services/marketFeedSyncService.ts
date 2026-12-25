import crypto from 'crypto';
import { database } from '../../database/drizzle';
import { db, User } from '../Repositories/db';
import { classifyFeedContentType, resolvePollDates } from '../../src/utils/feedContentClassifier';

export interface FeedRankingWeights {
  interestMatch: number;
  engagementQuality: number;
  followRelationship: number;
  postFreshness: number;
  postQuality: number;
  contentDiversity: number;
}

export interface FeedRecyclingConfig {
  enabled: boolean;
  recentHours: number;
  yesterdayHours: number;
  seenPenaltyFactor: number;
}

export interface FeedCarouselConfig {
  productIntervalMin: number;
  productIntervalMax: number;
  groupIntervalMin: number;
  groupIntervalMax: number;
}

export interface FeedAlgorithmConfig {
  weights: FeedRankingWeights;
  recycling: FeedRecyclingConfig;
  carousel: FeedCarouselConfig;
  updated_at?: string;
  updated_by?: string | null;
}

export const DEFAULT_FEED_ALGORITHM_CONFIG: FeedAlgorithmConfig = {
  weights: {
    interestMatch: 0.30,
    engagementQuality: 0.25,
    followRelationship: 0.15,
    postFreshness: 0.15,
    postQuality: 0.10,
    contentDiversity: 0.05,
  },
  recycling: {
    enabled: true,
    recentHours: 48,
    yesterdayHours: 96,
    seenPenaltyFactor: 0.45,
  },
  carousel: {
    productIntervalMin: 5,
    productIntervalMax: 7,
    groupIntervalMin: 10,
    groupIntervalMax: 15,
  },
};

export const DEFAULT_SUGGESTED_GROUPS = [
  {
    id: 'sug_1',
    name: 'Wholesale & B2B Traders BD',
    members: 4820,
    category: 'Wholesale',
    description:
      'Official B2B network for bulk buyers, wholesalers, and factory suppliers across Bangladesh.',
    image_url:
      'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sug_2',
    name: 'Smart Tech & Electronics Importers',
    members: 2150,
    category: 'Import',
    description:
      'Direct import updates, gadget wholesale prices, and customs clearance discussions.',
    image_url:
      'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'sug_3',
    name: 'Fashion & Apparel Merchants',
    members: 3410,
    category: 'Fashion',
    description:
      'Garments stock lots, boutique clothing suppliers, and seasonal fashion trends.',
    image_url:
      'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'sug_4',
    name: 'Retailers Growth Alliance',
    members: 1890,
    category: 'Retail',
    description:
      'Retail business growth strategies, courier partner reviews, and customer management tips.',
    image_url:
      'https://images.unsplash.com/photo-1556740734-7f1a0297ba16?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-04T00:00:00.000Z',
  },
  {
    id: 'sug_5',
    name: 'AR Market BD Community Hub',
    members: 5600,
    category: 'General',
    description:
      'Open discussion forum for all registered buyers, sellers, and trade partners.',
    image_url:
      'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-05T00:00:00.000Z',
  },
];

export function slugifyGroupName(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `group-${Date.now()}`;
}

export async function getFeedAlgorithmConfig(): Promise<FeedAlgorithmConfig> {
  try {
    const row = await database
      .prepare('SELECT * FROM feed_ranking_config WHERE id = ?')
      .get('singleton') as any;
    if (!row) return DEFAULT_FEED_ALGORITHM_CONFIG;
    const weights = JSON.parse(row.weights_json || '{}');
    const recycling = JSON.parse(row.recycling_config_json || '{}');
    const carousel = JSON.parse(row.carousel_config_json || '{}');
    return {
      weights: { ...DEFAULT_FEED_ALGORITHM_CONFIG.weights, ...weights },
      recycling: { ...DEFAULT_FEED_ALGORITHM_CONFIG.recycling, ...recycling },
      carousel: { ...DEFAULT_FEED_ALGORITHM_CONFIG.carousel, ...carousel },
      updated_at: row.updated_at,
      updated_by: row.updated_by,
    };
  } catch {
    return DEFAULT_FEED_ALGORITHM_CONFIG;
  }
}

export async function saveFeedAlgorithmConfig(
  updates: Partial<FeedAlgorithmConfig>,
  updatedBy?: string | null
): Promise<FeedAlgorithmConfig> {
  const current = await getFeedAlgorithmConfig();
  const nextWeights = { ...current.weights, ...(updates.weights || {}) };
  const weightSum =
    Number(nextWeights.interestMatch || 0) +
    Number(nextWeights.engagementQuality || 0) +
    Number(nextWeights.followRelationship || 0) +
    Number(nextWeights.postFreshness || 0) +
    Number(nextWeights.postQuality || 0) +
    Number(nextWeights.contentDiversity || 0);

  if (weightSum > 0) {
    nextWeights.interestMatch = Number((nextWeights.interestMatch / weightSum).toFixed(4));
    nextWeights.engagementQuality = Number((nextWeights.engagementQuality / weightSum).toFixed(4));
    nextWeights.followRelationship = Number((nextWeights.followRelationship / weightSum).toFixed(4));
    nextWeights.postFreshness = Number((nextWeights.postFreshness / weightSum).toFixed(4));
    nextWeights.postQuality = Number((nextWeights.postQuality / weightSum).toFixed(4));
    nextWeights.contentDiversity = Number((nextWeights.contentDiversity / weightSum).toFixed(4));
  }

  const nextConfig: FeedAlgorithmConfig = {
    weights: nextWeights,
    recycling: { ...current.recycling, ...(updates.recycling || {}) },
    carousel: { ...current.carousel, ...(updates.carousel || {}) },
    updated_by: updatedBy || current.updated_by || null,
    updated_at: new Date().toISOString(),
  };

  (database
    .prepare(
      `INSERT INTO feed_ranking_config (id, weights_json, recycling_config_json, carousel_config_json, updated_by, updated_at)
       VALUES ('singleton', ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         weights_json = excluded.weights_json,
         recycling_config_json = excluded.recycling_config_json,
         carousel_config_json = excluded.carousel_config_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    ) as any)
    .run(
      JSON.stringify(nextConfig.weights),
      JSON.stringify(nextConfig.recycling),
      JSON.stringify(nextConfig.carousel),
      nextConfig.updated_by || null,
      nextConfig.updated_at
    );

  return nextConfig;
}

export function computePostQualityScore(post: {
  content?: string | null;
  title?: string | null;
  has_images?: boolean;
  has_video?: boolean;
  has_poll?: boolean;
  linked_product_id?: string | null;
  author_is_verified?: boolean;
}): number {
  let score = 0.35;
  const contentLen = String(post.content || '').trim().length;
  if (contentLen >= 40) score += 0.15;
  if (contentLen >= 120) score += 0.1;
  if (String(post.title || '').trim().length >= 5) score += 0.08;
  if (post.has_images || post.has_video) score += 0.14;
  if (post.has_poll) score += 0.12;
  if (post.linked_product_id) score += 0.08;
  if (post.author_is_verified) score += 0.08;
  return Math.min(1, Math.max(0.1, Number(score.toFixed(4))));
}

export async function resolveOrCreateGroupRecord(input: {
  id?: string | null;
  name: string;
  description?: string | null;
  category?: string | null;
  members?: number;
  image_url?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string | null;
}): Promise<{ id: string; name: string; slug: string } | null> {
  return database.transaction(async () => {
    const cleanName = String(input.name || '').trim();
    if (!cleanName || cleanName.toLowerCase() === 'general discussion') return null;

    const slug = slugifyGroupName(cleanName);
    const now = new Date().toISOString();

    try {
      const existing = await database
        .prepare('SELECT id, name, slug, status, is_blocked FROM feed_groups WHERE LOWER(slug) = LOWER(?) OR LOWER(name) = LOWER(?) LIMIT 1')
        .get(slug, cleanName) as any;

      if (existing) {
        return {
          id: String(existing.id),
          name: String(existing.name),
          slug: String(existing.slug),
        };
      }

      const groupId = String(input.id || `grp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
      await database
        .prepare(
          `INSERT OR IGNORE INTO feed_groups (
          id, name, slug, description, category, image_url,
          privacy, status, is_blocked, members_count,
          created_by, created_by_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'public', 'active', 0, ?, ?, ?, ?, ?)`
        )
        .run(
          groupId,
          cleanName,
          slug,
          input.description || 'Community trade and merchant discussion group.',
          input.category || 'General Discussion',
          input.image_url || null,
          Math.max(1, Number(input.members) || 1),
          input.created_by || null,
          input.created_by_name || null,
          input.created_at || now,
          now
        );

      const created = await database
        .prepare('SELECT id, name, slug FROM feed_groups WHERE slug = ? LIMIT 1')
        .get(slug) as any;
      return created
        ? { id: String(created.id), name: String(created.name), slug: String(created.slug) }
        : { id: groupId, name: cleanName, slug };
    } catch (err) {
      console.error('[FeedSync] Error resolving group record:', err);
      return null;
    }
  });
}

export async function upsertFeedPostRecord(rawPost: any, authorUser?: User | null): Promise<void> {
  return database.transaction(async () => {
    if (!rawPost || !rawPost.id) return;
    const postId = String(rawPost.id);
    const authorId = String(rawPost.author_id || authorUser?.id || '').trim();
    if (!authorId) return;

    const author = authorUser || await db.findUserById(authorId);
    const cleanGroup =
      typeof rawPost.group === 'string' &&
      rawPost.group.trim() &&
      rawPost.group.trim().toLowerCase() !== 'general discussion'
        ? rawPost.group.trim()
        : null;

    let groupId: string | null = rawPost.group_id ? String(rawPost.group_id) : null;
    if (cleanGroup && !groupId) {
      const grp = await resolveOrCreateGroupRecord({
        name: cleanGroup,
        created_by: authorId,
        created_by_name: author?.name,
      });
      if (grp) groupId = grp.id;
    }

    const imageUrls: string[] = Array.isArray(rawPost.image_urls)
      ? rawPost.image_urls.filter((u: any) => typeof u === 'string' && u.trim())
      : rawPost.image_url
      ? [String(rawPost.image_url).trim()]
      : [];
    const videoUrl =
      typeof rawPost.video_url === 'string' && rawPost.video_url.trim()
        ? rawPost.video_url.trim()
        : null;

    const hasImages = imageUrls.length > 0;
    const hasVideo = Boolean(videoUrl);
    const mediaType =
      hasImages && hasVideo ? 'mixed' : hasVideo ? 'video' : hasImages ? 'image' : 'none';

    const hasPoll = Boolean(
      rawPost.poll &&
        typeof rawPost.poll === 'object' &&
        String(rawPost.poll.question || '').trim() &&
        Array.isArray(rawPost.poll.options) &&
        rawPost.poll.options.length >= 2
    );

    let productSegment: string | null = rawPost.product_segment || null;
    if (rawPost.linked_product_id && !productSegment) {
      const prod = db.getAllProducts().find((p) => String(p.id) === String(rawPost.linked_product_id));
      if (prod?.vendor_type) {
        const vt = String(prod.vendor_type).toLowerCase();
        productSegment = vt === 'wholesaler' ? 'wholesale' : vt === 'importer' ? 'import' : 'retail';
      }
    }

    const contentType =
      rawPost.content_type ||
      classifyFeedContentType({
        content: rawPost.content,
        title: rawPost.article_title || rawPost.title,
        tag: rawPost.tag,
        group: cleanGroup,
        group_id: groupId,
        linked_product_id: rawPost.linked_product_id || null,
        product_segment: productSegment,
        author_role: rawPost.author_role || author?.role,
        author_business_type: author?.business_type,
        has_images: hasImages,
        has_video: hasVideo,
        has_poll: hasPoll,
      });

    const pollStartsAt = hasPoll ? rawPost.poll.startsAt || rawPost.created_at || new Date().toISOString() : null;
    const pollEndsAt = hasPoll ? rawPost.poll.endsAt || null : null;
    const isPollExpiredByTime = Boolean(
      pollEndsAt && Number.isFinite(new Date(pollEndsAt).getTime()) && new Date(pollEndsAt).getTime() <= Date.now()
    );
    const isClosed = hasPoll && (Boolean(rawPost.poll.isClosed) || isPollExpiredByTime) ? 1 : 0;
    const pollClosedAt = hasPoll && isClosed ? rawPost.poll.closedAt || pollEndsAt || new Date().toISOString() : null;

    const status: 'published' | 'unpublished' | 'deleted' =
      String(rawPost.status || '').toLowerCase() === 'deleted'
        ? 'deleted'
        : String(rawPost.status || '').toLowerCase() === 'unpublished' || rawPost.is_hidden === true
        ? 'unpublished'
        : 'published';

    const moderationStatus: 'published' | 'removed' | 'suspended' | 'deleted' =
      (rawPost.moderation_status as any) ||
      (status === 'published' ? 'published' : status === 'deleted' ? 'deleted' : 'removed');

    const qualityScore = computePostQualityScore({
      content: rawPost.content,
      title: rawPost.article_title || rawPost.title,
      has_images: hasImages,
      has_video: hasVideo,
      has_poll: hasPoll,
      linked_product_id: rawPost.linked_product_id || null,
      author_is_verified: Boolean(author?.is_verified || author?.seller_status === 'approved'),
    });

    const createdAt = rawPost.created_at || new Date().toISOString();
    const updatedAt = rawPost.updated_at || createdAt;

    try {
      await database
        .prepare(
          `INSERT INTO feed_posts (
          id, author_id, author_role, content_type, title, content, tag,
          group_id, group_name, linked_product_id, product_segment,
          media_type, media_urls_json, video_url,
          poll_question, poll_options_json, poll_duration_label,
          poll_starts_at, poll_ends_at, poll_closed_at, is_closed,
          quality_score, status, moderation_status, is_pinned,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          content_type = excluded.content_type,
          title = excluded.title,
          content = excluded.content,
          tag = excluded.tag,
          group_id = excluded.group_id,
          group_name = excluded.group_name,
          linked_product_id = excluded.linked_product_id,
          product_segment = excluded.product_segment,
          media_type = excluded.media_type,
          media_urls_json = excluded.media_urls_json,
          video_url = excluded.video_url,
          poll_question = excluded.poll_question,
          poll_options_json = excluded.poll_options_json,
          poll_duration_label = COALESCE(excluded.poll_duration_label, feed_posts.poll_duration_label),
          poll_starts_at = COALESCE(excluded.poll_starts_at, feed_posts.poll_starts_at),
          poll_ends_at = COALESCE(excluded.poll_ends_at, feed_posts.poll_ends_at),
          poll_closed_at = COALESCE(excluded.poll_closed_at, feed_posts.poll_closed_at),
          is_closed = MAX(feed_posts.is_closed, excluded.is_closed),
          quality_score = excluded.quality_score,
          status = excluded.status,
          moderation_status = excluded.moderation_status,
          is_pinned = excluded.is_pinned,
          updated_at = excluded.updated_at`
        )
        .run(
          postId,
          authorId,
          rawPost.author_role || author?.role || 'buyer',
          contentType,
          rawPost.article_title ? String(rawPost.article_title).trim() : null,
          String(rawPost.content || '').trim(),
          String(rawPost.tag || cleanGroup || 'Community Feed').trim(),
          groupId,
          cleanGroup,
          rawPost.linked_product_id ? String(rawPost.linked_product_id) : null,
          productSegment,
          mediaType,
          imageUrls.length > 0 ? JSON.stringify(imageUrls) : null,
          videoUrl,
          hasPoll ? String(rawPost.poll.question).trim() : null,
          hasPoll ? JSON.stringify(rawPost.poll.options) : null,
          hasPoll ? rawPost.poll.durationLabel || null : null,
          pollStartsAt,
          pollEndsAt,
          pollClosedAt,
          isClosed,
          qualityScore,
          status,
          moderationStatus,
          rawPost.is_pinned ? 1 : 0,
          createdAt,
          updatedAt
        );
    } catch (err) {
      console.error('[FeedSync] Error upserting feed_posts record:', err);
    }
  });
}

export async function deleteFeedPostRecord(postId: string): Promise<void> {
  return database.transaction(async () => {
    try {
      await database.prepare('DELETE FROM feed_posts WHERE id = ?').run(String(postId));
      await database.prepare('DELETE FROM feed_reactions WHERE post_id = ?').run(String(postId));
      await database.prepare('DELETE FROM feed_saves WHERE post_id = ?').run(String(postId));
      await database.prepare('DELETE FROM feed_shares WHERE post_id = ?').run(String(postId));
      await database.prepare('DELETE FROM feed_hides WHERE post_id = ?').run(String(postId));
      await database.prepare('DELETE FROM feed_impressions WHERE post_id = ?').run(String(postId));
    } catch (err) {
      console.error('[FeedSync] Error deleting feed post records:', err);
    }
  });
}

export async function updatePostEngagementCounters(postId: string): Promise<void> {
  return database.transaction(async () => {
    const pid = String(postId || '').trim();
    if (!pid) return;
    try {
      const likesRow = await database
        .prepare('SELECT COUNT(*) as cnt FROM feed_reactions WHERE post_id = ?')
        .get(pid) as { cnt?: number } | undefined;
      const commentsRow = await database
        .prepare("SELECT COUNT(*) as cnt FROM feed_comments WHERE post_id = ? AND status = 'published'")
        .get(pid) as { cnt?: number } | undefined;
      const sharesRow = await database
        .prepare('SELECT COUNT(*) as cnt FROM feed_shares WHERE post_id = ?')
        .get(pid) as { cnt?: number } | undefined;
      const savesRow = await database
        .prepare('SELECT COUNT(*) as cnt FROM feed_saves WHERE post_id = ?')
        .get(pid) as { cnt?: number } | undefined;
      const pollVotesRow = await database
        .prepare('SELECT COUNT(*) as cnt FROM feed_poll_votes WHERE post_id = ?')
        .get(pid) as { cnt?: number } | undefined;
      const viewsRow = await database
        .prepare('SELECT COALESCE(SUM(view_count), 0) as cnt FROM feed_impressions WHERE post_id = ?')
        .get(pid) as { cnt?: number } | undefined;

      const likes = Number(likesRow?.cnt || 0);
      const comments = Number(commentsRow?.cnt || 0);
      const shares = Number(sharesRow?.cnt || 0);
      const saves = Number(savesRow?.cnt || 0);
      const pollVotes = Number(pollVotesRow?.cnt || 0);
      const views = Number(viewsRow?.cnt || 0);

      // Weighted engagement quality score (comments & shares & saves & votes weigh heavier than passive views)
      const rawScore = likes * 1.5 + comments * 3.0 + shares * 4.0 + saves * 3.5 + pollVotes * 2.0 + Math.min(views, 200) * 0.1;
      const normalizedScore = Math.min(1, Number((rawScore / 45).toFixed(4)));

      await database
        .prepare(
          `UPDATE feed_posts
         SET likes_count = ?, comments_count = ?, shares_count = ?, saves_count = ?, views_count = ?, engagement_score = ?
         WHERE id = ?`
        )
        .run(likes, comments, shares, saves, views, normalizedScore, pid);
    } catch (err) {
      console.error('[FeedSync] Failed updating engagement counters:', err);
    }
  });
}

export async function syncUserFollowRecord(
  followerId: string,
  followingId: string,
  action: 'follow' | 'unfollow'
): Promise<void> {
  return database.transaction(async () => {
    const fId = String(followerId || '').trim();
    const tId = String(followingId || '').trim();
    if (!fId || !tId || fId === tId) return;
    try {
      if (action === 'follow') {
        await database
          .prepare('INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)')
          .run(fId, tId, new Date().toISOString());
      } else {
        await database
          .prepare('DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?')
          .run(fId, tId);
      }
    } catch (err) {
      console.error('[FeedSync] Failed syncing follow record:', err);
    }
  });
}

export async function syncGroupMembershipRecord(
  userId: string,
  groupInput: { id?: string; name: string; description?: string; category?: string; members?: number; image_url?: string },
  action: 'join' | 'leave' | 'delete'
): Promise<string | null> {
  return database.transaction(async () => {
    const uid = String(userId || '').trim();
    const groupName = String(groupInput?.name || '').trim();
    if (!uid || !groupName) return null;

    try {
      const slug = slugifyGroupName(groupName);
      let grp = await database
        .prepare('SELECT id, members_count FROM feed_groups WHERE id = ? OR LOWER(slug) = LOWER(?) OR LOWER(name) = LOWER(?) LIMIT 1')
        .get(groupInput.id || '', slug, groupName) as any;

      if (action === 'delete') {
        if (grp?.id) {
          await database.prepare("UPDATE feed_groups SET status = 'deleted', updated_at = ? WHERE id = ?").run(new Date().toISOString(), grp.id);
          await database.prepare('DELETE FROM feed_group_members WHERE group_id = ?').run(grp.id);
          return String(grp.id);
        }
        return null;
      }

      if (!grp && action === 'join') {
        const created = await resolveOrCreateGroupRecord({
          id: groupInput.id,
          name: groupName,
          description: groupInput.description,
          category: groupInput.category,
          members: groupInput.members,
          image_url: groupInput.image_url,
          created_by: uid,
        });
        if (!created) return null;
        grp = { id: created.id, members_count: groupInput.members || 1 };
      }

      if (!grp) return null;
      const gid = String(grp.id);

      if (action === 'join') {
        const info = await database
          .prepare('INSERT OR IGNORE INTO feed_group_members (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
          .run(gid, uid, 'member', new Date().toISOString());
        if (Number(info.changes || 0) > 0) {
          await database.prepare('UPDATE feed_groups SET members_count = members_count + 1, updated_at = ? WHERE id = ?').run(new Date().toISOString(), gid);
        }
      } else if (action === 'leave') {
        const info = await database
          .prepare('DELETE FROM feed_group_members WHERE group_id = ? AND user_id = ?')
          .run(gid, uid);
        if (Number(info.changes || 0) > 0) {
          await database.prepare('UPDATE feed_groups SET members_count = MAX(1, members_count - 1), updated_at = ? WHERE id = ?').run(new Date().toISOString(), gid);
        }
      }
      return gid;
    } catch (err) {
      console.error('[FeedSync] Failed syncing group membership:', err);
      return null;
    }
  });
}

let hasBootSynced = false;

/**
 * Idempotently ensures default ranking config, default groups, user follows, and user posts
 * are synced into indexed SQLite tables without touching original created_at timestamps.
 * Also seeds real database starter posts ONLY when feed_posts has zero records on a blank DB.
 */
export async function ensureMarketFeedSynced(): Promise<void> {
  if (hasBootSynced) return;
  hasBootSynced = true;

  try {
    // 1. Seed default ranking configuration
    const existingCfg = await database
      .prepare("SELECT id FROM feed_ranking_config WHERE id = 'singleton'")
      .get();
    if (!existingCfg) {
      await saveFeedAlgorithmConfig(DEFAULT_FEED_ALGORITHM_CONFIG, 'system');
    }

    // 2. Sync default suggested public groups
    for (const g of DEFAULT_SUGGESTED_GROUPS) {
      await resolveOrCreateGroupRecord({
        id: g.id,
        name: g.name,
        description: g.description,
        category: g.category,
        members: g.members,
        image_url: g.image_url,
        created_at: g.created_at,
      });
    }

    // 3. Backfill users' follows, groups, and posts
    const allUsers = db.getAllUsers();
    const userLookup = new Map<string, User>();
    for (const u of allUsers) {
      userLookup.set(u.id.toLowerCase(), u);
      if (u.shop_id) userLookup.set(u.shop_id.toLowerCase(), u);
      if (u.customer_id) userLookup.set(u.customer_id.toLowerCase(), u);
    }

    for (const u of allUsers) {
      if (Array.isArray(u.following_sellers)) {
        for (const entry of u.following_sellers) {
          const rawId =
            typeof entry === 'string'
              ? entry
              : String(entry?.id || entry?.seller_id || entry?.user_id || '').trim();
          if (!rawId) continue;
          const target = userLookup.get(rawId.toLowerCase());
          const targetId = target?.id || rawId;
          if (targetId && targetId !== u.id) {
            await database
              .prepare('INSERT OR IGNORE INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, ?)')
              .run(u.id, targetId, typeof entry === 'object' ? entry?.followed_at || u.created_at : u.created_at);
          }
        }
      }

      if (Array.isArray(u.joined_groups)) {
        for (const g of u.joined_groups) {
          if (g && g.name) {
            const grp = await resolveOrCreateGroupRecord({
              id: g.id,
              name: g.name,
              description: g.description,
              category: g.category,
              members: g.members,
              image_url: g.image_url,
              created_by: g.created_by || u.id,
              created_by_name: g.created_by_name || u.name,
              created_at: g.created_at,
            });
            if (grp) {
              await database
                .prepare('INSERT OR IGNORE INTO feed_group_members (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
                .run(grp.id, u.id, g.isCreator ? 'admin' : 'member', g.created_at || u.created_at);
            }
          }
        }
      }

      if (Array.isArray(u.posts)) {
        for (const p of u.posts) {
          if (p && p.id) {
            await upsertFeedPostRecord(p, u);
          }
        }
      }
    }

    // 4. Sync comment counts & moderation overrides from existing tables
    const overrides = await database.prepare('SELECT target_id, status FROM feed_content_overrides WHERE target_type = ?').all('post') as any[];
    for (const ov of overrides) {
      const modStatus = String(ov.status || 'published');
      const status = modStatus === 'published' ? 'published' : modStatus === 'deleted' ? 'deleted' : 'unpublished';
      await database
        .prepare('UPDATE feed_posts SET moderation_status = ?, status = ? WHERE id = ?')
        .run(modStatus, status, String(ov.target_id));
    }

    // 5. Seed real DB starter posts ONLY if zero posts exist in feed_posts on initial boot
    const countRow = await database.prepare('SELECT COUNT(*) as cnt FROM feed_posts').get() as { cnt?: number };
    if (Number(countRow?.cnt || 0) === 0 && allUsers.length > 0) {
      const sellerUser = allUsers.find((u) => u.role === 'seller' && !u.is_banned) || allUsers[0];
      const buyerUser = allUsers.find((u) => u.role === 'buyer' && !u.is_banned) || sellerUser;
      const sampleProd = db.getAllProducts().find((p) => p.status === 'active' && Number(p.stock) > 0);
      const now = Date.now();
      const pollTiming = resolvePollDates({ preset: '3d', startsAt: new Date(now - 2 * 3600 * 1000).toISOString() });

      const starterPosts: Array<{ user: User; post: any }> = [
        {
          user: sellerUser,
          post: {
            id: `post_seed_retail_${sellerUser.id}`,
            article_title: sampleProd ? `Fresh Stock Alert: ${sampleProd.title}` : 'Fresh Handcrafted Ceramic Collection Ready to Ship',
            content:
              'New batch verified in Dhaka warehouse with Cash on Delivery and courier dispatch within 24 hours. Retail buyers can order single units directly from our verified shop storefront.',
            tag: 'Retail',
            linked_product_id: sampleProd?.id,
            product_segment: 'retail',
            content_type: 'retail_product',
            image_urls: sampleProd?.image_url ? [sampleProd.image_url] : undefined,
            image_url: sampleProd?.image_url || undefined,
            status: 'published',
            created_at: new Date(now - 45 * 60 * 1000).toISOString(),
            updated_at: new Date(now - 45 * 60 * 1000).toISOString(),
          },
        },
        {
          user: buyerUser,
          post: {
            id: `post_seed_poll_${buyerUser.id}`,
            article_title: 'Community Sourcing Poll',
            content: 'Helping importers and local merchants decide next month bulk restock priorities.',
            tag: 'Sourcing Poll',
            content_type: 'poll',
            poll: {
              question: 'Which category needs better wholesale MOQ pricing in BD right now?',
              options: [
                { id: 'opt_1', text: 'Smart Accessories & Tech' },
                { id: 'opt_2', text: 'Home & Kitchen Essentials' },
                { id: 'opt_3', text: 'Apparel & Knitwear Lots' },
              ],
              allowMultiple: false,
              durationLabel: pollTiming.durationLabel,
              startsAt: pollTiming.startsAt,
              endsAt: pollTiming.endsAt,
              isClosed: false,
            },
            status: 'published',
            created_at: new Date(now - 2 * 3600 * 1000).toISOString(),
            updated_at: new Date(now - 2 * 3600 * 1000).toISOString(),
          },
        },
        {
          user: sellerUser,
          post: {
            id: `post_seed_wholesale_${sellerUser.id}`,
            article_title: 'B2B Bulk Carton Pricing & MOQ Tips for Retailers',
            content:
              'When negotiating carton MOQs with factory suppliers, always verify per-piece net weight vs carton CBM before locking advance payment so your domestic courier cost stays predictable.',
            tag: 'Wholesale Sourcing',
            group: 'Wholesale & B2B Traders BD',
            content_type: 'group_post',
            status: 'published',
            created_at: new Date(now - 5 * 3600 * 1000).toISOString(),
            updated_at: new Date(now - 5 * 3600 * 1000).toISOString(),
          },
        },
        {
          user: buyerUser,
          post: {
            id: `post_seed_import_${buyerUser.id}`,
            article_title: 'Air vs Sea Freight Cost Checklist for First-Time Importers',
            content:
              'How do experienced importers split urgent electronics by air freight while consolidating heavier homeware by sea shipment? Looking for real margin tips from verified traders.',
            tag: 'Customs & Trade',
            content_type: 'import_product',
            status: 'published',
            created_at: new Date(now - 26 * 3600 * 1000).toISOString(),
            updated_at: new Date(now - 26 * 3600 * 1000).toISOString(),
          },
        },
      ];

      for (const item of starterPosts) {
        const existingPosts = Array.isArray(item.user.posts) ? [...item.user.posts] : [];
        if (!existingPosts.some((ep: any) => String(ep.id) === String(item.post.id))) {
          await db.changeUserList(item.user.id, 'posts', (current) => [item.post, ...current]);
          await upsertFeedPostRecord(item.post, item.user);
        }
      }
    }

    const postRows = await database.prepare('SELECT id FROM feed_posts').all() as Array<{ id: string }>;
    for (const r of postRows) {
      await updatePostEngagementCounters(r.id);
    }
  } catch (err) {
    console.error('[FeedSync] Startup sync notice:', err);
  }
}
