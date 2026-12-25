import { database } from '../../database/drizzle';
import { db, User, Product } from '../Repositories/db';
import { getPublicSellerLevelMap } from './levelService';
import { hydratePollStateForPosts } from './marketFeedPollService';
import { marketFeedReportService } from './marketFeedReportService';
import { processExpiredPollsSweep } from './marketFeedNotificationService';
import { buildPublicProfilePayload } from './profileService';
import {
  DEFAULT_FEED_ALGORITHM_CONFIG,
  FeedAlgorithmConfig,
  getFeedAlgorithmConfig,
} from './marketFeedSyncService';

export type FeedFilterMode = 'all' | 'sellers' | 'community' | 'own' | 'saved';

export interface RankedFeedQuery {
  viewer?: { id?: string; role?: string } | null;
  filter?: FeedFilterMode;
  tag?: string | null;
  search?: string | null;
  cursor?: string | null;
  limit?: number;
  sessionKey?: string | null;
}

export interface DiscoverProductItem {
  id: string;
  title: string;
  segment: 'retail' | 'wholesale' | 'import';
  category: string;
  price: number;
  originalPrice?: number;
  moq?: number;
  originCountry?: string;
  image: string;
  inStock: boolean;
  stock: number;
  seller: {
    id: string;
    name: string;
    badge: string;
    level?: string;
    levelLabel?: string;
    badgeUrl?: string | null;
  };
  relevanceScore: number;
}

export interface DiscoverGroupItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  members: number;
  image_url?: string;
  created_by?: string;
  created_by_name?: string;
  created_at?: string;
  relevanceScore: number;
}

interface ViewerSignalProfile {
  viewerId: string | null;
  followedIds: Set<string>;
  joinedGroupIds: Set<string>;
  joinedGroupNamesLower: Set<string>;
  savedPostIds: Set<string>;
  likedPostIds: Set<string>;
  hiddenPostIds: Set<string>;
  votedPollIds: Set<string>;
  impressions: Map<string, { viewCount: number; lastSeenAt: string; clicked: boolean }>;
  interestWeights: Map<string, number>;
}

interface SnapshotCacheEntry {
  expiresAt: number;
  orderedIds: string[];
  recycledIds: Set<string>;
}

const FEED_CACHE_TTL_MS = 20_000;
const feedSnapshotCache = new Map<string, SnapshotCacheEntry>();

export function invalidateFeedRankingCache(viewerId?: string | null): void {
  if (!viewerId) {
    feedSnapshotCache.clear();
    return;
  }
  const prefix = `${viewerId}::`;
  for (const key of feedSnapshotCache.keys()) {
    if (key.startsWith(prefix)) {
      feedSnapshotCache.delete(key);
    }
  }
}

function addInterestWeight(map: Map<string, number>, key: string, weight: number): void {
  const clean = String(key || '').trim().toLowerCase();
  if (!clean) return;
  map.set(clean, (map.get(clean) || 0) + weight);
}

async function buildViewerSignalProfile(viewerId: string | null): Promise<ViewerSignalProfile> {
  const followedIds = new Set<string>();
  const joinedGroupIds = new Set<string>();
  const joinedGroupNamesLower = new Set<string>();
  const savedPostIds = new Set<string>();
  const likedPostIds = new Set<string>();
  const hiddenPostIds = new Set<string>();
  const votedPollIds = new Set<string>();
  const impressions = new Map<string, { viewCount: number; lastSeenAt: string; clicked: boolean }>();
  const interestWeights = new Map<string, number>();

  if (!viewerId) {
    return {
      viewerId: null,
      followedIds,
      joinedGroupIds,
      joinedGroupNamesLower,
      savedPostIds,
      likedPostIds,
      hiddenPostIds,
      votedPollIds,
      impressions,
      interestWeights,
    };
  }

  try {
    const followRows = await database
      .prepare('SELECT following_id FROM user_follows WHERE follower_id = ?')
      .all(viewerId) as Array<{ following_id: string }>;
    for (const r of followRows) followedIds.add(String(r.following_id));

    const grpRows = await database
      .prepare(
        `SELECT gm.group_id, fg.name, fg.category
         FROM feed_group_members gm
         LEFT JOIN feed_groups fg ON fg.id = gm.group_id
         WHERE gm.user_id = ?`
      )
      .all(viewerId) as any[];
    for (const r of grpRows) {
      joinedGroupIds.add(String(r.group_id));
      if (r.name) joinedGroupNamesLower.add(String(r.name).trim().toLowerCase());
      if (r.category) addInterestWeight(interestWeights, r.category, 2.5);
    }

    const savedRows = await database
      .prepare('SELECT post_id FROM feed_saves WHERE user_id = ?')
      .all(viewerId) as Array<{ post_id: string }>;
    for (const r of savedRows) savedPostIds.add(String(r.post_id));

    const likedRows = await database
      .prepare('SELECT post_id FROM feed_reactions WHERE user_id = ?')
      .all(viewerId) as Array<{ post_id: string }>;
    for (const r of likedRows) likedPostIds.add(String(r.post_id));

    const hiddenRows = await database
      .prepare('SELECT post_id FROM feed_hides WHERE user_id = ?')
      .all(viewerId) as Array<{ post_id: string }>;
    for (const r of hiddenRows) hiddenPostIds.add(String(r.post_id));

    const voteRows = await database
      .prepare('SELECT post_id FROM feed_poll_votes WHERE user_id = ?')
      .all(viewerId) as Array<{ post_id: string }>;
    for (const r of voteRows) votedPollIds.add(String(r.post_id));

    const impRows = await database
      .prepare('SELECT post_id, view_count, last_seen_at, clicked FROM feed_impressions WHERE user_id = ?')
      .all(viewerId) as any[];
    for (const r of impRows) {
      impressions.set(String(r.post_id), {
        viewCount: Number(r.view_count || 1),
        lastSeenAt: String(r.last_seen_at || ''),
        clicked: Boolean(r.clicked),
      });
    }

    const intRows = await database
      .prepare('SELECT interest_type, interest_key, weight FROM user_interests WHERE user_id = ? ORDER BY weight DESC LIMIT 80')
      .all(viewerId) as any[];
    for (const r of intRows) {
      addInterestWeight(interestWeights, String(r.interest_key), Number(r.weight || 1));
    }

    // Derive implicit marketplace affinity from orders + wishlist
    const user = await db.findUserById(viewerId);
    if (user?.business_type) {
      addInterestWeight(interestWeights, user.business_type, 2.0);
    }
    if (Array.isArray(user?.wishlist) && user.wishlist.length > 0) {
      const prodMap = new Map(db.getAllProducts().map((p) => [p.id, p]));
      for (const pid of user.wishlist.slice(0, 20)) {
        const prod = prodMap.get(String(pid));
        if (prod) {
          addInterestWeight(interestWeights, prod.category, 2.0);
          if (prod.vendor_type) addInterestWeight(interestWeights, prod.vendor_type, 1.5);
        }
      }
    }
    const orders = db.getAllOrders().filter((o) => o.buyer_id === viewerId).slice(0, 15);
    for (const o of orders) {
      if (o.order_segment) addInterestWeight(interestWeights, o.order_segment, 2.5);
      for (const item of o.items || []) {
        if (item.segment) addInterestWeight(interestWeights, item.segment, 1.5);
        if (item.seller_id) addInterestWeight(interestWeights, `seller:${item.seller_id}`, 2.5);
      }
    }
  } catch (err) {
    console.error('[FeedRanking] Error loading viewer profile signals:', err);
  }

  return {
    viewerId,
    followedIds,
    joinedGroupIds,
    joinedGroupNamesLower,
    savedPostIds,
    likedPostIds,
    hiddenPostIds,
    votedPollIds,
    impressions,
    interestWeights,
  };
}

export async function recordUserInterestSignal(
  userId: string | undefined | null,
  interestType: string,
  interestKey: string,
  delta = 1
): Promise<void> {
  const uid = String(userId || '').trim();
  const typeClean = String(interestType || 'topic').trim().toLowerCase();
  const keyClean = String(interestKey || '').trim().toLowerCase();
  if (!uid || !keyClean || !Number.isFinite(delta)) return;

  try {
    await database
      .prepare(
        `INSERT INTO user_interests (user_id, interest_type, interest_key, weight, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(user_id, interest_type, interest_key) DO UPDATE SET
           weight = MIN(100, MAX(0.1, user_interests.weight + excluded.weight)),
           updated_at = excluded.updated_at`
      )
      .run(uid, typeClean, keyClean, delta, new Date().toISOString());
  } catch (err) {
    console.error('[FeedRanking] Failed updating user_interests:', err);
  }
}

export async function trackFeedImpressions(
  userId: string,
  entries: Array<{ postId: string; clicked?: boolean; dwellMs?: number }>
): Promise<void> {
  const uid = String(userId || '').trim();
  if (!uid || !Array.isArray(entries) || entries.length === 0) return;

  const now = new Date().toISOString();
  const checkPostStmt = database.prepare(
    "SELECT id FROM feed_posts WHERE id = ? AND status = 'published' AND moderation_status = 'published' LIMIT 1"
  );
  const stmt = database.prepare(
    `INSERT INTO feed_impressions (user_id, post_id, view_count, last_seen_at, clicked, dwell_ms)
     VALUES (?, ?, 1, ?, ?, ?)
     ON CONFLICT(user_id, post_id) DO UPDATE SET
       view_count = feed_impressions.view_count + 1,
       last_seen_at = excluded.last_seen_at,
       clicked = MAX(feed_impressions.clicked, excluded.clicked),
       dwell_ms = feed_impressions.dwell_ms + excluded.dwell_ms`
  );

  for (const entry of entries.slice(0, 30)) {
    const pid = String(entry?.postId || '').trim();
    if (!pid) continue;
    const exists = await checkPostStmt.get(pid);
    if (!exists) continue;
    await stmt.run(uid, pid, now, entry.clicked ? 1 : 0, Math.max(0, Number(entry.dwellMs) || 0));
    await database.prepare('UPDATE feed_posts SET views_count = views_count + 1 WHERE id = ?').run(pid);
  }
}

function computeFreshnessScore(createdAtIso: string): number {
  const createdMs = new Date(createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return 0.2;
  const ageHours = Math.max(0, (Date.now() - createdMs) / (1000 * 60 * 60));
  // Smooth half-life decay around 24h while keeping relevant older posts alive cleanly
  return Number((Math.exp(-ageHours / 36)).toFixed(4));
}

function computeInterestScore(
  row: any,
  signals: ViewerSignalProfile,
  author: User | undefined
): number {
  if (signals.interestWeights.size === 0) {
    // Baseline relevance for cold-start users: favor informative product/poll/group mix
    return row.content_type === 'poll' ? 0.72 : row.linked_product_id ? 0.68 : 0.55;
  }

  let matchedWeight = 0;
  let maxWeight = 0;
  for (const w of signals.interestWeights.values()) {
    if (w > maxWeight) maxWeight = w;
  }

  const tagLower = String(row.tag || '').trim().toLowerCase();
  const segmentLower = String(row.product_segment || '').trim().toLowerCase();
  const typeLower = String(row.content_type || '').trim().toLowerCase();
  const groupLower = String(row.group_name || '').trim().toLowerCase();
  const textCombined = `${row.title || ''} ${row.content || ''} ${tagLower}`.toLowerCase();

  for (const [key, w] of signals.interestWeights.entries()) {
    if (
      key === tagLower ||
      key === segmentLower ||
      key === typeLower ||
      key === groupLower ||
      key === `seller:${row.author_id}` ||
      (author?.business_type && key === author.business_type.toLowerCase()) ||
      (key.length >= 3 && !key.startsWith('seller:') && textCombined.includes(key))
    ) {
      matchedWeight += w;
    }
  }

  if (signals.joinedGroupIds.has(String(row.group_id || '')) || signals.joinedGroupNamesLower.has(groupLower)) {
    matchedWeight += 3.5;
  }

  const normalized = maxWeight > 0 ? Math.min(1, matchedWeight / (maxWeight * 2.2)) : 0.45;
  return Number(Math.max(0.2, normalized).toFixed(4));
}

function scoreFeedCandidate(params: {
  row: any;
  author: User | undefined;
  signals: ViewerSignalProfile;
  config: FeedAlgorithmConfig;
  typeFrequency: Map<string, number>;
}): number {
  const { row, author, signals, config, typeFrequency } = params;
  const w = config.weights;

  const interestScore = computeInterestScore(row, signals, author);
  const engagementScore = Math.min(1, Math.max(0, Number(row.engagement_score || 0)));
  const isFollowed = signals.followedIds.has(String(row.author_id));
  const isJoinedGroup =
    Boolean(row.group_id && signals.joinedGroupIds.has(String(row.group_id))) ||
    Boolean(row.group_name && signals.joinedGroupNamesLower.has(String(row.group_name).trim().toLowerCase()));
  const followScore = isFollowed ? 1.0 : isJoinedGroup ? 0.72 : 0.0;
  const freshnessScore = computeFreshnessScore(row.created_at);
  const qualityScore = Math.min(1, Math.max(0.1, Number(row.quality_score || 0.5)));

  const typeFreq = typeFrequency.get(String(row.content_type || 'general')) || 0;
  const diversityScore = Number((1 / (1 + typeFreq * 0.35)).toFixed(4));

  let total =
    interestScore * w.interestMatch +
    engagementScore * w.engagementQuality +
    followScore * w.followRelationship +
    freshnessScore * w.postFreshness +
    qualityScore * w.postQuality +
    diversityScore * w.contentDiversity;

  // Poll ranking rules:
  // Active unvoted non-own polls receive priority boost; creator's own or already-voted polls drop in priority
  if (row.poll_question) {
    const isCreator = signals.viewerId && String(row.author_id) === signals.viewerId;
    const hasVoted = signals.votedPollIds.has(String(row.id));
    const isClosed = Boolean(row.is_closed);
    if (!isClosed && !isCreator && !hasVoted) {
      total *= 1.18;
    } else if (hasVoted || isCreator) {
      total *= 0.72;
    } else if (isClosed) {
      total *= 0.65;
    }
  }

  // Pinned announcements get a modest lift without permanently starving personalized stream
  if (row.is_pinned) {
    total += 0.22;
  }

  // Seen-post penalty: avoid showing already-viewed posts ahead of fresh ones
  const imp = signals.impressions.get(String(row.id));
  if (imp && imp.viewCount > 0) {
    const hoursSinceSeen = (Date.now() - new Date(imp.lastSeenAt || 0).getTime()) / (1000 * 60 * 60);
    const decayMultiplier = hoursSinceSeen < 24 ? config.recycling.seenPenaltyFactor : 0.75;
    total *= decayMultiplier;
  }

  return Number(total.toFixed(6));
}

function applyDiversityOrdering<T extends { id: string; content_type: string; author_id: string; group_id?: string | null; group_name?: string | null; score: number }>(
  ranked: T[]
): T[] {
  const pool = [...ranked];
  const result: T[] = [];
  const usedIds = new Set<string>();

  while (pool.length > 0) {
    const prev1 = result[result.length - 1];
    const prev2 = result[result.length - 2];

    let chosenIdx = 0;
    for (let i = 0; i < Math.min(pool.length, 10); i++) {
      const cand = pool[i];
      const sameAuthorTwice =
        prev1 && cand.author_id === prev1.author_id && pool.some((p) => p.author_id !== prev1.author_id);
      const sameGroupAdjacent =
        cand.group_id &&
        prev1?.group_id &&
        cand.group_id === prev1.group_id &&
        pool.some((p) => p.group_id !== prev1.group_id);
      const sameTypeThree =
        prev1 &&
        prev2 &&
        cand.content_type === prev1.content_type &&
        cand.content_type === prev2.content_type &&
        pool.some((p) => p.content_type !== prev1.content_type);

      if (!sameAuthorTwice && !sameGroupAdjacent && !sameTypeThree) {
        chosenIdx = i;
        break;
      }
    }

    const [picked] = pool.splice(chosenIdx, 1);
    if (picked && !usedIds.has(picked.id)) {
      usedIds.add(picked.id);
      result.push(picked);
    }
  }

  return result;
}

export async function getRankedMarketFeed(query: RankedFeedQuery): Promise<{
  posts: any[];
  nextCursor: string | null;
  hasMore: boolean;
  totalAvailable: number;
  filterCounts: Record<FeedFilterMode, number>;
  carouselConfig: FeedAlgorithmConfig['carousel'];
  weights: FeedAlgorithmConfig['weights'];
  moderationState: Awaited<ReturnType<typeof marketFeedReportService.getPublicModerationState>>;
}> {
  await processExpiredPollsSweep();

  const viewerId = query.viewer?.id ? String(query.viewer.id) : null;
  const filter: FeedFilterMode = query.filter || 'all';
  const tagFilter = query.tag ? String(query.tag).trim() : null;
  const searchQuery = query.search ? String(query.search).trim().toLowerCase() : '';
  const limit = Math.min(25, Math.max(5, Number(query.limit) || 10));
  const offset = query.cursor ? Math.max(0, Number.parseInt(String(query.cursor), 10) || 0) : 0;

  const config = await getFeedAlgorithmConfig();
  const moderationState = await marketFeedReportService.getPublicModerationState();
  const hiddenModerationSet = new Set(moderationState.hiddenPostIds || []);
  const { sellerLevels } = await getPublicSellerLevelMap();
  const signals = await buildViewerSignalProfile(viewerId);

  const allUsers = db.getAllUsers();
  const usersById = new Map<string, User>(allUsers.map((u) => [u.id, u]));
  const productsById = new Map<string, Product>(db.getAllProducts().map((p) => [p.id, p]));
  const blockedGroupIds = new Set<string>();
  const blockedGroupNamesLower = new Set<string>();

  try {
    const blockedGroups = await database
      .prepare("SELECT id, name FROM feed_groups WHERE status != 'active' OR is_blocked = 1")
      .all() as any[];
    for (const bg of blockedGroups) {
      blockedGroupIds.add(String(bg.id));
      if (bg.name) blockedGroupNamesLower.add(String(bg.name).trim().toLowerCase());
    }
  } catch {}

  const rawRows = await database
    .prepare(
      `SELECT * FROM feed_posts
       WHERE status = 'published' AND moderation_status = 'published'`
    )
    .all() as any[];

  const filterCounts: Record<FeedFilterMode, number> = {
    all: 0,
    sellers: 0,
    community: 0,
    own: 0,
    saved: 0,
  };

  const eligibleRows: Array<{
    row: any;
    author: User | undefined;
    sourceType: 'own' | 'seller' | 'community';
    isSaved: boolean;
  }> = [];

  for (const row of rawRows) {
    const pid = String(row.id);
    if (hiddenModerationSet.has(pid) || signals.hiddenPostIds.has(pid)) {
      continue;
    }

    const author = usersById.get(String(row.author_id));
    if (!author || author.is_banned || author.is_suspended || author.feed_restricted) {
      continue;
    }

    const isSellerAuthor = author.role === 'seller';
    const isRestrictedSeller =
      isSellerAuthor &&
      (Boolean(author.is_locked) || String(author.seller_status || '').toLowerCase() !== 'approved');
    const isOwnPost = Boolean(viewerId && String(author.id) === viewerId);

    if (isRestrictedSeller && !isOwnPost) {
      continue;
    }

    // Never include or recycle posts belonging to blocked/deleted groups
    if (
      (row.group_id && blockedGroupIds.has(String(row.group_id))) ||
      (row.group_name && blockedGroupNamesLower.has(String(row.group_name).trim().toLowerCase()))
    ) {
      continue;
    }

    // Never show or recycle product posts whose linked product expired/archived/out-of-stock
    if (row.linked_product_id) {
      const linked = productsById.get(String(row.linked_product_id));
      if (!linked || linked.status !== 'active' || Number(linked.stock || 0) <= 0) {
        continue;
      }
    }

    if (tagFilter) {
      if (tagFilter.startsWith('#')) {
        const targetLower = tagFilter.toLowerCase();
        const combinedText = `${row.title || ''} ${row.content || ''} ${row.tag || ''}`;
        const extracted = extractHashtagsFromText(combinedText);
        if (
          String(row.tag || '').trim().toLowerCase() !== targetLower &&
          !extracted.some((h) => h.toLowerCase() === targetLower)
        ) {
          continue;
        }
      } else if (String(row.tag || '').trim() !== tagFilter) {
        continue;
      }
    }

    if (searchQuery) {
      const hay = `${row.title || ''} ${row.content || ''} ${author.name || ''} ${author.store_name || ''} ${row.tag || ''} ${row.group_name || ''}`.toLowerCase();
      if (!hay.includes(searchQuery)) continue;
    }

    const isFollowed = signals.followedIds.has(String(author.id));
    const sourceType: 'own' | 'seller' | 'community' = isOwnPost
      ? 'own'
      : isSellerAuthor || isFollowed
      ? 'seller'
      : 'community';
    const isSaved = signals.savedPostIds.has(pid);

    if (!isRestrictedSeller) {
      filterCounts.all += 1;
      if (sourceType === 'seller') filterCounts.sellers += 1;
      if (sourceType === 'community') filterCounts.community += 1;
      if (isSaved) filterCounts.saved += 1;
    }
    if (isOwnPost) filterCounts.own += 1;

    if (filter === 'sellers' && sourceType !== 'seller') continue;
    if (filter === 'community' && sourceType !== 'community') continue;
    if (filter === 'own' && sourceType !== 'own') continue;
    if (filter === 'saved' && !isSaved) continue;
    if (isRestrictedSeller && filter !== 'own') continue;

    eligibleRows.push({ row, author, sourceType, isSaved });
  }

  // Ranking snapshot cache key per viewer/filter/search/tag when paginating
  const cacheKey = `${viewerId || query.sessionKey || 'guest'}::${filter}::${tagFilter || ''}::${searchQuery}`;
  const nowMs = Date.now();
  let orderedIds: string[] = [];
  let recycledIds = new Set<string>();

  const cached = offset > 0 ? feedSnapshotCache.get(cacheKey) : undefined;
  const eligibleMap = new Map(eligibleRows.map((item) => [String(item.row.id), item]));

  if (cached && cached.expiresAt > nowMs) {
    orderedIds = cached.orderedIds.filter((id) => eligibleMap.has(id));
    recycledIds = cached.recycledIds;
  } else {
    // Tiered Content Recycling + Smart Ranking
    const recentCutoffMs = nowMs - config.recycling.recentHours * 3600 * 1000;
    const yesterdayCutoffMs = nowMs - config.recycling.yesterdayHours * 3600 * 1000;

    const typeFreq = new Map<string, number>();
    for (const item of eligibleRows) {
      const t = String(item.row.content_type || 'general');
      typeFreq.set(t, (typeFreq.get(t) || 0) + 1);
    }

    const tierRecent: Array<any> = [];
    const tierYesterday: Array<any> = [];
    const tierOlder: Array<any> = [];
    const tierSeenTop: Array<any> = [];

    for (const item of eligibleRows) {
      const pid = String(item.row.id);
      const createdMs = new Date(item.row.created_at || 0).getTime();
      const imp = signals.impressions.get(pid);
      const isSeenRecently = Boolean(
        imp &&
          imp.viewCount > 0 &&
          nowMs - new Date(imp.lastSeenAt || 0).getTime() < 24 * 3600 * 1000
      );

      const score = scoreFeedCandidate({
        row: item.row,
        author: item.author,
        signals,
        config,
        typeFrequency: typeFreq,
      });

      const candidate = {
        id: pid,
        content_type: String(item.row.content_type || 'general'),
        author_id: String(item.row.author_id),
        group_id: item.row.group_id || null,
        group_name: item.row.group_name || null,
        score,
        isRecycled: false,
      };

      if (isSeenRecently && config.recycling.enabled) {
        candidate.isRecycled = true;
        tierSeenTop.push(candidate);
      } else if (createdMs >= recentCutoffMs) {
        tierRecent.push(candidate);
      } else if (createdMs >= yesterdayCutoffMs) {
        candidate.isRecycled = config.recycling.enabled;
        tierYesterday.push(candidate);
      } else {
        candidate.isRecycled = config.recycling.enabled;
        tierOlder.push(candidate);
      }
    }

    tierRecent.sort((a, b) => b.score - a.score);
    tierYesterday.sort((a, b) => b.score - a.score);
    tierOlder.sort((a, b) => b.score - a.score);
    tierSeenTop.sort((a, b) => b.score - a.score);

    const diverseRecent = applyDiversityOrdering(tierRecent);
    const diverseYesterday = applyDiversityOrdering(tierYesterday);
    const diverseOlder = applyDiversityOrdering(tierOlder);
    const diverseSeenTop = applyDiversityOrdering(tierSeenTop);

    const combined = [...diverseRecent, ...diverseYesterday, ...diverseOlder, ...diverseSeenTop];
    const deduped = new Set<string>();
    for (const c of combined) {
      if (!deduped.has(c.id)) {
        deduped.add(c.id);
        orderedIds.push(c.id);
        if (c.isRecycled) recycledIds.add(c.id);
      }
    }

    feedSnapshotCache.set(cacheKey, {
      expiresAt: nowMs + FEED_CACHE_TTL_MS,
      orderedIds,
      recycledIds,
    });
  }

  const pageIds = orderedIds.slice(offset, offset + limit);
  const hasMore = offset + limit < orderedIds.length;
  const nextCursor = hasMore ? String(offset + limit) : null;

  const hiddenCommentSet = new Set(moderationState.hiddenCommentIds || []);

  const mappedPage = pageIds
    .map((pid) => {
      const entry = eligibleMap.get(pid);
      if (!entry) return null;
      const { row, author, sourceType, isSaved } = entry;
      const levelInfo = author?.role === 'seller' ? sellerLevels[author.id] : undefined;
      const mediaUrls = row.media_urls_json ? JSON.parse(row.media_urls_json) : [];
      const pollOptions = row.poll_options_json ? JSON.parse(row.poll_options_json) : null;
      const poll =
        row.poll_question && Array.isArray(pollOptions)
          ? {
              question: String(row.poll_question),
              options: pollOptions,
              durationLabel: row.poll_duration_label || undefined,
              startsAt: row.poll_starts_at || undefined,
              endsAt: row.poll_ends_at || undefined,
              closedAt: row.poll_closed_at || undefined,
              isClosed: Boolean(row.is_closed),
              allowMultiple: false as const,
            }
          : undefined;

      const postComments = (moderationState.commentsByPost[pid] || [])
        .filter((c: any) => !hiddenCommentSet.has(String(c.id)))
        .map((c: any) => {
          const cLevel = c.user_id ? sellerLevels[String(c.user_id)] : undefined;
          return cLevel
            ? {
                ...c,
                author_seller_level: cLevel.level,
                author_seller_level_label: cLevel.label,
                author_seller_badge_url: cLevel.badgeUrl,
              }
            : c;
        });

      return {
        id: pid,
        author_id: String(row.author_id),
        author_name: author?.role === 'seller' ? author.store_name || author.name : author?.name || 'Member',
        author_avatar: author?.avatar || '',
        author_role: author?.role || 'buyer',
        author_store_name: author?.store_name || '',
        author_business_type: author?.business_type || '',
        ...(levelInfo
          ? {
              author_seller_level: levelInfo.level,
              author_seller_level_label: levelInfo.label,
              author_seller_badge_url: levelInfo.badgeUrl,
            }
          : {}),
        content_type: row.content_type || 'general',
        article_title: row.title || '',
        content: row.content || '',
        tag: row.tag || 'Community Feed',
        group: row.group_name || undefined,
        group_id: row.group_id || undefined,
        linked_product_id: row.linked_product_id || undefined,
        product_segment: row.product_segment || undefined,
        image_url: Array.isArray(mediaUrls) && mediaUrls.length > 0 ? mediaUrls[0] : undefined,
        image_urls: Array.isArray(mediaUrls) && mediaUrls.length > 0 ? mediaUrls : undefined,
        video_url: row.video_url || undefined,
        media_type: row.media_type || 'none',
        poll,
        status: 'published',
        is_pinned: Boolean(row.is_pinned),
        likes_count: Number(row.likes_count || 0),
        comments_count: Math.max(Number(row.comments_count || 0), postComments.length),
        shares_count: Number(row.shares_count || 0),
        saves_count: Number(row.saves_count || 0),
        views_count: Number(row.views_count || 0),
        is_liked: signals.likedPostIds.has(pid),
        is_saved: isSaved,
        is_following: signals.followedIds.has(String(row.author_id)),
        source_type: sourceType,
        is_recycled: recycledIds.has(pid),
        created_at: row.created_at,
        updated_at: row.updated_at,
        comments: postComments,
      };
    })
    .filter(Boolean);

  const hydratedPosts = await hydratePollStateForPosts(mappedPage as any[], viewerId);

  return {
    posts: hydratedPosts,
    nextCursor,
    hasMore,
    totalAvailable: orderedIds.length,
    filterCounts,
    carouselConfig: config.carousel,
    weights: config.weights,
    moderationState,
  };
}

export async function getDiscoverProductsForFeed(
  viewerId?: string | null,
  limit = 12
): Promise<DiscoverProductItem[]> {
  const signals = await buildViewerSignalProfile(viewerId || null);
  const { sellerLevels } = await getPublicSellerLevelMap();
  const usersById = new Map(db.getAllUsers().map((u) => [u.id, u]));

  const activeProducts = db
    .getAllProducts()
    .filter((p) => {
      if (String(p.status || '').toLowerCase() !== 'active') return false;
      if (Number(p.stock || 0) <= 0) return false;
      const seller = usersById.get(String(p.seller_id));
      if (!seller || seller.is_banned || seller.is_locked) return false;
      if (String(seller.seller_status || '').toLowerCase() !== 'approved') return false;
      return true;
    });

  const scored: DiscoverProductItem[] = activeProducts.map((p) => {
    const seller = usersById.get(String(p.seller_id));
    const vt = String(p.vendor_type || seller?.business_type || 'Retailer').toLowerCase();
    const segment: 'retail' | 'wholesale' | 'import' = vt.includes('wholesal')
      ? 'wholesale'
      : vt.includes('import')
      ? 'import'
      : 'retail';

    let score = 0.5;
    const catKey = String(p.category || '').trim().toLowerCase();
    score += Math.min(0.35, (signals.interestWeights.get(catKey) || 0) * 0.08);
    score += Math.min(0.25, (signals.interestWeights.get(segment) || 0) * 0.08);
    if (signals.followedIds.has(String(p.seller_id))) score += 0.2;
    if (p.is_featured) score += 0.1;
    score += Math.min(0.15, Number(p.views_count || 0) / 500);

    const levelInfo = sellerLevels[String(p.seller_id)];
    const imgs = Array.isArray(p.image_urls) && p.image_urls.length > 0 ? p.image_urls : p.image_url ? [p.image_url] : [];

    return {
      id: String(p.id),
      title: String(p.title),
      segment,
      category: String(p.category || 'General'),
      price: Number(p.price || 0),
      originalPrice: p.old_price ? Number(p.old_price) : undefined,
      moq: p.minimum_order_quantity || p.moq || undefined,
      originCountry: p.origin_country || p.country_source || undefined,
      image: imgs[0] || '',
      inStock: true,
      stock: Number(p.stock || 0),
      seller: {
        id: String(p.seller_id),
        name: seller?.store_name || seller?.name || p.seller_name || 'Verified Seller',
        badge: p.badge || 'Verified Merchant',
        level: levelInfo?.level,
        levelLabel: levelInfo?.label,
        badgeUrl: levelInfo?.badgeUrl,
      },
      relevanceScore: Number(score.toFixed(4)),
    };
  });

  // Balanced interleave of Retail, Wholesale, and Import so carousel blends all three segments cleanly
  const bySeg = {
    retail: scored.filter((s) => s.segment === 'retail').sort((a, b) => b.relevanceScore - a.relevanceScore),
    wholesale: scored.filter((s) => s.segment === 'wholesale').sort((a, b) => b.relevanceScore - a.relevanceScore),
    import: scored.filter((s) => s.segment === 'import').sort((a, b) => b.relevanceScore - a.relevanceScore),
  };

  const mixed: DiscoverProductItem[] = [];
  const maxRound = Math.max(bySeg.retail.length, bySeg.wholesale.length, bySeg.import.length);
  for (let i = 0; i < maxRound && mixed.length < limit; i++) {
    if (bySeg.retail[i] && mixed.length < limit) mixed.push(bySeg.retail[i]);
    if (bySeg.wholesale[i] && mixed.length < limit) mixed.push(bySeg.wholesale[i]);
    if (bySeg.import[i] && mixed.length < limit) mixed.push(bySeg.import[i]);
  }

  return mixed;
}

export async function getDiscoverGroupsForFeed(viewerId?: string | null): Promise<DiscoverGroupItem[]> {
  const signals = await buildViewerSignalProfile(viewerId || null);

  try {
    const rows = await database
      .prepare(
        `SELECT * FROM feed_groups
         WHERE privacy = 'public' AND status = 'active' AND is_blocked = 0
         ORDER BY members_count DESC, created_at DESC`
      )
      .all() as any[];

    const items: DiscoverGroupItem[] = [];
    for (const g of rows) {
      const gid = String(g.id);
      const nameLower = String(g.name || '').trim().toLowerCase();
      if (signals.joinedGroupIds.has(gid) || signals.joinedGroupNamesLower.has(nameLower)) {
        continue;
      }

      let score = Math.min(0.4, Number(g.members_count || 1) / 10000);
      const catKey = String(g.category || '').trim().toLowerCase();
      score += Math.min(0.5, (signals.interestWeights.get(catKey) || 0) * 0.12);

      items.push({
        id: gid,
        name: String(g.name),
        slug: String(g.slug),
        description: String(g.description || 'Active wholesale, import & community trade discussions.'),
        category: String(g.category || 'General Discussion'),
        members: Number(g.members_count || 1),
        image_url: g.image_url || undefined,
        created_by: g.created_by || undefined,
        created_by_name: g.created_by_name || undefined,
        created_at: g.created_at || undefined,
        relevanceScore: Number(score.toFixed(4)),
      });
    }

    return items.sort((a, b) => b.relevanceScore - a.relevanceScore);
  } catch (err) {
    console.error('[FeedRanking] Error loading discover groups:', err);
    return [];
  }
}

export interface MarketFeedTrendItem {
  tag: string;
  label: string;
  postsCount: number;
}

export interface UserFeedSidebarSummary {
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
}

const HASHTAG_REGEX = /#([A-Za-z0-9_\u0980-\u09FF]+)/g;

function extractHashtagsFromText(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(HASHTAG_REGEX.source, 'g');
  while ((match = regex.exec(text)) !== null) {
    if (match[1]) {
      found.push(`#${match[1]}`);
    }
  }
  return found;
}

async function getEligibleActiveFeedPostRows(): Promise<any[]> {
  const moderationState = await marketFeedReportService.getPublicModerationState();
  const hiddenModerationSet = new Set(moderationState.hiddenPostIds || []);
  const usersById = new Map<string, User>(db.getAllUsers().map((u) => [u.id, u]));
  const productsById = new Map<string, Product>(db.getAllProducts().map((p) => [p.id, p]));
  const blockedGroupIds = new Set<string>();
  const blockedGroupNamesLower = new Set<string>();

  try {
    const blockedGroups = await database
      .prepare("SELECT id, name FROM feed_groups WHERE status != 'active' OR is_blocked = 1")
      .all() as any[];
    for (const bg of blockedGroups) {
      blockedGroupIds.add(String(bg.id));
      if (bg.name) blockedGroupNamesLower.add(String(bg.name).trim().toLowerCase());
    }
  } catch {}

  const rawRows = await database
    .prepare(
      `SELECT * FROM feed_posts
       WHERE status = 'published' AND moderation_status = 'published'`
    )
    .all() as any[];

  return rawRows.filter((row) => {
    const pid = String(row.id);
    if (hiddenModerationSet.has(pid)) return false;

    const author = usersById.get(String(row.author_id));
    if (!author || author.is_banned || author.is_suspended || author.feed_restricted) {
      return false;
    }

    const isSellerAuthor = author.role === 'seller';
    const isRestrictedSeller =
      isSellerAuthor &&
      (Boolean(author.is_locked) || String(author.seller_status || '').toLowerCase() !== 'approved');
    if (isRestrictedSeller) return false;

    if (
      (row.group_id && blockedGroupIds.has(String(row.group_id))) ||
      (row.group_name && blockedGroupNamesLower.has(String(row.group_name).trim().toLowerCase()))
    ) {
      return false;
    }

    if (row.linked_product_id) {
      const linked = productsById.get(String(row.linked_product_id));
      if (!linked || linked.status !== 'active' || Number(linked.stock || 0) <= 0) {
        return false;
      }
    }

    return true;
  });
}

export async function getMarketFeedTrends(limit = 6): Promise<MarketFeedTrendItem[]> {
  try {
    const safeLimit = Math.min(20, Math.max(1, Number(limit) || 6));
    const activeRows = await getEligibleActiveFeedPostRows();

    const bucketMap = new Map<
      string,
      {
        postsCount: number;
        latestAt: string;
        variants: Map<string, number>;
      }
    >();

    for (const row of activeRows) {
      const combinedText = `${row.title || ''} ${row.content || ''} ${row.tag || ''}`;
      const tagsInPost = extractHashtagsFromText(combinedText);
      const uniqueLowerInPost = new Map<string, string>();
      for (const rawTag of tagsInPost) {
        const lower = rawTag.toLowerCase();
        if (!uniqueLowerInPost.has(lower)) {
          uniqueLowerInPost.set(lower, rawTag);
        }
      }

      for (const [lower, displayTag] of uniqueLowerInPost.entries()) {
        let entry = bucketMap.get(lower);
        if (!entry) {
          entry = {
            postsCount: 0,
            latestAt: String(row.created_at || ''),
            variants: new Map<string, number>(),
          };
          bucketMap.set(lower, entry);
        }
        entry.postsCount += 1;
        if (String(row.created_at || '') > entry.latestAt) {
          entry.latestAt = String(row.created_at || '');
        }
        entry.variants.set(displayTag, (entry.variants.get(displayTag) || 0) + 1);
      }
    }

    const result: MarketFeedTrendItem[] = [];
    for (const entry of bucketMap.values()) {
      let bestLabel = '';
      let bestCount = -1;
      for (const [variant, cnt] of entry.variants.entries()) {
        if (cnt > bestCount) {
          bestLabel = variant;
          bestCount = cnt;
        }
      }
      if (bestLabel) {
        result.push({
          tag: bestLabel,
          label: bestLabel,
          postsCount: entry.postsCount,
        });
      }
    }

    return result
      .sort((a, b) => {
        if (b.postsCount !== a.postsCount) return b.postsCount - a.postsCount;
        return a.label.localeCompare(b.label);
      })
      .slice(0, safeLimit);
  } catch (err) {
    console.error('[FeedRanking] Error computing market trends:', err);
    return [];
  }
}

export async function getUserFeedSidebarSummary(userId?: string | null): Promise<UserFeedSidebarSummary> {
  const uid = String(userId || '').trim();
  if (!uid) {
    return {
      followersCount: 0,
      followingCount: 0,
      profileViewsCount: 0,
      postImpressionsCount: 0,
      savedItemsCount: 0,
      joinedGroupsCount: 0,
      topPost: null,
    };
  }

  const user = await db.findUserById(uid);
  if (!user || user.is_banned) {
    return {
      followersCount: 0,
      followingCount: 0,
      profileViewsCount: 0,
      postImpressionsCount: 0,
      savedItemsCount: 0,
      joinedGroupsCount: 0,
      topPost: null,
    };
  }

  // 1. Authoritative Followers, Following & Profile Views counts
  const profilePayload = await buildPublicProfilePayload(uid, { id: uid, role: user.role });
  const followersCount = profilePayload?.stats.followersCount ?? 0;
  const followingCount = profilePayload?.stats.followingCount ?? 0;
  const profileViewsCount = profilePayload?.stats.profileViewsCount ?? 0;

  // 2. Real Post Impressions & Top Performing Post across active, non-deleted, non-hidden authored posts
  const moderationState = await marketFeedReportService.getPublicModerationState();
  const hiddenModerationSet = new Set(moderationState.hiddenPostIds || []);

  let postImpressionsCount = 0;
  let topPost: UserFeedSidebarSummary['topPost'] = null;

  try {
    const ownPostRows = await database
      .prepare(
        `SELECT fp.id, fp.title, fp.content, fp.likes_count, fp.comments_count, fp.shares_count, fp.views_count,
                COALESCE((SELECT SUM(fi.view_count) FROM feed_impressions fi WHERE fi.post_id = fp.id), 0) as tracked_views
         FROM feed_posts fp
         WHERE fp.author_id = ? AND fp.status = 'published' AND fp.moderation_status = 'published'`
      )
      .all(uid) as any[];

    let bestEngagement = -1;
    for (const row of ownPostRows) {
      const pid = String(row.id);
      if (hiddenModerationSet.has(pid)) continue;
      const views = Math.max(Number(row.views_count || 0), Number(row.tracked_views || 0));
      postImpressionsCount += views;

      const likes = Number(row.likes_count || 0);
      const comments = Number(row.comments_count || 0);
      const shares = Number(row.shares_count || 0);
      const engagement = likes + comments + shares;
      if (
        engagement > bestEngagement ||
        (engagement === bestEngagement && topPost && views > topPost.viewsCount)
      ) {
        bestEngagement = engagement;
        const rawContent = String(row.content || '');
        topPost = {
          id: pid,
          title: String(row.title || ''),
          preview: rawContent.slice(0, 140) + (rawContent.length > 140 ? '...' : ''),
          likesCount: likes,
          commentsCount: comments,
          sharesCount: shares,
          viewsCount: views,
        };
      }
    }
  } catch (err) {
    console.error('[FeedRanking] Error computing post impressions:', err);
  }

  // 3. Real Saved Items count (only active, non-deleted, non-hidden saved posts)
  let savedItemsCount = 0;
  try {
    const activePostIds = new Set((await getEligibleActiveFeedPostRows()).map((r) => String(r.id)));
    const savedRows = await database
      .prepare('SELECT post_id FROM feed_saves WHERE user_id = ?')
      .all(uid) as Array<{ post_id: string }>;
    for (const sr of savedRows) {
      if (activePostIds.has(String(sr.post_id))) {
        savedItemsCount += 1;
      }
    }
  } catch (err) {
    console.error('[FeedRanking] Error computing saved items count:', err);
  }

  // 4. Real Joined Channels & Groups count (active, non-blocked groups only)
  let joinedGroupsCount = 0;
  try {
    const blockedGroupIds = new Set<string>();
    const blockedGroupNamesLower = new Set<string>();
    const blockedRows = await database
      .prepare("SELECT id, name FROM feed_groups WHERE status != 'active' OR is_blocked = 1")
      .all() as any[];
    for (const bg of blockedRows) {
      blockedGroupIds.add(String(bg.id));
      if (bg.name) blockedGroupNamesLower.add(String(bg.name).trim().toLowerCase());
    }

    const joinedNamesSet = new Set<string>();
    const dbMemberRows = await database
      .prepare(
        `SELECT fg.id, fg.name
         FROM feed_group_members gm
         INNER JOIN feed_groups fg ON fg.id = gm.group_id
         WHERE gm.user_id = ? AND fg.status = 'active' AND fg.is_blocked = 0`
      )
      .all(uid) as any[];
    for (const r of dbMemberRows) {
      if (r.name) joinedNamesSet.add(String(r.name).trim().toLowerCase());
    }

    if (Array.isArray(user.joined_groups)) {
      for (const g of user.joined_groups) {
        const gId = g?.id ? String(g.id) : '';
        const gNameLower = g?.name ? String(g.name).trim().toLowerCase() : '';
        if (!gNameLower) continue;
        if ((gId && blockedGroupIds.has(gId)) || blockedGroupNamesLower.has(gNameLower)) continue;
        joinedNamesSet.add(gNameLower);
      }
    }

    joinedGroupsCount = joinedNamesSet.size;
  } catch (err) {
    console.error('[FeedRanking] Error computing joined groups count:', err);
  }

  return {
    followersCount,
    followingCount,
    profileViewsCount,
    postImpressionsCount,
    savedItemsCount,
    joinedGroupsCount,
    topPost,
  };
}

