import crypto from 'crypto';
import { database } from '../../database/drizzle';
import { db, User, Product } from '../Repositories/db';
import { marketFeedReportService } from './marketFeedReportService';
import { getPublicSellerLevelInfo, getPublicSellerLevelMap, LevelTierKey } from './levelService';

export interface PublicProfileSummary {
  id: string;
  name: string;
  store_name: string;
  store_description: string;
  bio: string;
  avatar: string;
  cover_photo: string;
  address: string;
  role: User['role'];
  business_type: string;
  seller_status: string;
  seller_level?: LevelTierKey;
  seller_level_label?: string;
  seller_badge_url?: string | null;
  is_locked: boolean;
  shop_id: string;
  customer_id: string;
  created_at: string;
}

export interface ProfileConnectionItem {
  id: string;
  name: string;
  store_name: string;
  avatar: string;
  role: string;
  business_type: string;
  seller_level?: LevelTierKey;
  seller_level_label?: string;
  seller_badge_url?: string | null;
  shop_id: string;
  customer_id: string;
  followed_at?: string;
}

export interface ProfilePayload {
  profile: PublicProfileSummary;
  stats: {
    followersCount: number;
    followingCount: number;
    postsCount: number;
    productsCount: number;
    profileViewsCount: number;
  };
  followers: ProfileConnectionItem[];
  following: ProfileConnectionItem[];
  isFollowingByViewer: boolean;
  isOwnProfile: boolean;
  posts: any[];
  products: Product[];
}

export async function getProfileViewsCount(profileUserId: string): Promise<number> {
  const uid = String(profileUserId || '').trim();
  if (!uid) return 0;
  try {
    const row = await database
      .prepare('SELECT COUNT(*) as cnt FROM profile_views WHERE profile_user_id = ?')
      .get(uid) as { cnt?: number } | undefined;
    return Number(row?.cnt || 0);
  } catch {
    return 0;
  }
}

export async function recordProfileView(
  profileUserId: string,
  viewerId?: string | null,
  sessionKey?: string | null
): Promise<boolean> {
  return database.transaction(async () => {
    const targetId = String(profileUserId || '').trim();
    const cleanViewerId = viewerId ? String(viewerId).trim() : null;
    const cleanSessionKey = sessionKey ? String(sessionKey).trim().slice(0, 120) : null;

    if (!targetId) return false;
    if (cleanViewerId && cleanViewerId === targetId) return false;

    try {
      const cutoffIso = new Date(Date.now() - 15 * 60 * 1000).toISOString();
      if (cleanViewerId) {
        const recent = await database
          .prepare(
            'SELECT id FROM profile_views WHERE profile_user_id = ? AND viewer_id = ? AND created_at >= ? LIMIT 1'
          )
          .get(targetId, cleanViewerId, cutoffIso);
        if (recent) return false;
      } else if (cleanSessionKey) {
        const recent = await database
          .prepare(
            'SELECT id FROM profile_views WHERE profile_user_id = ? AND viewer_id IS NULL AND session_key = ? AND created_at >= ? LIMIT 1'
          )
          .get(targetId, cleanSessionKey, cutoffIso);
        if (recent) return false;
      }

      const id = `pv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      await database
        .prepare(
          'INSERT INTO profile_views (id, profile_user_id, viewer_id, session_key, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(id, targetId, cleanViewerId, cleanSessionKey, new Date().toISOString());
      return true;
    } catch (err) {
      console.error('[ProfileService] Failed recording profile view:', err);
      return false;
    }
  });
}

function extractFollowingEntryId(entry: any): string {
  if (!entry) return '';
  if (typeof entry === 'string') return entry.trim();
  return String(entry.id || entry.seller_id || entry.user_id || '').trim();
}

export async function resolveUserByIdentifier(identifier: string): Promise<User | undefined> {
  const clean = String(identifier || '').trim();
  if (!clean) return undefined;

  const direct = await db.findUserById(clean);
  if (direct) return direct;

  const lower = clean.toLowerCase();
  const allUsers = db.getAllUsers();
  return allUsers.find(
    (u) =>
      String(u.id || '').toLowerCase() === lower ||
      (u.shop_id && String(u.shop_id).trim().toLowerCase() === lower) ||
      (u.customer_id && String(u.customer_id).trim().toLowerCase() === lower)
  );
}

function toConnectionItem(
  u: User,
  sellerLevels: Record<string, { level: LevelTierKey; label: string; badgeUrl: string | null }>,
  followedAt?: string
): ProfileConnectionItem {
  const levelInfo = u.role === 'seller' ? sellerLevels[u.id] : undefined;
  return {
    id: u.id,
    name: u.role === 'seller' ? (u.store_name || u.name) : u.name,
    store_name: u.store_name || '',
    avatar: u.avatar || '',
    role: u.role,
    business_type: u.business_type || '',
    ...(u.role === 'seller' && levelInfo
      ? {
          seller_level: levelInfo.level,
          seller_level_label: levelInfo.label,
          seller_badge_url: levelInfo.badgeUrl,
        }
      : {}),
    shop_id: u.shop_id || '',
    customer_id: u.customer_id || '',
    ...(followedAt ? { followed_at: followedAt } : {}),
  };
}

export async function buildPublicProfilePayload(
  identifier: string,
  viewer?: { id?: string; role?: string } | null
): Promise<ProfilePayload | null> {
  const target = await resolveUserByIdentifier(identifier);
  if (!target || target.is_banned) {
    return null;
  }

  const allUsers = db.getAllUsers();
  const { sellerLevels } = await getPublicSellerLevelMap();
  const targetKeys = new Set<string>(
    [target.id, target.shop_id, target.customer_id]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim().toLowerCase())
  );

  // 1. Compute real Followers dynamically from user_follows + DB users' following_sellers
  const followersMap = new Map<string, ProfileConnectionItem>();
  try {
    const dbFollowerRows = await database
      .prepare('SELECT follower_id, created_at FROM user_follows WHERE following_id = ?')
      .all(target.id) as Array<{ follower_id: string; created_at: string }>;
    for (const row of dbFollowerRows) {
      const followerUser = await db.findUserById(String(row.follower_id));
      if (followerUser && followerUser.id !== target.id && !followerUser.is_banned) {
        followersMap.set(
          followerUser.id,
          toConnectionItem(followerUser, sellerLevels, row.created_at)
        );
      }
    }
  } catch {}

  for (const candidate of allUsers) {
    if (!candidate || candidate.id === target.id || candidate.is_banned) continue;
    if (!Array.isArray(candidate.following_sellers)) continue;

    for (const entry of candidate.following_sellers) {
      const entryId = extractFollowingEntryId(entry).toLowerCase();
      if (entryId && targetKeys.has(entryId)) {
        if (!followersMap.has(candidate.id)) {
          followersMap.set(
            candidate.id,
            toConnectionItem(
              candidate,
              sellerLevels,
              typeof entry === 'object' ? entry.followed_at || entry.created_at : undefined
            )
          );
        }
        break;
      }
    }
  }
  const followers = Array.from(followersMap.values());

  // 2. Compute real Following list from user_follows + target.following_sellers enriched with live DB records
  const followingMap = new Map<string, ProfileConnectionItem>();
  try {
    const dbFollowingRows = await database
      .prepare('SELECT following_id, created_at FROM user_follows WHERE follower_id = ?')
      .all(target.id) as Array<{ following_id: string; created_at: string }>;
    for (const row of dbFollowingRows) {
      const followedUser = await db.findUserById(String(row.following_id));
      if (followedUser && followedUser.id !== target.id && !followedUser.is_banned) {
        followingMap.set(
          followedUser.id,
          toConnectionItem(followedUser, sellerLevels, row.created_at)
        );
      }
    }
  } catch {}

  if (Array.isArray(target.following_sellers)) {
    for (const entry of target.following_sellers) {
      const entryId = extractFollowingEntryId(entry);
      if (!entryId) continue;

      const matchedUser = await resolveUserByIdentifier(entryId);
      if (matchedUser && !matchedUser.is_banned) {
        if (!followingMap.has(matchedUser.id)) {
          followingMap.set(
            matchedUser.id,
            toConnectionItem(
              matchedUser,
              sellerLevels,
              typeof entry === 'object' ? entry.followed_at || entry.created_at : undefined
            )
          );
        }
      } else if (typeof entry === 'object' && entry !== null) {
        if (!followingMap.has(entryId)) {
          const fallbackLevel = sellerLevels[entryId];
          followingMap.set(entryId, {
            id: entryId,
            name: String(entry.name || entry.store_name || 'Seller'),
            store_name: String(entry.store_name || entry.name || ''),
            avatar: String(entry.avatar || ''),
            role: String(entry.role || 'seller'),
            business_type: String(entry.business_type || entry.role || 'Retailer'),
            ...(fallbackLevel
              ? {
                  seller_level: fallbackLevel.level,
                  seller_level_label: fallbackLevel.label,
                  seller_badge_url: fallbackLevel.badgeUrl,
                }
              : {}),
            shop_id: String(entry.shop_id || ''),
            customer_id: '',
            followed_at: entry.followed_at || entry.created_at,
          });
        }
      }
    }
  }
  const following = Array.from(followingMap.values());

  const viewerId = viewer?.id ? String(viewer.id) : '';
  const viewerRole = viewer?.role ? String(viewer.role) : '';
  const isOwnProfile = Boolean(viewerId && viewerId === target.id);
  const isAdmin = viewerRole === 'admin';
  const isFollowingByViewer = Boolean(viewerId && followersMap.has(viewerId));

  const targetSellerLevel =
    target.role === 'seller'
      ? sellerLevels[target.id] || await getPublicSellerLevelInfo(target.id)
      : null;

  // 3. Published Market Feed posts authored by this user
  const moderationState = await marketFeedReportService.getPublicModerationState();
  const hiddenPostSet = new Set(moderationState.hiddenPostIds || []);
  const hiddenCommentSet = new Set(moderationState.hiddenCommentIds || []);

  const isRestrictedSeller =
    Boolean(target.is_locked) || String(target.seller_status || '').toLowerCase() === 'suspended';

  let userPosts: any[] = [];
  if (!isRestrictedSeller || isOwnProfile || isAdmin) {
    userPosts = db
      .getAllPosts({ status: 'published' })
      .filter((p) => String(p.author_id) === String(target.id) && !hiddenPostSet.has(String(p.id)))
      .map((p) => {
        const persistedComments = (moderationState.commentsByPost[String(p.id)] || [])
          .filter((c: any) => !hiddenCommentSet.has(String(c.id)))
          .map((c: any) => {
            const commentSellerLevel = c.user_id ? sellerLevels[String(c.user_id)] : undefined;
            return commentSellerLevel
              ? {
                  ...c,
                  author_seller_level: commentSellerLevel.level,
                  author_seller_level_label: commentSellerLevel.label,
                  author_seller_badge_url: commentSellerLevel.badgeUrl,
                }
              : c;
          });
        return {
          ...p,
          author_name: target.role === 'seller' ? (target.store_name || target.name) : target.name,
          author_avatar: target.avatar || '',
          ...(targetSellerLevel
            ? {
                author_seller_level: targetSellerLevel.level,
                author_seller_level_label: targetSellerLevel.label,
                author_seller_badge_url: targetSellerLevel.badgeUrl,
              }
            : {}),
          comments: persistedComments,
        };
      });
  }

  // 4. Products listed by this user/seller for sale
  const allProducts = db.getAllProducts();
  const userProducts = allProducts
    .filter((p) => {
      if (String(p.seller_id) !== String(target.id)) return false;
      if (p.status === 'draft' || p.status === 'archived') return false;
      if (!isOwnProfile && !isAdmin) {
        return Number(p.stock || 0) > 0 && p.status !== 'out_of_stock';
      }
      return true;
    })
    .map((p) =>
      targetSellerLevel
        ? {
            ...p,
            seller_level: targetSellerLevel.level,
            seller_level_label: targetSellerLevel.label,
            seller_badge_url: targetSellerLevel.badgeUrl,
          }
        : p
    );

  // 5. Safe public profile (strictly zero PII & zero private KYC/customer level)
  const profile: PublicProfileSummary = {
    id: target.id,
    name: target.name,
    store_name: target.store_name || '',
    store_description: target.store_description || '',
    bio: target.bio || '',
    avatar: target.avatar || '',
    cover_photo: target.cover_photo || '',
    address: target.address || '',
    role: target.role,
    business_type: target.business_type || (target.role === 'seller' ? 'Retailer' : ''),
    seller_status: target.seller_status || 'unverified',
    ...(targetSellerLevel
      ? {
          seller_level: targetSellerLevel.level,
          seller_level_label: targetSellerLevel.label,
          seller_badge_url: targetSellerLevel.badgeUrl,
        }
      : {}),
    is_locked: Boolean(target.is_locked),
    shop_id: target.shop_id || '',
    customer_id: target.customer_id || '',
    created_at: target.created_at,
  };

  return {
    profile,
    stats: {
      followersCount: followers.length,
      followingCount: following.length,
      postsCount: userPosts.length,
      productsCount: userProducts.length,
      profileViewsCount: await getProfileViewsCount(target.id),
    },
    followers,
    following,
    isFollowingByViewer,
    isOwnProfile,
    posts: userPosts,
    products: userProducts,
  };
}
