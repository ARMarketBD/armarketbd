import { Router, Request, Response } from 'express';
import fs from 'fs';
import { authMiddleware } from '../app/Http/Middleware/security';
import {
  buildPrivateKycUrl,
  canUserAccessKycDocument,
  getKycDocumentById,
  resolvePrivateKycPath,
  waitForKycDocumentReady,
} from '../app/Services/kycImageService';

export const kycDocumentRouter = Router();

kycDocumentRouter.use(authMiddleware);

/**
 * GET /api/kyc/documents/:docId/status
 * Returns background processing readiness for a private KYC document.
 * Restricted strictly to Super Admin, Admin, Verification Staff, or the owning Seller.
 */
kycDocumentRouter.get('/documents/:docId/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const docId = String(req.params.docId || '').trim();
    const doc = await getKycDocumentById(docId);

    if (!doc) {
      res.status(404).json({ success: false, error: 'KYC document not found.' });
      return;
    }

    if (!canUserAccessKycDocument(req.user, doc)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: You do not have permission to view this KYC document.',
      });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      docId: doc.id,
      status: doc.status,
      url: buildPrivateKycUrl(doc.id, 'full'),
      thumbUrl: buildPrivateKycUrl(doc.id, 'thumb'),
      format: 'avif',
      quality: doc.quality,
      width: doc.width,
      height: doc.height,
      size: doc.size_bytes,
      thumbSize: doc.thumb_size_bytes,
      error: doc.error_message || null,
    });
  } catch (err) {
    console.error('Error checking KYC document status:', err);
    res.status(500).json({ success: false, error: 'Failed to retrieve KYC document status.' });
  }
});

/**
 * GET /api/kyc/documents/:docId/image
 * Streams private KYC AVIF (primary) or WebP (fallback) image after strict RBAC validation.
 * Supports ?variant=thumb for Admin list thumbnails and ?variant=full for audit/zoom inspection.
 */
kycDocumentRouter.get('/documents/:docId/image', async (req: Request, res: Response): Promise<void> => {
  try {
    const docId = String(req.params.docId || '').trim();
    let doc = await getKycDocumentById(docId);

    if (!doc) {
      res.status(404).json({ success: false, error: 'KYC document not found.' });
      return;
    }

    if (!canUserAccessKycDocument(req.user, doc)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: Only authorized verification staff, admins, or the document owner can view KYC documents.',
      });
      return;
    }

    if (doc.status === 'pending' || doc.status === 'processing') {
      doc = await waitForKycDocumentReady(docId, 15000);
    }

    if (!doc || doc.status === 'failed') {
      res.status(422).json({
        success: false,
        error: doc?.error_message || 'KYC image conversion failed.',
      });
      return;
    }

    if (doc.status !== 'ready') {
      res.status(202).json({
        success: true,
        status: doc.status,
        message: 'KYC image is still being optimized.',
      });
      return;
    }

    const variant = String(req.query.variant || 'full').toLowerCase() === 'thumb' ? 'thumb' : 'full';
    const explicitFormat = String(req.query.format || '').toLowerCase();
    const acceptHeader = String(req.headers.accept || '').toLowerCase();

    const prefersAvif =
      explicitFormat === 'avif' ||
      (explicitFormat !== 'webp' && acceptHeader.includes('image/avif'));

    const candidateRel =
      variant === 'thumb'
        ? prefersAvif
          ? doc.thumb_avif_path || doc.thumb_webp_path
          : doc.thumb_webp_path || doc.thumb_avif_path
        : prefersAvif
        ? doc.avif_path || doc.webp_path
        : doc.webp_path || doc.avif_path;

    const absPath = resolvePrivateKycPath(candidateRel);
    if (!absPath || !fs.existsSync(absPath)) {
      res.status(404).json({ success: false, error: 'Optimized KYC image file not found in private storage.' });
      return;
    }

    const isAvif = absPath.toLowerCase().endsWith('.avif');
    const contentType = isAvif ? 'image/avif' : 'image/webp';
    const ext = isAvif ? 'avif' : 'webp';
    const stat = fs.statSync(absPath);
    const etag = `W/"kyc-${doc.id}-${variant}-${ext}-${stat.size}"`;

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('ETag', etag);
    res.setHeader('Vary', 'Accept');
    res.setHeader('Cache-Control', 'private, max-age=3600, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="kyc-${doc.id}-${variant}.${ext}"`);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    const stream = fs.createReadStream(absPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: 'Failed to stream KYC document.' });
      }
    });
    stream.pipe(res);
  } catch (err) {
    console.error('Error streaming private KYC document:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: 'Failed to retrieve KYC document.' });
    }
  }
});
