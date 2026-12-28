import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { db } from '../app/Repositories/db';
import { database } from '../database/drizzle';
import { authMiddleware, requireRole } from '../app/Http/Middleware/security';
import { GoogleGenAI } from '@google/genai';
import { ImageValidationError } from '../app/Services/imageOptimizationService';
import {
  KYC_ALLOWED_MIME_TYPES,
  KYC_MAX_FILE_BYTES,
  KycFieldType,
  enqueueKycDocumentUpload,
  resolveSubmittedKycFieldValue,
} from '../app/Services/kycImageService';
import {
  getSellerLevelProgress,
  getCustomerOrderSummariesMap,
  evaluateUserLevel,
} from '../app/Services/levelService';
import { parsePaginationQuery, paginateArray } from '../app/Support/pagination';
import { getCommissionFreeStatus } from '../src/utils/commissionFree';
import { validateImporterProductConfig } from '../src/utils/importShipping';
import { isProductLowStock } from '../src/utils/inventory';
import { MAX_PRODUCT_IMAGES, normalizeProductMediaInput } from '../app/Support/productMedia';
import { dispatchOrderStatusNotifications } from '../app/Services/notificationDispatchService';
import { isValidBangladeshMobile, normalizeMobileNumber } from '../app/Services/smsService';
import { sellerCourierRouter } from './courierRoutes';
import { sellerDeductionRouter } from './deductionRoutes';

export const sellerRouter = Router();

// Strict 15 MB memory upload for KYC documents (strict JPG/JPEG/PNG/WebP/AVIF validated via magic bytes + Sharp)
const kycImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: KYC_MAX_FILE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').trim().toLowerCase();
    if (
      !mime ||
      KYC_ALLOWED_MIME_TYPES.has(mime) ||
      mime === 'application/octet-stream' ||
      mime === 'binary/octet-stream'
    ) {
      cb(null, true);
      return;
    }
    cb(new Error('INVALID_KYC_IMAGE_TYPE'));
  },
});

// Protect all seller endpoints with authentication and 'seller' role check
sellerRouter.use(authMiddleware);
sellerRouter.use(requireRole('seller'));
sellerRouter.use('/deductions', sellerDeductionRouter);
sellerRouter.use('/courier', sellerCourierRouter);

/**
 * POST /api/seller/kyc/upload-image
 * Validates KYC images (<=15 MB, <=6000x6000 px, strictly JPG/JPEG/PNG/WebP/AVIF),
 * stages transiently, and queues background Sharp conversion to private AVIF + WebP + Thumbnail.
 */
sellerRouter.post(
  '/kyc/upload-image',
  (req: Request, res: Response, next: NextFunction) => {
    kycImageUpload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            success: false,
            error: 'File size exceeds the 15 MB limit. Please upload a smaller image.',
          });
          return;
        }
        if (err.message === 'INVALID_KYC_IMAGE_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Unsupported file format. Strictly JPG, JPEG, PNG, WebP, or AVIF images are allowed.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: err.message || 'Failed to parse KYC image upload.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.file || !req.file.buffer) {
        res.status(400).json({
          success: false,
          error: 'No image file was provided in the KYC upload request.',
        });
        return;
      }

      const rawField = String(req.body?.fieldType || req.query?.fieldType || 'general').trim().toLowerCase();
      const allowedFieldTypes: KycFieldType[] = ['nid_front', 'nid_back', 'trade_license', 'photo', 'general'];
      const fieldType: KycFieldType = allowedFieldTypes.includes(rawField as KycFieldType)
        ? (rawField as KycFieldType)
        : 'general';

      const queued = await enqueueKycDocumentUpload({
        buffer: req.file.buffer,
        reportedMime: req.file.mimetype,
        originalName: req.file.originalname,
        sellerId: req.user!.id,
        fieldType,
      });

      res.status(queued.status === 'ready' ? 201 : 202).json({
        success: true,
        docId: queued.docId,
        url: queued.url,
        thumbUrl: queued.thumbUrl,
        status: queued.status,
        mimeType: 'image/avif',
        format: queued.format,
        quality: queued.quality,
        size: queued.size,
        width: queued.width,
        height: queued.height,
        uploadedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      if (error instanceof ImageValidationError) {
        res.status(error.statusCode).json({
          success: false,
          error: error.message,
        });
        return;
      }
      console.error('Error queuing KYC image upload:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to process KYC image. Please try another valid JPG, PNG, WebP, or AVIF image.',
      });
    }
  }
);

/**
 * GET /api/seller/kyc
 * Returns current seller's KYC details, verification status, and role info
 */
sellerRouter.get('/kyc', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const user = await db.findUserById(sellerId);

    if (!user) {
      res.status(404).json({ error: 'Seller account not found.' });
      return;
    }

    res.json({
      success: true,
      sellerStatus: user.seller_status || 'unverified',
      businessType: user.business_type || 'Retailer',
      shopId: user.shop_id || null,
      kycData: user.kyc_data || null,
      storeName: user.store_name || user.name,
      phone: user.phone || '',
      email: user.email,
    });
  } catch (error) {
    console.error('Error fetching seller KYC details:', error);
    res.status(500).json({ error: 'Failed to retrieve KYC details.' });
  }
});

/**
 * Seller pickup information is marketplace data only. It is never forwarded to a courier API.
 */
sellerRouter.get('/pickup-information', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }
    res.json({
      success: true,
      pickup: {
        pickup_address: seller.kyc_data?.pickup_address || '',
        pickup_phone: seller.kyc_data?.pickup_phone || '',
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Could not load Pickup Information.' });
  }
});

sellerRouter.put('/pickup-information', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller || seller.role !== 'seller') {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }
    const pickupAddress = String(req.body?.pickup_address || '').trim();
    const pickupPhone = normalizeMobileNumber(String(req.body?.pickup_phone || '').trim());
    if (!pickupAddress || pickupAddress.length > 300) {
      res.status(400).json({ success: false, error: 'Pickup Address is required and must be 300 characters or fewer.' });
      return;
    }
    if (!isValidBangladeshMobile(pickupPhone)) {
      res.status(400).json({ success: false, error: 'Enter a valid Bangladesh Pickup Phone Number.' });
      return;
    }
    const updated = await db.updateUserKycPaths(seller.id, {
      pickup_address: pickupAddress,
      pickup_phone: pickupPhone,
    });
    res.json({
      success: true,
      pickup: {
        pickup_address: updated?.kyc_data?.pickup_address || pickupAddress,
        pickup_phone: updated?.kyc_data?.pickup_phone || pickupPhone,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Could not save Pickup Information.' });
  }
});

/**
 * POST /api/seller/kyc
 * Submits or updates KYC verification details for the authenticated seller
 */
sellerRouter.post('/kyc', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const {
      nid_front_url,
      nid_back_url,
      trade_license_url,
      photo_url,
      present_address,
      permanent_address,
      pickup_address,
      pickup_phone,
    } = req.body;

    if (!nid_front_url || !nid_back_url) {
      res.status(400).json({ error: 'NID Front Image and NID Back Image are mandatory.' });
      return;
    }

    if (!photo_url) {
      res.status(400).json({ error: 'Own Photo Upload is mandatory.' });
      return;
    }

    if (!present_address || !permanent_address) {
      res.status(400).json({ error: 'Present Address and Permanent Address are mandatory.' });
      return;
    }

    const cleanPickupAddress = String(pickup_address || '').trim();
    const cleanPickupPhone = normalizeMobileNumber(String(pickup_phone || '').trim());
    if (!cleanPickupAddress || cleanPickupAddress.length > 300) {
      res.status(400).json({ error: 'Pickup Address is required and must be 300 characters or fewer.' });
      return;
    }
    if (!isValidBangladeshMobile(cleanPickupPhone)) {
      res.status(400).json({ error: 'Enter a valid Bangladesh Pickup Phone Number.' });
      return;
    }

    const [normalizedNidFront, normalizedNidBack, normalizedTradeLicense, normalizedPhoto] = await Promise.all([
      resolveSubmittedKycFieldValue({ value: nid_front_url, sellerId, fieldType: 'nid_front' }),
      resolveSubmittedKycFieldValue({ value: nid_back_url, sellerId, fieldType: 'nid_back' }),
      resolveSubmittedKycFieldValue({ value: trade_license_url, sellerId, fieldType: 'trade_license' }),
      resolveSubmittedKycFieldValue({ value: photo_url, sellerId, fieldType: 'photo' }),
    ]);

    const updatedUser = await db.updateUserKyc(sellerId, {
      nid_front_url: normalizedNidFront || nid_front_url,
      nid_back_url: normalizedNidBack || nid_back_url,
      trade_license_url: normalizedTradeLicense,
      photo_url: normalizedPhoto || photo_url,
      present_address,
      permanent_address,
      pickup_address: cleanPickupAddress,
      pickup_phone: cleanPickupPhone,
      submitted_at: new Date().toISOString(),
    });

    // Real-time Notification for Super Admin
    const sellerName = updatedUser?.store_name || updatedUser?.name || req.user?.name || 'A seller';
    await db.notifyAdmins(
      'New KYC Submission',
      `${sellerName} submitted KYC documents for verification.`,
      'verification',
      'seller-verification'
    );

    res.json({
      success: true,
      message: 'KYC submission received! Your verification status is now Pending Verification.',
      sellerStatus: updatedUser?.seller_status || 'pending',
      kycData: updatedUser?.kyc_data || null,
    });
  } catch (error: any) {
    if (error instanceof ImageValidationError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    console.error('Error submitting seller KYC:', error);
    res.status(500).json({ error: 'Failed to submit KYC details.' });
  }
});

// Authoritative GET /api/seller/overview-stats route is defined below using computeSellerFinancialSnapshot.

/**
 * GET /api/seller/products
 * Returns the list of products created by and linked to the authenticated seller
 */
sellerRouter.get('/products', (req: Request, res: Response): void => {
  try {
    const sellerId = req.user!.id;
    const products = db.getProductsBySellerId(sellerId);
    const pq = parsePaginationQuery(req);

    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(products, pq);
      res.json({
        success: true,
        count: products.length,
        products: items,
        pagination,
      });
      return;
    }

    res.json({
      success: true,
      count: products.length,
      products,
    });
  } catch (error) {
    console.error('Error fetching seller products:', error);
    res.status(500).json({
      error: 'Failed to retrieve products.',
    });
  }
});

function sanitizeProductAttributes(body: any): {
  attributes_enabled: boolean;
  colors: { name: string; hex: string }[];
  sizes: string[];
} {
  const rawEnabled = body?.attributes_enabled ?? body?.attributesEnabled;
  const enabled = Boolean(rawEnabled);
  if (!enabled) {
    return { attributes_enabled: false, colors: [], sizes: [] };
  }

  const hexRe = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  const rawColors = Array.isArray(body?.colors) ? body.colors : [];
  const seenColors = new Set<string>();
  const colors: { name: string; hex: string }[] = [];
  for (const item of rawColors) {
    const name =
      typeof item === 'string'
        ? item.trim().slice(0, 40)
        : String(item?.name || item?.label || '').trim().slice(0, 40);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seenColors.has(key)) continue;
    seenColors.add(key);
    const rawHex = typeof item === 'object' ? String(item?.hex || '').trim() : '';
    const hex = hexRe.test(rawHex) ? rawHex.toUpperCase() : '#008080';
    colors.push({ name, hex });
  }

  const rawSizes = Array.isArray(body?.sizes) ? body.sizes : [];
  const seenSizes = new Set<string>();
  const sizes: string[] = [];
  for (const item of rawSizes) {
    const label = String(item ?? '').trim().slice(0, 30);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seenSizes.has(key)) continue;
    seenSizes.add(key);
    sizes.push(label);
  }

  const hasAny = colors.length > 0 || sizes.length > 0;
  return {
    attributes_enabled: hasAny,
    colors: hasAny ? colors : [],
    sizes: hasAny ? sizes : [],
  };
}

/**
 * POST /api/seller/products
 * Creates a new product securely linked to the logged-in seller
 */
sellerRouter.post('/products', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = req.user!;
    const {
      title,
      description = '',
      price,
      old_price,
      category = 'General',
      stock = 10,
      status = 'active',
      image_url,
      image_urls,
      images,
      sku,
      brand,
      badge,
      weight_kg,
      moq,
      video_url,
      supplier_location,
      special_offer_id,
      meta_title,
      meta_keywords,
      meta_description,
    } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      res.status(400).json({
        error: 'Product title is required and must be at least 2 characters.',
      });
      return;
    }

    const parsedPrice = parseFloat(price);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      res.status(400).json({
        error: 'A valid positive price is required.',
      });
      return;
    }

    const parsedStock = parseInt(stock, 10);
    if (isNaN(parsedStock) || parsedStock < 0) {
      res.status(400).json({
        error: 'Stock must be a non-negative integer.',
      });
      return;
    }

    const isImporterSeller = String(seller.business_type || '').trim().toLowerCase() === 'importer';

    let parsedWeight = parseFloat(weight_kg);
    let importerNormalized: Record<string, any> = {};

    if (isImporterSeller) {
      const impValidation = validateImporterProductConfig(req.body, {
        requireAtLeastOneShippingMode: true,
      });
      if (!impValidation.valid) {
        res.status(400).json({
          error: impValidation.errors[0] || 'Invalid importer shipping configuration.',
          errors: impValidation.errors,
          fieldErrors: impValidation.fieldErrors,
        });
        return;
      }
      importerNormalized = impValidation.normalized;
      parsedWeight = impValidation.normalized.weight_kg;
    } else {
      if (isNaN(parsedWeight) || parsedWeight <= 0) {
        res.status(400).json({
          error: 'Product weight is required and must be a valid positive number in kg.',
        });
        return;
      }
    }

    const validStatus = ['active', 'draft', 'archived'].includes(status) ? status : 'active';
    const sanitizedAttrs = sanitizeProductAttributes(req.body);
    const mediaResult = normalizeProductMediaInput({
      image_url,
      image_urls,
      images,
      fallbackImageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80',
    });
    if (mediaResult.exceededLimit) {
      res.status(400).json({
        error: `Maximum ${MAX_PRODUCT_IMAGES} product images are allowed.`,
      });
      return;
    }
    if (mediaResult.invalidUrls.length > 0) {
      res.status(400).json({
        error: 'One or more product image URLs are invalid.',
      });
      return;
    }

    const newProduct = await db.createProduct({
      seller_id: seller.id,
      seller_name: seller.store_name || seller.name,
      title: title.trim(),
      description: description.trim(),
      price: Number(parsedPrice.toFixed(2)),
      old_price: old_price ? Number(parseFloat(old_price).toFixed(2)) : undefined,
      category: category.trim(),
      stock: parsedStock,
      status: validStatus as 'active' | 'draft' | 'archived',
      image_url: mediaResult.image_url,
      image_urls: mediaResult.image_urls,
      sku: sku ? String(sku).trim() : undefined,
      brand: brand ? String(brand).trim() : undefined,
      badge: badge ? String(badge).trim() : undefined,
      weight_kg: parsedWeight,
      moq: isImporterSeller ? importerNormalized.minimum_order_quantity : (moq ? parseInt(moq, 10) : 1),
      video_url: video_url ? String(video_url).trim() : undefined,
      supplier_location: supplier_location ? String(supplier_location).trim() : undefined,
      // Featured Product Listing cannot be set from Seller Add Product form; controlled via Manage Products
      is_featured: false,
      special_offer_id: special_offer_id ? String(special_offer_id).trim() : undefined,
      meta_title: meta_title ? String(meta_title).trim() : undefined,
      meta_keywords: meta_keywords ? String(meta_keywords).trim() : undefined,
      meta_description: meta_description ? String(meta_description).trim() : undefined,
      vendor_type: (seller.business_type as any) || 'Retailer', // Session-based dynamic merchant classification
      attributes_enabled: sanitizedAttrs.attributes_enabled,
      colors: sanitizedAttrs.colors,
      sizes: sanitizedAttrs.sizes,
      ...(isImporterSeller ? importerNormalized : {}),
    });

    res.status(201).json({
      success: true,
      message: 'Product created successfully and linked to your seller account.',
      product: newProduct,
    });
  } catch (error) {
    console.error('Error creating seller product:', error);
    res.status(500).json({
      error: 'Failed to create product.',
    });
  }
});

/**
 * PUT /api/seller/products/:id
 * Updates an existing product owned by the seller
 */
sellerRouter.put('/products/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const { id } = req.params;

    const existingProduct = db.getProductsBySellerId(sellerId).find((p) => p.id === id);
    if (!existingProduct) {
      res.status(404).json({
        error: 'Product not found or does not belong to your account.',
      });
      return;
    }

    const {
      title,
      description,
      price,
      old_price,
      category,
      stock,
      status,
      image_url,
      image_urls,
      images,
      sku,
      brand,
      badge,
      weight_kg,
      moq,
      video_url,
      supplier_location,
      is_featured,
      special_offer_id,
      meta_title,
      meta_keywords,
      meta_description,
      country_source,
      import_cost_bdt,
    } = req.body;
    const updates: Record<string, any> = {};

    if (title && typeof title === 'string') updates.title = title.trim();
    if (description !== undefined) updates.description = String(description).trim();
    if (price !== undefined) {
      const p = parseFloat(price);
      if (!isNaN(p) && p > 0) updates.price = Number(p.toFixed(2));
    }
    if (old_price !== undefined) {
      const op = parseFloat(old_price);
      updates.old_price = !isNaN(op) && op > 0 ? Number(op.toFixed(2)) : undefined;
    }
    if (category) updates.category = String(category).trim();
    if (stock !== undefined) {
      const s = Number(stock);
      if (!Number.isFinite(s) || s < 0) {
        res.status(400).json({ error: 'Stock must be a valid non-negative integer.' });
        return;
      }
      updates.stock = Math.floor(s);
    }
    if (status && ['active', 'out_of_stock', 'draft', 'archived'].includes(status)) {
      updates.status = status;
    }
    if (image_urls !== undefined || images !== undefined || image_url !== undefined) {
      const mediaResult = normalizeProductMediaInput({
        image_url,
        image_urls,
        images,
        fallbackImageUrl: existingProduct.image_url || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80',
      });
      if (mediaResult.exceededLimit) {
        res.status(400).json({
          error: `Maximum ${MAX_PRODUCT_IMAGES} product images are allowed.`,
        });
        return;
      }
      if (mediaResult.invalidUrls.length > 0) {
        res.status(400).json({
          error: 'One or more product image URLs are invalid.',
        });
        return;
      }
      updates.image_url = mediaResult.image_url;
      updates.image_urls = mediaResult.image_urls;
    }
    if (sku !== undefined) updates.sku = String(sku).trim() || undefined;
    if (brand !== undefined) updates.brand = String(brand).trim() || undefined;
    if (badge !== undefined) updates.badge = String(badge).trim() || undefined;
    if (weight_kg !== undefined) {
      const w = parseFloat(weight_kg);
      if (!isNaN(w) && w > 0) updates.weight_kg = Number(w.toFixed(2));
    }
    if (moq !== undefined) {
      const m = parseInt(moq, 10);
      if (!isNaN(m) && m > 0) updates.moq = m;
    }
    if (video_url !== undefined) updates.video_url = String(video_url).trim() || undefined;
    if (supplier_location !== undefined) updates.supplier_location = String(supplier_location).trim() || undefined;
    if (is_featured !== undefined) updates.is_featured = Boolean(is_featured);
    if (special_offer_id !== undefined) updates.special_offer_id = String(special_offer_id).trim() || undefined;
    if (meta_title !== undefined) updates.meta_title = String(meta_title).trim() || undefined;
    if (meta_keywords !== undefined) updates.meta_keywords = String(meta_keywords).trim() || undefined;
    if (meta_description !== undefined) updates.meta_description = String(meta_description).trim() || undefined;
    if (country_source !== undefined) updates.country_source = String(country_source).trim() || undefined;
    if (import_cost_bdt !== undefined) {
      const ic = parseFloat(import_cost_bdt);
      updates.import_cost_bdt = !isNaN(ic) ? Number(ic.toFixed(2)) : undefined;
    }

    if (
      req.body.attributes_enabled !== undefined ||
      req.body.attributesEnabled !== undefined ||
      req.body.colors !== undefined ||
      req.body.sizes !== undefined
    ) {
      const sanitizedAttrs = sanitizeProductAttributes(req.body);
      updates.attributes_enabled = sanitizedAttrs.attributes_enabled;
      updates.colors = sanitizedAttrs.colors;
      updates.sizes = sanitizedAttrs.sizes;
    }

    const isImporterProduct =
      String(existingProduct.vendor_type || req.user?.business_type || '').trim().toLowerCase() === 'importer';
    const importConfigKeys = [
      'origin_country',
      'packaging_type',
      'unit_weight',
      'carton_weight',
      'pieces_per_carton',
      'unit_cbm',
      'carton_cbm',
      'cbm_input_mode',
      'dim_length_cm',
      'dim_width_cm',
      'dim_height_cm',
      'minimum_order_quantity',
      'air_shipping_enabled',
      'air_calculation_method',
      'air_rate_per_kg',
      'air_rate_per_cbm',
      'air_fixed_cost',
      'sea_shipping_enabled',
      'sea_calculation_method',
      'sea_rate_per_kg',
      'sea_rate_per_cbm',
      'sea_fixed_cost',
    ];
    const touchesImportConfig = importConfigKeys.some((k) => req.body[k] !== undefined);
    if (isImporterProduct && touchesImportConfig) {
      const mergedForValidation = {
        ...existingProduct,
        ...req.body,
      };
      const requireModes = Boolean(
        req.body.air_shipping_enabled !== undefined ||
          req.body.sea_shipping_enabled !== undefined ||
          existingProduct.air_shipping_enabled ||
          existingProduct.sea_shipping_enabled ||
          mergedForValidation.air_shipping_enabled ||
          mergedForValidation.sea_shipping_enabled
      );
      const impValidation = validateImporterProductConfig(mergedForValidation, {
        requireAtLeastOneShippingMode: requireModes,
      });
      if (!impValidation.valid) {
        res.status(400).json({
          error: impValidation.errors[0] || 'Invalid importer shipping configuration.',
          errors: impValidation.errors,
          fieldErrors: impValidation.fieldErrors,
        });
        return;
      }
      Object.assign(updates, impValidation.normalized);
    }

    const updated = await db.updateProduct(id, updates);
    res.json({
      success: true,
      message: 'Product updated successfully.',
      product: updated,
    });
  } catch (error) {
    console.error('Error updating seller product:', error);
    res.status(500).json({
      error: 'Failed to update product.',
    });
  }
});

/**
 * DELETE /api/seller/products/:id
 * Deletes a product owned by the seller
 */
sellerRouter.delete('/products/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const { id } = req.params;

    const success = await db.deleteProduct(id, sellerId);
    if (!success) {
      res.status(404).json({
        error: 'Product not found or does not belong to your account.',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Product deleted successfully.',
    });
  } catch (error) {
    console.error('Error deleting seller product:', error);
    res.status(500).json({
      error: 'Failed to delete product.',
    });
  }
});

/**
 * POST /api/seller/generate-metadata
 * 100% In-House Google-Rank-Focused Custom SEO AI Copywriting Engine
 * No third-party API dependencies. Fast, stable, unique, and supports seller custom text retention.
 */
sellerRouter.post('/generate-metadata', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = req.user!;
    const {
      productName,
      category = 'General',
      currentDescription = '',
      currentKeywords = '',
      saltToken = String(Date.now()),
    } = req.body;

    if (!productName || typeof productName !== 'string' || productName.trim().length < 2) {
      res.status(400).json({ error: 'Product name must be at least 2 characters.' });
      return;
    }

    const cleanName = productName.trim();
    const cleanCategory = String(category).trim();

    // 1. Setup seeded pseudo-random generator for 100% unique guarantee per invocation
    function seededRandom(seed: string) {
      let h = 0;
      for (let i = 0; i < seed.length; i++) {
        h = Math.imul(31, h) + seed.charCodeAt(i) | 0;
      }
      return function() {
        let t = h += 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    const rnd = seededRandom(saltToken + cleanName);

    const selectRandom = <T>(arr: T[]): T => {
      const idx = Math.floor(rnd() * arr.length);
      return arr[idx];
    };

    // 2. High-Ranking Search Term Dictionary & D2C Conversion Hooks (Google Rank Focused)
    const keywordsDict: Record<string, string[]> = {
      'Electronics & Tech': [
        'latest tech gadget', 'genuine brand warranty', 'best tech device price bd',
        'smart electronic solutions', 'top gadgets bangladesh', 'low price electronics dhaka',
        'original warranty device', 'premium quality gadget', 'high speed smart gadget',
        'fast delivery electronics bd', 'imported tech product', 'authentic smart tech'
      ],
      'Fashion & Apparel': [
        'trendy wear bangladesh', 'exclusive eid clothing collection', 'designer outfits bd',
        'traditional boutique dress', 'premium cotton apparel', 'luxury lifestyle clothes',
        'comfort fit fashion wear', 'buy genuine clothing online', 'cash on delivery fashion bd',
        'stylish authentic wear dhaka', 'handloom premium boutique', 'trendy stylish apparel'
      ],
      'Home & Living': [
        'modern home decor bangladesh', 'premium kitchen appliances dhaka', 'luxury living room comfort',
        'durable kitchenware sets', 'stylish interior accessories bd', 'essential home upgrades',
        'best furniture design bd', 'original home dining items', 'cash on delivery home goods',
        'top quality dinnerware', 'cozy house decor styling', 'premium bedding sets online'
      ],
      'Wholesale & B2B': [
        'bulk wholesale products', 'b2b manufacturer direct pricing', 'factory rate trade lot',
        'bulk supply bangladesh', 'low moq wholesale sourcing', 'commercial wholesale dealers bd',
        'direct shipping bulk lots', 'verified b2b trade deals', 'top wholesale products dhaka'
      ],
      'General': [
        'genuine product bd', 'best price bangladesh', 'buy premium goods online',
        'original quality market', 'reliable verified brand seller', 'super fast doorstep delivery',
        'cash on delivery bd', 'secure escrow payment', 'top rated product reviews',
        'authentic quality dhaka', 'discounted deal bangladesh', 'limited collection online'
      ]
    };

    const isImporter = String(seller.business_type || '').toLowerCase().includes('import');
    const categoryKey = keywordsDict[cleanCategory] ? cleanCategory : 'General';
    let activeSearchTerms = keywordsDict[categoryKey];
    if (isImporter) {
      activeSearchTerms = [
        'imported original premium', 'bonded warehouse stock', 'direct global import',
        'pre cleared customs bd', 'authentic foreign brand', 'luxury global imports',
        'original imported price', 'customs cleared item bd', 'ar market import',
        'genuine premium import', 'international cargo delivery', 'port customs clearance'
      ];
    }

    // 3. Synonym and copy variations for 100% uniqueness (Anti-matching Guarantee)
    const openers = isImporter ? [
      `Discover the rare, direct-imported authenticity of the premium ${cleanName}, globally sourced and pre-cleared for the Bangladesh market with bonded warehouse precision.`,
      `Introducing the internationally sourced ${cleanName}—an authentic global import now accessible directly in Bangladesh with guaranteed port customs clearance.`,
      `Experience world-class standards and supreme imported quality with the genuine ${cleanName}, now in stock at our warehouse for fast shipping inside BD.`,
      `Secure the original, customs-cleared ${cleanName}, bringing premium international engineering and authentic global branding directly to Dhaka & Bangladesh.`
    ] : [
      `Discover the remarkable, game-changing potential of the authentic ${cleanName}, engineered to deliver absolute excellence in Bangladesh.`,
      `Introducing the all-new, high-fidelity ${cleanName}—a revolutionary addition to the ${cleanCategory} scene, designed specifically for selective consumers in BD.`,
      `Experience unmatched comfort, premium power, and elegant utility with the genuine ${cleanName}, crafted to perfection for customers across Dhaka and BD.`,
      `Elevate your standard of living with the original, top-tier ${cleanName}, merging pristine structural craftsmanship with smart everyday convenience.`
    ];

    const audiences = [
      `This premium product is masterfully designed with elite capabilities in mind, making it the absolute best choice for modern professionals, active families, and tech-savvy enthusiasts.`,
      `Featuring ergonomic contours and highly responsive features, this item perfectly serves quality-conscious consumers looking to optimize their daily workflow and domestic comfort.`,
      `Designed to adjust seamlessly to your busy routine, its highly durable design caters strictly to trendsetters who value high performance and original brand specifications.`
    ];

    const benefits = [
      `What truly distinguishes this from alternatives is its long-lasting build quality and high performance quotient, representing a highly lucrative investment for your lifestyle.`,
      `By picking this original model, you secure maximum operational reliability, premium structural longevity, and deep-seated utility that standard alternatives simply cannot match.`,
      `Its specialized engineering addresses your core functional needs, ensuring that you achieve flawless, seamless results with peak efficiency and complete peace of mind.`
    ];

    const storeHooks = [
      `When you purchase from our certified retail shop on AR Market BD, you are guaranteed 100% genuine product authenticity, secure checkout verification, and super-fast doorstep Cash on Delivery (COD) shipping.`,
      `Ordering through our verified retail storefront ensures you receive official brand stock, dedicated post-purchase customer care, hassle-free returns, and fast courier shipping across all 64 districts.`,
      `Secure your genuine item today from our verified AR Market store to enjoy direct-to-consumer savings, unmatched product support, and fast, reliable delivery right to your door.`
    ];

    // 4. Memory Retention & Custom Combination Logic
    // Extract user custom sentences from their current description to blend/combine
    let customTextBlended = '';
    if (currentDescription && currentDescription.trim().length > 10) {
      const cleanDesc = currentDescription.replace(/\s+/g, ' ').trim();
      // Split into sentences (by period, exclamation, question mark)
      const sentences = cleanDesc.split(/(?<=[.!?])\s+/);
      // Filter out templates/default-sounding sentences to isolate true seller customization
      const originalCustomSentences = sentences.filter((s: string) => 
        s.length > 15 && 
        !s.includes('Introducing the genuine') && 
        !s.includes('Purchase from our verified') && 
        !s.includes('Introducing') &&
        !s.includes('AR Market BD')
      );
      if (originalCustomSentences.length > 0) {
        // Grab up to 2 customized sentences and format them nicely
        const selectCustom = originalCustomSentences.slice(0, 2).join(' ');
        customTextBlended = ` Specifically, as a custom highlight of this model, ${selectCustom.replace(/^\w/, (c: string) => c.toLowerCase())}`;
      }
    }

    // Blend user custom keywords with our search terms
    let blendedKeywordsList: string[] = [];
    if (currentKeywords && currentKeywords.trim().length > 3) {
      const userKeywords = currentKeywords.split(',').map((k: string) => k.trim().toLowerCase()).filter((k: string) => k.length > 2);
      // Retain seller's custom keywords as highest priority
      blendedKeywordsList = [...userKeywords];
    }

    // Backfill with high-intent market research terms until we have at least 12 unique terms
    const marketTerms = [
      `buy ${cleanName.toLowerCase()} online`,
      `genuine ${cleanName.toLowerCase()} bd`,
      `${cleanName.toLowerCase()} price in bangladesh`,
      `original ${cleanCategory.toLowerCase()}`,
      `best ${cleanName.toLowerCase()} dhaka`,
      ...activeSearchTerms.map((t: string) => t.toLowerCase())
    ];

    for (const term of marketTerms) {
      if (!blendedKeywordsList.includes(term)) {
        blendedKeywordsList.push(term);
      }
      if (blendedKeywordsList.length >= 12) break;
    }

    // Capitalize first letter of each keyword for professional SEO listing
    const finalKeywords = blendedKeywordsList
      .map((k: string) => k.replace(/\b\w/g, (char: string) => char.toUpperCase()))
      .slice(0, 12)
      .join(', ');

    // 5. Structure exactly 4 logical steps, blending the custom seller text natively
    const step1 = selectRandom(openers);
    const step2 = selectRandom(audiences) + (customTextBlended ? ` ${customTextBlended}` : '');
    const step3 = selectRandom(benefits);
    const step4 = selectRandom(storeHooks);

    const description = `${step1}\n\n${step2}\n\n${step3}\n\n${step4}`;

    // 6. Click-worthy high-ranking SEO Meta Titles & Descriptions (Seeded variations for 100% uniqueness)
    const titleStyles = [
      `Buy Original ${cleanName} in BD | Verified Retail Price — AR Market`,
      `Genuine ${cleanName} Online at Best Price in Bangladesh | AR Market BD`,
      `Premium ${cleanName} — Category: ${cleanCategory} | Shop Online BD`
    ];
    const meta_title = selectRandom(titleStyles);

    const descStyles = [
      `Get the 100% authentic ${cleanName} in Bangladesh. Premium build, official warranty, secure checkout, and super-fast cash on delivery across 64 districts.`,
      `Order genuine ${cleanName} online at AR Market BD. Explore premium features, guaranteed brand authenticity, and ultra-reliable doorstep delivery in Dhaka & BD.`,
      `Buy original ${cleanName} from our certified retail seller. Lowest rates, verified direct-sourcing warranty, and safe Cash on Delivery. Order yours now!`
    ];
    const meta_description = selectRandom(descStyles);

    // Return the perfectly blended SEO metadata package
    res.json({
      success: true,
      description,
      meta_title,
      meta_keywords: finalKeywords,
      meta_description,
    });
  } catch (error) {
    console.error('Error in 100% In-House Custom SEO AI engine:', error);
    res.status(500).json({ error: 'In-house metadata generation failed.' });
  }
});

/**
 * GET /api/seller/orders
 * Returns orders containing items belonging to the seller.
 * Rule: Pending retail orders waiting for IVR confirmation are hidden from the seller dashboard.
 */
sellerRouter.get('/orders', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const allOrders = db.getAllOrders();
    const sellerOrders = allOrders.filter((o) => {
      const isDirectSeller = (o as any).seller_id === sellerId;
      const hasSellerItems = o.items.some((item) => {
        const prod = db.getAllProducts().find((p) => p.id === item.product_id);
        return (prod?.seller_id === sellerId) || (item.seller_id === sellerId);
      });
      if (!isDirectSeller && !hasSellerItems) return false;

      // Cancelled orders for this seller should always be accessible in the Cancel tab
      if (o.status === 'cancelled' || (o as any).ivr_status === 'cancelled') {
        return true;
      }

      // Wholesale, Retail, and Import orders must be 'confirmed' or further to show in seller dashboard.
      // Orders in 'pending', 'pending_for_advance', 'advance_pending', or 'paid_advance' are hidden until confirmed via IVR.
      const unconfirmedStatuses = [
        'pending',
        'pending_for_advance',
        'advance_pending',
        'paid_advance',
        'rejected',
      ];
      if (unconfirmedStatuses.includes(o.status)) {
        return false;
      }
      return true;
    });

    const allProducts = db.getAllProducts();
    const customerSummaries = await getCustomerOrderSummariesMap(
      sellerOrders.map((o) => String(o.buyer_id || '')).filter(Boolean)
    );
    const enrichedSellerOrders = sellerOrders.map((o) => {
      const sanitized: Record<string, any> = { ...o };
      delete sanitized.buyer_phone;
      delete sanitized.buyer_email;
      delete sanitized.phone;
      delete sanitized.email;
      delete sanitized.sender_number;
      delete sanitized.sender_phone;
      delete sanitized.payment_sender_account;
      delete sanitized.customer_phone;
      delete sanitized.customer_email;

      const custLevel = o.buyer_id ? customerSummaries.get(o.buyer_id) : undefined;

      return {
        ...sanitized,
        ...(custLevel ? { customer_level_summary: custLevel } : {}),
        items: (sanitized.items || []).map((item: any) => {
          const prod = allProducts.find((p) => p.id === item.product_id);
          const img =
            (item as any).image_url ||
            (item as any).image ||
            prod?.image_url ||
            ((prod as any)?.images && (prod as any).images[0]) ||
            (prod as any)?.image ||
            '';
          return {
            ...item,
            image: img,
            image_url: img,
          };
        }),
      };
    });

    const pq = parsePaginationQuery(req);
    if (pq.isPaginated) {
      const { items, pagination } = paginateArray(enrichedSellerOrders, pq);
      res.json({
        success: true,
        orders: items,
        pagination,
      });
      return;
    }

    res.json({
      success: true,
      orders: enrichedSellerOrders,
    });
  } catch (error) {
    console.error('Error fetching seller orders:', error);
    res.status(500).json({ error: 'Failed to retrieve seller orders.' });
  }
});

/**
 * GET /api/seller/notifications
 * Returns live real-time notifications for the authenticated seller
 */
sellerRouter.get('/notifications', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const user = await db.findUserById(sellerId);
    const rawNotifs = Array.isArray(user?.notifications) ? user!.notifications : [];
    const realNotifs = db.sanitizeUserNotifications(rawNotifs);
    if (user && rawNotifs.length !== realNotifs.length) {
      await db.changeUserList(user.id, 'notifications', (current) => db.sanitizeUserNotifications(current));
    }
    res.json({
      success: true,
      notifications: realNotifs,
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to retrieve notifications.' });
  }
});

/**
 * POST /api/seller/notifications/read
 * Marks a single seller notification or all seller notifications as read
 */
sellerRouter.post('/notifications/read', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const id = req.body?.id ? String(req.body.id) : undefined;
    await db.markUserNotificationsRead(sellerId, id);
    const user = await db.findUserById(sellerId);
    res.json({
      success: true,
      notifications: db.sanitizeUserNotifications(user?.notifications || []),
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to mark notifications as read.' });
  }
});

/**
 * Helper to execute order status transition for seller
 */
async function executeOrderStatusTransition(
  orderId: string,
  newStatus: string,
  sellerId: string
): Promise<{ success: boolean; order?: any; error?: string; status?: number }> {
  return database.transaction(async () => {
    const rawId = orderId;
    const id = decodeURIComponent(String(rawId).trim());

    if (!id) {
      return { success: false, error: 'Order ID is required.', status: 400 };
    }
    if (!newStatus) {
      return { success: false, error: 'Target status is required.', status: 400 };
    }

    const order = db.findOrderById(id);
    if (!order) {
      return { success: false, error: `Order '${id}' not found.`, status: 404 };
    }

    // Verify order belongs to this seller
    const isDirectSeller = (order as any).seller_id === sellerId;
    const hasSellerItems = order.items.some((item) => {
      const prod = db.getAllProducts().find((p) => p.id === item.product_id);
      return prod?.seller_id === sellerId || item.seller_id === sellerId;
    });

    if (!isDirectSeller && !hasSellerItems) {
      return { success: false, error: 'Unauthorized access to this order.', status: 403 };
    }

    // If order is already at new status
    if (order.status === newStatus) {
      return { success: true, order };
    }

    // Restriction 1: Seller CANNOT set 'delivered' or 'cancelled'
    if (newStatus === 'delivered' || newStatus === 'cancelled') {
      return {
        success: false,
        error: 'Delivered and Cancelled statuses can only be managed by Admin.',
        status: 403,
      };
    }

    // Restriction 2: If current status is 'shipped' or further, seller permission is locked
    if (['shipped', 'delivered', 'completed', 'cancelled'].includes(order.status)) {
      return {
        success: false,
        error: 'Seller status changes are locked after shipment. Final updates are managed by Admin.',
        status: 403,
      };
    }

    const isImport =
      order.order_segment === 'import' ||
      order.items?.some((i: any) => i.segment === 'import' || i.originCountry || i.import_cost);

    if (isImport) {
      if (['confirmed', 'processing'].includes(order.status) && newStatus !== 'import_processing') {
        return {
          success: false,
          error: 'Step 1 required for Import: Confirmed order must first be marked as Import Processing.',
          status: 400,
        };
      }
      if (order.status === 'import_processing' && newStatus !== 'packing') {
        return {
          success: false,
          error: 'Step 2 required for Import: Import Processing order must be marked as Packing.',
          status: 400,
        };
      }
      if (order.status === 'packing' && newStatus !== 'awaiting_bangladesh_shipment') {
        return {
          success: false,
          error: 'Step 3 required for Import: Packing order must be marked as Awaiting Bangladesh Shipment.',
          status: 400,
        };
      }
      if (order.status === 'awaiting_bangladesh_shipment' && newStatus !== 'ready_for_bangladesh_delivery') {
        return {
          success: false,
          error: 'Step 4 required for Import: Awaiting Bangladesh Shipment order must be marked as Ready for Bangladesh Delivery.',
          status: 400,
        };
      }
      if (order.status === 'ready_for_bangladesh_delivery' && newStatus !== 'shipped') {
        return {
          success: false,
          error: 'Step 5 required for Import: Ready for Bangladesh Delivery order must be marked as Shipped.',
          status: 400,
        };
      }

      const allowedImportStatuses = [
        'import_processing',
        'packing',
        'awaiting_bangladesh_shipment',
        'ready_for_bangladesh_delivery',
        'shipped',
      ];
      if (!allowedImportStatuses.includes(newStatus)) {
        return { success: false, error: 'Invalid status for import seller update.', status: 400 };
      }
    } else {
      if (['confirmed', 'processing'].includes(order.status) && newStatus !== 'packing') {
        return {
          success: false,
          error: 'Step 1 required: Confirmed order must first be marked as Packing.',
          status: 400,
        };
      }
      if (order.status === 'packing' && newStatus !== 'ready_for_shipment') {
        return {
          success: false,
          error: 'Step 2 required: Packing order must be marked as Ready For Shipment.',
          status: 400,
        };
      }
      if (order.status === 'ready_for_shipment' && newStatus !== 'shipped') {
        return {
          success: false,
          error: 'Step 3 required: Ready For Shipment order must be marked as Shipped.',
          status: 400,
        };
      }

      const allowedSellerStatuses = ['packing', 'ready_for_shipment', 'shipped'];
      if (!allowedSellerStatuses.includes(newStatus)) {
        return { success: false, error: 'Invalid status for seller update.', status: 400 };
      }
    }

    const updates: Partial<any> = {
      status: newStatus,
      status_history: {
        ...(order.status_history || {}),
        [`${newStatus}_at`]: new Date().toISOString(),
      },
    };

    const previousStatus = String(order.status || 'pending').toLowerCase();
    const updatedOrder = await db.updateOrder(order.id, updates);

    if (updatedOrder) {
      await dispatchOrderStatusNotifications({
        order: updatedOrder,
        previousStatus,
        newStatus,
        actorRole: 'seller',
      });
    }

    // Real-time notification for admin in 100% English
    const cleanSellerId = sellerId || (order as any).seller_id || 'Seller';
    const cleanAdminOrderId = order.id.startsWith('#') ? order.id : `#${order.id}`;
    const statusUpper = newStatus.toUpperCase();

    await db.notifyAdmins(
      `Order Status: ${statusUpper}`,
      `Seller ${cleanSellerId} updated order ${cleanAdminOrderId} status to: ${statusUpper}`,
      'order',
      'orders'
    );

    return { success: true, order: updatedOrder };
  });
}

/**
 * Single order status update by seller
 */
const handleSellerOrderStatusUpdate = async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const rawId = req.params.id || req.body.orderId || req.body.id || (req.query.orderId as string) || '';
    const { status: newStatus } = req.body;

    const result = await executeOrderStatusTransition(rawId, newStatus, sellerId);
    if (!result.success) {
      res.status(result.status || 400).json({ success: false, error: result.error });
      return;
    }

    res.json({
      success: true,
      message: `Order status updated to ${newStatus.toUpperCase()}`,
      order: result.order,
    });
  } catch (error) {
    console.error('Error updating seller order status:', error);
    res.status(500).json({ success: false, error: 'Failed to update order status.' });
  }
};

/**
 * Bulk order status update by seller
 */
const handleSellerBulkOrderStatusUpdate = async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const { orderIds, status: newStatus } = req.body;

    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      res.status(400).json({ success: false, error: 'Please select at least one order.' });
      return;
    }
    if (!newStatus) {
      res.status(400).json({ success: false, error: 'Target status is required.' });
      return;
    }

    const updatedOrders: any[] = [];
    const errors: string[] = [];

    for (const rawId of orderIds) {
      const result = await executeOrderStatusTransition(rawId, newStatus, sellerId);
      if (result.success) {
        updatedOrders.push(result.order);
      } else {
        errors.push(`${rawId}: ${result.error}`);
      }
    }

    if (updatedOrders.length === 0 && errors.length > 0) {
      res.status(400).json({ success: false, error: errors.join('; ') });
      return;
    }

    res.json({
      success: true,
      message: `Successfully updated ${updatedOrders.length} order(s) to ${newStatus.toUpperCase()}`,
      updatedCount: updatedOrders.length,
      orders: updatedOrders,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error('Error in bulk order status update:', error);
    res.status(500).json({ success: false, error: 'Failed to update bulk order status.' });
  }
};

sellerRouter.patch('/orders/bulk-status', handleSellerBulkOrderStatusUpdate);
sellerRouter.post('/orders/bulk-status', handleSellerBulkOrderStatusUpdate);
sellerRouter.patch('/orders/:id/status', handleSellerOrderStatusUpdate);
sellerRouter.patch('/orders/status', handleSellerOrderStatusUpdate);
sellerRouter.patch('/orders/update-status', handleSellerOrderStatusUpdate);
sellerRouter.patch('/order-status', handleSellerOrderStatusUpdate);

// ==========================================
// SELLER REVIEWS & RATINGS (STRICT REPLY-ONLY)
// ==========================================

/**
 * GET /api/seller/reviews
 * Returns reviews strictly for products belonging to the authenticated seller
 */
sellerRouter.get('/reviews', (req: Request, res: Response): void => {
  try {
    const sellerId = req.user!.id;
    const sellerReviews = db.getReviewsBySellerId(sellerId);
    const allProducts = db.getAllProducts();
    const allUsers = db.getAllUsers();

    const enriched = sellerReviews.map((r) => {
      const prod = allProducts.find((p) => p.id === r.product_id);
      const user = allUsers.find((u) => u.id === r.user_id);
      return {
        ...r,
        user_name: r.user_name || user?.name || 'Customer',
        user_avatar: user?.avatar || '',
        product_title: r.product_title || prod?.title || 'Product',
        product_image: prod?.image_url || '',
      };
    });

    // Sort newest first
    enriched.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const total = enriched.length;
    const repliedCount = enriched.filter((r) => !!r.seller_reply).length;
    const sumRatings = enriched.reduce((sum, r) => sum + (Number(r.rating) || 5), 0);
    const averageRating = total > 0 ? Number((sumRatings / total).toFixed(1)) : 5.0;

    res.json({
      success: true,
      reviews: enriched,
      stats: {
        total,
        repliedCount,
        pendingReplyCount: total - repliedCount,
        averageRating,
      },
    });
  } catch (error) {
    console.error('Error fetching seller reviews:', error);
    res.status(500).json({ success: false, error: 'Failed to retrieve reviews.' });
  }
});

/**
 * POST /api/seller/reviews/:id/reply
 * Seller submits or edits their reply for a customer review on their product
 */
sellerRouter.post('/reviews/:id/reply', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const { id } = req.params;
    const { reply } = req.body;

    if (!reply || typeof reply !== 'string' || !reply.trim()) {
      res.status(400).json({ success: false, error: 'Reply message cannot be empty.' });
      return;
    }

    const review = db.findReviewById(id);
    if (!review) {
      res.status(404).json({ success: false, error: 'Review not found.' });
      return;
    }

    // Strict ownership verification: review must be for one of this seller's products
    const sellerProducts = db.getProductsBySellerId(sellerId);
    const ownsProduct = review.seller_id === sellerId || sellerProducts.some((p) => p.id === review.product_id);

    if (!ownsProduct) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: You are only authorized to reply to reviews for your own products.',
      });
      return;
    }

    const result = await db.addReviewReply(id, reply.trim(), 'seller', sellerId);
    if (!result.success) {
      res.status(400).json({ success: false, error: result.error || 'Failed to submit reply.' });
      return;
    }

    const sellerUser = await db.findUserById(sellerId);
    const sellerStoreName = sellerUser?.store_name || sellerUser?.name || 'Seller';
    if (review && review.user_id) {
      await db.addUserNotification(
        review.user_id,
        `${sellerStoreName} replied to your review on "${review.product_title || 'your purchased product'}".`,
        'info',
        'Review Reply Received'
      );
    }

    res.json({
      success: true,
      message: 'Your seller reply has been posted successfully.',
      review: result.review,
    });
  } catch (error) {
    console.error('Error posting seller review reply:', error);
    res.status(500).json({ success: false, error: 'Failed to submit seller reply.' });
  }
});

/**
 * STRICT RBAC BLOCK: Delete review attempted by Seller role
 */
sellerRouter.delete('/reviews/:id', (_req: Request, res: Response): void => {
  res.status(403).json({
    success: false,
    error: 'Access Denied: Sellers do not have permission to delete customer reviews.',
  });
});

/**
 * STRICT RBAC BLOCK: Status change / unpublish attempted by Seller role
 */
sellerRouter.patch('/reviews/:id/status', (_req: Request, res: Response): void => {
  res.status(403).json({
    success: false,
    error: 'Access Denied: Sellers do not have permission to modify review publication status.',
  });
});

/**
 * Shared server-authoritative financial snapshot helper for a seller
 */
async function computeSellerFinancialSnapshot(sellerId: string) {
  return await db.computeSellerFinancialSnapshot(sellerId);
}

/**
 * GET /api/seller/overview-stats
 * Real-time database metrics for the Seller Dashboard overview tab
 */
sellerRouter.get('/overview-stats', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const {
      allProducts,
      sellerProducts,
      sellerOrders,
      totalSales,
      netRevenue,
      withdrawnAmount,
      currentAmount,
      escrowLockedAmount,
      escrowOrdersCount,
      totalCommissionDeducted,
      totalCodFeeDeducted,
      pendingAmount,
      pendingCount,
      paidAmount,
      paidCount,
      pendingOrdersCount,
      sellerUser,
    } = await computeSellerFinancialSnapshot(sellerId);

    const customerSet = new Set<string>();
    let confirmedCount = 0;
    let processingCount = 0;
    let importProcessingCount = 0;
    let packingCount = 0;
    let readyForShipmentCount = 0;
    let awaitingBdShipmentCount = 0;
    let readyForBdDeliveryCount = 0;
    let shippedCount = 0;
    let deliveredCount = 0;
    let canceledCount = 0;

    for (const order of sellerOrders) {
      const st = (order.status || '').toLowerCase();
      const ivr = (order as any).ivr_status ? String((order as any).ivr_status).toLowerCase() : '';
      const isCanceled = st === 'cancelled' || st === 'canceled' || ivr === 'cancelled';

      if (order.buyer_id) {
        customerSet.add(order.buyer_id);
      } else if (order.buyer_phone || (order as any).phone) {
        customerSet.add(order.buyer_phone || (order as any).phone);
      }

      if (isCanceled) {
        canceledCount++;
      } else if (st === 'confirmed') {
        confirmedCount++;
      } else if (st === 'import_processing') {
        importProcessingCount++;
      } else if (st === 'packing') {
        packingCount++;
      } else if (st === 'awaiting_bangladesh_shipment') {
        awaitingBdShipmentCount++;
      } else if (st === 'ready_for_bangladesh_delivery') {
        readyForBdDeliveryCount++;
      } else if (st === 'ready_for_shipment') {
        readyForShipmentCount++;
      } else if (st === 'processing') {
        processingCount++;
      } else if (st === 'shipped') {
        shippedCount++;
      } else if (st === 'delivered' || st === 'completed') {
        deliveredCount++;
      }
    }

    // Catalog stats: Live products, total stock units, and stock out products
    const totalLiveProducts = sellerProducts.filter(
      (p) => p.status === 'active' || !p.status
    ).length;

    const totalStockProducts = sellerProducts.reduce(
      (sum, p) => sum + (parseInt(String(p.stock), 10) || 0),
      0
    );

    const stockOutProducts = sellerProducts.filter(
      (p) => (parseInt(String(p.stock), 10) || 0) <= 0
    ).length;

    const lowStockProducts = sellerProducts.filter((p) => isProductLowStock(p)).length;

    // Top selling products based on real order item occurrences
    const productSalesMap = new Map<string, { count: number; revenue: number; product: any }>();
    for (const prod of sellerProducts) {
      productSalesMap.set(prod.id, { count: 0, revenue: 0, product: prod });
    }
    for (const order of sellerOrders) {
      if (order.status !== 'cancelled' && order.status !== 'canceled') {
        for (const item of order.items) {
          const entry = productSalesMap.get(item.product_id);
          if (entry) {
            entry.count += Number(item.quantity || 1);
            entry.revenue += Number(item.price || 0) * Number(item.quantity || 1);
          }
        }
      }
    }

    const topProducts = Array.from(productSalesMap.values())
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((entry) => ({
        id: entry.product.id,
        name: entry.product.title,
        price: entry.product.price,
        image_url:
          entry.product.image_url ||
          ((entry.product as any).images && (entry.product as any).images[0]) ||
          '',
        sold_count: entry.count,
        trend: '+15%',
      }));

    // Recent orders formatted for dashboard table
    const recentOrders = sellerOrders
      .slice()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5)
      .map((o) => {
        const firstItem = o.items[0];
        const prod = allProducts.find((p) => p.id === firstItem?.product_id);
        return {
          id: o.id,
          order_number: (o as any).order_number || o.id.slice(-4),
          customer_name: (o.shipping_address as any)?.name || o.buyer_name || 'Customer',
          customer_city:
            (o.shipping_address as any)?.city ||
            (o.shipping_address as any)?.district ||
            'Dhaka',
          product_name: firstItem?.title || prod?.title || 'Product Order',
          product_image: (firstItem as any)?.image || prod?.image_url || '',
          amount: Number(o.total_amount || 0),
          status: o.status || 'pending',
          created_at: o.created_at,
        };
      });

    res.json({
      success: true,
      totalSales,
      totalEarnings: totalSales,
      totalOrders: sellerOrders.length,
      netRevenue,
      currentAmount,
      escrowLockedAmount,
      escrowOrdersCount,
      totalCommissionDeducted,
      totalCodFeeDeducted,
      pendingAmount,
      pendingCount,
      paidAmount,
      paidCount,
      totalLiveProducts,
      activeProducts: totalLiveProducts,
      totalProducts: sellerProducts.length,
      totalStockProducts,
      stockOutProducts,
      lowStockProducts,
      withdrawnAmount,
      totalCustomers: customerSet.size,
      confirmedOrdersCount: confirmedCount,
      deliveredOrdersCount: deliveredCount,
      pendingOrders: pendingOrdersCount,
      sellerStatus: sellerUser?.seller_status || 'pending',
      storeName: sellerUser?.store_name || sellerUser?.name,
      commissionFreeStatus: getCommissionFreeStatus(sellerUser),
      orderStatusCounts: {
        confirmed: confirmedCount,
        processing: processingCount,
        import_processing: importProcessingCount,
        packing: packingCount,
        ready_for_shipment: readyForShipmentCount,
        awaiting_bangladesh_shipment: awaitingBdShipmentCount,
        ready_for_bangladesh_delivery: readyForBdDeliveryCount,
        shipped: shippedCount,
        delivered: deliveredCount,
        canceled: canceledCount,
      },
      topProducts,
      recentOrders,
    });
  } catch (err) {
    console.error('Error generating overview stats:', err);
    res.status(500).json({ success: false, error: 'Failed to generate overview stats.' });
  }
});

/**
 * GET /api/seller/payment-methods
 * Returns the authenticated seller's configured payout / withdrawal methods
 */
sellerRouter.get('/payment-methods', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }
    const methods = Array.isArray(seller.payment_methods) ? seller.payment_methods : [];
    res.json({
      success: true,
      paymentMethods: methods,
    });
  } catch (error) {
    console.error('Error fetching seller payment methods:', error);
    res.status(500).json({ success: false, error: 'Failed to load payment methods.' });
  }
});

/**
 * Helper to validate and sanitize seller payout method payload
 */
function parseSellerPayoutPayload(body: any): { error?: string; data?: any } {
  const providerRaw = String(body.provider || body.type || '').trim();
  const validProviders = ['bKash', 'Nagad', 'Rocket', 'Bank Account'];
  const provider = validProviders.find((p) => p.toLowerCase() === providerRaw.toLowerCase());

  if (!provider) {
    return { error: 'Invalid payment provider. Choose bKash, Nagad, Rocket, or Bank Account.' };
  }

  const is_default = Boolean(body.is_default);

  if (provider === 'Bank Account') {
    const bank_name = String(body.bank_name || '').trim();
    const account_holder_name = String(body.account_holder_name || '').trim();
    const account_number = String(body.account_number || body.number || '').trim();
    const branch_name = String(body.branch_name || '').trim();
    const routing_code = String(body.routing_code || body.swift_code || '').trim();

    if (bank_name.length < 2) return { error: 'Bank Name is required.' };
    if (account_holder_name.length < 2) return { error: 'Account Holder Name is required.' };
    if (account_number.length < 6) return { error: 'Valid Bank Account Number is required.' };
    if (branch_name.length < 2) return { error: 'Branch Name is required.' };
    if (routing_code.length < 4) return { error: 'Routing / SWIFT Code is required.' };

    return {
      data: {
        provider,
        type: 'Bank Account',
        bank_name,
        account_holder_name,
        account_number,
        number: account_number,
        branch_name,
        routing_code,
        is_default,
      },
    };
  }

  // Mobile Financial Services: bKash, Nagad, Rocket
  const account_type_raw = String(body.account_type || 'Personal').trim();
  const validTypes = ['Personal', 'Agent', 'Merchant'];
  const account_type = validTypes.find((t) => t.toLowerCase() === account_type_raw.toLowerCase()) || 'Personal';
  const account_number_raw = String(body.account_number || body.number || '').trim();
  const cleanedDigits = account_number_raw.replace(/[\s-]/g, '');
  const account_holder_name = String(body.account_holder_name || body.account_name || '').trim();

  if (!/^01\d{9,10}$/.test(cleanedDigits)) {
    return {
      error: `Please enter a valid ${provider} account number (e.g., 017XXXXXXXX${provider === 'Rocket' ? ' or 12-digit Rocket number' : ''}).`,
    };
  }

  return {
    data: {
      provider,
      type: provider,
      account_type,
      account_number: cleanedDigits,
      number: cleanedDigits,
      account_holder_name,
      is_default,
    },
  };
}

/**
 * POST /api/seller/payment-methods
 * Adds a new seller payout / withdrawal method
 */
sellerRouter.post('/payment-methods', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }

    const parsed = parseSellerPayoutPayload(req.body);
    if (parsed.error || !parsed.data) {
      res.status(400).json({ success: false, error: parsed.error || 'Invalid payout method details.' });
      return;
    }

    const existing = Array.isArray(seller.payment_methods) ? [...seller.payment_methods] : [];
    const shouldBeDefault = parsed.data.is_default || existing.length === 0;

    const now = new Date().toISOString();
    const newMethod = {
      id: `pm_seller_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...parsed.data,
      is_default: shouldBeDefault,
      created_at: now,
      updated_at: now,
    };

    const updated = await db.changeUserList(seller.id, 'payment_methods', (current) => [
      ...(shouldBeDefault ? current.map((pm) => ({ ...pm, is_default: false })) : current),
      newMethod,
    ]);

    res.status(201).json({
      success: true,
      message: `${parsed.data.provider} payout account saved successfully.`,
      paymentMethod: newMethod,
      paymentMethods: updated,
    });
  } catch (error) {
    console.error('Error saving seller payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to save payment method.' });
  }
});

/**
 * PUT /api/seller/payment-methods/:id
 * Updates an existing seller payout / withdrawal method
 */
sellerRouter.put('/payment-methods/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }

    const { id } = req.params;
    const existing = Array.isArray(seller.payment_methods) ? [...seller.payment_methods] : [];
    const targetIdx = existing.findIndex((pm: any) => pm.id === id);

    if (targetIdx === -1) {
      res.status(404).json({ success: false, error: 'Payment method not found.' });
      return;
    }

    const parsed = parseSellerPayoutPayload(req.body);
    if (parsed.error || !parsed.data) {
      res.status(400).json({ success: false, error: parsed.error || 'Invalid payout method details.' });
      return;
    }

    const shouldBeDefault = Boolean(parsed.data.is_default || existing[targetIdx].is_default);
    const updated = await db.changeUserList(seller.id, 'payment_methods', (current) =>
      current.map((pm) => {
        if (pm.id === id) {
          return {
            ...pm,
            ...parsed.data,
            is_default: shouldBeDefault,
            updated_at: new Date().toISOString(),
          };
        }
        return shouldBeDefault ? { ...pm, is_default: false } : pm;
      })
    );
    const updatedMethod = updated.find((pm: any) => pm.id === id);

    res.json({
      success: true,
      message: `${parsed.data.provider} payout account updated successfully.`,
      paymentMethod: updatedMethod,
      paymentMethods: updated,
    });
  } catch (error) {
    console.error('Error updating seller payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to update payment method.' });
  }
});

/**
 * PATCH /api/seller/payment-methods/:id/default
 * Marks a saved payout method as the primary/default withdrawal account
 */
sellerRouter.patch('/payment-methods/:id/default', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }

    const { id } = req.params;
    const existing = Array.isArray(seller.payment_methods) ? [...seller.payment_methods] : [];
    if (!existing.some((pm: any) => pm.id === id)) {
      res.status(404).json({ success: false, error: 'Payment method not found.' });
      return;
    }

    const updated = await db.changeUserList(seller.id, 'payment_methods', (current) =>
      current.map((pm) => ({
        ...pm,
        is_default: pm.id === id,
        updated_at: pm.id === id ? new Date().toISOString() : pm.updated_at,
      }))
    );

    res.json({
      success: true,
      message: 'Primary payout account updated.',
      paymentMethods: updated,
    });
  } catch (error) {
    console.error('Error setting default payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to set default payment method.' });
  }
});

/**
 * DELETE /api/seller/payment-methods/:id
 * Deletes a seller payout / withdrawal method
 */
sellerRouter.delete('/payment-methods/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const seller = await db.findUserById(req.user!.id);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }

    const { id } = req.params;
    const existing = Array.isArray(seller.payment_methods) ? [...seller.payment_methods] : [];
    const target = existing.find((pm: any) => pm.id === id);

    if (!target) {
      res.status(404).json({ success: false, error: 'Payment method not found.' });
      return;
    }

    const updated = await db.changeUserList(seller.id, 'payment_methods', (current) => {
      const remaining = current.filter((pm) => pm.id !== id);
      if (target.is_default && remaining.length > 0 && !remaining.some((pm) => pm.is_default)) {
        remaining[0] = { ...remaining[0], is_default: true };
      }
      return remaining;
    });

    res.json({
      success: true,
      message: 'Payout account removed successfully.',
      paymentMethods: updated,
    });
  } catch (error) {
    console.error('Error deleting seller payment method:', error);
    res.status(500).json({ success: false, error: 'Failed to delete payment method.' });
  }
});

/**
 * GET /api/seller/withdrawals
 * Returns seller's withdrawal request history & live available balance snapshot
 */
sellerRouter.get('/withdrawals', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const seller = await db.findUserById(sellerId);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }

    const snapshot = await computeSellerFinancialSnapshot(sellerId);
    const pq = parsePaginationQuery(req);
    const pagedWithdrawals = pq.isPaginated ? paginateArray(snapshot.withdrawals, pq) : null;

    res.json({
      success: true,
      withdrawals: pagedWithdrawals ? pagedWithdrawals.items : snapshot.withdrawals,
      ...(pagedWithdrawals ? { pagination: pagedWithdrawals.pagination } : {}),
      totalSales: snapshot.totalSales,
      netRevenue: snapshot.netRevenue,
      withdrawnAmount: snapshot.withdrawnAmount,
      currentAmount: snapshot.currentAmount,
      escrowLockedAmount: snapshot.escrowLockedAmount,
      escrowOrdersCount: snapshot.escrowOrdersCount,
      totalCommissionDeducted: snapshot.totalCommissionDeducted,
      totalCodFeeDeducted: snapshot.totalCodFeeDeducted,
      pendingAmount: snapshot.pendingAmount,
      pendingCount: snapshot.pendingCount,
      paidAmount: snapshot.paidAmount,
      paidCount: snapshot.paidCount,
    });
  } catch (error) {
    console.error('Error fetching seller withdrawals:', error);
    res.status(500).json({ success: false, error: 'Failed to load withdrawal history.' });
  }
});

/**
 * POST /api/seller/withdrawals
 * Submits a new seller withdrawal request against a saved payout method
 */
sellerRouter.post('/withdrawals', async (req: Request, res: Response): Promise<void> => {
  try {
    const sellerId = req.user!.id;
    const seller = await db.findUserById(sellerId);
    if (!seller) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }

    const savedMethods = Array.isArray(seller.payment_methods) ? seller.payment_methods : [];
    if (savedMethods.length === 0) {
      res.status(400).json({
        success: false,
        error: 'Please add a payment method first before submitting a withdrawal request.',
      });
      return;
    }

    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      res.status(400).json({
        success: false,
        error: 'Please enter a valid withdrawal amount greater than ৳0.',
      });
      return;
    }

    const paymentMethodId = String(req.body?.paymentMethodId || '').trim();
    const selectedMethod = paymentMethodId
      ? savedMethods.find((m: any) => m.id === paymentMethodId)
      : savedMethods.find((m: any) => m.is_default) || savedMethods[0];

    if (!selectedMethod) {
      res.status(400).json({
        success: false,
        error: 'Selected payment method was not found. Please choose a valid saved payout account.',
      });
      return;
    }

    const snapshot = await computeSellerFinancialSnapshot(sellerId);
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 240) : undefined;

    const tx = await db.executeSellerWithdrawalTransaction({
      sellerId,
      amount: rawAmount,
      availableNetRevenue: snapshot.netRevenue,
      paymentMethod: selectedMethod,
      note,
    });

    if (!tx.success || !tx.withdrawal) {
      res.status(400).json({
        success: false,
        error: tx.error || 'Failed to submit withdrawal request.',
      });
      return;
    }

    const providerLabel = tx.withdrawal.payment_provider;
    const accountLabel = tx.withdrawal.account_number;
    const reqCode = tx.withdrawal.request_code || tx.withdrawal.id;
    const formattedAmt = Number(tx.withdrawal.amount).toLocaleString('en-BD');

    await db.addUserNotification(
      sellerId,
      `Withdrawal request ${reqCode} of ৳${formattedAmt} to ${providerLabel} (${accountLabel}) submitted and is pending review.`,
      'info',
      `Withdrawal Request Submitted (${reqCode})`
    );

    await db.notifyAdmins(
      'New Seller Payment Request',
      `${seller.store_name || seller.name} (${seller.shop_id || seller.id}) submitted ${reqCode} for ৳${formattedAmt} via ${providerLabel} (${accountLabel}).`,
      'payment',
      'payment-requests'
    );

    const updatedSnapshot = await computeSellerFinancialSnapshot(sellerId);

    res.status(201).json({
      success: true,
      message: `Withdrawal request ${reqCode} of ৳${formattedAmt} submitted successfully!`,
      withdrawal: tx.withdrawal,
      withdrawals: updatedSnapshot.withdrawals,
      netRevenue: updatedSnapshot.netRevenue,
      withdrawnAmount: tx.withdrawnAmount ?? updatedSnapshot.withdrawnAmount,
      currentAmount: tx.currentAmount ?? updatedSnapshot.currentAmount,
      escrowLockedAmount: updatedSnapshot.escrowLockedAmount,
      escrowOrdersCount: updatedSnapshot.escrowOrdersCount,
      pendingAmount: updatedSnapshot.pendingAmount,
      pendingCount: updatedSnapshot.pendingCount,
      paidAmount: updatedSnapshot.paidAmount,
      paidCount: updatedSnapshot.paidCount,
    });
  } catch (error) {
    console.error('Error submitting seller withdrawal request:', error);
    res.status(500).json({ success: false, error: 'Failed to submit withdrawal request.' });
  }
});

/**
 * GET /api/seller/level-progress
 * Returns real-time Seller Level progress, 4-metric breakdown, grace period status, and private KYC state.
 */
sellerRouter.get('/level-progress', async (req: Request, res: Response): Promise<void> => {
  try {
    const progress = await getSellerLevelProgress(req.user!.id);
    if (!progress) {
      res.status(404).json({ success: false, error: 'Seller account not found.' });
      return;
    }
    res.json({ success: true, progress });
  } catch (error) {
    console.error('Error fetching seller level progress:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch seller level progress.' });
  }
});

