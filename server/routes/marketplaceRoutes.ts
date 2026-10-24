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
    const productReviews = allReviews.filter((r) => r.product_id === product_id);
    res.json({ success: true, reviews: productReviews });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews.' });
  }
});
