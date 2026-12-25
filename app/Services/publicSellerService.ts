import { db, Order, Product, Review, User } from '../Repositories/db';
import { getPublicSellerLevelMap } from './levelService';

export interface PublicSellerDirectoryItem {
  id: string;
  name: string;
  store_name: string | undefined;
  store_description: string | undefined;
  business_type: User['business_type'];
  seller_status: User['seller_status'];
  seller_level: string;
  seller_level_label: string;
  seller_badge_url: string | null;
  is_locked: boolean;
  shop_id: string | undefined;
  avatar: string | undefined;
  address: string | undefined;
  created_at: string;
  productCount: number;
  salesCount: number;
  totalSalesAmount: number | undefined;
  rating: number;
  reviewsCount: number;
  primaryCategory: string;
}

const EXCLUDED_PRODUCT_STATUSES = new Set([
  'draft',
  'archived',
  'hidden',
  'disabled',
  'rejected',
  'deleted',
]);

const EXCLUDED_ORDER_STATUSES = new Set([
  'cancelled',
  'canceled',
  'rejected',
  'returned',
  'rto',
  'refunded',
]);

const EXCLUDED_REVIEW_STATUSES = new Set([
  'unpublished',
  'hidden',
  'deleted',
  'rejected',
]);

function isExcludedOrderForSales(order: Order): boolean {
  if (db.isSyntheticOrderId?.(order.id)) return true;

  const st = String(order.status || '').trim().toLowerCase();
  const ivr = String((order as any).ivr_status || '').trim().toLowerCase();
  const courierSt = String((order as any).courier_dispatch?.courier_status || '')
    .trim()
    .toLowerCase();
  const paymentSt = String(order.payment_status || '').trim().toLowerCase();

  return (
    EXCLUDED_ORDER_STATUSES.has(st) ||
    ivr === 'cancelled' ||
    ivr === 'canceled' ||
    courierSt === 'cancelled' ||
    courierSt === 'canceled' ||
    paymentSt === 'refunded'
  );
}

export async function buildPublicSellersDirectory(): Promise<PublicSellerDirectoryItem[]> {
  const approvedSellers = db
    .getAllSellers()
    .filter((s) => s.seller_status === 'approved' && !s.is_banned);

  const { sellerLevels } = await getPublicSellerLevelMap();
  const allProducts = db.getAllProducts();
  const allOrders = db.getAllOrders();
  const allReviews = db.getAllReviews();

  const productsById = new Map<string, Product>();
  const activeProductsBySeller = new Map<string, Product[]>();

  for (const prod of allProducts) {
    if (!prod || !prod.id) continue;
    productsById.set(prod.id, prod);

    if (!prod.seller_id) continue;
    const prodStatus = String(prod.status || 'active').trim().toLowerCase();
    if (EXCLUDED_PRODUCT_STATUSES.has(prodStatus)) continue;

    const list = activeProductsBySeller.get(prod.seller_id) || [];
    list.push(prod);
    activeProductsBySeller.set(prod.seller_id, list);
  }

  const salesCountBySeller = new Map<string, number>();
  const seenOrdersBySeller = new Map<string, Set<string>>();

  for (const order of allOrders) {
    if (!order || isExcludedOrderForSales(order)) continue;

    const matchedSellerIds = new Set<string>();
    const directSellerId = String((order as any).seller_id || '').trim();
    if (directSellerId) {
      matchedSellerIds.add(directSellerId);
    }

    if (Array.isArray(order.items)) {
      for (const item of order.items) {
        if (!item) continue;
        const itemSellerId = String(item.seller_id || '').trim();
        if (itemSellerId) {
          matchedSellerIds.add(itemSellerId);
          continue;
        }
        const prod = item.product_id ? productsById.get(item.product_id) : undefined;
        if (prod?.seller_id) {
          matchedSellerIds.add(prod.seller_id);
        }
      }
    }

    const orderKey = String(order.id || '').trim();
    for (const sellerId of matchedSellerIds) {
      if (orderKey) {
        let seen = seenOrdersBySeller.get(sellerId);
        if (!seen) {
          seen = new Set<string>();
          seenOrdersBySeller.set(sellerId, seen);
        }
        if (seen.has(orderKey)) continue;
        seen.add(orderKey);
      }
      salesCountBySeller.set(sellerId, (salesCountBySeller.get(sellerId) || 0) + 1);
    }
  }

  const reviewsBySeller = new Map<string, Review[]>();
  const seenReviewsBySeller = new Map<string, Set<string>>();

  for (const rev of allReviews) {
    if (!rev) continue;
    const revStatus = String(rev.status || 'published').trim().toLowerCase();
    if (EXCLUDED_REVIEW_STATUSES.has(revStatus)) continue;

    const prod = rev.product_id ? productsById.get(rev.product_id) : undefined;
    const targetSellerId = String(rev.seller_id || prod?.seller_id || '').trim();
    if (!targetSellerId) continue;

    const reviewKey = String(rev.id || `${rev.order_id || ''}:${rev.product_id || ''}`).trim();
    if (reviewKey) {
      let seen = seenReviewsBySeller.get(targetSellerId);
      if (!seen) {
        seen = new Set<string>();
        seenReviewsBySeller.set(targetSellerId, seen);
      }
      if (seen.has(reviewKey)) continue;
      seen.add(reviewKey);
    }

    const list = reviewsBySeller.get(targetSellerId) || [];
    list.push(rev);
    reviewsBySeller.set(targetSellerId, list);
  }

  return approvedSellers.map((seller) => {
    const activeProducts = activeProductsBySeller.get(seller.id) || [];

    const categoryCounts = new Map<string, number>();
    for (const prod of activeProducts) {
      const cat = String(prod.category || '').trim();
      if (cat) {
        categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
      }
    }
    let primaryCategory = '';
    let maxCatCount = 0;
    for (const [cat, count] of categoryCounts.entries()) {
      if (count > maxCatCount) {
        maxCatCount = count;
        primaryCategory = cat;
      }
    }

    const salesCount = salesCountBySeller.get(seller.id) || 0;
    const sellerReviews = reviewsBySeller.get(seller.id) || [];
    const reviewsCount = sellerReviews.length;

    let ratingSum = 0;
    let ratedCount = 0;
    for (const rev of sellerReviews) {
      const val = Number(rev.rating);
      if (Number.isFinite(val) && val > 0) {
        ratingSum += val;
        ratedCount += 1;
      }
    }
    const avgRating =
      reviewsCount > 0 && ratedCount > 0
        ? Number((ratingSum / ratedCount).toFixed(1))
        : 0;

    const levelInfo = sellerLevels[seller.id];
    return {
      id: seller.id,
      name: seller.name,
      store_name: seller.store_name,
      store_description: seller.store_description,
      business_type: seller.business_type,
      seller_status: seller.seller_status,
      seller_level: levelInfo?.level || 'unqualified',
      seller_level_label: levelInfo?.label || 'Bronze – Not Qualified',
      seller_badge_url: levelInfo?.badgeUrl || null,
      is_locked: Boolean(seller.is_locked),
      shop_id: seller.shop_id,
      avatar: seller.avatar,
      address: seller.address,
      created_at: seller.created_at,
      productCount: activeProducts.length,
      salesCount,
      totalSalesAmount: seller.totalSalesAmount,
      rating: avgRating,
      reviewsCount,
      primaryCategory,
    };
  });
}
