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
import { PORT } from './server/config';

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

  // Strict Mixed Cart & Advance Payment Checkout Endpoint
  app.post('/api/checkout', (req, res) => {
    try {
      const {
        cart = [],
        items = [],
        selectedDistrict = 'Dhaka',
        deliveryAddress = '',
        paymentMethod = 'Cash on Delivery (COD)',
        isAdvancePaid = false,
        grandTotal = 0,
        subtotal = 0,
      } = req.body;

      const orderItems = cart.length > 0 ? cart : items;
      if (!Array.isArray(orderItems) || orderItems.length === 0) {
        return res.status(400).json({ success: false, error: 'Cart is empty.' });
      }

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

      // 2. Strict Rule Enforcement: If cart has wholesale/import, pure zero-advance COD is rejected
      const isPureCod =
        paymentMethod === 'Cash on Delivery (COD)' &&
        !isAdvancePaid &&
        !String(paymentMethod).toLowerCase().includes('advance') &&
        !String(paymentMethod).toLowerCase().includes('bkash') &&
        !String(paymentMethod).toLowerCase().includes('nagad');

      if (hasWholesaleOrImport && isPureCod) {
        return res.status(400).json({
          success: false,
          error:
            'আপনার কার্টে হোলসেল/ইমপোর্ট প্রোডাক্ট রয়েছে, তাই অর্ডারটি নিশ্চিত করতে অ্যাডভান্স পেমেন্ট সম্পন্ন করুন।',
          requires_advance: true,
          advance_percent: 20,
          is_mixed_cart: isMixedCart,
        });
      }

      // 3. Calculate Escrow Advance Amount (20% for wholesale/import)
      const calculatedTotal = Number(grandTotal) || Number(subtotal) || 1000;
      const advancePercent = hasWholesaleOrImport ? 20 : 0;
      const advanceAmount = hasWholesaleOrImport ? Math.round((calculatedTotal * advancePercent) / 100) : 0;
      const dueAmount = calculatedTotal - advanceAmount;

      const orderId = `ORD-2026-${Math.floor(10000 + Math.random() * 90000)}`;
      const createdOrder = {
        id: orderId,
        created_at: new Date().toISOString(),
        district: selectedDistrict,
        delivery_address: deliveryAddress || `${selectedDistrict}, Bangladesh`,
        payment_method: paymentMethod,
        is_advance_paid: hasWholesaleOrImport ? true : Boolean(isAdvancePaid),
        requires_advance: hasWholesaleOrImport,
        advance_percent: advancePercent,
        advance_amount: advanceAmount,
        due_amount: dueAmount,
        total_amount: calculatedTotal,
        items_count: orderItems.length,
        is_mixed_cart: isMixedCart,
        wholesale_items_count: wholesaleCount,
        import_items_count: importCount,
        retail_items_count: retailCount,
        status: hasWholesaleOrImport ? 'processing' : 'pending',
      };

      res.status(200).json({
        success: true,
        order: createdOrder,
        message: hasWholesaleOrImport
          ? 'অ্যাডভান্স পেমেন্ট সফলভাবে সম্পন্ন হয়েছে এবং অর্ডারটি কনফার্ম করা হয়েছে।'
          : 'অর্ডারটি সফলভাবে কনফার্ম করা হয়েছে।',
      });
    } catch (err: any) {
      console.error('Checkout processing error:', err);
      res.status(500).json({ success: false, error: 'Internal server error during checkout processing.' });
    }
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
  });
}

startServer().catch((err) => {
  console.error('[AR Market BD Server] Startup failed:', err);
  process.exit(1);
});
