import { Router, Request, Response } from 'express';
import { db } from '../db';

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

// GET /api/posts - Returns all public community and seller posts for the Market Feed
marketplaceRouter.get('/posts', (_req: Request, res: Response): void => {
  try {
    const allPosts = db.getAllPosts();
    res.json({ success: true, posts: allPosts });
  } catch (error) {
    console.error('Error fetching all posts:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch community posts.' });
  }
});
