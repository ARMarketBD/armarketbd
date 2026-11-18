import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  RASTER_IMAGE_MIME_TYPES,
  IMAGE_EXTENSION_MAP,
  UploadScope,
  ensureScopeDir,
  validateImageMagicBytes,
  registerAndEnqueueImage,
} from '../services/imageOptimizationService';

export const uploadRouter = Router();

const categoriesUploadDir = ensureScopeDir('categories');
const brandsUploadDir = ensureScopeDir('brands');
const offersUploadDir = ensureScopeDir('offers');
const feedUploadDir = ensureScopeDir('feed');

const ALLOWED_UPLOAD_SCOPES = new Set<UploadScope>([
  'categories',
  'brands',
  'offers',
  'feed',
  'products',
  'profiles',
  'banners',
  'groups',
  'coupons',
  'tickets',
  'reviews',
  'blog',
  'general',
]);

// Configure multer with memory storage so we strictly validate magic bytes & buffer before writing to disk
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB ceiling for high-quality original uploads
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      return cb(new Error('INVALID_MIME_TYPE'));
    }
    cb(null, true);
  },
});

const feedImageUpload = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 8,
  },
  fileFilter: (_req, file, cb) => {
    if (!RASTER_IMAGE_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      return cb(new Error('INVALID_FEED_IMAGE_TYPE'));
    }
    cb(null, true);
  },
});

function resolveScopeFromRequest(req: Request): UploadScope {
  const raw = String(req.query.scope || req.body?.scope || 'general')
    .trim()
    .toLowerCase() as UploadScope;
  return ALLOWED_UPLOAD_SCOPES.has(raw) ? raw : 'general';
}

/**
 * POST /api/upload/image
 * Unified automatic upload endpoint for all non-KYC images:
 * Products, Profiles (avatar/cover), Shop logos/banners, Hero/Category/Coupon banners, Groups, Reviews, Tickets.
 * Supports JPG, JPEG, PNG, WebP, AVIF, GIF (animated), and SVG (kept as sanitized SVG).
 */
uploadRouter.post(
  '/image',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'File size exceeds maximum allowed server limit of 10MB.',
          });
          return;
        }
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only JPG, JPEG, PNG, WEBP, AVIF, GIF, and SVG formats are permitted.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: err.message || 'File upload parsing failed.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: 'No image file was provided in the upload request.',
        });
        return;
      }

      const scope = resolveScopeFromRequest(req);
      const mimetype = file.mimetype.toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimetype)) {
        res.status(400).json({
          success: false,
          error: `MIME type "${mimetype}" is not permitted.`,
        });
        return;
      }

      // Allow SVG for logos/icons/general/categories/brands, keep raster-only for feed
      if (scope === 'feed' && mimetype === 'image/svg+xml') {
        res.status(400).json({
          success: false,
          error: 'SVG files are not permitted in Market Feed posts.',
        });
        return;
      }

      if (!validateImageMagicBytes(file.buffer, mimetype)) {
        res.status(400).json({
          success: false,
          error: 'File signature verification failed or unsafe content detected in the image payload.',
        });
        return;
      }

      const targetDir = ensureScopeDir(scope);
      const ext = IMAGE_EXTENSION_MAP[mimetype] || path.extname(file.originalname).toLowerCase() || '.png';
      const randomToken = crypto.randomBytes(8).toString('hex');
      const safeFilename = `${scope}-${Date.now()}-${randomToken}${ext}`;
      const targetPath = path.join(targetDir, safeFilename);

      await fs.promises.writeFile(targetPath, file.buffer);
      const hostedUrl = `/uploads/${scope}/${safeFilename}`;

      // Register original & enqueue background Sharp AVIF + WebP optimization (non-blocking)
      const asset = await registerAndEnqueueImage({
        publicUrl: hostedUrl,
        absolutePath: targetPath,
        buffer: file.buffer,
        mimeType: mimetype,
      });

      res.json({
        success: true,
        url: hostedUrl,
        filename: safeFilename,
        originalName: path.basename(file.originalname),
        size: file.size,
        mimeType: mimetype,
        scope,
        optimizationStatus: asset.status,
        storage: 'server_secure_storage',
        uploadedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[UploadRouter] Unified image upload failed:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error while saving uploaded image. Please try again.',
      });
    }
  }
);

/**
 * POST /api/upload/category-asset
 * Strictly validates, saves, and enqueues category icon / promo banner for Sharp optimization
 */
uploadRouter.post(
  '/category-asset',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'File size exceeds maximum allowed server limit of 10MB.',
          });
          return;
        }
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only PNG, JPG, JPEG, WEBP, AVIF, and SVG formats are permitted.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: err.message || 'File upload parsing failed.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: 'No file was provided in the upload request.',
        });
        return;
      }

      const rawType = (req.body.assetType || 'icon').toString().toLowerCase();
      const assetType: 'icon' | 'banner' = rawType === 'banner' ? 'banner' : 'icon';

      const mimetype = file.mimetype.toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimetype)) {
        res.status(400).json({
          success: false,
          error: `MIME type "${mimetype}" is not permitted. Allowed types: PNG, JPG, JPEG, WEBP, AVIF, SVG.`,
        });
        return;
      }

      const maxIconBytes = 2 * 1024 * 1024;
      const maxBannerBytes = 5 * 1024 * 1024;

      if (assetType === 'icon' && file.size > maxIconBytes) {
        const selectedMb = (file.size / (1024 * 1024)).toFixed(2);
        res.status(400).json({
          success: false,
          error: `Category Icon exceeds the 2MB size limit (Selected size: ${selectedMb} MB). Please choose a smaller image.`,
        });
        return;
      }
      if (assetType === 'banner' && file.size > maxBannerBytes) {
        const selectedMb = (file.size / (1024 * 1024)).toFixed(2);
        res.status(400).json({
          success: false,
          error: `Promo Banner exceeds the 5MB size limit (Selected size: ${selectedMb} MB). Please choose a smaller image.`,
        });
        return;
      }

      if (!validateImageMagicBytes(file.buffer, mimetype)) {
        res.status(400).json({
          success: false,
          error: 'File signature verification failed or dangerous content detected in the image payload.',
        });
        return;
      }

      const ext = IMAGE_EXTENSION_MAP[mimetype] || path.extname(file.originalname).toLowerCase() || '.png';
      const safePrefix = assetType === 'banner' ? 'category-banner' : 'category-icon';
      const randomToken = crypto.randomBytes(8).toString('hex');
      const safeFilename = `${safePrefix}-${Date.now()}-${randomToken}${ext}`;
      const targetPath = path.join(categoriesUploadDir, safeFilename);

      await fs.promises.writeFile(targetPath, file.buffer);
      const hostedUrl = `/uploads/categories/${safeFilename}`;

      const asset = await registerAndEnqueueImage({
        publicUrl: hostedUrl,
        absolutePath: targetPath,
        buffer: file.buffer,
        mimeType: mimetype,
      });

      res.json({
        success: true,
        url: hostedUrl,
        filename: safeFilename,
        originalName: path.basename(file.originalname),
        size: file.size,
        mimeType: mimetype,
        assetType,
        optimizationStatus: asset.status,
        storage: 'server_secure_storage',
        uploadedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[UploadRouter] Category asset upload failed:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error while saving uploaded asset. Please try again.',
      });
    }
  }
);

/**
 * POST /api/upload/brand-asset
 * Strictly validates, saves, and enqueues Brand Logo / Brand Banner for Sharp optimization
 */
uploadRouter.post(
  '/brand-asset',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'File size exceeds maximum allowed server limit of 10MB.',
          });
          return;
        }
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only PNG, JPG, JPEG, WEBP, AVIF, and SVG formats are permitted.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: err.message || 'File upload parsing failed.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: 'No file was provided in the upload request.',
        });
        return;
      }

      const rawType = (req.body.assetType || 'logo').toString().toLowerCase();
      const assetType: 'logo' | 'banner' = rawType === 'banner' ? 'banner' : 'logo';

      const mimetype = file.mimetype.toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimetype)) {
        res.status(400).json({
          success: false,
          error: `MIME type "${mimetype}" is not permitted. Allowed types: PNG, JPG, JPEG, WEBP, AVIF, SVG.`,
        });
        return;
      }

      const maxLogoBytes = 2 * 1024 * 1024;
      const maxBannerBytes = 5 * 1024 * 1024;

      if (assetType === 'logo' && file.size > maxLogoBytes) {
        const selectedMb = (file.size / (1024 * 1024)).toFixed(2);
        res.status(400).json({
          success: false,
          error: `Brand Logo exceeds the 2MB size limit (Selected size: ${selectedMb} MB). Please choose a smaller image.`,
        });
        return;
      }
      if (assetType === 'banner' && file.size > maxBannerBytes) {
        const selectedMb = (file.size / (1024 * 1024)).toFixed(2);
        res.status(400).json({
          success: false,
          error: `Brand Banner exceeds the 5MB size limit (Selected size: ${selectedMb} MB). Please choose a smaller image.`,
        });
        return;
      }

      if (!validateImageMagicBytes(file.buffer, mimetype)) {
        res.status(400).json({
          success: false,
          error: 'File signature verification failed or dangerous content detected in the image payload.',
        });
        return;
      }

      const ext = IMAGE_EXTENSION_MAP[mimetype] || path.extname(file.originalname).toLowerCase() || '.png';
      const safePrefix = assetType === 'banner' ? 'brand-banner' : 'brand-logo';
      const randomToken = crypto.randomBytes(8).toString('hex');
      const safeFilename = `${safePrefix}-${Date.now()}-${randomToken}${ext}`;
      const targetPath = path.join(brandsUploadDir, safeFilename);

      await fs.promises.writeFile(targetPath, file.buffer);
      const hostedUrl = `/uploads/brands/${safeFilename}`;

      const asset = await registerAndEnqueueImage({
        publicUrl: hostedUrl,
        absolutePath: targetPath,
        buffer: file.buffer,
        mimeType: mimetype,
      });

      res.json({
        success: true,
        url: hostedUrl,
        filename: safeFilename,
        originalName: path.basename(file.originalname),
        size: file.size,
        mimeType: mimetype,
        assetType,
        optimizationStatus: asset.status,
        storage: 'server_secure_storage',
        uploadedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[UploadRouter] Brand asset upload failed:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error while saving uploaded brand asset. Please try again.',
      });
    }
  }
);

/**
 * POST /api/upload/offer-asset
 * Strictly validates, saves, and enqueues Special Offer Creative Banner for Sharp optimization
 */
uploadRouter.post(
  '/offer-asset',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, async (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'File size exceeds maximum allowed server limit of 10MB.',
          });
          return;
        }
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only PNG, JPG, JPEG, WEBP, AVIF, and SVG formats are permitted.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: `Upload processing error: ${err.message || 'Unknown multer error'}`,
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          success: false,
          error: 'No image file was received. Please select a valid creative banner file.',
        });
        return;
      }

      const mimetype = file.mimetype.toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimetype)) {
        res.status(400).json({
          success: false,
          error: 'Only PNG, JPG, JPEG, WEBP, AVIF, and SVG formats are permitted.',
        });
        return;
      }

      const maxOfferBytes = 5 * 1024 * 1024;
      if (file.size > maxOfferBytes) {
        const mb = (file.size / (1024 * 1024)).toFixed(2);
        res.status(400).json({
          success: false,
          error: `Banner image size cannot exceed 5MB (Selected: ${mb} MB).`,
        });
        return;
      }

      if (!validateImageMagicBytes(file.buffer, mimetype)) {
        res.status(400).json({
          success: false,
          error: 'File signature verification failed or dangerous content detected in the image payload.',
        });
        return;
      }

      const ext = IMAGE_EXTENSION_MAP[mimetype] || path.extname(file.originalname).toLowerCase() || '.jpg';
      const randomToken = crypto.randomBytes(8).toString('hex');
      const safeFilename = `offer-banner-${Date.now()}-${randomToken}${ext}`;
      const targetPath = path.join(offersUploadDir, safeFilename);

      await fs.promises.writeFile(targetPath, file.buffer);
      const hostedUrl = `/uploads/offers/${safeFilename}`;

      const asset = await registerAndEnqueueImage({
        publicUrl: hostedUrl,
        absolutePath: targetPath,
        buffer: file.buffer,
        mimeType: mimetype,
      });

      res.json({
        success: true,
        url: hostedUrl,
        filename: safeFilename,
        originalName: path.basename(file.originalname),
        size: file.size,
        mimeType: mimetype,
        optimizationStatus: asset.status,
        storage: 'server_secure_storage',
        uploadedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[UploadRouter] Special offer asset upload failed:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error while saving special offer asset. Please try again.',
      });
    }
  }
);

/**
 * POST /api/upload/feed-assets
 * Strictly validates, saves, and enqueues multiple raster images (PNG, JPG, JPEG, WEBP, AVIF, GIF) for Market Feed posts.
 */
uploadRouter.post(
  '/feed-assets',
  (req: Request, res: Response, next: NextFunction) => {
    feedImageUpload.array('files', 8)(req, res, (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'Each image must be 8MB or smaller.',
          });
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          res.status(400).json({
            success: false,
            error: 'You can upload up to 8 images per post.',
          });
          return;
        }
        if (err.message === 'INVALID_FEED_IMAGE_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Only image files (PNG, JPG, JPEG, WEBP, AVIF, GIF) are allowed. Videos and other files are not permitted.',
          });
          return;
        }
        res.status(400).json({
          success: false,
          error: err.message || 'Image upload failed.',
        });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response): Promise<void> => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      if (!files.length) {
        res.status(400).json({
          success: false,
          error: 'No image files were provided.',
        });
        return;
      }

      const urls: string[] = [];
      for (const file of files) {
        const mimetype = file.mimetype.toLowerCase();
        if (!RASTER_IMAGE_MIME_TYPES.has(mimetype)) {
          res.status(400).json({
            success: false,
            error: 'Only PNG, JPG, JPEG, WEBP, AVIF, and GIF images are allowed.',
          });
          return;
        }

        if (!validateImageMagicBytes(file.buffer, mimetype)) {
          res.status(400).json({
            success: false,
            error: 'Invalid or corrupted image file signature detected.',
          });
          return;
        }

        const ext = IMAGE_EXTENSION_MAP[mimetype] || '.jpg';
        const randomToken = crypto.randomBytes(8).toString('hex');
        const safeFilename = `feed-img-${Date.now()}-${randomToken}${ext}`;
        const targetPath = path.join(feedUploadDir, safeFilename);
        await fs.promises.writeFile(targetPath, file.buffer);
        const hostedUrl = `/uploads/feed/${safeFilename}`;

        await registerAndEnqueueImage({
          publicUrl: hostedUrl,
          absolutePath: targetPath,
          buffer: file.buffer,
          mimeType: mimetype,
        });

        urls.push(hostedUrl);
      }

      res.json({
        success: true,
        urls,
        count: urls.length,
        uploadedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      console.error('[UploadRouter] Feed image upload failed:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error while saving feed images.',
      });
    }
  }
);
