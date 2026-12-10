import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import {
  UploadScope,
  ImageValidationError,
  prepareUploadedImage,
  persistPreparedUpload,
} from '../app/Services/imageOptimizationService';

export const uploadRouter = Router();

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

function isPotentiallyImageMime(mimetype: string): boolean {
  const mime = String(mimetype || '').trim().toLowerCase();
  if (!mime) return true;
  if (mime.startsWith('image/')) return true;
  return mime === 'application/octet-stream' || mime === 'binary/octet-stream';
}

// Configure multer with memory storage (unlimited image fileSize; magic-byte & Sharp validation before writing to ephemeral staging)
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    if (!isPotentiallyImageMime(file.mimetype)) {
      return cb(new Error('INVALID_MIME_TYPE'));
    }
    cb(null, true);
  },
});

const feedImageUpload = multer({
  storage,
  limits: {
    files: 8,
  },
  fileFilter: (_req, file, cb) => {
    if (!isPotentiallyImageMime(file.mimetype)) {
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
 * Unified automatic upload endpoint for all non-KYC images of any size or image format:
 * Products, Profiles (avatar/cover), Shop logos/banners, Hero/Category/Coupon banners, Groups, Reviews, Tickets, Blog.
 * Converts to AVIF + WebP without keeping any original backup file.
 */
uploadRouter.post(
  '/image',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only image files are permitted.',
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
      const prepared = await prepareUploadedImage({
        buffer: file.buffer,
        reportedMime: file.mimetype,
        originalName: file.originalname,
        scope,
      });

      const persisted = await persistPreparedUpload({
        prepared,
        scope,
        prefix: scope,
      });

      res.json({
        success: true,
        url: persisted.hostedUrl,
        filename: persisted.filename,
        originalName: path.basename(file.originalname),
        size: persisted.size,
        mimeType: persisted.mimeType,
        scope,
        optimizationStatus: persisted.asset.status,
        storage: 'server_secure_storage',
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
 * Validates and converts category icon / promo banner strictly to AVIF/WebP (no original kept)
 */
uploadRouter.post(
  '/category-asset',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only image files are permitted.',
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

      const prepared = await prepareUploadedImage({
        buffer: file.buffer,
        reportedMime: file.mimetype,
        originalName: file.originalname,
        scope: 'categories',
      });

      const safePrefix = assetType === 'banner' ? 'category-banner' : 'category-icon';
      const persisted = await persistPreparedUpload({
        prepared,
        scope: 'categories',
        prefix: safePrefix,
      });

      res.json({
        success: true,
        url: persisted.hostedUrl,
        filename: persisted.filename,
        originalName: path.basename(file.originalname),
        size: persisted.size,
        mimeType: persisted.mimeType,
        assetType,
        optimizationStatus: persisted.asset.status,
        storage: 'server_secure_storage',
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
 * Validates and converts Brand Logo / Brand Banner strictly to AVIF/WebP (or sanitized SVG), no original kept
 */
uploadRouter.post(
  '/brand-asset',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only image files are permitted.',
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

      const prepared = await prepareUploadedImage({
        buffer: file.buffer,
        reportedMime: file.mimetype,
        originalName: file.originalname,
        scope: 'brands',
      });

      const safePrefix = assetType === 'banner' ? 'brand-banner' : 'brand-logo';
      const persisted = await persistPreparedUpload({
        prepared,
        scope: 'brands',
        prefix: safePrefix,
      });

      res.json({
        success: true,
        url: persisted.hostedUrl,
        filename: persisted.filename,
        originalName: path.basename(file.originalname),
        size: persisted.size,
        mimeType: persisted.mimeType,
        assetType,
        optimizationStatus: persisted.asset.status,
        storage: 'server_secure_storage',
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
 * Validates and converts Special Offer Creative Banner strictly to AVIF/WebP (no original kept)
 */
uploadRouter.post(
  '/offer-asset',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, async (err: any) => {
      if (err) {
        if (err.message === 'INVALID_MIME_TYPE') {
          res.status(400).json({
            success: false,
            error: 'Invalid file format. Only image files are permitted.',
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

      const prepared = await prepareUploadedImage({
        buffer: file.buffer,
        reportedMime: file.mimetype,
        originalName: file.originalname,
        scope: 'offers',
      });

      const persisted = await persistPreparedUpload({
        prepared,
        scope: 'offers',
        prefix: 'offer-banner',
      });

      res.json({
        success: true,
        url: persisted.hostedUrl,
        filename: persisted.filename,
        originalName: path.basename(file.originalname),
        size: persisted.size,
        mimeType: persisted.mimeType,
        optimizationStatus: persisted.asset.status,
        storage: 'server_secure_storage',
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
 * Accepts images of any file size (MB) and any valid image format for Market Feed posts,
 * converting every uploaded image through Sharp AVIF + WebP optimization with zero original backup.
 */
uploadRouter.post(
  '/feed-assets',
  (req: Request, res: Response, next: NextFunction) => {
    feedImageUpload.array('files', 8)(req, res, (err: any) => {
      if (err) {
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
            error: 'Only image files are allowed. Videos and other files are not permitted.',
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

      const preparedFiles = [];
      for (const file of files) {
        const prepared = await prepareUploadedImage({
          buffer: file.buffer,
          reportedMime: file.mimetype,
          originalName: file.originalname,
          scope: 'feed',
        });
        preparedFiles.push(prepared);
      }

      const urls: string[] = [];
      for (const prepared of preparedFiles) {
        const persisted = await persistPreparedUpload({
          prepared,
          scope: 'feed',
          prefix: 'feed-img',
        });
        urls.push(persisted.hostedUrl);
      }

      res.json({
        success: true,
        urls,
        count: urls.length,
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
      console.error('[UploadRouter] Feed image upload failed:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error while saving feed images.',
      });
    }
  }
);
