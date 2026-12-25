import 'dotenv/config';
import './suppressWarnings';
import './asyncHandlers';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'path';
import { UPLOADS_DIR, PLATFORM_SETTINGS_FILE } from '../config/paths';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { authRouter } from '../routes/authRoutes';
import { adminRouter } from '../routes/adminRoutes';
import { healthRouter } from '../routes/healthRoutes';
import { staffRbacRouter } from '../routes/staffRbacRoutes';
import { sellerRouter } from '../routes/sellerRoutes';
import { userRouter } from '../routes/userRoutes';
import { ticketRouter } from '../routes/ticketRoutes';
import { marketplaceRouter } from '../routes/marketplaceRoutes';
import { uploadRouter } from '../routes/uploadRoutes';
import { kycDocumentRouter } from '../routes/kycDocumentRoutes';
import { chatRouter, adminChatRouter } from '../routes/chatRoutes';
import { attachChatWebSocketServer } from '../app/Services/chatWebSocketHub';
import { db } from '../app/Repositories/db';
import { ensureBootstrapAdmin } from '../app/Services/adminBootstrapService';
import { warnAboutUnreadableSecrets } from '../app/Services/secretMigrationService';
import { closeDatabase } from '../database/drizzle';
import { tokenService } from '../app/Services/tokenService';
import { PORT, FRONTEND_URL, APP_URL, NODE_ENV } from '../config/app';
import { checkoutRateLimiter, csrfProtection } from '../app/Http/Middleware/security';
import { startIvrScheduler } from '../app/Services/ivrService';
import { ivrWebhookRouter } from '../routes/ivrWebhookRoutes';
import { imageDeliveryMiddleware } from '../app/Http/Middleware/imageDeliveryMiddleware';
import { startImageQueueWorker } from '../app/Services/imageOptimizationService';
import { startKycBackgroundService } from '../app/Services/kycImageService';
import { getPublicSellerLevelMap } from '../app/Services/levelService';
import { getRobotsTxt, getSitemapIndexXml, getSitemapXml, getSitemapSiteOrigin } from '../app/Services/seoSitemapService';
import { parsePaginationQuery, paginateArray } from '../app/Support/pagination';
import { handleCheckout, getServerDeliverySettings } from '../routes/checkoutRoutes';
import { ensureLocationsSeeded, locationService } from '../app/Services/locationService';
import { startEmployeeSuspensionScheduler } from '../app/Services/staffRbacService';
import {
  startNotificationQueueWorker,
  stopNotificationQueueWorker,
} from '../app/Services/notificationQueueService';
import { getCustomerShipments, startCourierWorker } from '../app/Services/courier/courierShipmentService';
import { startMimsmsWorker } from '../app/Services/mimsmsService';
import {
  getTrendingProducts,
  getTopRatedProducts,
  getPopularBrands,
} from '../app/Services/productRankingService';
import { buildPublicSellersDirectory } from '../app/Services/publicSellerService';
import {
  startSellerDeductionScheduler,
  stopSellerDeductionScheduler,
} from '../app/Services/sellerDeductionService';
import { ensureMarketFeedSynced } from '../app/Services/marketFeedSyncService';
import {
  startMarketFeedWorker,
  stopMarketFeedWorker,
} from '../app/Services/marketFeedNotificationService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  await ensureBootstrapAdmin();
  await warnAboutUnreadableSecrets();
  await ensureLocationsSeeded();
  await ensureMarketFeedSynced();
  const app = express();

  // Trust proxy for secure cookie handling in Cloud Run / reverse proxies
  app.set('trust proxy', 1);

  // Private SPA routes must not appear in search results. Do not block them in
  // robots.txt: crawlers need to read this response header. API authentication
  // and ProtectedRoute remain the actual access controls.
  app.use((req, res, next) => {
    const pathname = String(req.path || '/');
    const privateRoute = /^\/(?:admin|login|register|verify|account|customer-dashboard|seller-dashboard|checkout)(?:\/|$)/i.test(pathname)
      || /^\/seller\//i.test(pathname)
      || /^\/track(?:\/|$)/i.test(pathname)
      || /^\/profile\/me(?:\/|$)/i.test(pathname)
      || /^\/market-feed\/search(?:\/|$)/i.test(pathname);
    if (privateRoute) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // Return an HTTP 404 for missing or non-public product detail URLs.
  // Public noindex products remain accessible; they are simply omitted from the sitemap.
  app.use((req, res, next) => {
    const match = String(req.path || '').match(/^\/(?:product|products)\/([^/]+)\/?$/i);
    if (!match) return next();
    let productId = '';
    try { productId = decodeURIComponent(match[1]); } catch { productId = match[1]; }
    const product = db.getAllProducts().find((item) => {
      if (String(item.id) !== productId) return false;
      const status = String(item.status || '').trim().toLowerCase();
      return status === 'active' || status === 'out_of_stock' || (!status && Number(item.stock || 0) > 0);
    });
    if (!product) {
      res.status(404);
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    } else if ((product as any).noindex === true || (product as any).is_indexable === false || /noindex/i.test(String((product as any).meta_robots || ''))) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  // Credentialed CORS is restricted to explicitly configured first-party origins.
  const allowedOrigins = new Set(
    [FRONTEND_URL, APP_URL, process.env.CORS_ALLOWED_ORIGINS]
      .flatMap((value) => String(value || '').split(','))
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        try { return new URL(value).origin; } catch { return ''; }
      })
      .filter(Boolean)
  );
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      let normalizedOrigin = '';
      try { normalizedOrigin = new URL(origin).origin; } catch { /* reject malformed origins */ }

      // Same-origin browser requests (including Vite's /src modules) do not need
      // to be listed in CORS_ALLOWED_ORIGINS.
      const requestOrigin = `${req.protocol}://${req.get('host')}`;
      const isSameOrigin = normalizedOrigin === requestOrigin;

      if (!normalizedOrigin || (!isSameOrigin && !allowedOrigins.has(normalizedOrigin))) {
        res.sendStatus(403);
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, Accept, x-guest-chat-token, x-guest-session-id');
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
  const uploadsDir = UPLOADS_DIR;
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
      setHeaders: (res, filePath) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const ticketImageExtensions = new Set([
          '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff', '.ico', '.heic', '.heif',
        ]);
        if (
          filePath.startsWith(path.resolve(uploadsDir, 'tickets') + path.sep) &&
          !ticketImageExtensions.has(path.extname(filePath).toLowerCase())
        ) {
          res.setHeader('Content-Disposition', 'attachment');
          res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
          res.setHeader('Cache-Control', 'private, no-store');
        }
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

  // Search-engine discovery endpoints are generated from current public marketplace data.
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').set('Cache-Control', 'public, max-age=60').send(getRobotsTxt(getSitemapSiteOrigin(`${req.protocol}://${req.get('host')}`)));
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const xml = await getSitemapIndexXml(getSitemapSiteOrigin(`${req.protocol}://${req.get('host')}`));
      res.type('application/xml').set('Cache-Control', 'public, max-age=60').send(xml);
    } catch (error) {
      console.error('[SEO] Failed to generate sitemap index:', error);
      res.status(500).type('text/plain').send('Sitemap generation failed.');
    }
  });

  app.get(/^\/sitemap-(pages|products|categories|stores|blog)(?:-(\d+))?\.xml$/, async (req, res) => {
    try {
      const match = String(req.path || '').match(/^\/sitemap-(pages|products|categories|stores|blog)(?:-(\d+))?\.xml$/);
      if (!match) {
        res.status(404).type('text/plain').send('Sitemap not found.');
        return;
      }
      const xml = await getSitemapXml(getSitemapSiteOrigin(`${req.protocol}://${req.get('host')}`), match[1], Number(match[2] || 1));
      if (!xml) {
        res.status(404).type('text/plain').send('Sitemap not found.');
        return;
      }
      res.type('application/xml').set('Cache-Control', 'public, max-age=300').send(xml);
    } catch (error) {
      console.error('[SEO] Failed to generate sitemap:', error);
      res.status(500).type('text/plain').send('Sitemap generation failed.');
    }
  });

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
  app.post('/api/coupons/validate', async (req, res) => {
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
          authUser = await db.findUserById(payload.userId) || null;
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
      const publicProducts = allProducts.filter((p) => {
        const status = String(p.status || '').trim().toLowerCase();
        if (['draft', 'archived', 'deleted', 'private'].includes(status)) return false;
        return status === 'active' || status === 'out_of_stock' || (!status && Number(p.stock || 0) > 0);
      });
      res.json({ success: true, products: publicProducts });
    } catch (err) {
      console.error('Error fetching public products:', err);
      res.status(500).json({ success: false, error: 'Failed to fetch public products.' });
    }
  });

  // Public endpoint for Trending Products
  app.get('/api/products/trending', async (_req, res) => {
    try {
      const trending = await getTrendingProducts(50);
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

  // Public endpoint for Seller Level badge assets & seller tier map (strictly non-PII, no KYC data, no Customer levels)
  app.get('/api/levels/public-badges', async (_req, res) => {
    try {
      const data = await getPublicSellerLevelMap();
      res.json({ success: true, ...data });
    } catch (err) {
      res.status(500).json({ success: false, error: 'Failed to retrieve public seller level badges.' });
    }
  });

  // Public endpoint for market feed seller statuses (For real-time auto-hide/restore of posts)
  app.get('/api/market-feed/sellers-status', async (_req, res) => {
    try {
      const sellers = db.getAllSellers();
      const { sellerLevels } = await getPublicSellerLevelMap();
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
  app.get('/api/sellers/public', async (req, res) => {
    try {
      const enrichedSellers = await buildPublicSellersDirectory();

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
  app.get('/api/products/public', async (_req, res) => {
    try {
      const { sellerLevels } = await getPublicSellerLevelMap();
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

  // Public endpoint for Popular Brands sorted descending by sales / order popularity with safe fallback
  app.get('/api/brands/popular', async (req, res) => {
    try {
      const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : undefined;
      const limit =
        rawLimit !== undefined && Number.isFinite(rawLimit) && rawLimit > 0
          ? Math.min(100, Math.floor(rawLimit))
          : undefined;
      const popularBrands = await getPopularBrands(limit);
      res.json({ success: true, brands: popularBrands });
    } catch (err) {
      console.error('Error fetching popular brands:', err);
      res.status(500).json({ success: false, error: 'Failed to retrieve popular brands' });
    }
  });

  // Public endpoint for advance payment settings (For checkout dynamic calculation)
  app.get('/api/advance-payment/settings', (_req, res) => {
    try {
      const settingsFile = PLATFORM_SETTINGS_FILE;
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
  app.get('/api/locations/public', async (_req, res) => {
    try {
      res.json({ success: true, ...await locationService.getPublicLocationsPayload() });
    } catch (err) {
      res.status(500).json({ success: false, error: 'Failed to retrieve central location directory.' });
    }
  });

  // Public endpoint for Bangladesh district & per-KG delivery settings (authoritative sync with Admin)
  app.get('/api/delivery-settings', async (_req, res) => {
    try {
      res.json({ success: true, settings: await getServerDeliverySettings() });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve delivery settings' });
    }
  });

  // Public Real-Time Order Tracking Endpoint (Used by QR Code Scanner & Tracking Page)
  app.get(['/api/orders/track/:orderId', '/api/orders/:orderId/track', '/api/orders/:orderId'], async (req, res) => {
    try {
      const rawId = req.params.orderId;
      if (!rawId) {
        return res.status(400).json({ success: false, error: 'Order ID is required.' });
      }

      const decodedId = decodeURIComponent(rawId).trim();
      const allOrders = db.getAllOrders();

      const matchedOrder = allOrders.find((o) => {
        if (!o.id) return false;
        const oIdClean = o.id.trim();
        return oIdClean.replace(/^#/, '').toLowerCase() === decodedId.replace(/^#/, '').toLowerCase();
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
          id: matchedOrder.id,
          status: matchedOrder.status,
          created_at: matchedOrder.created_at,
          updated_at: matchedOrder.updated_at,
          status_history: {
            ordered_at: statusHistory.ordered_at,
            confirmed_at: statusHistory.confirmed_at,
            processing_at: statusHistory.processing_at,
            shipped_at: statusHistory.shipped_at,
            delivered_at: statusHistory.delivered_at,
          },
          shipments: await getCustomerShipments(matchedOrder.id),
          items: enrichedItems.map((item: any) => ({
            product_id: item.product_id,
            title: item.title || item.product_title || item.name,
            quantity: item.quantity,
          })),
        },
      });
    } catch (err) {
      console.error('Order tracking API error:', err);
      res.status(500).json({ success: false, error: 'Failed to retrieve order tracking information.' });
    }
  });

  // Strict Mixed Cart & Advance Payment Checkout Endpoint with Rate Limiting & Strict Validation
  app.post('/api/checkout', checkoutRateLimiter, csrfProtection, handleCheckout);

  // Calling provider webhook. Requires the shared secret from IVR_WEBHOOK_SECRET.
  app.use('/api/ivr', ivrWebhookRouter);

  app.use('/api/health', healthRouter);

  // Ensure unmatched /api/* endpoints always return JSON 404 instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, error: 'API endpoint not found.' });
  });

  const isProduction = NODE_ENV === 'production';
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
    const distPath = path.resolve(__dirname, '..', 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }
  }

  const startWorkers = async () => {
    // Start automated background scheduler for IVR call retries & cron tasks
    startIvrScheduler();
    // Start persistent background Sharp image optimization worker
    await startImageQueueWorker();
    // Start private KYC background Sharp converter, temp sweeper & legacy migration
    await startKycBackgroundService();
    // Start periodic employee temporary suspension expiry sweep
    await startEmployeeSuspensionScheduler();
    // Start persistent background Email/SMS notification queue worker
    startNotificationQueueWorker();
    // Start MiMSMS delivery report and balance checks
    startMimsmsWorker();
    // Start courier registrations, shipments, cancellations and tracking
    startCourierWorker();
    // Start 15-minute Seller Automatic Deduction scheduler
    await startSellerDeductionScheduler();
    // Start 30-second Market Feed poll expiry & notification worker
    await startMarketFeedWorker();
  };

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[AR Market BD Server] Listening on http://0.0.0.0:${PORT}`);
    startWorkers().catch((err) => console.error('[AR Market BD Server] Background workers failed to start:', err));
  });

  // Attach Real-Time Live Chat WebSocket Server on /ws/chat
  attachChatWebSocketServer(server);

  // Graceful shutdown handler for process signals
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[AR Market BD Server] ${signal} received. Closing HTTP server...`);
    const forceTimer = setTimeout(() => {
      console.error('[AR Market BD Server] Forced shutdown due to timeout.');
      process.exit(1);
    }, 8000);
    forceTimer.unref();

    stopNotificationQueueWorker();
    stopSellerDeductionScheduler();
    stopMarketFeedWorker();

    try {
      if (viteInstance && typeof viteInstance.close === 'function') {
        await viteInstance.close().catch(() => {});
      }
    } catch {}

    if (typeof (server as any).closeAllConnections === 'function') {
      (server as any).closeAllConnections();
    }

    server.close(async () => {
      await closeDatabase().catch((err) => console.error('[Database] Close failed:', err?.message));
      clearTimeout(forceTimer);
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
