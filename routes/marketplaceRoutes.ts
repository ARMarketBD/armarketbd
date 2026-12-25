import { Router, Request, Response } from 'express';
import { authMiddleware, csrfProtection } from '../app/Http/Middleware/security';
import { db } from '../app/Repositories/db';
import { homepageBannerService } from '../app/Services/homepageBannerService';
import { blogService } from '../app/Services/blogService';
import { marketFeedReportService } from '../app/Services/marketFeedReportService';
import { buildPublicProfilePayload, recordProfileView, getProfileViewsCount } from '../app/Services/profileService';
import { tokenService } from '../app/Services/tokenService';
import { invalidateAnalyticsCache } from '../app/Services/analyticsService';
import { getPublicSellerLevelMap } from '../app/Services/levelService';
import { getSiteBranding } from '../app/Services/brandingService';
import { hydratePollStateForPosts } from '../app/Services/marketFeedPollService';
import { parsePaginationQuery, paginateArray } from '../app/Support/pagination';
import { database } from '../database/drizzle';
import {
  ensureMarketFeedSynced,
  getFeedAlgorithmConfig,
  saveFeedAlgorithmConfig,
} from '../app/Services/marketFeedSyncService';
import {
  getRankedMarketFeed,
  getDiscoverProductsForFeed,
  getDiscoverGroupsForFeed,
  getUserFeedSidebarSummary,
  getMarketFeedTrends,
  trackFeedImpressions,
  recordUserInterestSignal,
  invalidateFeedRankingCache,
  FeedFilterMode,
} from '../app/Services/marketFeedRankingService';
import {
  listFeedNotifications,
  getFeedUnreadCount,
  markFeedNotificationRead,
  markAllFeedNotificationsRead,
} from '../app/Services/marketFeedNotificationService';

export const marketplaceRouter = Router();

async function resolveOptionalViewer(req: Request): Promise<{ id?: string; role?: string } | null> {
  try {
    let token = req.cookies?.access_token as string | undefined;
    if (!token && req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.substring(7);
    }
    if (!token && typeof req.headers['x-access-token'] === 'string') {
      token = req.headers['x-access-token'];
    }
    if (token) {
      const payload = tokenService.verifyAccessToken(token);
      if (payload?.userId) {
        const u = await db.findUserById(payload.userId);
        if (u && !u.is_banned) return { id: u.id, role: u.role };
      }
    }
    const refreshToken = req.cookies?.refresh_token as string | undefined;
    if (refreshToken) {
      const refreshPayload = tokenService.verifyRefreshToken(refreshToken);
      if (refreshPayload?.userId) {
        const u = await db.findUserById(refreshPayload.userId);
        if (u && !u.is_banned) return { id: u.id, role: u.role };
      }
    }
  } catch {
    // Public fallback if token inspection fails
  }
  return null;
}

// GET /api/profile & GET /api/profile/:userId - Returns Facebook-style public/owner profile with live follower/following counts, Market Feed posts, and store products
marketplaceRouter.get(['/profile', '/profile/:userId'], async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    const rawParam = typeof req.params.userId === 'string' ? decodeURIComponent(req.params.userId).trim() : '';
    const targetIdentifier =
      !rawParam || rawParam.toLowerCase() === 'me' ? viewer?.id || '' : rawParam;

    if (!targetIdentifier) {
      res.status(401).json({
        success: false,
        error: 'Authentication required to view your own profile.',
      });
      return;
    }

    const payload = await buildPublicProfilePayload(targetIdentifier, viewer);
    if (!payload) {
      res.status(404).json({
        success: false,
        error: 'Profile not found.',
      });
      return;
    }

    if (!payload.isOwnProfile && req.query.trackView !== '0') {
      const sessionKey =
        (typeof req.headers['x-guest-session-id'] === 'string' && req.headers['x-guest-session-id'].trim()) ||
        (req.ip ? String(req.ip) : null);
      const recorded = await recordProfileView(payload.profile.id, viewer?.id || null, sessionKey);
      if (recorded) {
        payload.stats.profileViewsCount = await getProfileViewsCount(payload.profile.id);
      }
    }

    res.json({
      success: true,
      ...payload,
    });
  } catch (error) {
    console.error('Error building profile payload:', error);
    res.status(500).json({ success: false, error: 'Failed to load profile.' });
  }
});

// GET /api/reviews?product_id=... - Returns public reviews for a product
/** GET /api/homepage-banners: active homepage sliders and banners only. */
marketplaceRouter.get('/homepage-banners', async (_req: Request, res: Response): Promise<void> => {
  try {
    res.json({ success: true, banners: await homepageBannerService.list({ activeOnly: true }) });
  } catch (error) {
    console.error('Error loading homepage banners:', error);
    res.status(500).json({ success: false, error: 'Failed to load homepage banners.' });
  }
});

marketplaceRouter.get('/reviews', async (req: Request, res: Response): Promise<void> => {
  try {
    const { product_id } = req.query;
    if (!product_id) {
      res.status(400).json({ success: false, error: 'Product ID is required.' });
      return;
    }
    const allReviews = db.getAllReviews();
    const allUsers = db.getAllUsers();
    const allProducts = db.getAllProducts();
    const { sellerLevels } = await getPublicSellerLevelMap();
    const productReviews = allReviews
      .filter((r) => r.product_id === product_id && r.status !== 'unpublished')
      .map((r) => {
        const prod = allProducts.find((p) => p.id === r.product_id);
        const targetSellerId = r.seller_id || prod?.seller_id;
        const seller = allUsers.find((u) => u.id === targetSellerId);
        const levelInfo = targetSellerId ? sellerLevels[targetSellerId] : undefined;
        return {
          ...r,
          seller_store_name: seller?.store_name || seller?.name || 'Verified Merchant',
          ...(levelInfo
            ? {
                seller_level: levelInfo.level,
                seller_level_label: levelInfo.label,
                seller_badge_url: levelInfo.badgeUrl,
              }
            : {}),
        };
      });
    res.json({ success: true, reviews: productReviews });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews.' });
  }
});

// GET /api/posts - Returns strictly published public community and seller posts for the Market Feed
marketplaceRouter.get('/posts', async (req: Request, res: Response): Promise<void> => {
  try {
    const moderationState = await marketFeedReportService.getPublicModerationState();
    const hiddenSet = new Set(moderationState.hiddenPostIds);
    const { sellerLevels } = await getPublicSellerLevelMap();
    const publishedPosts = db
      .getAllPosts({ status: 'published' })
      .filter((p) => !hiddenSet.has(String(p.id)))
      .map((p) => {
        const authorSellerLevel = p.author_id ? sellerLevels[String(p.author_id)] : undefined;
        const comments = (moderationState.commentsByPost[String(p.id)] || []).map((c: any) => {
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
          ...(authorSellerLevel
            ? {
                author_seller_level: authorSellerLevel.level,
                author_seller_level_label: authorSellerLevel.label,
                author_seller_badge_url: authorSellerLevel.badgeUrl,
              }
            : {}),
          comments,
        };
      });
    const viewer = await resolveOptionalViewer(req);
    const hydratedPosts = await hydratePollStateForPosts(publishedPosts, viewer?.id || null);

    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(hydratedPosts, pq);
      res.json({
        success: true,
        posts: items,
        pagination,
        moderationState,
      });
      return;
    }
    res.json({
      success: true,
      posts: hydratedPosts,
      moderationState,
    });
  } catch (error) {
    console.error('Error fetching all posts:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch community posts.' });
  }
});

// GET /api/market-feed - Personalized Smart Feed with keyset/cursor pagination & non-empty recycling
marketplaceRouter.get('/market-feed', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const viewer = await resolveOptionalViewer(req);
    const rawFilter = String(req.query.filter || 'all').trim().toLowerCase();
    const filter: FeedFilterMode =
      rawFilter === 'sellers' ||
      rawFilter === 'community' ||
      rawFilter === 'own' ||
      rawFilter === 'saved'
        ? rawFilter
        : 'all';

    const tag = typeof req.query.tag === 'string' && req.query.tag.trim() ? req.query.tag.trim() : null;
    const search = typeof req.query.search === 'string' && req.query.search.trim() ? req.query.search.trim() : null;
    const cursor = typeof req.query.cursor === 'string' && req.query.cursor.trim() ? req.query.cursor.trim() : null;
    const limit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 10;
    const sessionKey = typeof req.headers['x-guest-session-id'] === 'string' ? req.headers['x-guest-session-id'] : null;

    const payload = await getRankedMarketFeed({
      viewer,
      filter,
      tag,
      search,
      cursor,
      limit,
      sessionKey,
    });

    res.json({
      success: true,
      ...payload,
    });
  } catch (error) {
    console.error('Error building ranked market feed:', error);
    res.status(500).json({ success: false, error: 'Failed to load Market Feed.' });
  }
});

// GET /api/market-feed/discover-products - Personalized mixed Retail, Wholesale & Import active products
marketplaceRouter.get('/market-feed/discover-products', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const viewer = await resolveOptionalViewer(req);
    const limit = typeof req.query.limit === 'string' ? Math.min(24, Math.max(4, Number.parseInt(req.query.limit, 10) || 12)) : 12;
    const products = await getDiscoverProductsForFeed(viewer?.id || null, limit);
    res.json({ success: true, products });
  } catch (error) {
    console.error('Error fetching discover products:', error);
    res.status(500).json({ success: false, error: 'Failed to load product discovery strip.' });
  }
});

// GET /api/market-feed/discover-groups - Active public unjoined groups matched to viewer interest
marketplaceRouter.get('/market-feed/discover-groups', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const viewer = await resolveOptionalViewer(req);
    const groups = await getDiscoverGroupsForFeed(viewer?.id || null);
    res.json({ success: true, groups });
  } catch (error) {
    console.error('Error fetching discover groups:', error);
    res.status(500).json({ success: false, error: 'Failed to load discover groups.' });
  }
});

// GET /api/market-feed/sidebar-summary - Real DB-computed Profile Summary Card metrics for current user
marketplaceRouter.get('/market-feed/sidebar-summary', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const viewer = await resolveOptionalViewer(req);
    const summary = await getUserFeedSidebarSummary(viewer?.id || null);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, summary });
  } catch (error) {
    console.error('Error computing sidebar summary:', error);
    res.status(500).json({ success: false, error: 'Failed to load profile summary metrics.' });
  }
});

// GET /api/market-feed/trends - Real DB-computed hashtag counts from active/non-deleted feed posts
marketplaceRouter.get('/market-feed/trends', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const limit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 6;
    const trends = await getMarketFeedTrends(limit);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, trends });
  } catch (error) {
    console.error('Error computing market trends:', error);
    res.status(500).json({ success: false, error: 'Failed to load market trends.' });
  }
});

// POST /api/market-feed/track - Lightweight impression, post click, and interest signal tracker
marketplaceRouter.post('/market-feed/track', async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    const guestSid =
      typeof req.headers['x-guest-session-id'] === 'string'
        ? req.headers['x-guest-session-id'].trim().slice(0, 80)
        : '';
    const trackerId = viewer?.id || (guestSid ? `guest:${guestSid}` : '');
    if (!trackerId) {
      res.json({ success: true, tracked: false });
      return;
    }

    const impressions = Array.isArray(req.body?.impressions) ? req.body.impressions : [];
    if (impressions.length > 0) {
      await trackFeedImpressions(trackerId, impressions);
    }

    if (viewer?.id) {
      const signalType = typeof req.body?.signalType === 'string' ? req.body.signalType.trim() : '';
      const signalKey = typeof req.body?.signalKey === 'string' ? req.body.signalKey.trim() : '';
      const signalWeight = Number(req.body?.weight) || 1;
      if (signalType && signalKey) {
        await recordUserInterestSignal(viewer.id, signalType, signalKey, signalWeight);
      }
    }

    res.json({ success: true, tracked: true });
  } catch (error) {
    console.error('Error tracking feed interaction:', error);
    res.status(500).json({ success: false, error: 'Failed to record feed signal.' });
  }
});

// GET /api/market-feed/notifications - Dedicated isolated Market Feed notification inbox
marketplaceRouter.get('/market-feed/notifications', async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    if (!viewer?.id) {
      res.status(401).json({ success: false, error: 'Authentication required for Market Feed notifications.' });
      return;
    }
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
    const limit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 15;
    const unreadOnly = req.query.unreadOnly === 'true';

    const payload = await listFeedNotifications(viewer.id, { cursor, limit, unreadOnly });
    res.json({ success: true, ...payload });
  } catch (error) {
    console.error('Error listing Market Feed notifications:', error);
    res.status(500).json({ success: false, error: 'Failed to load Market Feed notifications.' });
  }
});

// GET /api/market-feed/notifications/unread-count - Dedicated unread badge count
marketplaceRouter.get('/market-feed/notifications/unread-count', async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    if (!viewer?.id) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }
    const unreadCount = await getFeedUnreadCount(viewer.id);
    res.json({ success: true, unreadCount });
  } catch (error) {
    console.error('Error counting unread Market Feed notifications:', error);
    res.status(500).json({ success: false, error: 'Failed to count unread notifications.' });
  }
});

// PATCH /api/market-feed/notifications/:id/read - Marks a single Market Feed notification as read
marketplaceRouter.patch('/market-feed/notifications/:id/read', async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    if (!viewer?.id) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }
    const updated = await markFeedNotificationRead(viewer.id, String(req.params.id));
    const unreadCount = await getFeedUnreadCount(viewer.id);
    res.json({ success: true, updated, unreadCount });
  } catch (error) {
    console.error('Error marking Market Feed notification read:', error);
    res.status(500).json({ success: false, error: 'Failed to mark notification as read.' });
  }
});

// POST /api/market-feed/notifications/read-all - Marks all Market Feed notifications read
marketplaceRouter.post('/market-feed/notifications/read-all', async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    if (!viewer?.id) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }
    const count = await markAllFeedNotificationsRead(viewer.id);
    res.json({ success: true, updatedCount: count, unreadCount: 0 });
  } catch (error) {
    console.error('Error marking all Market Feed notifications read:', error);
    res.status(500).json({ success: false, error: 'Failed to mark all notifications as read.' });
  }
});

// GET /api/market-feed/ranking-config - Returns configurable ranking weights & carousel rules
marketplaceRouter.get('/market-feed/ranking-config', async (_req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    res.json({ success: true, config: await getFeedAlgorithmConfig() });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to load ranking config.' });
  }
});

// PUT /api/market-feed/ranking-config - Admin-only live tuning of feed ranking weights & intervals
marketplaceRouter.put('/market-feed/ranking-config', async (req: Request, res: Response): Promise<void> => {
  try {
    const viewer = await resolveOptionalViewer(req);
    if (!viewer?.id || viewer.role !== 'admin') {
      res.status(403).json({ success: false, error: 'Admin access required to modify feed ranking config.' });
      return;
    }
    const config = await saveFeedAlgorithmConfig(req.body || {}, viewer.id);
    invalidateFeedRankingCache();
    res.json({ success: true, config });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to save ranking config.' });
  }
});

// GET /api/market-feed/moderation-state - Returns hidden post/comment IDs and persisted published comments
marketplaceRouter.get('/market-feed/moderation-state', async (_req: Request, res: Response): Promise<void> => {
  try {
    const moderationState = await marketFeedReportService.getPublicModerationState();
    res.json({
      success: true,
      ...moderationState,
    });
  } catch (error) {
    console.error('Error fetching feed moderation state:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch feed moderation state.' });
  }
});

// DELETE /api/posts/:id - Deletes a market feed post
marketplaceRouter.delete('/posts/:id', authMiddleware, csrfProtection, async (req: Request, res: Response): Promise<void> => {
  try {
    const postId = req.params.id;
    const found = db.findPostById(postId);
    if (!found) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    const actor = req.user;
    if (!actor || (actor.id !== found.post.author_id && actor.role !== 'admin')) {
      res.status(403).json({ success: false, error: 'You may only delete your own post.' });
      return;
    }
    const deleted = await db.deleteFeedPost(postId);
    if (deleted) {
      invalidateFeedRankingCache();
      res.json({ success: true, message: 'Post deleted successfully.' });
    } else {
      res.status(400).json({ success: false, error: 'Failed to delete post.' });
    }
  } catch (error) {
    console.error('Error deleting post:', error);
    res.status(500).json({ success: false, error: 'Failed to delete post.' });
  }
});

// Default suggested public groups
const DEFAULT_SUGGESTED_GROUPS = [
  {
    id: 'sug_1',
    name: 'Wholesale & B2B Traders BD',
    members: 4820,
    description: 'Official B2B network for bulk buyers, wholesalers, and factory suppliers across Bangladesh.',
    image_url: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'sug_2',
    name: 'Smart Tech & Electronics Importers',
    members: 2150,
    description: 'Direct import updates, gadget wholesale prices, and customs clearance discussions.',
    image_url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'sug_3',
    name: 'Fashion & Apparel Merchants',
    members: 3410,
    description: 'Garments stock lots, boutique clothing suppliers, and seasonal fashion trends.',
    image_url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'sug_4',
    name: 'Retailers Growth Alliance',
    members: 1890,
    description: 'Retail business growth strategies, courier partner reviews, and customer management tips.',
    image_url: 'https://images.unsplash.com/photo-1556740734-7f1a0297ba16?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-04T00:00:00.000Z',
  },
  {
    id: 'sug_5',
    name: 'AR Market BD Community Hub',
    members: 5600,
    description: 'Open discussion forum for all registered buyers, sellers, and trade partners.',
    image_url: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=400&q=80',
    created_at: '2026-01-05T00:00:00.000Z',
  },
];

// GET /api/groups/public - Returns active, non-blocked public community groups from DB
marketplaceRouter.get('/groups/public', async (_req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const rows = await database
      .prepare(
        `SELECT * FROM feed_groups
         WHERE privacy = 'public' AND status = 'active' AND is_blocked = 0
         ORDER BY members_count DESC, created_at DESC`
      )
      .all() as any[];

    const groupsList = rows.map((g) => ({
      id: String(g.id),
      name: String(g.name),
      slug: String(g.slug),
      members: Number(g.members_count || 1),
      category: String(g.category || 'General Discussion'),
      description: String(g.description || 'Community discussion and trade group.'),
      image_url: g.image_url || undefined,
      created_by: g.created_by || undefined,
      created_by_name: g.created_by_name || undefined,
      created_at: g.created_at || new Date().toISOString(),
    }));
    res.json({ success: true, groups: groupsList });
  } catch (error) {
    console.error('Error fetching public groups:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch public groups.' });
  }
});

// GET /api/blogs/public - Paginated & category-filtered list of strictly published blog posts
marketplaceRouter.get('/blogs/public', async (req: Request, res: Response): Promise<void> => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const page = typeof req.query.page === 'string' ? Number.parseInt(req.query.page, 10) : 1;
    const limit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 9;
    const result = await blogService.listPublicBlogs({ category, page, limit });
    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('Error fetching public blogs:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch published blog posts.' });
  }
});

// GET /api/blogs/public/:slug - Single published blog post by slug + up to 3 related published blogs
marketplaceRouter.get('/blogs/public/:slug', async (req: Request, res: Response): Promise<void> => {
  try {
    const data = await blogService.getPublicBlogBySlug(req.params.slug);
    if (!data) {
      res.status(404).json({ success: false, error: 'Blog post not found.' });
      return;
    }
    res.json({
      success: true,
      blog: data.blog,
      relatedBlogs: data.relatedBlogs,
    });
  } catch (error) {
    console.error('Error fetching public blog detail:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch blog article.' });
  }
});

// POST /api/analytics/track - Lightweight real-time telemetry for product views & storefront traffic
marketplaceRouter.post('/analytics/track', async (req: Request, res: Response): Promise<void> => {
  try {
    const eventTypeRaw = String(req.body?.event_type || '').trim();
    if (!['product_view', 'page_view', 'checkout_start'].includes(eventTypeRaw)) {
      res.status(400).json({ success: false, error: 'Invalid analytics event_type.' });
      return;
    }
    const event = await db.recordAnalyticsEvent({
      event_type: eventTypeRaw as 'product_view' | 'page_view' | 'checkout_start',
      product_id: req.body?.product_id ? String(req.body.product_id).slice(0, 120) : undefined,
      seller_id: req.body?.seller_id ? String(req.body.seller_id).slice(0, 120) : undefined,
      category: req.body?.category ? String(req.body.category).slice(0, 120) : undefined,
      page_path: req.body?.page_path ? String(req.body.page_path).slice(0, 240) : undefined,
      referrer_source: req.body?.referrer_source ? String(req.body.referrer_source) as any : 'direct',
      device_type: req.body?.device_type ? String(req.body.device_type) as any : 'desktop',
      session_id: req.body?.session_id ? String(req.body.session_id).slice(0, 120) : undefined,
    });
    invalidateAnalyticsCache();
    res.status(201).json({ success: true, id: event.id });
  } catch (error) {
    console.error('Error recording analytics telemetry:', error);
    res.status(500).json({ success: false, error: 'Failed to record telemetry event.' });
  }
});

// GET /api/marketplace-branding - Public read-only projection of configured platform logos and favicon
marketplaceRouter.get('/marketplace-branding', async (_req: Request, res: Response): Promise<void> => {
  try {
    const branding = await getSiteBranding();
    res.setHeader('Cache-Control', 'no-cache');
    res.json({
      success: true,
      branding,
    });
  } catch (error) {
    console.error('Error fetching marketplace branding:', error);
    res.status(500).json({ success: false, error: 'Failed to load marketplace branding.' });
  }
});

// GET /api/market-feed/search-all - Search across posts, profiles, and groups
marketplaceRouter.get('/market-feed/search-all', async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureMarketFeedSynced();
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q) {
      res.json({ success: true, posts: [], profiles: [], groups: [] });
      return;
    }

    const allPosts = db.getAllPosts({ status: 'published' });
    const matchedPosts = allPosts.filter(
      (p) =>
        String(p.content || '').toLowerCase().includes(q) ||
        String(p.article_title || '').toLowerCase().includes(q) ||
        String(p.tag || '').toLowerCase().includes(q) ||
        String(p.author_name || '').toLowerCase().includes(q)
    );

    const allUsers = db.getAllUsers();
    const matchedProfiles = allUsers
      .filter(
        (u) =>
          !u.is_banned &&
          (String(u.name || '').toLowerCase().includes(q) ||
            String(u.store_name || '').toLowerCase().includes(q) ||
            String(u.shop_id || '').toLowerCase().includes(q) ||
            String(u.customer_id || '').toLowerCase().includes(q) ||
            String(u.email || '').toLowerCase().includes(q))
      )
      .map((u) => ({
        id: u.id,
        name: u.role === 'seller' ? u.store_name || u.name : u.name,
        store_name: u.store_name || '',
        avatar: u.avatar || '',
        role: u.role,
        business_type: u.business_type || '',
        shop_id: u.shop_id || '',
        customer_id: u.customer_id || '',
      }));

    const groupRows = await database
      .prepare(
        `SELECT * FROM feed_groups
         WHERE privacy = 'public' AND status = 'active' AND is_blocked = 0
         AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)`
      )
      .all(`%${q}%`, `%${q}%`, `%${q}%`) as any[];

    const matchedGroups = groupRows.map((g) => ({
      id: String(g.id),
      name: String(g.name),
      slug: String(g.slug),
      members: Number(g.members_count || 1),
      category: String(g.category || 'General'),
      description: String(g.description || ''),
      image_url: g.image_url || undefined,
    }));

    res.json({
      success: true,
      posts: matchedPosts,
      profiles: matchedProfiles,
      groups: matchedGroups,
    });
  } catch (error) {
    console.error('Error executing comprehensive search:', error);
    res.status(500).json({ success: false, error: 'Search failed.' });
  }
});

// GET /api/market-feed/users-list - List users/sellers for @ mention autocomplete
marketplaceRouter.get('/market-feed/users-list', (_req: Request, res: Response): void => {
  try {
    const allUsers = db.getAllUsers();
    const list = allUsers
      .filter((u) => !u.is_banned)
      .map((u) => ({
        id: u.id,
        name: u.role === 'seller' ? u.store_name || u.name : u.name,
        store_name: u.store_name || '',
        avatar: u.avatar || '',
        role: u.role,
        shop_id: u.shop_id || '',
        customer_id: u.customer_id || '',
      }));
    res.json({ success: true, users: list });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch users list.' });
  }
});






