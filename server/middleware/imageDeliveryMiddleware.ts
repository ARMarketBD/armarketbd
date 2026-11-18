import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import {
  UPLOADS_BASE_DIR,
  OPTIMIZED_SUBDIR,
  VariantManifest,
  getImageAssetByPublicUrl,
  isKycUploadPath,
} from '../services/imageOptimizationService';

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
 * Delivers strictly ONE best format per browser request: AVIF -> WebP -> Original fallback.
 */
export function imageDeliveryMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    next();
    return;
  }

  const cleanRelPath = decodeURIComponent(req.path).replace(/^\/+/, '');
  const publicUrl = `/uploads/${cleanRelPath}`;

  // Never intercept KYC docs, internal _optimized variant paths, or SVG vector assets
  if (
    isKycUploadPath(publicUrl) ||
    cleanRelPath.startsWith(`${OPTIMIZED_SUBDIR}/`) ||
    cleanRelPath.toLowerCase().endsWith('.svg')
  ) {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
    return;
  }

  const asset = getImageAssetByPublicUrl(publicUrl);
  if (!asset || asset.skip_optimization || asset.is_svg) {
    res.setHeader('Vary', 'Accept');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
    return;
  }

  // Always advertise Accept variance for shared/CDN caches
  res.setHeader('Vary', 'Accept');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (asset.status !== 'completed' || !asset.variants_json) {
    // Background conversion still in progress: serve original immediately with short revalidation TTL
    res.setHeader('Cache-Control', 'public, max-age=30, must-revalidate');
    next();
    return;
  }

  let manifest: VariantManifest;
  try {
    manifest = JSON.parse(asset.variants_json) as VariantManifest;
  } catch {
    next();
    return;
  }

  const rawW = req.query.w ? Number(req.query.w) : undefined;
  const acceptHeader = String(req.headers.accept || '').toLowerCase();
  const supportsAvif = acceptHeader.includes('image/avif');
  const supportsWebp = acceptHeader.includes('image/webp');

  let chosenRel: string | null = null;
  let chosenContentType = asset.mime_type;

  // Browser gets ONLY the single highest-priority supported format (AVIF -> WebP -> Original)
  if (supportsAvif && manifest.avif && Object.keys(manifest.avif).length > 0) {
    const candidate = pickVariantKey(manifest.avif, rawW);
    if (candidate) {
      chosenRel = candidate;
      chosenContentType = 'image/avif';
    }
  }

  if (!chosenRel && supportsWebp && manifest.webp && Object.keys(manifest.webp).length > 0) {
    const candidate = pickVariantKey(manifest.webp, rawW);
    if (candidate) {
      chosenRel = candidate;
      chosenContentType = 'image/webp';
    }
  }

  if (!chosenRel) {
    // Fallback to original file if browser supports neither AVIF nor WebP
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    next();
    return;
  }

  const absVariantPath = path.resolve(UPLOADS_BASE_DIR, chosenRel);
  if (!absVariantPath.startsWith(UPLOADS_BASE_DIR) || !fs.existsSync(absVariantPath)) {
    next();
    return;
  }

  try {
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
      if (!res.headersSent) next();
    });
    stream.pipe(res);
  } catch {
    next();
  }
}
