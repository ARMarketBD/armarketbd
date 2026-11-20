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
  'image/pjpeg',
  'image/jfif',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
  'image/x-ms-bmp',
  'image/tiff',
  'image/x-tiff',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
]);

export const RASTER_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/jfif',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
  'image/x-ms-bmp',
  'image/tiff',
  'image/x-tiff',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export const IMAGE_EXTENSION_MAP: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/jfif': '.jpg',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
  'image/x-ms-bmp': '.bmp',
  'image/tiff': '.tiff',
  'image/x-tiff': '.tiff',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'image/heic-sequence': '.heic',
  'image/heif-sequence': '.heif',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico',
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

export class ImageValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ImageValidationError';
    this.statusCode = statusCode;
  }
}

export function isSafeSvgBuffer(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 4) return false;
  const svgText = buffer.toString('utf-8', 0, Math.min(buffer.length, 65536)).toLowerCase();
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

function isAvifIsoBmff(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  const boxType = buffer.subarray(4, 8).toString('ascii');
  if (boxType !== 'ftyp') return false;
  const brandWindow = buffer.subarray(8, Math.min(buffer.length, 32)).toString('ascii').toLowerCase();
  return brandWindow.includes('avif') || brandWindow.includes('avis') || brandWindow.includes('mif1');
}

function isHeifIsoBmff(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  const boxType = buffer.subarray(4, 8).toString('ascii');
  if (boxType !== 'ftyp') return false;
  const brandWindow = buffer.subarray(8, Math.min(buffer.length, 32)).toString('ascii').toLowerCase();
  return (
    brandWindow.includes('heic') ||
    brandWindow.includes('heix') ||
    brandWindow.includes('hevc') ||
    brandWindow.includes('hevx') ||
    brandWindow.includes('mif1') ||
    brandWindow.includes('msf1') ||
    brandWindow.includes('avif') ||
    brandWindow.includes('avis')
  );
}

/**
 * Decodes common uncompressed 24-bit and 32-bit Windows BMP files into an RGBA buffer
 * so Sharp can normalize them into PNG/WebP/AVIF.
 */
async function convertBmpBufferToPng(buffer: Buffer): Promise<Buffer> {
  if (buffer.length < 54 || buffer.subarray(0, 2).toString('ascii') !== 'BM') {
    throw new ImageValidationError('Invalid BMP file header.');
  }
  const pixelOffset = buffer.readUInt32LE(10);
  const dibSize = buffer.readUInt32LE(14);
  if (dibSize < 40 || buffer.length < 14 + dibSize) {
    throw new ImageValidationError('Unsupported BMP DIB header.');
  }

  const width = buffer.readInt32LE(18);
  const rawHeight = buffer.readInt32LE(22);
  const bpp = buffer.readUInt16LE(28);
  const compression = buffer.readUInt32LE(30);

  const absWidth = Math.abs(width);
  const absHeight = Math.abs(rawHeight);
  const topDown = rawHeight < 0;

  if (absWidth <= 0 || absHeight <= 0 || absWidth > 20000 || absHeight > 20000) {
    throw new ImageValidationError('Invalid BMP dimensions.');
  }
  if (compression !== 0 && compression !== 3) {
    throw new ImageValidationError('Compressed BMP encoding is not supported.');
  }
  if (bpp !== 24 && bpp !== 32) {
    throw new ImageValidationError(`Unsupported BMP bit depth (${bpp}-bit).`);
  }

  const bytesPerPixel = bpp / 8;
  const rowStride = Math.floor((bpp * absWidth + 31) / 32) * 4;
  if (pixelOffset + rowStride * absHeight > buffer.length) {
    throw new ImageValidationError('Truncated BMP pixel data.');
  }

  const rgba = Buffer.alloc(absWidth * absHeight * 4);
  for (let y = 0; y < absHeight; y++) {
    const srcRow = topDown ? y : absHeight - 1 - y;
    const rowStart = pixelOffset + srcRow * rowStride;
    for (let x = 0; x < absWidth; x++) {
      const srcIdx = rowStart + x * bytesPerPixel;
      const dstIdx = (y * absWidth + x) * 4;
      rgba[dstIdx] = buffer[srcIdx + 2]; // R
      rgba[dstIdx + 1] = buffer[srcIdx + 1]; // G
      rgba[dstIdx + 2] = buffer[srcIdx]; // B
      rgba[dstIdx + 3] = bpp === 32 ? buffer[srcIdx + 3] : 255; // A
    }
  }

  return sharp(rgba, {
    raw: { width: absWidth, height: absHeight, channels: 4 },
    limitInputPixels: false,
  })
    .png()
    .toBuffer();
}

async function convertIcoBufferToPng(buffer: Buffer): Promise<Buffer> {
  if (buffer.length < 22) {
    throw new ImageValidationError('Invalid ICO file.');
  }
  const reserved = buffer.readUInt16LE(0);
  const type = buffer.readUInt16LE(2);
  const count = buffer.readUInt16LE(4);
  if (reserved !== 0 || (type !== 1 && type !== 2) || count <= 0) {
    throw new ImageValidationError('Invalid ICO header.');
  }

  let bestOffset = 0;
  let bestSize = 0;
  let bestScore = -1;

  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    if (entryOffset + 16 > buffer.length) break;
    const w = buffer[entryOffset] || 256;
    const h = buffer[entryOffset + 1] || 256;
    const bytesInRes = buffer.readUInt32LE(entryOffset + 8);
    const imgOffset = buffer.readUInt32LE(entryOffset + 12);
    if (imgOffset + bytesInRes <= buffer.length && bytesInRes > 0) {
      const score = w * h;
      if (score > bestScore) {
        bestScore = score;
        bestOffset = imgOffset;
        bestSize = bytesInRes;
      }
    }
  }

  if (bestSize <= 0) {
    throw new ImageValidationError('No readable image found in ICO file.');
  }

  const slice = buffer.subarray(bestOffset, bestOffset + bestSize);
  // Embedded PNG check
  if (slice.subarray(0, 4).toString('hex').toLowerCase() === '89504e47') {
    await sharp(slice, { limitInputPixels: false }).metadata();
    return Buffer.from(slice);
  }

  throw new ImageValidationError('Only PNG-encoded ICO icons are supported.');
}

export interface PreparedUploadedImage {
  buffer: Buffer;
  mimeType: string;
  ext: string;
  isSvgPassthrough: boolean;
}

/**
 * Validates and prepares any uploaded image buffer of any size or image format.
 * Preserves SVG passthrough for vector scopes (brands/categories/general), rejects unsafe SVGs/non-images,
 * normalizes BMP/ICO/TIFF/HEIC (and feed SVGs) into Sharp-ready browser-safe PNG, and keeps PNG/JPEG/WebP/AVIF/GIF intact.
 */
export async function prepareUploadedImage(opts: {
  buffer: Buffer;
  reportedMime?: string;
  originalName?: string;
  scope: UploadScope;
}): Promise<PreparedUploadedImage> {
  const { buffer, scope } = opts;
  const reportedMime = String(opts.reportedMime || '').trim().toLowerCase();
  const originalName = String(opts.originalName || '').trim().toLowerCase();

  if (!buffer || buffer.length < 4) {
    throw new ImageValidationError('Empty or invalid image file.');
  }

  // Block explicit non-image uploads (videos, audio, scripts, HTML) immediately
  if (
    reportedMime &&
    !reportedMime.startsWith('image/') &&
    reportedMime !== 'application/octet-stream' &&
    reportedMime !== 'binary/octet-stream'
  ) {
    throw new ImageValidationError('Only image files are allowed. Videos and other files are not permitted.');
  }

  // Detect SVG via mime, extension, or XML/SVG prefix
  const headerSnippet = buffer.toString('utf-8', 0, Math.min(buffer.length, 512)).toLowerCase();
  const looksLikeSvg =
    reportedMime === 'image/svg+xml' ||
    originalName.endsWith('.svg') ||
    headerSnippet.includes('<svg');

  if (looksLikeSvg) {
    if (!isSafeSvgBuffer(buffer)) {
      throw new ImageValidationError(
        'File signature verification failed or unsafe content detected in the image payload.'
      );
    }

    if (scope === 'feed') {
      const pngBuffer = await sharp(buffer, { limitInputPixels: false }).png().toBuffer();
      return {
        buffer: pngBuffer,
        mimeType: 'image/png',
        ext: '.png',
        isSvgPassthrough: false,
      };
    }

    return {
      buffer,
      mimeType: 'image/svg+xml',
      ext: '.svg',
      isSvgPassthrough: true,
    };
  }

  // Handle BMP magic bytes
  if (buffer.subarray(0, 2).toString('ascii') === 'BM') {
    const pngBuffer = await convertBmpBufferToPng(buffer);
    return {
      buffer: pngBuffer,
      mimeType: 'image/png',
      ext: '.png',
      isSvgPassthrough: false,
    };
  }

  // Handle ICO magic bytes
  if (
    buffer.length >= 22 &&
    buffer.readUInt16LE(0) === 0 &&
    (buffer.readUInt16LE(2) === 1 || buffer.readUInt16LE(2) === 2)
  ) {
    const pngBuffer = await convertIcoBufferToPng(buffer);
    return {
      buffer: pngBuffer,
      mimeType: 'image/png',
      ext: '.png',
      isSvgPassthrough: false,
    };
  }

  // Verify any remaining raster format natively via Sharp metadata (JPEG, PNG, WebP, GIF, TIFF, AVIF, HEIC/HEIF, RAW, etc.)
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(buffer, { animated: true, limitInputPixels: false }).metadata();
  } catch {
    throw new ImageValidationError(
      'Invalid or corrupted image file. Only valid image files are permitted.'
    );
  }

  if (!meta.format || !meta.width || !meta.height) {
    throw new ImageValidationError('Unable to decode image dimensions. Please select a valid image file.');
  }

  switch (meta.format) {
    case 'png':
      return { buffer, mimeType: 'image/png', ext: '.png', isSvgPassthrough: false };
    case 'jpeg':
      return { buffer, mimeType: 'image/jpeg', ext: '.jpg', isSvgPassthrough: false };
    case 'webp':
      return { buffer, mimeType: 'image/webp', ext: '.webp', isSvgPassthrough: false };
    case 'gif':
      return { buffer, mimeType: 'image/gif', ext: '.gif', isSvgPassthrough: false };
    case 'heif': {
      if (isAvifIsoBmff(buffer)) {
        return { buffer, mimeType: 'image/avif', ext: '.avif', isSvgPassthrough: false };
      }
      // HEIC/HEIF photos are not universally previewable in all browsers: normalize to lossless PNG
      // while Sharp immediately builds AVIF + WebP + responsive sizes in the background queue.
      const normalizedPng = await sharp(buffer, { limitInputPixels: false }).rotate().png().toBuffer();
      return { buffer: normalizedPng, mimeType: 'image/png', ext: '.png', isSvgPassthrough: false };
    }
    default: {
      // TIFF, RAW, or any other Sharp-supported image format -> normalize to browser-safe PNG + Sharp AVIF/WebP queue
      const normalizedPng = await sharp(buffer, { limitInputPixels: false }).rotate().png().toBuffer();
      return { buffer: normalizedPng, mimeType: 'image/png', ext: '.png', isSvgPassthrough: false };
    }
  }
}

/**
 * Validates file buffer magic bytes to prevent disguised/malicious payloads.
 * Supports JPG, JPEG, PNG, WebP, AVIF/HEIC (ISOBMFF ftyp), GIF (animated), TIFF, BMP, ICO, and sanitized SVG.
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
    case 'image/pjpeg':
    case 'image/jfif':
      return hexHeader.startsWith('ffd8ff');

    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );

    case 'image/avif':
      return isAvifIsoBmff(buffer);

    case 'image/heic':
    case 'image/heif':
    case 'image/heic-sequence':
    case 'image/heif-sequence':
      return isHeifIsoBmff(buffer);

    case 'image/gif': {
      if (buffer.length < 6) return false;
      const sig = buffer.subarray(0, 6).toString('ascii');
      return sig === 'GIF87a' || sig === 'GIF89a';
    }

    case 'image/bmp':
    case 'image/x-ms-bmp':
      return buffer.subarray(0, 2).toString('ascii') === 'BM';

    case 'image/tiff':
    case 'image/x-tiff':
      return hexHeader.startsWith('49492a00') || hexHeader.startsWith('4d4d002a');

    case 'image/x-icon':
    case 'image/vnd.microsoft.icon':
      return (
        buffer.length >= 22 &&
        buffer.readUInt16LE(0) === 0 &&
        (buffer.readUInt16LE(2) === 1 || buffer.readUInt16LE(2) === 2)
      );

    case 'image/svg+xml':
      return isSafeSvgBuffer(buffer);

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
    case '.jfif':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.avif':
      return 'image/avif';
    case '.gif':
      return 'image/gif';
    case '.bmp':
      return 'image/bmp';
    case '.tif':
    case '.tiff':
      return 'image/tiff';
    case '.heic':
      return 'image/heic';
    case '.heif':
      return 'image/heif';
    case '.ico':
      return 'image/x-icon';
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
      if (
        ![
          '.png',
          '.jpg',
          '.jpeg',
          '.jfif',
          '.webp',
          '.avif',
          '.gif',
          '.bmp',
          '.tif',
          '.tiff',
          '.heic',
          '.heif',
          '.svg',
        ].includes(ext)
      ) {
        continue;
      }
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
