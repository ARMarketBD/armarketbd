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
import { uploadRouter } from './server/routes/uploadRoutes';
import { db } from './server/db';
import { tokenService } from './server/services/tokenService';
import { PORT } from './server/config';
import {
  startIvrScheduler,
  handleIvrCallback,
  dispatchOutboundIvrCall,
  enqueueOrderForIvr,
} from './server/services/ivrService';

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
  app.use('/api/user', userRouter);
  app.use('/api/upload', uploadRouter);

  // Public endpoint for market feed seller statuses (For real-time auto-hide/restore of posts)
  app.get('/api/market-feed/sellers-status', (_req, res) => {
    try {
      const sellers = db.getAllSellers();
      const statusMap: Record<string, { status: string; is_locked: boolean; name: string }> = {};
      for (const s of sellers) {
        statusMap[s.id] = {
          status: s.seller_status || 'pending',
          is_locked: Boolean(s.is_locked),
          name: s.name,
        };
        if (s.name) {
          statusMap[s.name.toLowerCase()] = {
            status: s.seller_status || 'pending',
            is_locked: Boolean(s.is_locked),
            name: s.name,
          };
        }
      }
      res.json({ success: true, statusMap });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve seller status map' });
    }
  });

  // Public endpoint for all products in the database (For multi-vendor dynamic section display)
  app.get('/api/products/public', (_req, res) => {
    try {
      const allDbProducts = db.getAllProducts();
      res.json({ success: true, products: allDbProducts });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve products' });
    }
  });

  // Public endpoint for categories sync (Real-time category filter sync)
  app.get('/api/categories', (_req, res) => {
    try {
      const products = db.getAllProducts();
      const dbCategories = Array.from(new Set(products.map((p) => p.category))).filter(Boolean);
      res.json({ success: true, categories: dbCategories });
    } catch (err) {
      res.status(500).json({ error: 'Failed to retrieve categories' });
    }
  });

  // Public endpoint for brands sync (Real-time brand filter sync)
  app.get('/api/brands', (_req, res) => {
    try {
      const products = db.getAllProducts();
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

      res.json({
        success: true,
        order: {
          ...matchedOrder,
          status_history: statusHistory,
        },
      });
    } catch (err) {
      console.error('Order tracking API error:', err);
      res.status(500).json({ success: false, error: 'Failed to retrieve order tracking information.' });
    }
  });

  // Strict Mixed Cart & Advance Payment Checkout Endpoint
  app.post('/api/checkout', async (req, res) => {
    try {
      // Strict Backend Authentication Guard for Checkout API
      const token = req.cookies?.access_token || req.headers['authorization']?.replace('Bearer ', '');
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
          error: 'Authentication required. Please sign in or register to place an order.',
          code: 'AUTH_REQUIRED',
        });
      }

      const {
        cart = [],
        items = [],
        selectedDistrict = 'Dhaka',
        deliveryAddress = '',
        paymentMethod = 'bKash Escrow Advance',
        paymentChoice = 'advance', // 'advance' | 'full'
        senderNumber = '',
        transactionId = '',
        isAdvancePaid = false,
        grandTotal = 0,
        subtotal = 0,
        advancePercent: reqAdvancePercent,
        advanceAmount: reqAdvanceAmount,
        paidAmount: reqPaidAmount,
        dueAmount: reqDueAmount,
      } = req.body;

      // Robust extraction of customer submitted transaction ID and sender phone (both snake_case and camelCase)
      const resolvedTransactionId = (
        req.body.transaction_id ||
        req.body.transactionId ||
        req.body.trx_id ||
        req.body.trxId ||
        transactionId ||
        ''
      ).toString().trim().toUpperCase();

      const resolvedSenderNumber = (
        req.body.sender_number ||
        req.body.senderNumber ||
        senderNumber ||
        ''
      ).toString().trim();

      const orderItems = cart.length > 0 ? cart : items;
      if (!Array.isArray(orderItems) || orderItems.length === 0) {
        return res.status(400).json({ success: false, error: 'Cart is empty.' });
      }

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

      // 1. Strict Backend Scan: Check all cart items for Wholesale or Import segments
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

      const isMixedCart = retailCount > 0 && hasWholesaleOrImport;

      // 2. Strict Rule Enforcement:
      // Retail: No Advance Required (Cash on Delivery). Immediate IVR Confirmation Call dispatched.
      // Wholesale / Import: Mandatory Advance Payment (Pending Admin Verification before IVR call).
      const requiresAdvance = hasWholesaleOrImport;
      const isFullPaymentChosen = requiresAdvance && paymentChoice === 'full' && allowFullPayment;

      const calculatedTotal = Number(grandTotal) || Number(subtotal) || 1000;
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
      const buyerName = req.body.buyer_name || 'Customer';
      const buyerPhone = req.body.buyer_phone || req.body.phone || senderNumber || '+880 1711-234567';
      const orderSegment = hasWholesaleOrImport
        ? importCount > 0
          ? 'import'
          : 'wholesale'
        : 'retail';

      const formattedItems = orderItems.map((raw: any) => {
        const prod = raw.product || raw;
        return {
          product_id: prod.id || raw.product_id || `prod_${Date.now()}`,
          title: prod.title || raw.title || 'Product Item',
          quantity: Number(raw.quantity) || 1,
          price: Number(prod.price || raw.price) || 0,
          seller_id: prod.seller?.id || prod.seller_id || raw.seller_id || 'usr_demo_seller',
          shop_id: prod.shop_id || raw.shop_id,
        };
      });

      const paymentMethodCalculated = !requiresAdvance
        ? 'Cash on Delivery (Retail)'
        : paymentMethod || (isFullPaymentChosen ? '100% Full Payment' : `${activeAdvancePercent}% Advance Deposit`);

      const paymentStatus = !requiresAdvance
        ? 'pending'
        : isFullPaymentChosen
        ? 'advance_pending'
        : 'advance_pending';

      const initialStatus = 'pending';

      const initialIvrStatus = !requiresAdvance ? 'calling' : 'pending_advance_verification';
      const initialIvrNotes = !requiresAdvance
        ? 'Retail Cash on Delivery order placed. Automated IVR order confirmation call dispatched.'
        : `Wholesale/Import order placed. Advance payment (৳${finalPaidAmount.toLocaleString()}) recorded with TrxID: ${resolvedTransactionId || 'N/A'}. Awaiting Admin verification in Advance Payment Orders.`;

      const createdOrder = db.createOrder({
        id: orderId,
        buyer_id: authUser?.id || req.body.buyer_id || 'usr_demo_buyer',
        buyer_name: authUser?.name || buyerName,
        buyer_customer_id: req.body.buyer_customer_id || authUser?.customer_id || 'CUST-10001',
        buyer_phone: buyerPhone,
        buyer_address: deliveryAddress || `${selectedDistrict}, Bangladesh`,
        buyer_district: selectedDistrict,
        items: formattedItems,
        total_amount: calculatedTotal,
        payment_method: paymentMethodCalculated,
        payment_choice: isFullPaymentChosen ? 'full' : requiresAdvance ? 'advance' : 'cod',
        sender_number: resolvedSenderNumber || (requiresAdvance ? buyerPhone : undefined),
        transaction_id: resolvedTransactionId || (requiresAdvance ? `TRX${Math.floor(10000000 + Math.random() * 90000000)}` : undefined),
        payment_status: paymentStatus,
        is_advance_paid: requiresAdvance,
        requires_advance: requiresAdvance,
        advance_percent: activeAdvancePercent,
        advance_amount: calculatedAdvanceAmount,
        paid_amount: finalPaidAmount,
        due_amount: finalDueAmount,
        order_segment: orderSegment,
        ivr_status: initialIvrStatus,
        ivr_notes: initialIvrNotes,
        status: initialStatus,
      });

      // Dispatch or Enqueue outbound IVR confirmation call immediately for Retail COD orders
      let ivrDispatchResult: any = null;
      if (!requiresAdvance) {
        try {
          ivrDispatchResult = await enqueueOrderForIvr(createdOrder.id, buyerPhone);
        } catch (ivrErr) {
          console.warn('Initial IVR dispatch non-blocking notice:', ivrErr);
        }
      }

      res.status(200).json({
        success: true,
        order: {
          ...createdOrder,
          ivr_dispatch: ivrDispatchResult,
        },
        message: !requiresAdvance
          ? 'Retail order placed successfully! Automated IVR order confirmation call dispatched.'
          : isFullPaymentChosen
          ? '100% Full Payment order submitted. It will be sent for automated IVR call upon Admin transaction verification.'
          : `Advance payment (৳${finalPaidAmount.toLocaleString()}) order submitted. It will be sent for automated IVR call upon Admin transaction verification.`,
      });
    } catch (err: any) {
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

  if (!isProduction) {
    // Development mode: Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[AR Market BD Server] Listening on http://0.0.0.0:${PORT}`);
    // Start automated background scheduler for IVR call retries & cron tasks
    startIvrScheduler();
  });
}

startServer().catch((err) => {
  console.error('[AR Market BD Server] Startup failed:', err);
  process.exit(1);
});
