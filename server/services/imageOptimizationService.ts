import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import { sqlite } from '../db/drizzle';
import { getImageSettings } from './imageSettingsService';

export const UPLOADS_BASE_DIR = path.resolve(process.cwd(), 'uploads');
export const OPTIMIZED_SUBDIR = '_optimized';
export const OPTIMIZED_BASE_DIR = path.join(UPLOADS_BASE_DIR, OPTIMIZED_SUBDIR);

export type UploadScope =
  | 'categories'
  | 'brands'
  | 'offers'
  | 'feed'
  | 'products'
  | 'profiles'
  | 'banners'
  | 'groups'
  | 'coupons'
  | 'tickets'
  | 'reviews'
  | 'blog'
  | 'general';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
]);

export const RASTER_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/avif',
  'image/gif',
]);

export const IMAGE_EXTENSION_MAP: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

export interface VariantManifest {
  avif?: Record<string, string>;
  webp?: Record<string, string>;
}

export interface ImageAssetRecord {
  id: string;
  public_url: string;
  sha256: string;
  original_path: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  has_alpha: number;
  is_animated: number;
  is_svg: number;
  skip_optimization: number;
  quality_version: number;
  status: 'pending' | 'processing' | 'completed' | 'skipped' | 'failed';
  variants_json: string | null;
  created_at: string;
  updated_at: string;
}

if (!fs.existsSync(UPLOADS_BASE_DIR)) {
  fs.mkdirSync(UPLOADS_BASE_DIR, { recursive: true });
}
if (!fs.existsSync(OPTIMIZED_BASE_DIR)) {
  fs.mkdirSync(OPTIMIZED_BASE_DIR, { recursive: true });
}

export function ensureScopeDir(scope: UploadScope): string {
  const safeScope = scope.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'general';
  const dir = path.resolve(UPLOADS_BASE_DIR, safeScope);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * Validates file buffer magic bytes to prevent disguised/malicious payloads.
 * Supports JPG, JPEG, PNG, WebP, AVIF (ISOBMFF ftyp), GIF (animated), and sanitized SVG.
 */
export function validateImageMagicBytes(buffer: Buffer, mimetype: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  const mime = mimetype.toLowerCase();
  const hexHeader = buffer.subarray(0, 12).toString('hex').toLowerCase();

  switch (mime) {
    case 'image/png':
      return hexHeader.startsWith('89504e47');

    case 'image/jpeg':
    case 'image/jpg':
      return hexHeader.startsWith('ffd8ff');

    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );

    case 'image/avif': {
      // ISO Base Media File Format: [4-byte box size] 'ftyp' [major brand e.g. 'avif', 'avis', 'mif1']
      if (buffer.length < 12) return false;
      const boxType = buffer.subarray(4, 8).toString('ascii');
      if (boxType !== 'ftyp') return false;
      const brandWindow = buffer.subarray(8, Math.min(buffer.length, 32)).toString('ascii');
      return brandWindow.includes('avif') || brandWindow.includes('avis') || brandWindow.includes('mif1');
    }

    case 'image/gif': {
      if (buffer.length < 6) return false;
      const sig = buffer.subarray(0, 6).toString('ascii');
      return sig === 'GIF87a' || sig === 'GIF89a';
    }

    case 'image/svg+xml': {
      const svgText = buffer.toString('utf-8', 0, Math.min(buffer.length, 32768)).toLowerCase();
      if (!svgText.includes('<svg')) return false;
      const dangerousPatterns = [
        '<script',
        'javascript:',
        'onload=',
        'onerror=',
        'onclick=',
        'onmouseover=',
        'xlink:href="javascript',
        '<iframe',
        '<object',
        '<embed',
      ];
      for (const pattern of dangerousPatterns) {
        if (svgText.includes(pattern)) return false;
      }
      return true;
    }

    default:
      return false;
  }
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function isKycUploadPath(publicUrl: string): boolean {
  const lower = publicUrl.toLowerCase();
  return lower.includes('/kyc/') || lower.startsWith('/uploads/kyc');
}

function getMimeFromExt(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.avif':
      return 'image/avif';
    case '.gif':
      return 'image/gif';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}

export function getImageAssetByPublicUrl(publicUrl: string): ImageAssetRecord | null {
  try {
    const row = sqlite
      .prepare('SELECT * FROM image_assets WHERE public_url = ? LIMIT 1')
      .get(publicUrl) as ImageAssetRecord | undefined;
    return row || null;
  } catch {
    return null;
  }
}

function findCompletedByHashAndVersion(sha256: string, qualityVersion: number): ImageAssetRecord | null {
  try {
    const row = sqlite
      .prepare(
        `SELECT * FROM image_assets
         WHERE sha256 = ? AND quality_version = ? AND status = 'completed' AND variants_json IS NOT NULL
         LIMIT 1`
      )
      .get(sha256, qualityVersion) as ImageAssetRecord | undefined;
    if (!row || !row.variants_json) return null;

    // Verify at least one variant file still exists on disk before reusing
    const manifest = JSON.parse(row.variants_json) as VariantManifest;
    const firstFile =
      manifest.avif?.orig ||
      manifest.webp?.orig ||
      Object.values(manifest.avif || {})[0] ||
      Object.values(manifest.webp || {})[0];
    if (firstFile && fs.existsSync(path.join(UPLOADS_BASE_DIR, firstFile))) {
      return row;
    }
    return null;
  } catch {
    return null;
  }
}

export interface RegisterAssetOptions {
  publicUrl: string;
  absolutePath: string;
  buffer?: Buffer;
  mimeType?: string;
  skipOptimization?: boolean;
}

/**
 * Registers an original uploaded file and enqueues background Sharp AVIF+WebP conversion
 * with SHA-256 deduplication. Never blocks the HTTP upload response.
 */
export async function registerAndEnqueueImage(opts: RegisterAssetOptions): Promise<ImageAssetRecord> {
  const now = new Date().toISOString();
  const settings = getImageSettings();
  const relOriginal = path.relative(UPLOADS_BASE_DIR, opts.absolutePath).replace(/\\/g, '/');
  const mimeType = (opts.mimeType || getMimeFromExt(opts.absolutePath)).toLowerCase();
  const isSvg = mimeType === 'image/svg+xml' || opts.publicUrl.toLowerCase().endsWith('.svg');
  const skipOptimization = Boolean(opts.skipOptimization) || isSvg || isKycUploadPath(opts.publicUrl);

  const existing = getImageAssetByPublicUrl(opts.publicUrl);
  if (existing && existing.quality_version === settings.qualityVersion && existing.status === 'completed') {
    return existing;
  }

  const fileBuffer = opts.buffer ?? (await fs.promises.readFile(opts.absolutePath));
  const sha256 = computeSha256(fileBuffer);
  const assetId = existing?.id || `img_${crypto.randomBytes(10).toString('hex')}`;

  if (skipOptimization) {
    if (existing) {
      sqlite
        .prepare(
          `UPDATE image_assets
           SET sha256 = ?, original_path = ?, mime_type = ?, is_svg = ?, skip_optimization = 1,
               status = 'skipped', quality_version = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(sha256, relOriginal, mimeType, isSvg ? 1 : 0, settings.qualityVersion, now, assetId);
    } else {
      sqlite
        .prepare(
          `INSERT INTO image_assets (
            id, public_url, sha256, original_path, mime_type, is_svg, skip_optimization,
            quality_version, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 'skipped', ?, ?)`
        )
        .run(
          assetId,
          opts.publicUrl,
          sha256,
          relOriginal,
          mimeType,
          isSvg ? 1 : 0,
          settings.qualityVersion,
          now,
          now
        );
    }
    return getImageAssetByPublicUrl(opts.publicUrl)!;
  }

  // Deduplication check: if identical SHA-256 + qualityVersion already converted, reuse variants immediately!
  const reusable = findCompletedByHashAndVersion(sha256, settings.qualityVersion);
  if (reusable) {
    if (existing) {
      sqlite
        .prepare(
          `UPDATE image_assets
           SET sha256 = ?, original_path = ?, mime_type = ?, width = ?, height = ?,
               has_alpha = ?, is_animated = ?, is_svg = 0, skip_optimization = 0,
               quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          sha256,
          relOriginal,
          mimeType,
          reusable.width,
          reusable.height,
          reusable.has_alpha,
          reusable.is_animated,
          settings.qualityVersion,
          reusable.variants_json,
          now,
          assetId
        );
    } else {
      sqlite
        .prepare(
          `INSERT INTO image_assets (
            id, public_url, sha256, original_path, mime_type, width, height,
            has_alpha, is_animated, is_svg, skip_optimization, quality_version,
            status, variants_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'completed', ?, ?, ?)`
        )
        .run(
          assetId,
          opts.publicUrl,
          sha256,
          relOriginal,
          mimeType,
          reusable.width,
          reusable.height,
          reusable.has_alpha,
          reusable.is_animated,
          settings.qualityVersion,
          reusable.variants_json,
          now,
          now
        );
    }
    return getImageAssetByPublicUrl(opts.publicUrl)!;
  }

  // Register pending asset
  if (existing) {
    sqlite
      .prepare(
        `UPDATE image_assets
         SET sha256 = ?, original_path = ?, mime_type = ?, is_svg = 0, skip_optimization = 0,
             quality_version = ?, status = 'pending', updated_at = ?
         WHERE id = ?`
      )
      .run(sha256, relOriginal, mimeType, settings.qualityVersion, now, assetId);
  } else {
    sqlite
      .prepare(
        `INSERT INTO image_assets (
          id, public_url, sha256, original_path, mime_type, is_svg, skip_optimization,
          quality_version, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, 'pending', ?, ?)`
      )
      .run(assetId, opts.publicUrl, sha256, relOriginal, mimeType, settings.qualityVersion, now, now);
  }

  // Enqueue deduplicated background conversion job
  enqueueConversionJob(assetId, sha256, settings.qualityVersion);
  return getImageAssetByPublicUrl(opts.publicUrl)!;
}

function enqueueConversionJob(assetId: string, sha256: string, qualityVersion: number): void {
  const existingJob = sqlite
    .prepare(
      `SELECT id FROM image_jobs
       WHERE sha256 = ? AND quality_version = ? AND status IN ('pending', 'processing')
       LIMIT 1`
    )
    .get(sha256, qualityVersion) as { id: string } | undefined;

  if (!existingJob) {
    const now = new Date().toISOString();
    const jobId = `job_${crypto.randomBytes(10).toString('hex')}`;
    sqlite
      .prepare(
        `INSERT INTO image_jobs (id, asset_id, sha256, quality_version, status, attempts, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'pending', 0, ?, ?)`
      )
      .run(jobId, assetId, sha256, qualityVersion, now, now);
  }

  scheduleQueueDrain();
}

let isWorkerRunning = false;
let drainScheduled = false;

function scheduleQueueDrain(): void {
  if (drainScheduled || isWorkerRunning) return;
  drainScheduled = true;
  setImmediate(() => {
    drainScheduled = false;
    void drainQueue();
  });
}

async function writeFileAtomic(targetPath: string, data: Buffer): Promise<void> {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tmpPath, data);
  await fs.promises.rename(tmpPath, targetPath);
}

/**
 * Generates a proportional padded/contained image buffer ONLY when explicitly requested
 * for bounded ratio frames, guaranteeing zero cropping or distortion.
 */
export async function generateContainedBuffer(
  inputBuffer: Buffer,
  targetWidth: number,
  targetHeight: number,
  format: 'avif' | 'webp'
): Promise<Buffer> {
  const settings = getImageSettings();
  const pipeline = sharp(inputBuffer)
    .rotate()
    .resize({
      width: targetWidth,
      height: targetHeight,
      fit: 'contain',
      withoutEnlargement: true,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });

  if (format === 'avif') {
    return pipeline
      .avif({
        quality: settings.avifQuality,
        effort: settings.avifEffort,
        chromaSubsampling: '4:4:4',
      })
      .toBuffer();
  }
  return pipeline
    .webp({
      quality: settings.webpQuality,
      alphaQuality: settings.webpAlphaQuality,
      effort: settings.webpEffort,
    })
    .toBuffer();
}

async function processSingleAsset(asset: ImageAssetRecord, qualityVersion: number): Promise<void> {
  const settings = getImageSettings();
  const originalAbsPath = path.resolve(UPLOADS_BASE_DIR, asset.original_path);

  if (!fs.existsSync(originalAbsPath)) {
    throw new Error(`Original file missing on disk: ${asset.original_path}`);
  }

  // If another asset with identical sha256+version just finished, reuse immediately (dedup)
  const completedDup = findCompletedByHashAndVersion(asset.sha256, qualityVersion);
  if (completedDup && completedDup.variants_json) {
    const now = new Date().toISOString();
    sqlite
      .prepare(
        `UPDATE image_assets
         SET width = ?, height = ?, has_alpha = ?, is_animated = ?,
             quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
         WHERE sha256 = ? AND status IN ('pending', 'processing')`
      )
      .run(
        completedDup.width,
        completedDup.height,
        completedDup.has_alpha,
        completedDup.is_animated,
        qualityVersion,
        completedDup.variants_json,
        now,
        asset.sha256
      );
    return;
  }

  const inputBuffer = await fs.promises.readFile(originalAbsPath);
  const metadata = await sharp(inputBuffer, { animated: true, limitInputPixels: false }).metadata();

  // Compute EXIF-corrected orientation dimensions
  const orientation = metadata.orientation || 1;
  const swapped = orientation >= 5 && orientation <= 8;
  const rawW = metadata.width || 0;
  const rawH = metadata.height || 0;
  const origWidth = swapped ? rawH : rawW;
  const origHeight = swapped ? rawW : rawH;
  const hasAlpha = Boolean(metadata.hasAlpha);
  const isAnimated = Boolean(metadata.pages && metadata.pages > 1);

  const variantDirRel = path.posix.join(OPTIMIZED_SUBDIR, asset.sha256, `v${qualityVersion}`);
  const variantDirAbs = path.join(UPLOADS_BASE_DIR, variantDirRel);
  if (!fs.existsSync(variantDirAbs)) {
    fs.mkdirSync(variantDirAbs, { recursive: true });
  }

  const manifest: VariantManifest = {
    avif: {},
    webp: {},
  };

  if (isAnimated) {
    // Preserve animation frames completely (never flatten animated GIF/WebP into a still image)
    try {
      const animatedWebpBuf = await sharp(inputBuffer, { animated: true, limitInputPixels: false })
        .webp({
          quality: settings.webpQuality,
          alphaQuality: settings.webpAlphaQuality,
          effort: settings.webpEffort,
          loop: metadata.loop ?? 0,
        })
        .toBuffer();
      const webpRel = path.posix.join(variantDirRel, 'orig.webp');
      await writeFileAtomic(path.join(UPLOADS_BASE_DIR, webpRel), animatedWebpBuf);
      manifest.webp!.orig = webpRel;
    } catch (animErr) {
      console.warn('[ImageOptimization] Animated WebP conversion fallback to original:', animErr);
    }
  } else {
    // Static image: build full proportional (no crop, no upscale) AVIF + WebP + responsive widths
    const targetWidths: Array<{ key: string; width: number | null }> = [{ key: 'orig', width: null }];

    if (origWidth > 0) {
      for (const w of settings.responsiveWidths) {
        if (w < origWidth && w < settings.maxDimension) {
          targetWidths.push({ key: String(w), width: w });
        }
      }
    }

    const use444 = hasAlpha || settings.avifQuality >= 85;

    for (const target of targetWidths) {
      const makeResizedPipeline = () => {
        const p = sharp(inputBuffer, { limitInputPixels: false }).rotate();
        if (target.width !== null) {
          p.resize({
            width: target.width,
            fit: 'inside',
            withoutEnlargement: true,
          });
        } else if (origWidth > settings.maxDimension || origHeight > settings.maxDimension) {
          p.resize({
            width: settings.maxDimension,
            height: settings.maxDimension,
            fit: 'inside',
            withoutEnlargement: true,
          });
        }
        return p;
      };

      // 1. Primary AVIF encoding (preserves alpha automatically)
      const avifBuf = await makeResizedPipeline()
        .avif({
          quality: settings.avifQuality,
          effort: settings.avifEffort,
          chromaSubsampling: use444 ? '4:4:4' : '4:2:0',
        })
        .toBuffer();
      const avifRel = path.posix.join(variantDirRel, `${target.key}.avif`);
      await writeFileAtomic(path.join(UPLOADS_BASE_DIR, avifRel), avifBuf);
      manifest.avif![target.key] = avifRel;

      // 2. Fallback WebP encoding (preserves alpha with dedicated alphaQuality)
      const webpBuf = await makeResizedPipeline()
        .webp({
          quality: settings.webpQuality,
          alphaQuality: settings.webpAlphaQuality,
          effort: settings.webpEffort,
        })
        .toBuffer();
      const webpRel = path.posix.join(variantDirRel, `${target.key}.webp`);
      await writeFileAtomic(path.join(UPLOADS_BASE_DIR, webpRel), webpBuf);
      manifest.webp![target.key] = webpRel;
    }
  }

  const now = new Date().toISOString();
  const variantsJson = JSON.stringify(manifest);

  // Update all assets sharing this sha256 & pending/processing status
  sqlite
    .prepare(
      `UPDATE image_assets
       SET width = ?, height = ?, has_alpha = ?, is_animated = ?,
           quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
       WHERE sha256 = ? AND (id = ? OR status IN ('pending', 'processing'))`
    )
    .run(
      origWidth || null,
      origHeight || null,
      hasAlpha ? 1 : 0,
      isAnimated ? 1 : 0,
      qualityVersion,
      variantsJson,
      now,
      asset.sha256,
      asset.id
    );
}

async function drainQueue(): Promise<void> {
  if (isWorkerRunning) return;
  isWorkerRunning = true;

  try {
    while (true) {
      const nextJob = sqlite
        .prepare(
          `SELECT * FROM image_jobs
           WHERE status = 'pending'
           ORDER BY created_at ASC
           LIMIT 1`
        )
        .get() as
        | {
            id: string;
            asset_id: string;
            sha256: string;
            quality_version: number;
            attempts: number;
          }
        | undefined;

      if (!nextJob) break;

      const now = new Date().toISOString();
      sqlite
        .prepare(`UPDATE image_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ? WHERE id = ?`)
        .run(now, nextJob.id);

      const asset = sqlite
        .prepare(`SELECT * FROM image_assets WHERE id = ? LIMIT 1`)
        .get(nextJob.asset_id) as ImageAssetRecord | undefined;

      if (!asset) {
        sqlite
          .prepare(`UPDATE image_jobs SET status = 'failed', error_message = 'Asset record not found', updated_at = ? WHERE id = ?`)
          .run(new Date().toISOString(), nextJob.id);
        continue;
      }

      sqlite
        .prepare(`UPDATE image_assets SET status = 'processing', updated_at = ? WHERE id = ?`)
        .run(now, asset.id);

      try {
        await processSingleAsset(asset, nextJob.quality_version);
        const doneAt = new Date().toISOString();
        sqlite
          .prepare(
            `UPDATE image_jobs SET status = 'completed', updated_at = ?
             WHERE sha256 = ? AND quality_version = ? AND status IN ('pending', 'processing')`
          )
          .run(doneAt, nextJob.sha256, nextJob.quality_version);
      } catch (err: any) {
        const errAt = new Date().toISOString();
        const message = err?.message || 'Sharp conversion error';
        console.error(`[ImageQueueWorker] Failed job ${nextJob.id} for ${asset.public_url}:`, message);

        const shouldRetry = nextJob.attempts < 2;
        sqlite
          .prepare(`UPDATE image_jobs SET status = ?, error_message = ?, updated_at = ? WHERE id = ?`)
          .run(shouldRetry ? 'pending' : 'failed', message, errAt, nextJob.id);

        if (!shouldRetry) {
          sqlite
            .prepare(`UPDATE image_assets SET status = 'failed', updated_at = ? WHERE id = ?`)
            .run(errAt, asset.id);
        }
      }

      // Yield back to event loop between jobs so normal API/checkout traffic is never starved
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  } finally {
    isWorkerRunning = false;
  }
}

/**
 * Recovers interrupted jobs on startup and scans existing local uploads (non-KYC)
 * so pre-existing images are also optimized automatically without duplicate work.
 */
export function startImageQueueWorker(): void {
  try {
    const now = new Date().toISOString();
    // Recover any interrupted 'processing' jobs back to 'pending'
    sqlite
      .prepare(`UPDATE image_jobs SET status = 'pending', updated_at = ? WHERE status = 'processing'`)
      .run(now);
    sqlite
      .prepare(`UPDATE image_assets SET status = 'pending', updated_at = ? WHERE status = 'processing'`)
      .run(now);

    // Background scan of existing uploads folder (skip _optimized & kyc)
    setImmediate(() => {
      void scanExistingUploadsForOptimization();
      scheduleQueueDrain();
    });
  } catch (err) {
    console.error('[ImageQueueWorker] Startup initialization failed:', err);
  }
}

async function scanExistingUploadsForOptimization(): Promise<void> {
  const walk = async (dir: string): Promise<string[]> => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.name === OPTIMIZED_SUBDIR || entry.name.toLowerCase() === 'kyc') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await walk(full)));
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
    return files;
  };

  try {
    if (!fs.existsSync(UPLOADS_BASE_DIR)) return;
    const allFiles = await walk(UPLOADS_BASE_DIR);
    for (const absPath of allFiles) {
      const ext = path.extname(absPath).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg'].includes(ext)) continue;
      const rel = path.relative(UPLOADS_BASE_DIR, absPath).replace(/\\/g, '/');
      const publicUrl = `/uploads/${rel}`;
      const existing = getImageAssetByPublicUrl(publicUrl);
      if (existing && (existing.status === 'completed' || existing.status === 'skipped')) continue;

      await registerAndEnqueueImage({
        publicUrl,
        absolutePath: absPath,
        mimeType: getMimeFromExt(absPath),
      });
    }
  } catch (err) {
    console.warn('[ImageQueueWorker] Background upload scan warning:', err);
  }
}

export function enqueueReprocessAllAssets(): { queuedCount: number; qualityVersion: number } {
  const settings = getImageSettings();
  const now = new Date().toISOString();

  const assets = sqlite
    .prepare(
      `SELECT * FROM image_assets
       WHERE skip_optimization = 0 AND is_svg = 0`
    )
    .all() as unknown as ImageAssetRecord[];

  let queuedCount = 0;
  for (const asset of assets) {
    if (asset.quality_version === settings.qualityVersion && asset.status === 'completed') {
      continue;
    }
    sqlite
      .prepare(`UPDATE image_assets SET status = 'pending', quality_version = ?, updated_at = ? WHERE id = ?`)
      .run(settings.qualityVersion, now, asset.id);
    enqueueConversionJob(asset.id, asset.sha256, settings.qualityVersion);
    queuedCount++;
  }

  return { queuedCount, qualityVersion: settings.qualityVersion };
}

export function getImageQueueStats(): {
  totalAssets: number;
  completed: number;
  pending: number;
  processing: number;
  skipped: number;
  failed: number;
  queuedJobs: number;
} {
  const counts = sqlite
    .prepare(`SELECT status, COUNT(*) as cnt FROM image_assets GROUP BY status`)
    .all() as Array<{ status: string; cnt: number }>;

  const map: Record<string, number> = {};
  let totalAssets = 0;
  for (const row of counts) {
    map[row.status] = Number(row.cnt || 0);
    totalAssets += Number(row.cnt || 0);
  }

  const jobRow = sqlite
    .prepare(`SELECT COUNT(*) as cnt FROM image_jobs WHERE status IN ('pending', 'processing')`)
    .get() as { cnt: number } | undefined;

  return {
    totalAssets,
    completed: map.completed || 0,
    pending: map.pending || 0,
    processing: map.processing || 0,
    skipped: map.skipped || 0,
    failed: map.failed || 0,
    queuedJobs: Number(jobRow?.cnt || 0),
  };
}
