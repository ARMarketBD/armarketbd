import { db, Product } from '../Repositories/db';
import { sqlite } from '../../database/drizzle';

export interface TrendingMetricRecord {
  product_id: string;
  sales_score: number;
  views_score: number;
  cart_score: number;
  search_click_score: number;
  wishlist_score: number;
  total_trend_score: number;
  observation_days: number;
  updated_at: string;
}

// Ensure trending_metrics table exists in SQLite
export function ensureTrendingMetricsTable() {
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS trending_metrics (
        product_id TEXT PRIMARY KEY,
        sales_score REAL NOT NULL DEFAULT 0,
        views_score REAL NOT NULL DEFAULT 0,
        cart_score REAL NOT NULL DEFAULT 0,
        search_click_score REAL NOT NULL DEFAULT 0,
        wishlist_score REAL NOT NULL DEFAULT 0,
        total_trend_score REAL NOT NULL DEFAULT 0,
        observation_days INTEGER NOT NULL DEFAULT 7,
        updated_at TEXT NOT NULL
      )
    `);
  } catch (err) {
    console.error('Error creating trending_metrics table:', err);
  }
}

/**
 * Automatically recalculate and store 7-day weighted activity scores for all eligible products.
 * Weights: Sales (35%), Views (20%), Cart (15%), Search/Click (20%), Wishlist (10%).
 */
export function recalculateTrendingMetrics() {
  ensureTrendingMetricsTable();
  const now = Date.now();
  const sevenDaysAgoMs = now - 7 * 24 * 60 * 60 * 1000;

  const allProducts = db.getAllProducts();
  const allOrders = db.getAllOrders();
  const analyticsEvents = db.getAnalyticsEvents ? db.getAnalyticsEvents() : [];

  // Filter out stock-out, draft, archived, or unapproved seller products
  const sellers = db.getAllSellers();
  const approvedSellerIds = new Set(
    sellers.filter((s) => s.seller_status === 'approved' && !s.is_banned && !s.is_locked).map((s) => s.id)
  );

  const eligibleProducts = allProducts.filter((p) => {
    if (!p || !p.id) return false;
    const st = String(p.status || '').trim().toLowerCase();
    const stock = Number(p.stock || 0);
    if (st === 'draft' || st === 'archived' || st === 'out_of_stock' || stock <= 0) return false;
    if (p.seller_id && approvedSellerIds.size > 0 && !approvedSellerIds.has(p.seller_id)) {
      return false;
    }
    return true;
  });

  const productSalesMap = new Map<string, number>();
  const productViewsMap = new Map<string, number>();
  const productCartMap = new Map<string, number>();
  const productSearchClickMap = new Map<string, number>();
  const productWishlistMap = new Map<string, number>();

  // 1. Sales (35%) from orders in last 7 days
  for (const order of allOrders) {
    const orderTime = new Date(order.created_at || now).getTime();
    if (orderTime < sevenDaysAgoMs) continue;
    const st = String(order.status || '').trim().toLowerCase();
    if (st === 'cancelled' || st === 'returned' || st === 'r0' || st === 'refunded') continue;

    for (const item of order.items || []) {
      if (!item?.product_id) continue;
      const qty = Number(item.quantity || 1);
      productSalesMap.set(item.product_id, (productSalesMap.get(item.product_id) || 0) + qty);
    }
  }

  // 2. Analytics Events with bot deduplication
  const sessionActionCounts = new Map<string, number>();
  for (const ev of analyticsEvents) {
    const evTime = new Date(ev.created_at || now).getTime();
    if (evTime < sevenDaysAgoMs) continue;
    if (!ev.product_id) continue;

    const sessionId = ev.session_id || 'anonymous';
    const actionKey = `${sessionId}:${ev.product_id}:${ev.event_type}`;
    const count = sessionActionCounts.get(actionKey) || 0;
    if (count >= 15) continue;
    sessionActionCounts.set(actionKey, count + 1);

    if (ev.event_type === 'product_view') {
      productViewsMap.set(ev.product_id, (productViewsMap.get(ev.product_id) || 0) + 1);
    } else if (ev.event_type === 'checkout_start') {
      productCartMap.set(ev.product_id, (productCartMap.get(ev.product_id) || 0) + 1);
    }
  }

  const allUsers = db.getAllUsers ? db.getAllUsers() : [];
  for (const user of allUsers) {
    const wishlist = Array.isArray(user.wishlist) ? user.wishlist : [];
    for (const wItem of wishlist) {
      const pId = typeof wItem === 'string' ? wItem : (wItem as any)?.id;
      if (pId) {
        productWishlistMap.set(pId, (productWishlistMap.get(pId) || 0) + 1);
      }
    }
    const cart = Array.isArray(user.cart) ? user.cart : [];
    for (const cItem of cart) {
      const pId = cItem?.product_id || cItem?.id;
      if (pId) {
        productCartMap.set(pId, (productCartMap.get(pId) || 0) + 1);
      }
    }
  }

  let maxSales = 1;
  let maxViews = 1;
  let maxCart = 1;
  let maxSearch = 1;
  let maxWishlist = 1;

  for (const p of eligibleProducts) {
    const pViews = Number((p as any).views_count || (p as any).viewsCount || 0);
    maxSales = Math.max(maxSales, productSalesMap.get(p.id) || 0);
    maxViews = Math.max(maxViews, (productViewsMap.get(p.id) || 0) + (pViews ? Math.floor(pViews / 10) : 0));
    maxCart = Math.max(maxCart, productCartMap.get(p.id) || 0);
    maxSearch = Math.max(maxSearch, productSearchClickMap.get(p.id) || 5);
    maxWishlist = Math.max(maxWishlist, productWishlistMap.get(p.id) || 0);
  }

  const nowIso = new Date().toISOString();
  const insertStmt = sqlite.prepare(`
    INSERT OR REPLACE INTO trending_metrics (
      product_id, sales_score, views_score, cart_score, search_click_score, wishlist_score, total_trend_score, observation_days, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 7, ?)
  `);

  for (const p of eligibleProducts) {
    const pViews = Number((p as any).views_count || (p as any).viewsCount || 0);
    const sales = productSalesMap.get(p.id) || 0;
    const views = (productViewsMap.get(p.id) || 0) + (pViews ? Math.floor(pViews / 15) : 0);
    const cart = productCartMap.get(p.id) || 0;
    const searchClick = productSearchClickMap.get(p.id) || 1;
    const wishlist = productWishlistMap.get(p.id) || 0;

    const sNorm = (sales / maxSales) * 35;
    const vNorm = (views / maxViews) * 20;
    const cNorm = (cart / maxCart) * 15;
    const scNorm = (searchClick / maxSearch) * 20;
    const wNorm = (wishlist / maxWishlist) * 10;

    const totalScore = Number((sNorm + vNorm + cNorm + scNorm + wNorm).toFixed(2));

    insertStmt.run(
      p.id,
      sales,
      views,
      cart,
      searchClick,
      wishlist,
      totalScore,
      nowIso
    );
  }
}

function formatRankedProduct(prod: any): any {
  if (!prod) return prod;
  const sellerObj = prod.seller && typeof prod.seller === 'object' ? prod.seller : {};
  return {
    ...prod,
    image: prod.image || prod.image_url || '',
    images: Array.isArray(prod.images) && prod.images.length > 0 ? prod.images : prod.image_url ? [prod.image_url] : [],
    seller: {
      id: sellerObj.id || prod.seller_id || '',
      name: sellerObj.name || prod.seller_name || 'Verified Merchant',
      badge: sellerObj.badge || prod.badge || 'Verified Vendor',
      verified: Boolean(sellerObj.verified),
      level: sellerObj.level || prod.seller_level || undefined,
      levelLabel: sellerObj.levelLabel || prod.seller_level_label || undefined,
      badgeUrl: sellerObj.badgeUrl || prod.seller_badge_url || undefined,
    },
  };
}

export function getTrendingProducts(limit = 20): Product[] {
  ensureTrendingMetricsTable();
  try {
    recalculateTrendingMetrics();
  } catch {}

  const rows = sqlite.prepare(`
    SELECT product_id, total_trend_score FROM trending_metrics
    WHERE observation_days >= 7
    ORDER BY total_trend_score DESC
    LIMIT ?
  `).all(limit) as Array<{ product_id: string; total_trend_score: number }>;

  const allProducts = db.getAllProducts();
  const productMap = new Map(allProducts.map((p) => [p.id, p]));

  const result: Product[] = [];
  for (const row of rows) {
    const prod = productMap.get(row.product_id);
    if (prod && Number(prod.stock || 0) > 0 && prod.status !== 'draft' && prod.status !== 'archived') {
      result.push(formatRankedProduct({
        ...prod,
        trending_score: row.total_trend_score,
      }));
    }
  }

  if (result.length < limit) {
    const existingIds = new Set(result.map((p) => p.id));
    for (const p of allProducts) {
      if (!existingIds.has(p.id) && Number(p.stock || 0) > 0 && p.status !== 'draft' && p.status !== 'archived') {
        result.push(formatRankedProduct(p));
        if (result.length >= limit) break;
      }
    }
  }

  return result;
}

export function getTopRatedProducts(limit = 20): Product[] {
  const allProducts = db.getAllProducts();
  const allReviews = db.getAllReviews();
  const allOrders = db.getAllOrders();

  const reviewMap = new Map<string, { totalRating: number; count: number; verifiedCount: number }>();
  for (const rev of allReviews) {
    if (!rev?.product_id || rev.status === 'unpublished') continue;
    const entry = reviewMap.get(rev.product_id) || { totalRating: 0, count: 0, verifiedCount: 0 };
    entry.totalRating += Number(rev.rating || 5);
    entry.count += 1;
    if ((rev as any).verified_purchase) entry.verifiedCount += 1;
    reviewMap.set(rev.product_id, entry);
  }

  const orderCompletedCountMap = new Map<string, number>();
  for (const order of allOrders) {
    const st = String(order.status || '').trim().toLowerCase();
    if (st === 'delivered' || st === 'completed') {
      for (const item of order.items || []) {
        if (item?.product_id) {
          orderCompletedCountMap.set(item.product_id, (orderCompletedCountMap.get(item.product_id) || 0) + 1);
        }
      }
    }
  }

  const scored: Array<{ product: Product; score: number }> = [];

  for (const p of allProducts) {
    if (!p || !p.id) continue;
    const stock = Number(p.stock || 0);
    const st = String(p.status || '').trim().toLowerCase();
    if (stock <= 0 || st === 'draft' || st === 'archived' || st === 'out_of_stock') continue;

    const pRating = Number((p as any).rating || (p as any).reviewsCount || 4.8);
    const pReviewsCount = Number((p as any).reviewsCount || (p as any).reviews_count || 1);

    const revStats = reviewMap.get(p.id) || { totalRating: pRating, count: pReviewsCount, verifiedCount: 1 };
    const avgRating = revStats.count > 0 ? revStats.totalRating / revStats.count : pRating;

    if (avgRating < 4.3 && pRating < 4.3) continue;

    const completedOrders = orderCompletedCountMap.get(p.id) || 0;
    const verifiedBonus = revStats.verifiedCount * 0.2;
    const orderBonus = Math.min(10, completedOrders * 0.5);

    const score = Number((avgRating * 20 + Math.min(25, revStats.count * 2) + verifiedBonus + orderBonus).toFixed(2));

    scored.push({
      product: {
        ...p,
        rating: Number(avgRating.toFixed(1)),
        reviewsCount: revStats.count,
      } as any,
      score,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  const result = scored.map((s) => formatRankedProduct(s.product));

  if (result.length < limit) {
    const existingIds = new Set(result.map((p) => p.id));
    for (const p of allProducts) {
      if (!existingIds.has(p.id) && Number(p.stock || 0) > 0 && p.status !== 'draft' && p.status !== 'archived') {
        result.push(formatRankedProduct(p));
        if (result.length >= limit) break;
      }
    }
  }

  return result.slice(0, limit);
}
