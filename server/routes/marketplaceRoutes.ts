import { Router, Request, Response } from 'express';
import { db } from '../db';
import { blogService } from '../services/blogService';
import { marketFeedReportService } from '../services/marketFeedReportService';

export const marketplaceRouter = Router();

// GET /api/reviews?product_id=... - Returns public reviews for a product
marketplaceRouter.get('/reviews', (req: Request, res: Response): void => {
  try {
    const { product_id } = req.query;
    if (!product_id) {
      res.status(400).json({ success: false, error: 'Product ID is required.' });
      return;
    }
    const allReviews = db.getAllReviews();
    const allUsers = db.getAllUsers();
    const allProducts = db.getAllProducts();
    const productReviews = allReviews
      .filter((r) => r.product_id === product_id && r.status !== 'unpublished')
      .map((r) => {
        const prod = allProducts.find((p) => p.id === r.product_id);
        const seller = allUsers.find((u) => u.id === (r.seller_id || prod?.seller_id));
        return {
          ...r,
          seller_store_name: seller?.store_name || seller?.name || 'Verified Merchant',
        };
      });
    res.json({ success: true, reviews: productReviews });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews.' });
  }
});

// GET /api/posts - Returns strictly published public community and seller posts for the Market Feed
marketplaceRouter.get('/posts', (_req: Request, res: Response): void => {
  try {
    const moderationState = marketFeedReportService.getPublicModerationState();
    const hiddenSet = new Set(moderationState.hiddenPostIds);
    const publishedPosts = db
      .getAllPosts({ status: 'published' })
      .filter((p) => !hiddenSet.has(String(p.id)))
      .map((p) => ({
        ...p,
        comments: moderationState.commentsByPost[String(p.id)] || [],
      }));
    res.json({
      success: true,
      posts: publishedPosts,
      moderationState,
    });
  } catch (error) {
    console.error('Error fetching all posts:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch community posts.' });
  }
});

// GET /api/market-feed/moderation-state - Returns hidden post/comment IDs and persisted published comments
marketplaceRouter.get('/market-feed/moderation-state', (_req: Request, res: Response): void => {
  try {
    const moderationState = marketFeedReportService.getPublicModerationState();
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
marketplaceRouter.delete('/posts/:id', (req: Request, res: Response): void => {
  try {
    const postId = req.params.id;
    const found = db.findPostById(postId);
    if (!found) {
      res.status(404).json({ success: false, error: 'Post not found.' });
      return;
    }
    const deleted = db.deleteFeedPost(postId);
    if (deleted) {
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

// GET /api/groups/public - Returns all public suggested and user-created community groups
marketplaceRouter.get('/groups/public', (_req: Request, res: Response): void => {
  try {
    const allUsers = db.getAllUsers();
    const groupMap = new Map<string, any>();

    // Add default groups
    for (const g of DEFAULT_SUGGESTED_GROUPS) {
      groupMap.set(g.name.trim().toLowerCase(), g);
    }

    // Add user-created public groups from all users
    for (const u of allUsers) {
      if (Array.isArray(u.joined_groups)) {
        for (const g of u.joined_groups) {
          if (g && g.name) {
            const key = g.name.trim().toLowerCase();
            if (!groupMap.has(key)) {
              groupMap.set(key, {
                id: g.id || `grp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                name: g.name.trim(),
                members: g.members || 1,
                description: g.description || 'Community discussion and trade group.',
                image_url: g.image_url,
                created_by: g.created_by || u.id,
                created_by_name: g.created_by_name || u.name || 'Member',
                isCreator: g.isCreator,
                created_at: g.created_at || new Date().toISOString(),
              });
            } else {
              // Merge details if user group has updated image or members
              const existing = groupMap.get(key);
              if (g.image_url && !existing.image_url) {
                existing.image_url = g.image_url;
              }
              if (g.members && g.members > existing.members) {
                existing.members = g.members;
              }
            }
          }
        }
      }
    }

    const groupsList = Array.from(groupMap.values());
    res.json({ success: true, groups: groupsList });
  } catch (error) {
    console.error('Error fetching public groups:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch public groups.' });
  }
});

// GET /api/blogs/public - Paginated & category-filtered list of strictly published blog posts
marketplaceRouter.get('/blogs/public', (req: Request, res: Response): void => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const page = typeof req.query.page === 'string' ? Number.parseInt(req.query.page, 10) : 1;
    const limit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 9;
    const result = blogService.listPublicBlogs({ category, page, limit });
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
marketplaceRouter.get('/blogs/public/:slug', (req: Request, res: Response): void => {
  try {
    const data = blogService.getPublicBlogBySlug(req.params.slug);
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


