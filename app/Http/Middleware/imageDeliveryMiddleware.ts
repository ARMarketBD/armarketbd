import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import {
  UPLOADS_BASE_DIR,
  OPTIMIZED_SUBDIR,
  VariantManifest,
  resolveImageAssetForRequestUrl,
  waitForImageAssetReady,
  isKycUploadPath,
} from '../../Services/imageOptimizationService';

function pickVariantKey(availableMap: Record<string, string> | undefined, requestedW?: number): string | null {
  if (!availableMap) return null;

  if (!requestedW || !Number.isFinite(requestedW) || requestedW <= 0) {
    if (availableMap.orig) return availableMap.orig;
    const numericKeys = Object.keys(availableMap)
      .filter((k) => /^\d+$/.test(k))
      .map(Number)
      .sort((a, b) => b - a);
    return numericKeys.length ? availableMap[String(numericKeys[0])] : null;
  }

  const numericWidths = Object.keys(availableMap)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .sort((a, b) => a - b);

  // Pick smallest generated width >= requestedW (never upscales, falls back to orig)
  for (const w of numericWidths) {
    if (w >= requestedW) {
      return availableMap[String(w)];
    }
  }

  return availableMap.orig || (numericWidths.length ? availableMap[String(numericWidths[numericWidths.length - 1])] : null);
}

/**
 * Express Content-Negotiation & CDN Caching Middleware for /uploads/*
 * Delivers strictly converted formats (AVIF primary -> WebP fallback).
 * Never stores or serves unoptimized raster originals.
 */
export function imageDeliveryMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    next();
    return;
  }

  void handleImageDelivery(req, res, next).catch((err) => {
    if (!res.headersSent) {
      next(err);
    }
  });
}

async function handleImageDelivery(req: Request, res: Response, next: NextFunction): Promise<void> {
  const cleanRelPath = decodeURIComponent(req.path).replace(/^\/+/, '');
  const publicUrl = `/uploads/${cleanRelPath}`;

  // Strictly block any public static access to KYC documents (Private Storage only)
  if (isKycUploadPath(publicUrl)) {
    res.status(403).json({
      success: false,
      error: 'KYC documents are stored privately and cannot be accessed via public URLs.',
    });
    return;
  }

  // Never intercept internal _optimized variant paths or non-feed SVG vector assets
  if (cleanRelPath.startsWith(`${OPTIMIZED_SUBDIR}/`) || cleanRelPath.toLowerCase().endsWith('.svg')) {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
    return;
  }

  let asset = await resolveImageAssetForRequestUrl(publicUrl);
  if (!asset) {
    next();
    return;
  }

  if (asset.skip_optimization || asset.is_svg) {
    res.setHeader('Vary', 'Accept');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
    return;
  }

  // Always advertise Accept variance for shared/CDN caches
  res.setHeader('Vary', 'Accept');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  // Since no original file is retained, wait briefly if background conversion just started
  if (asset.status === 'pending' || asset.status === 'processing') {
    const readyAsset = await waitForImageAssetReady(asset.public_url, 15000);
    if (readyAsset) {
      asset = readyAsset;
    }
  }

  if (asset.status !== 'completed' || !asset.variants_json) {
    res.status(404).json({
      success: false,
      error: 'Converted AVIF/WebP image is not available.',
    });
    return;
  }

  let manifest: VariantManifest;
  try {
    manifest = JSON.parse(asset.variants_json) as VariantManifest;
  } catch {
    res.status(404).json({
      success: false,
      error: 'Invalid image variant manifest.',
    });
    return;
  }

  const rawW = req.query.w ? Number(req.query.w) : undefined;
  const explicitFormat = String(req.query.format || '').toLowerCase();
  const acceptHeader = String(req.headers.accept || '').toLowerCase();

  const hasAvif = Boolean(manifest.avif && Object.keys(manifest.avif).length > 0);
  const hasWebp = Boolean(manifest.webp && Object.keys(manifest.webp).length > 0);
  const prefersAvif =
    explicitFormat === 'avif' ||
    (explicitFormat !== 'webp' && acceptHeader.includes('image/avif'));

  let chosenRel: string | null = null;
  let chosenContentType: 'image/avif' | 'image/webp' = 'image/webp';

  // Strictly deliver ONLY AVIF or WebP (never fall back to any original PNG/JPG)
  if (prefersAvif && hasAvif) {
    const candidate = pickVariantKey(manifest.avif, rawW);
    if (candidate) {
      chosenRel = candidate;
      chosenContentType = 'image/avif';
    }
  }

  if (!chosenRel && hasWebp) {
    const candidate = pickVariantKey(manifest.webp, rawW);
    if (candidate) {
      chosenRel = candidate;
      chosenContentType = 'image/webp';
    }
  }

  if (!chosenRel && hasAvif) {
    const candidate = pickVariantKey(manifest.avif, rawW);
    if (candidate) {
      chosenRel = candidate;
      chosenContentType = 'image/avif';
    }
  }

  if (!chosenRel) {
    res.status(404).json({
      success: false,
      error: 'Converted AVIF/WebP image variant not found.',
    });
    return;
  }

  const absVariantPath = path.resolve(UPLOADS_BASE_DIR, chosenRel);
  if (!absVariantPath.startsWith(UPLOADS_BASE_DIR + path.sep) || !fs.existsSync(absVariantPath)) {
    res.status(404).json({
      success: false,
      error: 'Converted image file missing on storage.',
    });
    return;
  }

  const stat = fs.statSync(absVariantPath);
  const etag = `W/"${asset.sha256.slice(0, 16)}-v${asset.quality_version}-${chosenContentType === 'image/avif' ? 'a' : 'w'}-${rawW || 'orig'}-${stat.size}"`;

  res.setHeader('Content-Type', chosenContentType);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Content-Length', String(stat.size));

  if (req.headers['if-none-match'] === etag) {
    res.status(304).end();
    return;
  }

  if (req.method === 'HEAD') {
    res.status(200).end();
    return;
  }

  const stream = fs.createReadStream(absVariantPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: 'Failed to stream converted image.' });
    }
  });
  stream.pipe(res);
}
