import './server/suppressWarnings';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authRouter } from './server/routes/authRoutes';
import { adminRouter } from './server/routes/adminRoutes';
import { staffRbacRouter } from './server/routes/staffRbacRoutes';
import { sellerRouter } from './server/routes/sellerRoutes';
import { userRouter } from './server/routes/userRoutes';
import { ticketRouter } from './server/routes/ticketRoutes';
import { marketplaceRouter } from './server/routes/marketplaceRoutes';
import { uploadRouter } from './server/routes/uploadRoutes';
import { kycDocumentRouter } from './server/routes/kycDocumentRoutes';
import { chatRouter, adminChatRouter } from './server/routes/chatRoutes';
import { attachChatWebSocketServer } from './server/services/chatWebSocketHub';
import { db } from './server/db';
import { closeHealthySqlite } from './server/db/drizzle';
import { tokenService } from './server/services/tokenService';
import { PORT } from './server/config';
import { checkoutRateLimiter } from './server/middleware/security';
import {
  startIvrScheduler,
  handleIvrCallback,
  dispatchOutboundIvrCall,
} from './server/services/ivrService';
import { imageDeliveryMiddleware } from './server/middleware/imageDeliveryMiddleware';
import { startImageQueueWorker } from './server/services/imageOptimizationService';
import { startKycBackgroundService } from './server/services/kycImageService';
import { getPublicSellerLevelMap } from './server/services/levelService';
import { parsePaginationQuery, paginateArray } from './server/utils/pagination';
import { handleCheckout, getServerDeliverySettings } from './server/routes/checkoutRoutes';
import { ensureLocationsSeeded, locationService } from './server/services/locationService';
import { startEmployeeSuspensionScheduler } from './server/services/staffRbacService';
import {
  startNotificationQueueWorker,
  stopNotificationQueueWorker,
} from './server/services/notificationQueueService';
import {
  getTrendingProducts,
  getTopRatedProducts,
} from './server/services/productRankingService';
import {
  startSellerDeductionScheduler,
  stopSellerDeductionScheduler,
} from './server/services/sellerDeductionService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  ensureLocationsSeeded();
  const app = express();

  // Trust proxy for secure cookie handling in Cloud Run / reverse proxies
  app.set('trust proxy', 1);

  // CORS Middleware ensuring credentials: 'include' works across AI Studio preview frames
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, Cookie, Accept, x-user-id, x-admin-request, x-guest-chat-token, x-guest-session-id');
    res.setHeader('Access-Control-Expose-Headers', 'Set-Cookie');

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Security Headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: false, // Disabled to allow Vite HMR and dynamic client scripts in development
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      frameguard: false, // Allowed for AI Studio preview iframe
    })
  );

  // Cookie parsing for HTTP-Only tokens
  app.use(cookieParser());

  // JSON request body parser
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Static directory for uploaded files (Zero local-storage blob vulnerabilities, server-hosted assets)
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const catUploadsDir = path.resolve(uploadsDir, 'categories');
  if (!fs.existsSync(catUploadsDir)) {
    fs.mkdirSync(catUploadsDir, { recursive: true });
  }
  const brandsUploadDir = path.resolve(uploadsDir, 'brands');
  if (!fs.existsSync(brandsUploadDir)) {
    fs.mkdirSync(brandsUploadDir, { recursive: true });
  }
  const offersUploadDir = path.resolve(uploadsDir, 'offers');
  if (!fs.existsSync(offersUploadDir)) {
    fs.mkdirSync(offersUploadDir, { recursive: true });
  }
  const badgesUploadDir = path.resolve(uploadsDir, 'badges');
  if (!fs.existsSync(badgesUploadDir)) {
    fs.mkdirSync(badgesUploadDir, { recursive: true });
  }
  const brandingUploadDir = path.resolve(uploadsDir, 'branding');
  if (!fs.existsSync(brandingUploadDir)) {
    fs.mkdirSync(brandingUploadDir, { recursive: true });
  }
  app.use('/uploads/kyc', (_req, res) => {
    res.status(403).json({
      success: false,
      error: 'KYC documents are stored privately and require authorized access.',
    });
  });
  app.use('/uploads/private', (_req, res) => {
    res.status(403).json({
      success: false,
      error: 'Private staff documents require authenticated RBAC access.',
    });
  });
  app.use('/uploads', imageDeliveryMiddleware);
  app.use(
    '/uploads',
    express.static(uploadsDir, {
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );

  // Mount Custom Authentication & Protected RBAC API Routes
  app.use('/api/auth', authRouter);
  app.use('/api/admin/chat', adminChatRouter);
  app.use('/api/admin', staffRbacRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/seller', sellerRouter);
  app.use('/api/kyc', kycDocumentRouter);
  app.use('/api/user', userRouter);
  app.use('/api/tickets', ticketRouter);
  app.use('/api', marketplaceRouter);
  app.use('/api/upload', uploadRouter);

  // Public endpoint for active coupons (for real-time dashboard & checkout sync)
  app.get('/api/coupons', (_req, res) => {
    try {
      const allCoupons = db.getAllCoupons();
      return res.json({ success: true, coupons: allCoupons });
    } catch (err) {
      console.error('Error fetching public coupons:', err);
      return res.json({ success: true, coupons: [] });
    }
  });

  // Authoritative coupon validation endpoint for checkout & customer dashboard cart
  app.post('/api/coupons/validate', (req, res) => {
    try {
      const token =
        req.cookies?.access_token ||
        (req.headers['authorization']?.startsWith('Bearer ')
          ? req.headers['authorization'].substring(7)
          : undefined);
      let authUser = null;
      if (token) {
        const payload = tokenService.verifyAccessToken(token);
        if (payload) {
          authUser = db.findUserById(payload.userId) || null;
        }
      }

      const { code, items = [], subtotal = 0, buyerPhone = '' } = req.body || {};
      const result = db.validateCouponForUser({
        code: String(code || ''),
        user: authUser,
        buyerPhone: String(buyerPhone || ''),
        items: Array.isArray(items) ? items : [],
        subtotal: Number(subtotal || 0),
      });

      if (!result.valid) {
        return res.status(400).json({
          success: false,
          valid: false,
          error: result.error,
          code: result.code,
        });
      }

      return res.json({
        success: true,
        valid: true,
        coupon: result.coupon,
        discountAmount: result.discountAmount,
        isFreeShipping: result.isFreeShipping,
      });
    } catch (err) {
      console.error('Error validating coupon:', err);
      return res.status(500).json({ success: false, valid: false, error: 'Failed to validate coupon.' });
    }
  });

  // Public endpoint for dynamic products catalog
  app.get('/api/products/public', (_req, res) => {
    try {
      const allProducts = db.getAllProducts();
      const publicProducts = allProducts.filter(
        (p) => p.status === 'active' || (!p.status && Number(p.stock || 0) > 0)
      );
      res.json({ success: true, products: publicProducts });
    } catch (err) {
      console.error('Error fetching public products:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch public products.' });
    }
  });

  // Public endpoint for Trending Products
  app.get('/api/products/trending', (_req, res) => {
    try {
      const trending = getTrendingProducts(50);
      res.json({ success: true, products: trending });
    } catch (err) {
      console.error('Error fetching trending products:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch trending products.' });
    }
  });

  // Public endpoint for Top Rated Products (Best Products)
  app.get('/api/products/top-rated', (_req, res) => {
    try {
      const topRated = getTopRatedProducts(50);
      res.json({ success: true, products: topRated });
    } catch (err) {
      console.error('Error fetching top rated products:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch top rated products.' });
    }
  });

  // Public endpoint for approved sellers directory
  app.get('/api/sellers/public', (_req, res) => {
    try {
      const approvedSellers = db
        .getAllSellers()
        .filter((s) => s.seller_status === 'approved' && !s.is_banned);
      const { sellerLevels } = getPublicSellerLevelMap();
      const allProducts = db.getAllProducts();
      const allOrders = db.getAllOrders();
      const allReviews = db.getAllReviews();

      const productsById = new Map(allProducts.map((p) => [p.id, p]));

      const enrichedSellers = approvedSellers.map((seller) => {
        const activeProducts = allProducts.filter(
          (p) =>
            p.seller_id === seller.id &&
            p.status !== 'draft' &&
            p.status !== 'archived'
        );

        const categoryCounts = new Map<string, number>();
        for (const prod of activeProducts) {
          const cat = prod.category || 'General';
          categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
        }
        let primaryCategory = 'General Marketplace';
        let maxCount = -1;
        for (const [cat, count] of categoryCounts.entries()) {
          if (count > maxCount) {
            maxCount = count;
            primaryCategory = cat;
          }
        }

        const sellerOrders = allOrders.filter(
          (o) =>
            Array.isArray(o.items) &&
            o.items.some((item: any) => {
              const prod = productsById.get(item.product_id);
              return prod && prod.seller_id === seller.id;
            }) &&
            o.status !== 'cancelled' &&
            o.status !== 'refunded'
        );

        const totalRevenue = sellerOrders.reduce((sum, o) => {
          const matchingItems = (o.items || []).filter((item: any) => {
            const prod = productsById.get(item.product_id);
            return prod && prod.seller_id === seller.id;
          });
          const itemSubtotal = matchingItems.reduce(
            (sub: number, it: any) => sub + Number(it.price || 0) * Number(it.quantity || 1),
            0
          );
          return sum + itemSubtotal;
        }, 0);

        const sellerReviews = allReviews.filter((r) => {
          if (r.seller_id === seller.id) return true;
          const prod = r.product_id ? productsById.get(r.product_id) : undefined;
          return prod && prod.seller_id === seller.id;
        });

        const avgRating =
          sellerReviews.length > 0
            ? Number(
                (
                  sellerReviews.reduce((acc, r) => acc + Number(r.rating || 5), 0) /
                  sellerReviews.length
                ).toFixed(1)
              )
            : 4.9;

        const levelInfo = sellerLevels[seller.id];
        const sellerAny = seller as any;
        return {
          ...seller,
          primary_category: primaryCategory,
          total_products: activeProducts.length,
          total_orders: sellerOrders.length,
          total_sales: totalRevenue,
          rating: avgRating,
          reviews_count: sellerReviews.length,
          seller_level: levelInfo?.level || sellerAny.seller_level || 'Bronze',
          seller_level_label: levelInfo?.label || 'Bronze Merchant',
          seller_badge_url: levelInfo?.badgeUrl || sellerAny.seller_badge_url || null,
        };
      });

      res.json({ success: true, sellers: enrichedSellers });
    } catch (err) {
      console.error('Error fetching public sellers:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch public sellers.' });
    }
  });

  // Public endpoint for Seller Level badge assets & seller tier map (strictly non-PII, no KYC data, no Customer levels)
  app.get('/api/levels/public-badges', (_req, res) => {
    try {
      const data = getPublicSellerLevelMap();
      res.json({ success: true, ...data });
    } catch (err) {
      res.status(500).json({ success: false, error: 'Failed to retrieve public seller level badges.' });
    }
  });

  // Public endpoint for market feed seller statuses (For real-time auto-hide/restore of posts)
  app.get('/api/market-feed/sellers-status', (_req, res) => {
    try {
      const sellers = db.getAllSellers();
      const { sellerLevels } = getPublicSellerLevelMap();
      const statusMap: Record<
        string,
        {
          status: string;
          is_locked: boolean;
          name: string;
          seller_level?: string;
          seller_level_label?: string;
          seller_badge_url?: string | null;
        }
      > = {};
      for (const s of sellers) {
        const levelInfo = sellerLevels[s.id];
        const entry = {
          status: s.seller_status || 'pending',
          is_locked: Boolean(s.is_locked),
          name: s.name,
          ...(levelInfo
            ? {
                seller_level: levelInfo.level,
                seller_level_label: levelInfo.label,
                seller_badge_url: levelInfo.badgeUrl,
              }
            : {}),
        };
        statusMap[s.id] = entry;
        if (s.name) {
          statusMap[s.name.toLowerCase()] = entry;
        }
        if (s.store_name) {
          statusMap[s.store_name.toLowerCase()] = entry;
        }
      }
      res.json({ success: true, statusMap });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve seller status map' });
    }
  });

  // Public endpoint for all approved sellers in the database with real marketplace metrics
  app.get('/api/sellers/public', (req, res) => {
    try {
      const approvedSellers = db
        .getAllSellers()
        .filter((s) => s.seller_status === 'approved' && !s.is_banned);
      const { sellerLevels } = getPublicSellerLevelMap();
      const allProducts = db.getAllProducts();
      const allOrders = db.getAllOrders();
      const allReviews = db.getAllReviews();

      const productsById = new Map(allProducts.map((p) => [p.id, p]));

      const enrichedSellers = approvedSellers.map((seller) => {
        const activeProducts = allProducts.filter(
          (p) =>
            p.seller_id === seller.id &&
            p.status !== 'draft' &&
            p.status !== 'archived'
        );

        // Determine primary product category for clean storefront sub-label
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

        // Count real non-cancelled, non-returned orders involving this seller
        let salesCount = 0;
        for (const order of allOrders) {
          const st = String(order.status || '').trim().toLowerCase();
          const ivr = String((order as any).ivr_status || '').trim().toLowerCase();
          const courierSt = String((order as any).courier_dispatch?.courier_status || '')
            .trim()
            .toLowerCase();
          const isExcluded =
            st === 'cancelled' ||
            st === 'canceled' ||
            st === 'rejected' ||
            st === 'returned' ||
            st === 'rto' ||
            ivr === 'cancelled' ||
            courierSt === 'cancelled';
          if (isExcluded) continue;

          const isDirectSeller = (order as any).seller_id === seller.id;
          const hasMatchingItem =
            Array.isArray(order.items) &&
            order.items.some((item) => {
              if (item.seller_id === seller.id) return true;
              const prod = productsById.get(item.product_id);
              return prod?.seller_id === seller.id || (isDirectSeller && !item.seller_id);
            });

          if (hasMatchingItem || isDirectSeller) {
            salesCount += 1;
          }
        }

        // Compute real published rating and review count for this seller's catalog
        const sellerReviews = allReviews.filter((rev) => {
          if (rev.status === 'unpublished') return false;
          if (rev.seller_id === seller.id) return true;
          const prod = productsById.get(rev.product_id);
          return prod?.seller_id === seller.id;
        });

        const reviewsCount = sellerReviews.length;
        const avgRating =
          reviewsCount > 0
            ? Number(
                (
                  sellerReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
                  reviewsCount
                ).toFixed(1)
              )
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

      const pq = parsePaginationQuery(req);
      if (pq.isPaginated) {
        const { items, pagination } = paginateArray(enrichedSellers, pq);
        res.json({ success: true, sellers: items, pagination });
        return;
      }

      res.json({ success: true, sellers: enrichedSellers });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve public sellers' });
    }
  });

  // Public endpoint for all in-stock active products in the database (For multi-vendor dynamic section display)
  app.get('/api/products/public', (_req, res) => {
    try {
      const { sellerLevels } = getPublicSellerLevelMap();
      const visibleProducts = db
        .getAllProducts()
        .filter(
          (p) =>
            Number(p.stock || 0) > 0 &&
            p.status !== 'out_of_stock' &&
            p.status !== 'draft' &&
            p.status !== 'archived'
        )
        .map((p) => {
          const levelInfo = p.seller_id ? sellerLevels[p.seller_id] : undefined;
          return levelInfo
            ? {
                ...p,
                seller_level: levelInfo.level,
                seller_level_label: levelInfo.label,
                seller_badge_url: levelInfo.badgeUrl,
              }
            : p;
        });
      res.json({ success: true, products: visibleProducts });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve products' });
    }
  });

  // Public endpoint for categories sync (Real-time category filter sync for in-stock products)
  app.get('/api/categories', (_req, res) => {
    try {
      const products = db
        .getAllProducts()
        .filter(
          (p) =>
            Number(p.stock || 0) > 0 &&
            p.status !== 'out_of_stock' &&
            p.status !== 'draft' &&
            p.status !== 'archived'
        );
      const dbCategories = Array.from(new Set(products.map((p) => p.category))).filter(Boolean);
      res.json({ success: true, categories: dbCategories });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve categories' });
    }
  });

  // Public endpoint for brands sync (Real-time brand filter sync for in-stock products)
  app.get('/api/brands', (_req, res) => {
    try {
      const products = db
        .getAllProducts()
        .filter(
          (p) =>
            Number(p.stock || 0) > 0 &&
            p.status !== 'out_of_stock' &&
            p.status !== 'draft' &&
            p.status !== 'archived'
        );
      const dbBrands = Array.from(new Set(products.map((p) => p.brand))).filter(Boolean);
      res.json({ success: true, brands: dbBrands });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve brands' });
    }
  });

  // Public endpoint for advance payment settings (For checkout dynamic calculation)
  app.get('/api/advance-payment/settings', (_req, res) => {
    try {
      const settingsFile = path.join(process.cwd(), 'data', 'platform_settings.json');
      let advSettings = {
        minAdvancePercent: 20,
        allowFullPayment: true,
        accountsInfo: {
          bkashNumber: '01711-234567',
          bkashAccountType: 'Merchant',
          nagadNumber: '01811-987654',
          nagadAccountType: 'Personal',
          rocketNumber: '01911-554433-8',
          rocketAccountType: 'Personal',
          bankName: 'City Bank PLC',
          bankAccountName: 'AR MARKET BD LTD',
          bankAccountNumber: '1102983746001',
          bankBranch: 'Gulshan Branch, Dhaka',
          bankRoutingNumber: '225271890',
          instructionsBn: 'বিকাশ/নগদ/রকেটে উল্লিখিত নাম্বারে Send Money / Payment সম্পন্ন করে ট্রানজেকশন আইডি (TrxID) ও আপনার প্রেরক নাম্বার ইনপুট দিন।',
          instructionsEn: 'Complete payment to the designated account number above and provide your sender phone number and TrxID.',
        },
      };

      if (fs.existsSync(settingsFile)) {
        const raw = fs.readFileSync(settingsFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.advancePayment) {
          advSettings = {
            ...advSettings,
            ...parsed.advancePayment,
            accountsInfo: {
              ...advSettings.accountsInfo,
              ...(parsed.advancePayment.accountsInfo || {}),
            },
          };
        }
      }
      res.json({ success: true, settings: advSettings });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve advance payment settings' });
    }
  });

  // Public endpoint for Central Location Management (active countries, districts, thanas & per-page display settings)
  app.get('/api/locations/public', (_req, res) => {
    try {
      res.json({ success: true, ...locationService.getPublicLocationsPayload() });
    } catch (err) {
      res.status(500).json({ success: false, error: 'Failed to retrieve central location directory.' });
    }
  });

  // Public endpoint for Bangladesh district & per-KG delivery settings (authoritative sync with Admin)
  app.get('/api/delivery-settings', (_req, res) => {
    try {
      res.json({ success: true, settings: getServerDeliverySettings() });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve delivery settings' });
    }
  });

  // Public Real-Time Order Tracking Endpoint (Used by QR Code Scanner & Tracking Page)
  app.get(['/api/orders/track/:orderId', '/api/orders/:orderId/track', '/api/orders/:orderId'], (req, res) => {
    try {
      const rawId = req.params.orderId;
      if (!rawId) {
        return res.status(400).json({ success: false, error: 'Order ID is required.' });
      }

      const decodedId = decodeURIComponent(rawId).trim();
      const cleanDigits = decodedId.replace(/\D/g, '');
      const allOrders = db.getAllOrders();

      const matchedOrder = allOrders.find((o) => {
        if (!o.id) return false;
        const oIdClean = o.id.trim();
        if (oIdClean.toLowerCase() === decodedId.toLowerCase()) return true;
        if (oIdClean.replace(/^#/, '').toLowerCase() === decodedId.replace(/^#/, '').toLowerCase()) return true;
        const oDigits = oIdClean.replace(/\D/g, '');
        if (cleanDigits && oDigits && (oDigits === cleanDigits || oDigits.endsWith(cleanDigits) || cleanDigits.endsWith(oDigits))) return true;
        return false;
      });

      if (!matchedOrder) {
        return res.status(404).json({ success: false, error: 'Order not found in database.' });
      }

      // Ensure status_history is populated with default live date if missing
      const statusHistory = matchedOrder.status_history || {
        ordered_at: matchedOrder.created_at,
        confirmed_at: matchedOrder.status !== 'pending' && matchedOrder.status !== 'advance_pending' ? matchedOrder.created_at : undefined,
        processing_at: ['processing', 'packing', 'shipped', 'delivered', 'completed'].includes(matchedOrder.status) ? matchedOrder.updated_at || matchedOrder.created_at : undefined,
        shipped_at: ['shipped', 'delivered', 'completed'].includes(matchedOrder.status) ? matchedOrder.updated_at || matchedOrder.created_at : undefined,
        delivered_at: ['delivered', 'completed'].includes(matchedOrder.status) ? matchedOrder.updated_at || matchedOrder.created_at : undefined,
      };

      const dbProducts = db.getAllProducts();
      const enrichedItems = (matchedOrder.items || []).map((it: any) => {
        if (!it.selected_color || it.selected_color_hex) return it;
        const prod = dbProducts.find((p) => p.id === it.product_id);
        let parsedColors: any[] = [];
        if (prod && typeof (prod as any).colors_json === 'string') {
          try {
            const parsed = JSON.parse((prod as any).colors_json);
            if (Array.isArray(parsed)) parsedColors = parsed;
          } catch {
            // ignore
          }
        } else if (Array.isArray((prod as any)?.colors)) {
          parsedColors = (prod as any).colors;
        }
        const match = parsedColors.find(
          (c) => c && String(c.name || '').trim().toLowerCase() === String(it.selected_color).trim().toLowerCase()
        );
        return match?.hex ? { ...it, selected_color_hex: String(match.hex).trim() } : it;
      });

      res.json({
        success: true,
        order: {
          ...matchedOrder,
          items: enrichedItems,
          status_history: statusHistory,
        },
      });
    } catch (err) {
      console.error('Order tracking API error:', err);
      res.status(500).json({ success: false, error: 'Failed to retrieve order tracking information.' });
    }
  });

  // Strict Mixed Cart & Advance Payment Checkout Endpoint with Rate Limiting & Strict Validation
  app.post('/api/checkout', checkoutRateLimiter, handleCheckout);

  // Public IP PBX Webhook / Callback Endpoint for DTMF Keypress Listener & Call Results
  app.post('/api/ivr/callback', async (req, res) => {
    try {
      const result = await handleIvrCallback(req.body);
      res.json(result);
    } catch (err: any) {
      console.error('Error in IVR webhook callback:', err);
      res.status(500).json({ success: false, error: 'Failed to process IVR webhook event.' });
    }
  });

  app.get('/api/ivr/callback', (_req, res) => {
    res.json({
      status: 'active',
      service: 'AR Market BD PBX Gateway Webhook Listener',
      supported_events: ['dtmf_keypress', 'call_completed', 'no_answer', 'busy', 'failed'],
      dtmf_actions: {
        '1': 'Confirm Order',
        '2': 'Cancel Order',
        '9': 'Transfer to Support Extension',
      },
    });
  });

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'AR Market BD Auth API', timestamp: new Date().toISOString() });
  });

  // Ensure unmatched /api/* endpoints always return JSON 404 instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, error: 'API endpoint not found.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  let viteInstance: any = null;

  if (!isProduction) {
    // Development mode: Initialize Vite middleware concurrently so HTTP port 3000 binds immediately
    const vitePromise = import('vite').then(async ({ createServer: createViteServer }) => {
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });
      viteInstance = vite;
      return vite;
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        const reqPath = (req.url || '').split('?')[0];
        if (reqPath === '/@vite/client') {
          delete req.headers['if-none-match'];
          delete req.headers['if-modified-since'];
          const origWrite = res.write.bind(res);
          const origEnd = res.end.bind(res);
          const chunks: Buffer[] = [];
          res.write = ((chunk: any, encoding?: any) => {
            if (chunk) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'));
            }
            return true;
          }) as any;
          res.end = ((chunk?: any, encoding?: any, cb?: any) => {
            if (chunk && typeof chunk !== 'function') {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'));
            }
            res.write = origWrite;
            res.end = origEnd;
            if (res.statusCode === 200 && chunks.length > 0) {
              let body = Buffer.concat(chunks).toString('utf8');
              body = body.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled */'
              );
              res.setHeader('Content-Length', Buffer.byteLength(body, 'utf8'));
              return origEnd(body, typeof chunk === 'function' ? chunk : cb);
            }
            const raw = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
            return origEnd(raw as any, typeof chunk === 'function' ? chunk : cb);
          }) as any;
        }
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    // Production mode: Serve built static files
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[AR Market BD Server] Listening on http://0.0.0.0:${PORT}`);
    // Start automated background scheduler for IVR call retries & cron tasks
    startIvrScheduler();
    // Start persistent SQLite background Sharp image optimization worker
    startImageQueueWorker();
    // Start private KYC background Sharp converter, temp sweeper & legacy migration
    startKycBackgroundService();
    // Start periodic employee temporary suspension expiry sweep
    startEmployeeSuspensionScheduler();
    // Start persistent SQLite background Email/SMS notification queue worker
    startNotificationQueueWorker();
    // Start 15-minute Seller Automatic Deduction scheduler
    startSellerDeductionScheduler();
  });

  // Attach Real-Time Live Chat WebSocket Server on /ws/chat
  attachChatWebSocketServer(server);

  // Graceful shutdown handler for process signals
  const shutdown = async (signal: string) => {
    console.log(`\n[AR Market BD Server] ${signal} received. Closing HTTP server...`);
    const forceTimer = setTimeout(() => {
      console.error('[AR Market BD Server] Forced shutdown due to timeout.');
      process.exit(1);
    }, 2000);
    forceTimer.unref();

    stopNotificationQueueWorker();
    stopSellerDeductionScheduler();

    try {
      if (viteInstance && typeof viteInstance.close === 'function') {
        await viteInstance.close().catch(() => {});
      }
    } catch {}

    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }

    server.close(() => {
      clearTimeout(forceTimer);
      closeHealthySqlite();
      console.log('[AR Market BD Server] HTTP server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[AR Market BD Server] Port ${PORT} is already in use. Startup aborted.`);
      process.exit(1);
    } else {
      console.error('[AR Market BD Server] Unexpected server error:', err);
    }
  });
}

// Global unhandled exception handlers for process stability
process.on('uncaughtException', (err) => {
  console.error('[AR Market BD Server] CRITICAL: Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[AR Market BD Server] CRITICAL: Unhandled Rejection at:', promise, 'reason:', reason);
});

startServer().catch((err) => {
  console.error('[AR Market BD Server] Startup failed:', err);
  process.exit(1);
});
