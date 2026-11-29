import './server/suppressWarnings';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authRouter } from './server/routes/authRoutes';
import { adminRouter } from './server/routes/adminRoutes';
import { sellerRouter } from './server/routes/sellerRoutes';
import { userRouter } from './server/routes/userRoutes';
import { ticketRouter } from './server/routes/ticketRoutes';
import { marketplaceRouter } from './server/routes/marketplaceRoutes';
import { uploadRouter } from './server/routes/uploadRoutes';
import { kycDocumentRouter } from './server/routes/kycDocumentRoutes';
import { db } from './server/db';
import { tokenService } from './server/services/tokenService';
import { PORT } from './server/config';
import { checkoutRateLimiter } from './server/middleware/security';
import {
  startIvrScheduler,
  handleIvrCallback,
  dispatchOutboundIvrCall,
  enqueueOrderForIvr,
} from './server/services/ivrService';
import { imageDeliveryMiddleware } from './server/middleware/imageDeliveryMiddleware';
import { startImageQueueWorker } from './server/services/imageOptimizationService';
import { startKycBackgroundService } from './server/services/kycImageService';
import { getPublicSellerLevelMap } from './server/services/levelService';
import { parsePaginationQuery, paginateArray } from './server/utils/pagination';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token, Cookie, Accept');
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
  app.use('/api/admin', adminRouter);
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

  // Strict In-Flight Checkout Lock Map (prevents concurrent double-click race conditions)
  const inFlightCheckouts = new Map<string, Promise<{ status: number; body: any }>>();

  // Strict Mixed Cart & Advance Payment Checkout Endpoint with Rate Limiting & Strict Validation
  app.post('/api/checkout', checkoutRateLimiter, async (req, res) => {
    try {
      // 1. Strict Backend Authentication Guard for Checkout API
      const token = req.cookies?.access_token || (req.headers['authorization']?.startsWith('Bearer ') ? req.headers['authorization'].substring(7) : undefined);
      let authUser = null;
      if (token) {
        const payload = tokenService.verifyAccessToken(token);
        if (payload) {
          authUser = db.findUserById(payload.userId);
        }
      }

      if (!authUser) {
        return res.status(401).json({
          success: false,
          error: 'অর্ডার করতে আপনার অ্যাকাউন্টে লগইন করা আবশ্যক (Authentication required. Please sign in or register to place an order).',
          code: 'AUTH_REQUIRED',
        });
      }

      if (authUser.role !== 'admin' && authUser.is_banned) {
        return res.status(403).json({
          success: false,
          error: authUser.ban_reason || 'Your account has been banned by Admin.',
          code: 'ACCOUNT_BANNED',
        });
      }

      const idempotencyKey = (
        req.headers['x-idempotency-key'] ||
        req.body.idempotency_key ||
        req.body.idempotencyKey ||
        ''
      )
        .toString()
        .trim()
        .slice(0, 128);

      const {
        cart = [],
        items = [],
        selectedDistrict = 'Dhaka',
        paymentMethod,
        payment_method,
        paymentGateway,
        payment_gateway,
        paymentChoice = 'advance', // 'advance' | 'full'
        senderNumber = '',
        sender_number,
        paymentSenderAccount,
        payment_sender_account,
        senderPhone,
        sender_phone,
        transactionId = '',
        transaction_id,
        trxId,
        trx_id,
        grandTotal = 0,
        subtotal = 0,
        paidAmount: reqPaidAmount,
        coupon_code,
        couponCode,
        coupon_discount,
        couponDiscount,
        is_free_shipping,
        isFreeShipping,
        coupon_funded_by,
        couponFundedBy,
      } = req.body;

      // 2. Strict Real Customer Input Validation
      // Full Name Validation
      const buyerName = (req.body.buyer_name || req.body.customerName || authUser.name || '').toString().trim();
      if (!buyerName || buyerName.length < 2) {
        return res.status(400).json({
          success: false,
          error: 'অনুগ্রহ করে আপনার সঠিক ও পূর্ণ নাম প্রদান করুন (Full customer name is required).',
        });
      }

      // Delivery Address Validation
      const deliveryAddress = (req.body.delivery_address || req.body.deliveryAddress || '').toString().trim();
      if (!deliveryAddress || deliveryAddress.length < 5) {
        return res.status(400).json({
          success: false,
          error: 'সঠিক ও বিস্তারিত ডেলিভারি ঠিকানা প্রদান করা বাধ্যতামূলক (Full delivery address is required).',
        });
      }

      // Active Bangladesh Phone Number Validation
      const rawPhone = (req.body.buyer_phone || req.body.phone || req.body.customerPhone || authUser.phone || '').toString().trim();
      const cleanPhone = rawPhone.replace(/[\s-]/g, '');
      if (!cleanPhone || !/^(?:\+?8801|01)[3-9]\d{8}$/.test(cleanPhone)) {
        return res.status(400).json({
          success: false,
          error: 'সচল ও সঠিক বাংলাদেশি মোবাইল নম্বর প্রদান করা আবশ্যক (Valid Bangladeshi mobile phone number is required).',
        });
      }
      const buyerPhone = cleanPhone;

      // Cart Item Validation
      const orderItems = cart.length > 0 ? cart : items;
      if (!Array.isArray(orderItems) || orderItems.length === 0) {
        return res.status(400).json({ success: false, error: 'কার্ট খালি, কোনো পণ্য নির্বাচন করা হয়নি।' });
      }

      for (const rawItem of orderItems) {
        const prod = rawItem.product || rawItem;
        const pid = String(prod?.id || rawItem?.product_id || '').trim();
        const qty = Number(rawItem?.quantity || 0);
        if (!pid || !Number.isFinite(qty) || qty < 1) {
          return res.status(400).json({
            success: false,
            error: 'অর্ডারের পণ্যের তথ্য বা পরিমাণ সঠিক নয় (Invalid product item or quantity).',
          });
        }
      }

      const rawReqIdCheck = req.body.id ? String(req.body.id).trim() : '';
      if (rawReqIdCheck && db.isSyntheticOrderId(rawReqIdCheck)) {
        return res.status(400).json({
          success: false,
          error: 'সিন্থেটিক বা ডামি অর্ডার আইডি গ্রহণযোগ্য নয় (Dummy/test orders are strictly forbidden).',
        });
      }

      // Strict Coupon Validation on Server (First Order Only & Validity Window)
      const appliedCouponCode = (coupon_code || couponCode || req.body.coupon_code || req.body.couponCode || '').toString().trim().toUpperCase();
      if (appliedCouponCode) {
        try {
          const couponObj = db.findCouponByCode(appliedCouponCode);
          if (!couponObj) {
            return res.status(400).json({
              success: false,
              error: `কুপন "${appliedCouponCode}" সঠিক নয় বা ডিলিট করা হয়েছে (Coupon does not exist or has been deleted).`,
            });
          }

          // Inactive Status Check: Inactive coupons cannot be used anywhere on the platform
          if (couponObj.status === 'inactive') {
            return res.status(400).json({
              success: false,
              error: `কুপন "${appliedCouponCode}" বর্তমানে নিষ্ক্রিয় (Inactive). এই কুপন ব্যবহার করে কোনো ডিসকাউন্ট বা ফ্রি শিপিং পাওয়া যাবে না।`,
            });
          }

          // Date Expiry Check & Expired Status Check (Blocks checkout for expired coupons)
          const todayDateStr = new Date().toISOString().split('T')[0];
          if (couponObj.status === 'expired' || (couponObj.expiryDate && todayDateStr > couponObj.expiryDate)) {
            return res.status(400).json({
              success: false,
              error: `কুপন "${appliedCouponCode}" এর মেয়াদ উত্তীর্ণ হয়ে গেছে (Coupon has expired).`,
            });
          }

          // 1. Offer Validity Window (Hours) Check
          if (couponObj.popupDeadlineHours) {
            const userJoinTime = authUser.created_at ? new Date(authUser.created_at).getTime() : 0;
            const couponCreatedTime = new Date(couponObj.created_at || Date.now()).getTime();
            // For firstOrderOnly / welcome coupons, validity window is measured from customer account creation
            const baseTime = couponObj.firstOrderOnly && userJoinTime ? userJoinTime : couponCreatedTime;
            const hoursElapsed = (Date.now() - baseTime) / (3600 * 1000);
            if (hoursElapsed > couponObj.popupDeadlineHours) {
              return res.status(400).json({
                success: false,
                error: `কুপন "${appliedCouponCode}" এর ভ্যালিডিটি উইন্ডো (${couponObj.popupDeadlineHours} Hours) শেষ হয়ে গেছে। (Offer validity window has expired).`,
              });
            }
          }

          // 2. Strict New Customer Validation (First Order Only)
          if (couponObj.firstOrderOnly) {
            const allOrders = db.getAllOrders();
            const hasExistingOrder = allOrders.some(
              (o: any) =>
                o.buyer_id === authUser.id ||
                (authUser.customer_id && o.buyer_customer_id === authUser.customer_id) ||
                o.buyer_phone === buyerPhone ||
                o.sender_number === buyerPhone
            );
            if (hasExistingOrder) {
              return res.status(400).json({
                success: false,
                error: `কুপন "${appliedCouponCode}" শুধুমাত্র প্রথম অর্ডারের (New Customer) জন্য প্রযোজ্য। পূর্ববর্তী অর্ডারের হিস্টোরি থাকায় এই কুপনটি প্রযোজ্য নয়।`,
              });
            }
          }
        } catch (couponErr) {
          console.error('Server-side coupon validation error:', couponErr);
        }
      }

      // Robust extraction of customer submitted transaction ID and sender phone
      const resolvedTransactionId = (
        req.body.transaction_id ||
        req.body.transactionId ||
        req.body.trx_id ||
        req.body.trxId ||
        transactionId ||
        transaction_id ||
        ''
      ).toString().trim().toUpperCase();

      const resolvedSenderNumber = (
        req.body.sender_number ||
        req.body.senderNumber ||
        req.body.payment_sender_account ||
        req.body.paymentSenderAccount ||
        req.body.sender_phone ||
        req.body.senderPhone ||
        senderNumber ||
        sender_number ||
        ''
      ).toString().trim();

      const rawGateway = (
        req.body.payment_gateway ||
        req.body.paymentGateway ||
        req.body.payment_method ||
        req.body.paymentMethod ||
        payment_gateway ||
        paymentGateway ||
        payment_method ||
        paymentMethod ||
        ''
      ).toString().trim();

      // Read configured advance payment settings
      const settingsFile = path.join(process.cwd(), 'data', 'platform_settings.json');
      let minAdvancePercent = 20;
      let allowFullPayment = true;
      try {
        if (fs.existsSync(settingsFile)) {
          const raw = fs.readFileSync(settingsFile, 'utf-8');
          const parsed = JSON.parse(raw);
          if (parsed?.advancePayment?.minAdvancePercent !== undefined) {
            minAdvancePercent = Number(parsed.advancePayment.minAdvancePercent) || 20;
          }
          if (parsed?.advancePayment?.allowFullPayment !== undefined) {
            allowFullPayment = Boolean(parsed.advancePayment.allowFullPayment);
          }
        }
      } catch (_) {}

      // 3. Strict Backend Scan: Check all cart items for Wholesale or Import segments
      let hasWholesaleOrImport = false;
      let wholesaleCount = 0;
      let importCount = 0;
      let retailCount = 0;

      const dbProducts = db.getAllProducts();

      for (const rawItem of orderItems) {
        const prod = rawItem.product || rawItem;
        const prodId = prod.id || rawItem.product_id;
        const dbProd = dbProducts.find((p) => p.id === prodId);

        const segment = String(dbProd?.vendor_type || prod.segment || '').toLowerCase();
        const vType = String(dbProd?.vendor_type || (prod as any).vendor_type || '').toLowerCase();

        if (
          segment === 'wholesale' ||
          segment === 'import' ||
          vType === 'wholesaler' ||
          vType === 'importer' ||
          vType === 'wholesale' ||
          vType === 'import'
        ) {
          hasWholesaleOrImport = true;
          if (segment.includes('wholesale') || vType.includes('wholesal')) {
            wholesaleCount++;
          } else {
            importCount++;
          }
        } else {
          retailCount++;
        }
      }

      // Strict Rule Enforcement:
      // Wholesale / Import: Mandatory Advance Payment with genuine TrxID and Sender Number
      const requiresAdvance = hasWholesaleOrImport;
      const isFullPaymentChosen = requiresAdvance && paymentChoice === 'full' && allowFullPayment;

      const resolvedGatewayName = !requiresAdvance
        ? 'Cash on Delivery'
        : rawGateway.toLowerCase().includes('nagad')
        ? 'Nagad Gateway'
        : rawGateway.toLowerCase().includes('rocket')
        ? 'DBBL Rocket'
        : rawGateway.toLowerCase().includes('bank')
        ? 'Bank Transfer'
        : rawGateway.toLowerCase().includes('bkash') || rawGateway === 'bKash Escrow Advance' || rawGateway === 'bKash Escrow' || !rawGateway
        ? 'bKash Direct'
        : rawGateway;

      if (requiresAdvance) {
        if (!resolvedTransactionId || resolvedTransactionId.length < 4) {
          return res.status(400).json({
            success: false,
            error: 'হোলসেল ও ইমপোর্ট অর্ডারের ক্ষেত্রে পেমেন্ট সম্পন্ন করে সঠিক TrxID (Transaction ID) প্রদান করা বাধ্যতামূলক।',
          });
        }
        const cleanSender = resolvedSenderNumber.replace(/[\s-]/g, '');
        if (!cleanSender || cleanSender.length < 10) {
          return res.status(400).json({
            success: false,
            error: 'পেমেন্ট প্রেরক নম্বর (Sender Phone / Account Number) প্রদান করা বাধ্যতামূলক।',
          });
        }
      }

      const computedItemsSum = orderItems.reduce((sum: number, raw: any) => {
        const prod = raw.product || raw;
        const unitPrice = Number(prod?.price ?? raw?.price ?? 0);
        const qty = Math.max(1, Math.floor(Number(raw?.quantity || 1)));
        return sum + (Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice * qty : 0);
      }, 0);

      const calculatedTotal = Number(grandTotal) || Number(subtotal) || computedItemsSum;
      if (!Number.isFinite(calculatedTotal) || calculatedTotal <= 0) {
        return res.status(400).json({
          success: false,
          error: 'অর্ডারের মোট মূল্য সঠিক নয় (Order total must be greater than zero).',
        });
      }

      const activeAdvancePercent = requiresAdvance ? (minAdvancePercent || 20) : 0;
      const calculatedAdvanceAmount = requiresAdvance ? Math.round((calculatedTotal * activeAdvancePercent) / 100) : 0;

      const finalPaidAmount = !requiresAdvance
        ? 0
        : isFullPaymentChosen
        ? calculatedTotal
        : reqPaidAmount || calculatedAdvanceAmount;

      const finalDueAmount = !requiresAdvance
        ? calculatedTotal
        : isFullPaymentChosen
        ? 0
        : Math.max(0, calculatedTotal - finalPaidAmount);

      const random8 = Math.floor(10000000 + Math.random() * 90000000);
      const rawReqId = req.body.id ? String(req.body.id).trim() : '';
      const orderId = rawReqId
        ? rawReqId.startsWith('#AR')
          ? rawReqId
          : rawReqId.startsWith('AR')
          ? `#${rawReqId}`
          : `#AR${random8}`
        : `#AR${random8}`;

      const orderSegment = hasWholesaleOrImport
        ? importCount > 0
          ? 'import'
          : 'wholesale'
        : 'retail';

      const formattedItems = orderItems.map((raw: any) => {
        const prod = raw.product || raw;
        const prodId = prod.id || raw.product_id || `prod_${Date.now()}`;
        const dbProd = dbProducts.find((p) => p.id === prodId);
        const selectedColor = String(raw.selected_color ?? raw.selectedColor ?? '').trim() || undefined;
        const selectedSize = String(raw.selected_size ?? raw.selectedSize ?? '').trim() || undefined;
        let selectedColorHex = String(raw.selected_color_hex ?? raw.selectedColorHex ?? '').trim() || undefined;
        if (selectedColor && !selectedColorHex) {
          let candidateColors: any[] = [];
          if (Array.isArray(prod.colors)) {
            candidateColors = prod.colors;
          } else if (dbProd && typeof (dbProd as any).colors_json === 'string') {
            try {
              const parsed = JSON.parse((dbProd as any).colors_json);
              if (Array.isArray(parsed)) candidateColors = parsed;
            } catch {
              // ignore
            }
          }
          const matchedColor = candidateColors.find(
            (c) => c && String(c.name || '').trim().toLowerCase() === selectedColor.toLowerCase()
          );
          if (matchedColor?.hex) {
            selectedColorHex = String(matchedColor.hex).trim();
          }
        }
        return {
          product_id: prodId,
          title: prod.title || raw.title || 'Product Item',
          quantity: Math.max(1, Math.floor(Number(raw.quantity) || 1)),
          price: Number(prod.price || raw.price) || 0,
          seller_id: prod.seller?.id || prod.seller_id || raw.seller_id || 'usr_demo_seller',
          shop_id: prod.shop_id || raw.shop_id,
          ...(selectedColor ? { selected_color: selectedColor } : {}),
          ...(selectedColor && selectedColorHex ? { selected_color_hex: selectedColorHex } : {}),
          ...(selectedSize ? { selected_size: selectedSize } : {}),
        };
      });

      const paymentMethodCalculated = resolvedGatewayName;

      const paymentStatus = !requiresAdvance
        ? 'pending'
        : 'advance_pending';

      const initialStatus = requiresAdvance || orderSegment === 'wholesale' || orderSegment === 'import'
        ? 'pending_for_advance'
        : 'pending';

      // Zero Automated Fake Calling: Orders are queued for authorized manual review
      const initialIvrStatus = requiresAdvance ? 'pending_advance_verification' : 'pending_call';
      const initialIvrNotes = requiresAdvance
        ? `Wholesale/Import order placed (${resolvedGatewayName}). Advance payment (৳${finalPaidAmount.toLocaleString()}) recorded with TrxID: ${resolvedTransactionId}. Sender: ${resolvedSenderNumber}. Awaiting Admin verification.`
        : 'Retail Cash on Delivery order placed by verified customer. Ready for manual confirmation.';

      // Build deterministic concurrency & idempotency lock keys for 1-to-1 checkout integrity
      const normalizedItemSig = formattedItems
        .map((i: any) => `${String(i.product_id).trim()}:${i.selected_color || ''}:${i.selected_size || ''}:${i.quantity}`)
        .sort()
        .join('|');
      const keyLockId = idempotencyKey ? `key:${authUser.id}:${idempotencyKey}` : null;
      const fpLockId = `fp:${authUser.id}:${buyerPhone}:${Math.round(calculatedTotal)}:${normalizedItemSig}`;

      const existingFlight = (keyLockId && inFlightCheckouts.get(keyLockId)) || inFlightCheckouts.get(fpLockId);
      if (existingFlight) {
        const inFlightResult = await existingFlight;
        return res.status(inFlightResult.status).json({
          ...inFlightResult.body,
          duplicatePrevented: true,
        });
      }

      const executionPromise = (async (): Promise<{ status: number; body: any }> => {
        const orderCreatedAtIso = new Date().toISOString();
        const rawShippingFee = Number(
          req.body.shipping_cost ??
            req.body.shippingCost ??
            req.body.delivery_fee ??
            req.body.deliveryFee ??
            0
        );
        const calculatedDeliveryFee =
          Number.isFinite(rawShippingFee) && rawShippingFee > 0
            ? rawShippingFee
            : Math.max(0, calculatedTotal - (Number(subtotal) || computedItemsSum));
        const isCodOrder = !requiresAdvance;
        const commissionBreakdown = db.calculateOrderCommissionBreakdown({
          items: formattedItems,
          orderCreatedAt: orderCreatedAtIso,
          isCod: isCodOrder,
          deliveryFee: calculatedDeliveryFee,
          fallbackTotalAmount: calculatedTotal,
        });

        const { order: createdOrder, duplicatePrevented } = db.createOrderWithInventoryStrict({
          id: orderId,
          idempotency_key: idempotencyKey || undefined,
          buyer_id: authUser.id,
          buyer_name: buyerName,
          buyer_customer_id: authUser.customer_id || req.body.buyer_customer_id || 'CUST-10001',
          buyer_phone: buyerPhone,
          buyer_address: deliveryAddress,
          buyer_district: selectedDistrict,
          items: formattedItems,
          total_amount: calculatedTotal,
          sale_amount: commissionBreakdown.sale_amount,
          shipping_cost: calculatedDeliveryFee,
          is_cod: isCodOrder,
          marketplace_commission_type: commissionBreakdown.marketplace_commission_type,
          marketplace_commission_percent: commissionBreakdown.marketplace_commission_percent,
          marketplace_commission_amount: commissionBreakdown.marketplace_commission_amount,
          commission_free_applied: commissionBreakdown.commission_free_applied,
          cod_fee: commissionBreakdown.cod_fee,
          cod_commission_amount: commissionBreakdown.cod_commission_amount,
          seller_earnings: commissionBreakdown.seller_earnings,
          payment_method: paymentMethodCalculated,
          paymentMethod: paymentMethodCalculated,
          payment_gateway: paymentMethodCalculated,
          paymentGateway: paymentMethodCalculated,
          payment_choice: isFullPaymentChosen ? 'full' : requiresAdvance ? 'advance' : 'cod',
          sender_number: requiresAdvance ? resolvedSenderNumber : undefined,
          senderNumber: requiresAdvance ? resolvedSenderNumber : undefined,
          payment_sender_account: requiresAdvance ? resolvedSenderNumber : undefined,
          paymentSenderAccount: requiresAdvance ? resolvedSenderNumber : undefined,
          sender_phone: requiresAdvance ? resolvedSenderNumber : undefined,
          senderPhone: requiresAdvance ? resolvedSenderNumber : undefined,
          transaction_id: requiresAdvance ? resolvedTransactionId : undefined,
          transactionId: requiresAdvance ? resolvedTransactionId : undefined,
          trx_id: requiresAdvance ? resolvedTransactionId : undefined,
          trxId: requiresAdvance ? resolvedTransactionId : undefined,
          payment_status: paymentStatus,
          is_advance_paid: requiresAdvance,
          requires_advance: requiresAdvance,
          advance_percent: activeAdvancePercent,
          advance_amount: calculatedAdvanceAmount,
          paid_amount: finalPaidAmount,
          due_amount: finalDueAmount,
          order_segment: orderSegment,
          coupon_code: (coupon_code || couponCode || req.body.coupon_code || req.body.couponCode || '').toString().trim() || undefined,
          couponCode: (coupon_code || couponCode || req.body.coupon_code || req.body.couponCode || '').toString().trim() || undefined,
          coupon_discount: Number(coupon_discount || couponDiscount || req.body.coupon_discount || req.body.couponDiscount || 0),
          applied_discount: Number(coupon_discount || couponDiscount || req.body.applied_discount || 0),
          is_free_shipping: Boolean(is_free_shipping || isFreeShipping || req.body.is_free_shipping),
          coupon_funded_by: (coupon_funded_by || couponFundedBy || req.body.coupon_funded_by || '').toString().trim() || undefined,
          ivr_status: initialIvrStatus,
          ivr_notes: initialIvrNotes,
          status: initialStatus,
        });

        // Only run post-order side effects (coupon usage, IVR enqueue, admin alerts) once for a genuinely new order
        if (!duplicatePrevented) {
          const finalAppliedCode = (coupon_code || couponCode || req.body.coupon_code || req.body.couponCode || '').toString().trim().toUpperCase();
          if (finalAppliedCode) {
            db.recordCouponUsage(finalAppliedCode);
          }

          if (!requiresAdvance || orderSegment === 'retail') {
            enqueueOrderForIvr(createdOrder.id, buyerPhone).catch((err) => {
              console.error('Auto IVR enqueue error for retail order:', err);
            });
            db.notifyAdmins(
              'New Order Awaiting Confirmation Call',
              `Retail Order #${createdOrder.id} for customer ${buyerName} (${buyerPhone}) queued for IVR verification call.`,
              'alert',
              'confirmation-calls'
            );
          } else if (requiresAdvance) {
            db.notifyAdmins(
              'New Advance Payment Order Placed',
              `Order #${createdOrder.id} (${resolvedGatewayName}) awaiting advance payment verification (৳${finalPaidAmount.toLocaleString()}). TrxID: ${resolvedTransactionId}`,
              'payment',
              'advance-payment-orders'
            );
          }
        }

        return {
          status: 200,
          body: {
            success: true,
            order: createdOrder,
            duplicatePrevented,
            message: !requiresAdvance
              ? 'অর্ডারটি সফলভাবে সম্পন্ন হয়েছে! আমাদের টিম আপনার সাথে দ্রুত যোগাযোগ করবে।'
              : isFullPaymentChosen
              ? '১০০% ফুল পেমেন্ট অর্ডার সফলভাবে সাবমিট হয়েছে। অ্যাডমিন ভেরিফিকেশনের পর প্রসেস করা হবে।'
              : `অ্যাডভান্স পেমেন্ট (৳${finalPaidAmount.toLocaleString()}) সহ অর্ডার সাবমিট হয়েছে (TrxID: ${resolvedTransactionId})। অ্যাডমিন ভেরিফিকেশনের পর দ্রুত ডেলিভারি প্রক্রিয়া শুরু হবে।`,
          },
        };
      })();

      if (keyLockId) inFlightCheckouts.set(keyLockId, executionPromise);
      inFlightCheckouts.set(fpLockId, executionPromise);

      try {
        const result = await executionPromise;
        return res.status(result.status).json(result.body);
      } finally {
        if (keyLockId) inFlightCheckouts.delete(keyLockId);
        inFlightCheckouts.delete(fpLockId);
      }
    } catch (err: any) {
      if (err?.name === 'InventoryError' || err?.statusCode === 400) {
        return res.status(400).json({
          success: false,
          error: err.message,
          code: err.code || 'OUT_OF_STOCK',
        });
      }
      console.error('Checkout processing error:', err);
      res.status(500).json({ success: false, error: 'Internal server error during checkout processing.' });
    }
  });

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
  });

  // Graceful shutdown handler for process signals
  const shutdown = async (signal: string) => {
    console.log(`\n[AR Market BD Server] ${signal} received. Closing HTTP server...`);
    const forceTimer = setTimeout(() => {
      console.error('[AR Market BD Server] Forced shutdown due to timeout.');
      process.exit(1);
    }, 2000);
    forceTimer.unref();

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
