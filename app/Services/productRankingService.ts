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

export interface PopularBrandRecord {
  id: string;
  name: string;
  slug: string;
  logo: string;
  wordmark: string;
  logo_url?: string;
  origin: string;
  category: string;
  description: string;
  productsCount: number;
  activeProductsCount: number;
  soldQuantity: number;
  orderCount: number;
  salesRevenue: number;
  is_active: boolean;
  is_featured: boolean;
}

const DEFAULT_BRAND_CATALOG: Array<{
  id: string;
  name: string;
  slug: string;
  wordmark: string;
  origin: string;
  category: string;
  description: string;
  productsCount: number;
  logo_url?: string;
  is_featured?: boolean;
  aliases?: string[];
}> = [
  {
    id: 'brand-samsung',
    name: 'Samsung',
    slug: 'samsung-global',
    wordmark: 'SAMSUNG',
    origin: 'South Korea',
    category: 'Electronics & Mobiles',
    description: 'Global technological leader delivering premium smartphones, televisions, and smart eco-devices.',
    productsCount: 1120,
    is_featured: true,
    aliases: ['samsung'],
  },
  {
    id: 'brand-bosch',
    name: 'Bosch B2B',
    slug: 'bosch-b2b',
    wordmark: 'BOSCH',
    origin: 'Germany',
    category: 'Industrial & Tools',
    description: 'Precision German industrial power tools, commercial appliances, and B2B engineering equipment.',
    productsCount: 940,
    is_featured: true,
    aliases: ['bosch', 'bosch b2b'],
  },
  {
    id: 'brand-walton',
    name: 'Walton',
    slug: 'walton-bd',
    wordmark: 'WALTON',
    origin: 'Bangladesh',
    category: 'Electronics & Gadgets',
    description: 'Pioneering electronics and smart home appliances enterprise with official Bangladesh warranty.',
    productsCount: 890,
    is_featured: true,
    aliases: ['walton'],
  },
  {
    id: 'brand-sony',
    name: 'Sony',
    slug: 'sony-global',
    wordmark: 'SONY',
    origin: 'Japan',
    category: 'Audio & Cameras',
    description: 'Celebrated leader in audio fidelity, mirrorless Alpha cameras, and PlayStation gaming gear.',
    productsCount: 890,
    is_featured: true,
    aliases: ['sony'],
  },
  {
    id: 'brand-apple',
    name: 'Apple',
    slug: 'apple-official-store',
    wordmark: 'APPLE',
    origin: 'USA',
    category: 'Tech & Laptops',
    description: 'Iconic consumer electronics powerhouse known for iPhones, MacBooks, iPads, and Watch gear.',
    productsCount: 750,
    is_featured: true,
    aliases: ['apple'],
  },
  {
    id: 'brand-nike',
    name: 'Nike',
    slug: 'nike-bd',
    wordmark: 'NIKE',
    origin: 'USA',
    category: 'Sports & Sneakers',
    description: 'World benchmark in athletic performance footwear, sports apparel, and training accessories.',
    productsCount: 640,
    is_featured: true,
    aliases: ['nike'],
  },
  {
    id: 'brand-aarong',
    name: 'Aarong',
    slug: 'aarong-craft-bd',
    wordmark: 'AARONG',
    origin: 'Bangladesh',
    category: 'Fashion & Handloom',
    description: 'World-famous fair-trade social enterprise showcasing handcrafted traditional Bangladeshi textiles and attire.',
    productsCount: 640,
    is_featured: true,
    aliases: ['aarong'],
  },
  {
    id: 'brand-philips',
    name: 'Philips Global',
    slug: 'philips-global',
    wordmark: 'PHILIPS',
    origin: 'Netherlands',
    category: 'Home & Personal Care',
    description: 'Trusted Dutch consumer lifestyle, healthcare, and personal grooming electronics.',
    productsCount: 610,
    is_featured: true,
    aliases: ['philips', 'philips global'],
  },
  {
    id: 'brand-adidas',
    name: 'Adidas',
    slug: 'adidas-bd',
    wordmark: 'ADIDAS',
    origin: 'Germany',
    category: 'Athletic Gear',
    description: 'Iconic three-stripes performance athletics and street lifestyle footwear collection.',
    productsCount: 520,
    is_featured: false,
    aliases: ['adidas'],
  },
  {
    id: 'brand-bata',
    name: 'Bata',
    slug: 'bata-shoes-bd',
    wordmark: 'BATA',
    origin: 'Bangladesh / Global',
    category: 'Shoes & Accessories',
    description: 'Renowned worldwide shoe collection tailored for comfort, durability, and daily elegance.',
    productsCount: 510,
    is_featured: true,
    aliases: ['bata'],
  },
  {
    id: 'brand-xiaomi',
    name: 'Xiaomi',
    slug: 'xiaomi-global',
    wordmark: 'XIAOMI',
    origin: 'China',
    category: 'Smart Gadgets & Eco',
    description: 'High-value smart ecosystems spanning smartphones, smartwatches, and smart home IoT.',
    productsCount: 470,
    is_featured: true,
    aliases: ['xiaomi', 'redmi'],
  },
  {
    id: 'brand-lg',
    name: 'LG Electronics',
    slug: 'lg-electronics-bd',
    wordmark: 'LG',
    origin: 'South Korea',
    category: 'Home Appliances',
    description: 'Intelligent life technologies including OLED TVs, inverter refrigerators, and washer appliances.',
    productsCount: 430,
    is_featured: false,
    aliases: ['lg', 'lg electronics'],
  },
  {
    id: 'brand-ar-craft',
    name: 'AR Craft',
    slug: 'ar-craft-bd',
    wordmark: 'AR CRAFT',
    origin: 'Bangladesh',
    category: 'Ceramics & Handcrafts',
    description: 'Premier heritage Bangladeshi handcrafted ceramics, terracotta, and artisan home decor.',
    productsCount: 420,
    is_featured: true,
    aliases: ['ar craft'],
  },
  {
    id: 'brand-apex',
    name: 'Apex',
    slug: 'apex-footwear-bd',
    wordmark: 'APEX',
    origin: 'Bangladesh',
    category: 'Footwear & Leather',
    description: 'Leading authentic leather footwear and modern lifestyle accessories manufacturer in Bangladesh.',
    productsCount: 380,
    is_featured: true,
    aliases: ['apex'],
  },
];

function slugifyBrandName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getPopularBrands(limit?: number): PopularBrandRecord[] {
  const brandMap = new Map<string, PopularBrandRecord>();
  const aliasToKey = new Map<string, string>();
  const orderIdsByBrand = new Map<string, Set<string>>();

  const registerAlias = (alias: string, key: string) => {
    const clean = alias.trim().toLowerCase();
    if (clean) aliasToKey.set(clean, key);
  };

  for (const b of DEFAULT_BRAND_CATALOG) {
    const key = b.name.toLowerCase();
    brandMap.set(key, {
      id: b.id,
      name: b.name,
      slug: b.slug,
      logo: b.wordmark,
      wordmark: b.wordmark,
      logo_url: b.logo_url,
      origin: b.origin,
      category: b.category,
      description: b.description,
      productsCount: b.productsCount,
      activeProductsCount: 0,
      soldQuantity: 0,
      orderCount: 0,
      salesRevenue: 0,
      is_active: true,
      is_featured: Boolean(b.is_featured),
    });
    registerAlias(b.name, key);
    registerAlias(b.wordmark, key);
    for (const al of b.aliases || []) registerAlias(al, key);
  }

  // Merge persisted rows from SQLite brands table if present
  try {
    const dbBrandRows = sqlite.prepare('SELECT * FROM brands').all() as Array<{
      id: string;
      name: string;
      slug: string;
      logo_url?: string | null;
      is_active?: number | null;
    }>;
    for (const row of dbBrandRows) {
      const cleanName = String(row?.name || '').trim();
      if (!cleanName) continue;
      const resolvedKey = aliasToKey.get(cleanName.toLowerCase()) || cleanName.toLowerCase();
      const existing = brandMap.get(resolvedKey);
      if (existing) {
        if (row.logo_url) existing.logo_url = row.logo_url;
        if (row.is_active === 0) existing.is_active = false;
      } else {
        brandMap.set(resolvedKey, {
          id: row.id || `brand-${slugifyBrandName(cleanName)}`,
          name: cleanName,
          slug: row.slug || `${slugifyBrandName(cleanName)}-bd`,
          logo: cleanName.toUpperCase(),
          wordmark: cleanName.toUpperCase(),
          logo_url: row.logo_url || undefined,
          origin: 'Bangladesh',
          category: 'Marketplace Brand',
          description: `Authentic ${cleanName} products on AR Market BD.`,
          productsCount: 0,
          activeProductsCount: 0,
          soldQuantity: 0,
          orderCount: 0,
          salesRevenue: 0,
          is_active: row.is_active !== 0,
          is_featured: false,
        });
        registerAlias(cleanName, resolvedKey);
      }
    }
  } catch {
    // Ignore if brands table is unavailable
  }

  const ensureBrandEntry = (rawBrandName: string): string | null => {
    const clean = String(rawBrandName || '').trim();
    if (!clean) return null;
    const lower = clean.toLowerCase();
    const existingKey = aliasToKey.get(lower);
    if (existingKey && brandMap.has(existingKey)) {
      return existingKey;
    }
    const slug = slugifyBrandName(clean);
    brandMap.set(lower, {
      id: `brand-${slug || Date.now()}`,
      name: clean,
      slug: `${slug || 'brand'}-bd`,
      logo: clean.toUpperCase(),
      wordmark: clean.toUpperCase(),
      origin: 'Global',
      category: 'Verified Brand',
      description: `Authentic ${clean} collection on AR Market BD.`,
      productsCount: 0,
      activeProductsCount: 0,
      soldQuantity: 0,
      orderCount: 0,
      salesRevenue: 0,
      is_active: true,
      is_featured: false,
    });
    registerAlias(clean, lower);
    return lower;
  };

  // Compile safe whole-word patterns for title fallback matching when product.brand is unset
  const titleMatchers = Array.from(aliasToKey.entries())
    .filter(([alias]) => alias.length >= 2)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([alias, key]) => ({
      key,
      regex: new RegExp(`\\b${escapeRegExp(alias)}\\b`, 'i'),
    }));

  const resolveBrandKey = (explicitBrand?: unknown, title?: unknown): string | null => {
    const cleanExplicit = String(explicitBrand || '').trim();
    if (cleanExplicit) {
      return ensureBrandEntry(cleanExplicit);
    }
    const cleanTitle = String(title || '').trim();
    if (cleanTitle) {
      for (const m of titleMatchers) {
        if (m.regex.test(cleanTitle)) {
          return m.key;
        }
      }
    }
    return null;
  };

  const allProducts = db.getAllProducts();
  const productsById = new Map<string, Product>();
  for (const p of allProducts) {
    if (!p?.id) continue;
    productsById.set(p.id, p);
    const st = String(p.status || '').trim().toLowerCase();
    if (st === 'draft' || st === 'archived') continue;
    const bKey = resolveBrandKey((p as any).brand, p.title);
    if (bKey) {
      const entry = brandMap.get(bKey);
      if (entry) {
        entry.activeProductsCount += 1;
        entry.productsCount = Math.max(entry.productsCount, entry.activeProductsCount);
      }
    }
  }

  const allOrders = db.getAllOrders();
  for (const order of allOrders) {
    if (!order) continue;
    const st = String(order.status || '').trim().toLowerCase();
    if (st === 'cancelled' || st === 'returned' || st === 'r0' || st === 'refunded') continue;

    for (const item of order.items || []) {
      if (!item) continue;
      const prod = item.product_id ? productsById.get(item.product_id) : undefined;
      const bKey = resolveBrandKey((item as any).brand || (prod as any)?.brand, (item as any).title || prod?.title);
      if (!bKey) continue;
      const entry = brandMap.get(bKey);
      if (!entry) continue;

      const rawQty = Number(item.quantity);
      const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
      const rawPrice = Number(item.price ?? prod?.price ?? 0);
      const revenue = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice * qty : 0;

      entry.soldQuantity += qty;
      entry.salesRevenue = Number((entry.salesRevenue + revenue).toFixed(2));

      let orderSet = orderIdsByBrand.get(bKey);
      if (!orderSet) {
        orderSet = new Set<string>();
        orderIdsByBrand.set(bKey, orderSet);
      }
      if (order.id) {
        orderSet.add(order.id);
      }
    }
  }

  for (const [bKey, orderSet] of orderIdsByBrand.entries()) {
    const entry = brandMap.get(bKey);
    if (entry) {
      entry.orderCount = orderSet.size;
    }
  }

  const sorted = Array.from(brandMap.values())
    .filter((b) => b.is_active !== false)
    .sort((a, b) => {
      if (b.soldQuantity !== a.soldQuantity) return b.soldQuantity - a.soldQuantity;
      if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
      if (b.salesRevenue !== a.salesRevenue) return b.salesRevenue - a.salesRevenue;
      if (b.activeProductsCount !== a.activeProductsCount) {
        return b.activeProductsCount - a.activeProductsCount;
      }
      if (b.productsCount !== a.productsCount) return b.productsCount - a.productsCount;
      return a.name.localeCompare(b.name);
    });

  return typeof limit === 'number' && limit > 0 ? sorted.slice(0, limit) : sorted;
}
