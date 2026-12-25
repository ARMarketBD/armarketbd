import fs from 'fs';
import path from 'path';
import { DATA_DIR, UPLOADS_DIR, PRIVATE_STORAGE_DIR } from '../../config/paths';
import crypto from 'crypto';
import sharp from 'sharp';
import { database } from '../../database/drizzle';
import { getImageSettings } from './imageSettingsService';

export const UPLOADS_BASE_DIR = UPLOADS_DIR;
export const OPTIMIZED_SUBDIR = '_optimized';
export const OPTIMIZED_BASE_DIR = path.join(UPLOADS_BASE_DIR, OPTIMIZED_SUBDIR);
export const TEMP_UPLOADS_DIR = path.resolve(PRIVATE_STORAGE_DIR, 'tmp-uploads');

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
  | 'kyc'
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

function ensureStorageDirs(): void {
  for (const dir of [UPLOADS_BASE_DIR, OPTIMIZED_BASE_DIR, TEMP_UPLOADS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

ensureStorageDirs();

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
  if (!buffer || buffer.length < 4 || buffer.length > 1024 * 1024) return false;
  const svgText = buffer.toString('utf-8').toLowerCase();
  if (!svgText.includes('<svg')) return false;
  const dangerousPatterns = [
    '<script',
    'javascript:',
    'vbscript:',
    'onload=',
    'onerror=',
    'onclick=',
    'onmouseover=',
    'xlink:href="javascript',
    '<iframe',
    '<object',
    '<embed',
    '<foreignobject',
    '<!doctype',
    '<!entity',
    '@import',
    'url(',
  ];
  for (const pattern of dangerousPatterns) {
    if (svgText.includes(pattern)) return false;
  }
  if (/(?:href|src)\s*=\s*['"]\s*(?:https?:|\/\/|file:|data:)/i.test(svgText)) return false;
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
  isAnimated: boolean;
}

/**
 * Validates and prepares any uploaded image buffer of any size or image format.
 * Rasterizes validated SVGs and rejects unsafe SVGs/non-images,
 * normalizes BMP/ICO/TIFF/HEIC (and feed SVGs) into Sharp-ready PNG in memory, and tracks animation frames.
 */
export async function prepareUploadedImage(opts: {
  buffer: Buffer;
  reportedMime?: string;
  originalName?: string;
  scope: UploadScope;
}): Promise<PreparedUploadedImage> {
  const { buffer } = opts;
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

    // SVG is never served back as active markup. Rasterize it through Sharp
    // after validation so script/event-handler content cannot execute in browsers.
    try {
      const pngBuffer = await sharp(buffer, { limitInputPixels: false }).png().toBuffer();
      return {
        buffer: pngBuffer,
        mimeType: 'image/png',
        ext: '.png',
        isSvgPassthrough: false,
        isAnimated: false,
      };
    } catch {
      throw new ImageValidationError('SVG could not be safely rasterized.');
    }
  }

  // Handle BMP magic bytes
  if (buffer.subarray(0, 2).toString('ascii') === 'BM') {
    const pngBuffer = await convertBmpBufferToPng(buffer);
    return {
      buffer: pngBuffer,
      mimeType: 'image/png',
      ext: '.png',
      isSvgPassthrough: false,
      isAnimated: false,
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
      isAnimated: false,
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

  const isAnimated = Boolean(meta.pages && meta.pages > 1);

  switch (meta.format) {
    case 'png':
      return { buffer, mimeType: 'image/png', ext: '.png', isSvgPassthrough: false, isAnimated };
    case 'jpeg':
      return { buffer, mimeType: 'image/jpeg', ext: '.jpg', isSvgPassthrough: false, isAnimated: false };
    case 'webp':
      return { buffer, mimeType: 'image/webp', ext: '.webp', isSvgPassthrough: false, isAnimated };
    case 'gif':
      return { buffer, mimeType: 'image/gif', ext: '.gif', isSvgPassthrough: false, isAnimated };
    case 'heif': {
      if (isAvifIsoBmff(buffer)) {
        return { buffer, mimeType: 'image/avif', ext: '.avif', isSvgPassthrough: false, isAnimated };
      }
      // HEIC/HEIF photos -> normalize in memory to PNG ready for AVIF+WebP encoding
      const normalizedPng = await sharp(buffer, { limitInputPixels: false }).rotate().png().toBuffer();
      return { buffer: normalizedPng, mimeType: 'image/png', ext: '.png', isSvgPassthrough: false, isAnimated: false };
    }
    default: {
      // TIFF, RAW, or any other Sharp-supported image format -> normalize in memory to PNG ready for AVIF+WebP encoding
      const normalizedPng = await sharp(buffer, { limitInputPixels: false }).rotate().png().toBuffer();
      return { buffer: normalizedPng, mimeType: 'image/png', ext: '.png', isSvgPassthrough: false, isAnimated: false };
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

export const KYC_AVIF_QUALITY = 82; // Strictly within 80-85% for crystal-clear readable NID/Trade License text
export const KYC_MAX_DIMENSION = 3200;

export interface ConvertedKycImage {
  hostedUrl: string;
  absolutePath: string;
  filename: string;
  mimeType: 'image/avif';
  quality: number;
  size: number;
  width: number | null;
  height: number | null;
}

/**
 * Validates any KYC image format of any size and automatically encodes it to high-clarity AVIF (82% quality, 4:4:4)
 * stored safely under /uploads/kyc/. Preserves readable text on NID, Trade License, and photographs.
 */
export async function convertKycImageToAvif(opts: {
  buffer: Buffer;
  reportedMime?: string;
  originalName?: string;
}): Promise<ConvertedKycImage> {
  const prepared = await prepareUploadedImage({
    buffer: opts.buffer,
    reportedMime: opts.reportedMime,
    originalName: opts.originalName,
    scope: 'kyc',
  });

  const kycDir = ensureScopeDir('kyc');
  const avifBuffer = await sharp(prepared.buffer, { limitInputPixels: false })
    .rotate()
    .resize({
      width: KYC_MAX_DIMENSION,
      height: KYC_MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .avif({
      quality: KYC_AVIF_QUALITY,
      effort: 4,
      chromaSubsampling: '4:4:4',
    })
    .toBuffer();

  const outMeta = await sharp(avifBuffer, { limitInputPixels: false }).metadata();
  const safeFilename = `kyc-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.avif`;
  const targetPath = path.join(kycDir, safeFilename);
  await writeFileAtomic(targetPath, avifBuffer);

  return {
    hostedUrl: `/uploads/kyc/${safeFilename}`,
    absolutePath: targetPath,
    filename: safeFilename,
    mimeType: 'image/avif',
    quality: KYC_AVIF_QUALITY,
    size: avifBuffer.length,
    width: outMeta.width ?? null,
    height: outMeta.height ?? null,
  };
}

/**
 * If a KYC field arrives as an inline base64 data:image/... payload, automatically converts
 * it into a hosted AVIF file (82% quality) and returns its /uploads/kyc/*.avif path.
 */
export async function normalizeKycFieldValueToAvif(value: string | undefined): Promise<string | undefined> {
  if (!value || typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return trimmed;

  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(trimmed);
  if (!match) {
    return trimmed;
  }

  const reportedMime = match[1].toLowerCase();
  const decodedBuffer = Buffer.from(match[2], 'base64');
  const converted = await convertKycImageToAvif({
    buffer: decodedBuffer,
    reportedMime,
  });
  return converted.hostedUrl;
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

export async function getImageAssetByPublicUrl(publicUrl: string): Promise<ImageAssetRecord | null> {
  try {
    const row = await database
      .prepare('SELECT * FROM image_assets WHERE public_url = ? LIMIT 1')
      .get(publicUrl) as ImageAssetRecord | undefined;
    return row || null;
  } catch {
    return null;
  }
}

const LEGACY_RASTER_EXT_REGEX = /\.(png|jpe?g|jfif|bmp|tiff?|heic|heif|gif|ico)$/i;

/**
 * Resolves an incoming /uploads/* URL to its asset record, including transparent lookup
 * from any legacy raster filename (e.g. .png/.jpg) to its migrated .avif/.webp URL.
 */
export async function resolveImageAssetForRequestUrl(publicUrl: string): Promise<ImageAssetRecord | null> {
  const direct = await getImageAssetByPublicUrl(publicUrl);
  if (direct) return direct;

  if (LEGACY_RASTER_EXT_REGEX.test(publicUrl)) {
    const base = publicUrl.replace(LEGACY_RASTER_EXT_REGEX, '');
    const avifMatch = await getImageAssetByPublicUrl(`${base}.avif`);
    if (avifMatch) return avifMatch;
    const webpMatch = await getImageAssetByPublicUrl(`${base}.webp`);
    if (webpMatch) return webpMatch;
  }
  return null;
}

export function buildConvertedPublicUrl(
  scope: UploadScope,
  prefix: string,
  isAnimated: boolean,
  isSvgPassthrough = false
): string {
  const safeScope = scope.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'general';
  const safePrefix = prefix.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || safeScope;
  const randomToken = crypto.randomBytes(8).toString('hex');
  const ext = isSvgPassthrough ? '.svg' : isAnimated ? '.webp' : '.avif';
  return `/uploads/${safeScope}/${safePrefix}-${Date.now()}-${randomToken}${ext}`;
}

export function verifyVariantsOnDisk(variantsJson: string | null | undefined, isAnimated = false): boolean {
  if (!variantsJson) return false;
  try {
    const manifest = JSON.parse(variantsJson) as VariantManifest;
    const avifEntries = Object.values(manifest.avif || {});
    const webpEntries = Object.values(manifest.webp || {});

    if (isAnimated) {
      if (!manifest.webp?.orig || webpEntries.length === 0) return false;
    } else {
      if (!manifest.avif?.orig || !manifest.webp?.orig) return false;
      if (avifEntries.length === 0 || webpEntries.length === 0) return false;
    }

    for (const rel of [...avifEntries, ...webpEntries]) {
      const abs = path.resolve(UPLOADS_BASE_DIR, rel);
      if (!abs.startsWith(UPLOADS_BASE_DIR + path.sep) || !fs.existsSync(abs)) {
        return false;
      }
      const st = fs.statSync(abs);
      if (st.size <= 0) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function verifyGeneratedOutputFiles(manifest: VariantManifest): Promise<void> {
  for (const [key, rel] of Object.entries(manifest.avif || {})) {
    const abs = path.resolve(UPLOADS_BASE_DIR, rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).size <= 0) {
      throw new Error(`AVIF output file missing or empty for key "${key}"`);
    }
    const meta = await sharp(abs, { limitInputPixels: false }).metadata();
    if (!meta.width || !meta.height || meta.format !== 'heif') {
      throw new Error(`Invalid AVIF output metadata for key "${key}"`);
    }
  }
  for (const [key, rel] of Object.entries(manifest.webp || {})) {
    const abs = path.resolve(UPLOADS_BASE_DIR, rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).size <= 0) {
      throw new Error(`WebP output file missing or empty for key "${key}"`);
    }
    const meta = await sharp(abs, { animated: true, limitInputPixels: false }).metadata();
    if (!meta.width || !meta.height || meta.format !== 'webp') {
      throw new Error(`Invalid WebP output metadata for key "${key}"`);
    }
  }
}

async function findCompletedByHashAndVersion(sha256: string, qualityVersion: number): Promise<ImageAssetRecord | null> {
  try {
    const rows = await database
      .prepare(
        `SELECT * FROM image_assets
         WHERE sha256 = ? AND quality_version = ? AND status = 'completed' AND variants_json IS NOT NULL
         ORDER BY updated_at DESC`
      )
      .all(sha256, qualityVersion) as unknown as ImageAssetRecord[];

    for (const row of rows) {
      if (verifyVariantsOnDisk(row.variants_json, Boolean(row.is_animated))) {
        return row;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function safeUnlink(filePath: string | undefined | null): Promise<void> {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
  } catch {
    // ignore unlink failure
  }
}

export interface RegisterAssetOptions {
  publicUrl: string;
  absolutePath?: string;
  buffer?: Buffer;
  mimeType?: string;
  skipOptimization?: boolean;
  isSvgPassthrough?: boolean;
  isAnimated?: boolean;
}

/**
 * Registers an image upload and enqueues background Sharp AVIF+WebP conversion
 * using only an ephemeral temp staging file that is guaranteed to be deleted immediately
 * after conversion verification (or on failure). Zero original backups are stored on disk or in DB.
 */
export async function registerAndEnqueueImage(opts: RegisterAssetOptions): Promise<ImageAssetRecord> {
  if (isKycUploadPath(opts.publicUrl)) {
    throw new ImageValidationError('KYC documents must use private KYC storage.', 400);
  }

  ensureStorageDirs();
  const now = new Date().toISOString();
  const settings = getImageSettings();
  const mimeType = (opts.mimeType || (opts.absolutePath ? getMimeFromExt(opts.absolutePath) : 'image/avif')).toLowerCase();
  const isSvg =
    Boolean(opts.isSvgPassthrough) ||
    mimeType === 'image/svg+xml' ||
    opts.publicUrl.toLowerCase().endsWith('.svg');
  const skipOptimization = Boolean(opts.skipOptimization) || isSvg;

  const existing = await getImageAssetByPublicUrl(opts.publicUrl);
  if (
    existing &&
    existing.quality_version === settings.qualityVersion &&
    existing.status === 'completed' &&
    verifyVariantsOnDisk(existing.variants_json, Boolean(existing.is_animated))
  ) {
    if (existing.original_path !== '') {
      await database.prepare(`UPDATE image_assets SET original_path = '', updated_at = ? WHERE id = ?`).run(now, existing.id);
    }
    return (await getImageAssetByPublicUrl(opts.publicUrl))!;
  }

  const fileBuffer =
    opts.buffer ??
    (opts.absolutePath && fs.existsSync(opts.absolutePath)
      ? await fs.promises.readFile(opts.absolutePath)
      : undefined);

  if (!fileBuffer || fileBuffer.length === 0) {
    throw new ImageValidationError('Image payload is empty or unreadable.');
  }

  const sha256 = computeSha256(fileBuffer);
  const assetId = existing?.id || `img_${crypto.randomBytes(10).toString('hex')}`;

  if (skipOptimization) {
    if (isSvg && opts.absolutePath && !fs.existsSync(opts.absolutePath)) {
      await writeFileAtomic(opts.absolutePath, fileBuffer);
    }
    if (existing) {
      await database
        .prepare(
          `UPDATE image_assets
           SET sha256 = ?, original_path = '', mime_type = ?, is_svg = ?, skip_optimization = 1,
               status = 'skipped', quality_version = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(sha256, mimeType, isSvg ? 1 : 0, settings.qualityVersion, now, assetId);
    } else {
      await database
        .prepare(
          `INSERT INTO image_assets (
            id, public_url, sha256, original_path, mime_type, is_svg, skip_optimization,
            quality_version, status, created_at, updated_at
          ) VALUES (?, ?, ?, '', ?, ?, 1, ?, 'skipped', ?, ?)`
        )
        .run(assetId, opts.publicUrl, sha256, mimeType, isSvg ? 1 : 0, settings.qualityVersion, now, now);
    }
    return (await getImageAssetByPublicUrl(opts.publicUrl))!;
  }

  const targetMime = opts.isAnimated ? 'image/webp' : 'image/avif';

  // Deduplication check: if identical SHA-256 + qualityVersion already converted & verified on disk, reuse immediately
  const reusable = await findCompletedByHashAndVersion(sha256, settings.qualityVersion);
  if (reusable) {
    if (existing) {
      await database
        .prepare(
          `UPDATE image_assets
           SET sha256 = ?, original_path = '', mime_type = ?, width = ?, height = ?,
               has_alpha = ?, is_animated = ?, is_svg = 0, skip_optimization = 0,
               quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          sha256,
          reusable.is_animated ? 'image/webp' : 'image/avif',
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
      await database
        .prepare(
          `INSERT INTO image_assets (
            id, public_url, sha256, original_path, mime_type, width, height,
            has_alpha, is_animated, is_svg, skip_optimization, quality_version,
            status, variants_json, created_at, updated_at
          ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 0, 0, ?, 'completed', ?, ?, ?)`
        )
        .run(
          assetId,
          opts.publicUrl,
          sha256,
          reusable.is_animated ? 'image/webp' : 'image/avif',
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
    return (await getImageAssetByPublicUrl(opts.publicUrl))!;
  }

  // Write ephemeral temp staging file OUTSIDE public uploads/ strictly for the active job duration
  const tempPath = path.join(TEMP_UPLOADS_DIR, `up-${assetId}-${crypto.randomBytes(4).toString('hex')}.upload.tmp`);
  await fs.promises.writeFile(tempPath, fileBuffer);

  try {
    if (existing) {
      await database
        .prepare(
          `UPDATE image_assets
           SET sha256 = ?, original_path = '', mime_type = ?, is_svg = 0, skip_optimization = 0,
               quality_version = ?, status = 'pending', variants_json = NULL, updated_at = ?
           WHERE id = ?`
        )
        .run(sha256, targetMime, settings.qualityVersion, now, assetId);
    } else {
      await database
        .prepare(
          `INSERT INTO image_assets (
            id, public_url, sha256, original_path, mime_type, is_svg, skip_optimization,
            quality_version, status, created_at, updated_at
          ) VALUES (?, ?, ?, '', ?, 0, 0, ?, 'pending', ?, ?)`
        )
        .run(assetId, opts.publicUrl, sha256, targetMime, settings.qualityVersion, now, now);
    }

    await enqueueConversionJob(assetId, sha256, settings.qualityVersion, tempPath);
  } catch (err) {
    await safeUnlink(tempPath);
    throw err;
  }

  return (await getImageAssetByPublicUrl(opts.publicUrl))!;
}

/**
 * Unified upload persistence helper for all non-KYC routes.
 * Never writes original raster images to /uploads/; returns converted .avif/.webp URL immediately.
 */
export async function persistPreparedUpload(opts: {
  prepared: PreparedUploadedImage;
  scope: UploadScope;
  prefix: string;
}): Promise<{
  hostedUrl: string;
  filename: string;
  mimeType: string;
  size: number;
  asset: ImageAssetRecord;
}> {
  const hostedUrl = buildConvertedPublicUrl(
    opts.scope,
    opts.prefix,
    opts.prepared.isAnimated,
    opts.prepared.isSvgPassthrough
  );
  const filename = path.posix.basename(hostedUrl);

  if (opts.prepared.isSvgPassthrough) {
    const scopeDir = ensureScopeDir(opts.scope);
    const targetPath = path.join(scopeDir, filename);
    await writeFileAtomic(targetPath, opts.prepared.buffer);
    const asset = await registerAndEnqueueImage({
      publicUrl: hostedUrl,
      absolutePath: targetPath,
      buffer: opts.prepared.buffer,
      mimeType: 'image/svg+xml',
      isSvgPassthrough: true,
      isAnimated: false,
    });
    return {
      hostedUrl,
      filename,
      mimeType: 'image/svg+xml',
      size: opts.prepared.buffer.length,
      asset,
    };
  }

  const asset = await registerAndEnqueueImage({
    publicUrl: hostedUrl,
    buffer: opts.prepared.buffer,
    mimeType: opts.prepared.mimeType,
    isAnimated: opts.prepared.isAnimated,
  });

  return {
    hostedUrl,
    filename,
    mimeType: opts.prepared.isAnimated ? 'image/webp' : 'image/avif',
    size: opts.prepared.buffer.length,
    asset,
  };
}

async function enqueueConversionJob(
  assetId: string,
  sha256: string,
  qualityVersion: number,
  tempPath: string
): Promise<boolean> {
  return database.transaction(async () => {
    const existingJob = await database
      .prepare(
        `SELECT id, temp_path FROM image_jobs
       WHERE sha256 = ? AND quality_version = ? AND status IN ('pending', 'processing')
       LIMIT 1`
      )
      .get(sha256, qualityVersion) as { id: string; temp_path?: string } | undefined;

    if (existingJob) {
      // Another active job is already converting identical SHA-256 + version; remove duplicate temp file immediately
      if (existingJob.temp_path && path.resolve(existingJob.temp_path) !== path.resolve(tempPath)) {
        void safeUnlink(tempPath);
      }
      scheduleQueueDrain();
      return false;
    }

    const now = new Date().toISOString();
    const jobId = `job_${crypto.randomBytes(10).toString('hex')}`;
    await database
      .prepare(
        `INSERT INTO image_jobs (id, asset_id, sha256, quality_version, temp_path, status, attempts, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
      )
      .run(jobId, assetId, sha256, qualityVersion, tempPath, now, now);

    scheduleQueueDrain();
    return true;
  });
}

const assetWaiters = new Map<string, Array<(asset: ImageAssetRecord | null) => void>>();

async function notifyAssetWaiters(publicUrl: string): Promise<void> {
  const callbacks = assetWaiters.get(publicUrl);
  if (!callbacks || callbacks.length === 0) return;
  assetWaiters.delete(publicUrl);
  const record = await getImageAssetByPublicUrl(publicUrl);
  for (const cb of callbacks) {
    try {
      cb(record);
    } catch {
      // ignore waiter callback failure
    }
  }
}

async function notifyAssetWaitersForSha(sha256: string): Promise<void> {
  try {
    const rows = await database
      .prepare('SELECT public_url FROM image_assets WHERE sha256 = ?')
      .all(sha256) as Array<{ public_url: string }>;
    for (const row of rows) {
      await notifyAssetWaiters(row.public_url);
    }
  } catch {
    // ignore
  }
}

export async function waitForImageAssetReady(
  publicUrl: string,
  timeoutMs = 15000
): Promise<ImageAssetRecord | null> {
  const current = await resolveImageAssetForRequestUrl(publicUrl);
  if (!current || (current.status !== 'pending' && current.status !== 'processing')) {
    return current;
  }

  const targetUrl = current.public_url;
  return new Promise<ImageAssetRecord | null>((resolve) => {
    const timer = setTimeout(async () => {
      const list = assetWaiters.get(targetUrl);
      if (list) {
        const filtered = list.filter((fn) => fn !== onDone);
        if (filtered.length > 0) assetWaiters.set(targetUrl, filtered);
        else assetWaiters.delete(targetUrl);
      }
      resolve(await getImageAssetByPublicUrl(targetUrl).catch(() => null));
    }, timeoutMs);

    const onDone = (asset: ImageAssetRecord | null) => {
      clearTimeout(timer);
      resolve(asset);
    };

    const existing = assetWaiters.get(targetUrl) || [];
    existing.push(onDone);
    assetWaiters.set(targetUrl, existing);
  });
}

let isWorkerRunning = false;
let drainScheduled = false;

function scheduleQueueDrain(): void {
  if (drainScheduled || isWorkerRunning) return;
  drainScheduled = true;
  database.afterCommit(() => {
    setImmediate(() => {
      drainScheduled = false;
      void drainQueue();
    });
  });
}

async function writeFileAtomic(targetPath: string, data: Buffer): Promise<void> {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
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

async function convertBufferToOptimizedVariants(
  inputBuffer: Buffer,
  sha256: string,
  qualityVersion: number
): Promise<{
  manifest: VariantManifest;
  origWidth: number;
  origHeight: number;
  hasAlpha: boolean;
  isAnimated: boolean;
}> {
  const settings = getImageSettings();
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

  const variantDirRel = path.posix.join(OPTIMIZED_SUBDIR, sha256, `v${qualityVersion}`);
  const variantDirAbs = path.join(UPLOADS_BASE_DIR, variantDirRel);
  if (!fs.existsSync(variantDirAbs)) {
    fs.mkdirSync(variantDirAbs, { recursive: true });
  }

  const manifest: VariantManifest = {
    avif: {},
    webp: {},
  };

  try {
    if (isAnimated) {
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
    } else {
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

    await verifyGeneratedOutputFiles(manifest);
    return { manifest, origWidth, origHeight, hasAlpha, isAnimated };
  } catch (err) {
    // Clean up any partial variant files on failure
    for (const rel of [...Object.values(manifest.avif || {}), ...Object.values(manifest.webp || {})]) {
      await safeUnlink(path.join(UPLOADS_BASE_DIR, rel));
    }
    throw err;
  }
}

async function processSingleAsset(
  asset: ImageAssetRecord,
  qualityVersion: number,
  sourceTempPath: string | undefined
): Promise<void> {
  // If another asset with identical sha256+version just finished, reuse immediately
  const completedDup = await findCompletedByHashAndVersion(asset.sha256, qualityVersion);
  if (completedDup && completedDup.variants_json) {
    const now = new Date().toISOString();
    await database
      .prepare(
        `UPDATE image_assets
         SET original_path = '', mime_type = ?, width = ?, height = ?, has_alpha = ?, is_animated = ?,
             quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
         WHERE sha256 = ? AND (id = ? OR status IN ('pending', 'processing'))`
      )
      .run(
        completedDup.is_animated ? 'image/webp' : 'image/avif',
        completedDup.width,
        completedDup.height,
        completedDup.has_alpha,
        completedDup.is_animated,
        qualityVersion,
        completedDup.variants_json,
        now,
        asset.sha256,
        asset.id
      );
    return;
  }

  if (!sourceTempPath || !fs.existsSync(sourceTempPath)) {
    throw new Error('Temporary staging image missing for conversion.');
  }

  const inputBuffer = await fs.promises.readFile(sourceTempPath);
  const { manifest, origWidth, origHeight, hasAlpha, isAnimated } = await convertBufferToOptimizedVariants(
    inputBuffer,
    asset.sha256,
    qualityVersion
  );

  const now = new Date().toISOString();
  const variantsJson = JSON.stringify(manifest);

  await database
    .prepare(
      `UPDATE image_assets
       SET original_path = '', mime_type = ?, width = ?, height = ?, has_alpha = ?, is_animated = ?,
           quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
       WHERE sha256 = ? AND (id = ? OR status IN ('pending', 'processing'))`
    )
    .run(
      isAnimated ? 'image/webp' : 'image/avif',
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
      const nextJob = await database
        .prepare(
          `SELECT id, asset_id, sha256, quality_version, temp_path, attempts
           FROM image_jobs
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
            temp_path?: string;
            attempts: number;
          }
        | undefined;

      if (!nextJob) break;

      const now = new Date().toISOString();
      await database
        .prepare(`UPDATE image_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ? WHERE id = ?`)
        .run(now, nextJob.id);

      const asset = await database
        .prepare(`SELECT * FROM image_assets WHERE id = ? LIMIT 1`)
        .get(nextJob.asset_id) as ImageAssetRecord | undefined;

      if (!asset) {
        await safeUnlink(nextJob.temp_path);
        await database
          .prepare(
            `UPDATE image_jobs SET status = 'failed', temp_path = '', error_message = 'Asset record not found', updated_at = ? WHERE id = ?`
          )
          .run(new Date().toISOString(), nextJob.id);
        continue;
      }

      await database
        .prepare(`UPDATE image_assets SET status = 'processing', original_path = '', updated_at = ? WHERE id = ?`)
        .run(now, asset.id);

      try {
        await processSingleAsset(asset, nextJob.quality_version, nextJob.temp_path);
        const doneAt = new Date().toISOString();
        await database
          .prepare(
            `UPDATE image_jobs SET status = 'completed', temp_path = '', error_message = NULL, updated_at = ?
             WHERE sha256 = ? AND quality_version = ? AND status IN ('pending', 'processing')`
          )
          .run(doneAt, nextJob.sha256, nextJob.quality_version);
      } catch (err: any) {
        const errAt = new Date().toISOString();
        const message = err?.message || 'Sharp conversion error';
        console.error(`[ImageQueueWorker] Failed job ${nextJob.id} for ${asset.public_url}:`, message);

        await database
          .prepare(
            `UPDATE image_jobs SET status = 'failed', temp_path = '', error_message = ?, updated_at = ? WHERE id = ?`
          )
          .run(message, errAt, nextJob.id);

        await database
          .prepare(`UPDATE image_assets SET status = 'failed', original_path = '', updated_at = ? WHERE id = ?`)
          .run(errAt, asset.id);
      } finally {
        // Temporary source/original file MUST ALWAYS be deleted immediately upon completion or failure
        await safeUnlink(nextJob.temp_path);
        await database.prepare(`UPDATE image_jobs SET temp_path = '' WHERE id = ?`).run(nextJob.id);
        await notifyAssetWaitersForSha(asset.sha256);
      }

      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  } finally {
    isWorkerRunning = false;
  }
}

function replaceUrlAcrossString(input: string, oldUrl: string, newUrl: string): string {
  if (!input || !input.includes(oldUrl)) return input;
  return input.split(oldUrl).join(newUrl);
}

async function rewriteLegacyUrlReferences(oldUrl: string, newUrl: string): Promise<void> {
  if (!oldUrl || !newUrl || oldUrl === newUrl) return;

  const textColumnsByTable: Array<{ table: string; idCol: string; cols: string[] }> = [
    { table: 'products', idCol: 'id', cols: ['image_url'] },
    { table: 'users', idCol: 'id', cols: ['avatar', 'cover_photo', 'posts', 'joined_groups', 'reviews', 'tickets'] },
    { table: 'categories', idCol: 'id', cols: ['icon', 'image_url', 'banner_url'] },
    { table: 'brands', idCol: 'id', cols: ['logo_url'] },
    { table: 'homepage_banners', idCol: 'id', cols: ['image_url'] },
    { table: 'coupons', idCol: 'id', cols: ['banner_image'] },
    { table: 'blogs', idCol: 'id', cols: ['featured_image', 'content_html'] },
    { table: 'tickets', idCol: 'id', cols: ['attachment_url'] },
    { table: 'reviews', idCol: 'id', cols: ['image_urls'] },
    { table: 'feed_reports', idCol: 'id', cols: ['content_media_json'] },
    { table: 'orders', idCol: 'id', cols: ['items'] },
  ];

  for (const spec of textColumnsByTable) {
    try {
      const rows = await database
        .prepare(`SELECT ${spec.idCol}, ${spec.cols.join(', ')} FROM ${spec.table}`)
        .all() as Array<Record<string, any>>;

      for (const row of rows) {
        const setParts: string[] = [];
        const params: any[] = [];
        for (const col of spec.cols) {
          const val = row[col];
          if (typeof val === 'string' && val.includes(oldUrl)) {
            setParts.push(`${col} = ?`);
            params.push(replaceUrlAcrossString(val, oldUrl, newUrl));
          }
        }
        if (setParts.length > 0) {
          params.push(row[spec.idCol]);
          await database.prepare(`UPDATE ${spec.table} SET ${setParts.join(', ')} WHERE ${spec.idCol} = ?`).run(...params);
        }
      }
    } catch {
      // ignore missing/uninitialized optional tables
    }
  }

  // Also keep JSON snapshot files under data/ synchronized
  const dataDir = DATA_DIR;
  for (const jsonName of [
    'products.json',
    'users.json',
    'tickets.json',
    'coupons.json',
    'orders.json',
    'platform_settings.json',
  ]) {
    const jsonPath = path.join(dataDir, jsonName);
    try {
      if (!fs.existsSync(jsonPath)) continue;
      const content = fs.readFileSync(jsonPath, 'utf-8');
      if (!content.includes(oldUrl)) continue;
      const updated = replaceUrlAcrossString(content, oldUrl, newUrl);
      const tmp = `${jsonPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, updated, 'utf-8');
      fs.renameSync(tmp, jsonPath);
    } catch {
      // ignore JSON sync warning
    }
  }
}

async function isUrlReferencedAnywhereInDb(url: string): Promise<boolean> {
  const checks: Array<{ table: string; cols: string[] }> = [
    { table: 'products', cols: ['image_url'] },
    { table: 'users', cols: ['avatar', 'cover_photo', 'posts', 'joined_groups', 'reviews', 'tickets'] },
    { table: 'categories', cols: ['icon', 'image_url', 'banner_url'] },
    { table: 'brands', cols: ['logo_url'] },
    { table: 'homepage_banners', cols: ['image_url'] },
    { table: 'coupons', cols: ['banner_image'] },
    { table: 'blogs', cols: ['featured_image', 'content_html'] },
    { table: 'tickets', cols: ['attachment_url'] },
    { table: 'reviews', cols: ['image_urls'] },
    { table: 'feed_reports', cols: ['content_media_json'] },
    { table: 'orders', cols: ['items'] },
  ];

  for (const spec of checks) {
    try {
      const rows = await database.prepare(`SELECT ${spec.cols.join(', ')} FROM ${spec.table}`).all() as Array<Record<string, any>>;
      for (const row of rows) {
        for (const col of spec.cols) {
          if (typeof row[col] === 'string' && row[col].includes(url)) {
            return true;
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return false;
}

/**
 * Safely migrates pre-existing legacy original images under /uploads/* to converted AVIF/WebP,
 * updates DB references, removes stale temp files, clears original_path/temp_path in DB,
 * and deletes redundant original backup files ONLY after converted outputs are verified on disk.
 */
export async function cleanupAndMigrateLegacyUploadsOnStartup(): Promise<{
  migratedFiles: number;
  deletedOriginals: number;
  deletedTempFiles: number;
  clearedDbPaths: number;
}> {
  ensureStorageDirs();
  let migratedFiles = 0;
  let deletedOriginals = 0;
  let deletedTempFiles = 0;
  let clearedDbPaths = 0;

  // 1. Sweep orphaned temp files in TEMP_UPLOADS_DIR not tied to active pending/processing jobs
  const activeTempPaths = new Set(
    (
      await database
        .prepare(`SELECT temp_path FROM image_jobs WHERE status IN ('pending', 'processing') AND temp_path != ''`)
        .all() as Array<{ temp_path: string }>
    ).map((r) => path.resolve(r.temp_path))
  );

  if (fs.existsSync(TEMP_UPLOADS_DIR)) {
    for (const entry of fs.readdirSync(TEMP_UPLOADS_DIR, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const absTemp = path.resolve(TEMP_UPLOADS_DIR, entry.name);
      if (!activeTempPaths.has(absTemp)) {
        await safeUnlink(absTemp);
        deletedTempFiles++;
      }
    }
  }

  // 2. Sweep any stray *.tmp files left in uploads/ or _optimized/
  const walkAllFiles = async (dir: string, skipDirs: Set<string>): Promise<string[]> => {
    if (!fs.existsSync(dir)) return [];
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      if (skipDirs.has(entry.name.toLowerCase())) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await walkAllFiles(full, skipDirs)));
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
    return files;
  };

  for (const f of await walkAllFiles(UPLOADS_BASE_DIR, new Set(['kyc']))) {
    if (f.endsWith('.tmp')) {
      await safeUnlink(f);
      deletedTempFiles++;
    }
  }

  // 3. Clear any leftover temp_path values on finished/failed jobs
  try {
    const clearedJobs = await database
      .prepare(`UPDATE image_jobs SET temp_path = '' WHERE status IN ('completed', 'failed') AND temp_path != ''`)
      .run();
    clearedDbPaths += Number(clearedJobs.changes || 0);
  } catch {
    // ignore
  }

  // 4. Scan existing files under /uploads/<scope>/ (skip _optimized & kyc)
  const settings = getImageSettings();
  const legacyFiles = await walkAllFiles(UPLOADS_BASE_DIR, new Set([OPTIMIZED_SUBDIR.toLowerCase(), 'kyc']));

  for (const absPath of legacyFiles) {
    const rel = path.relative(UPLOADS_BASE_DIR, absPath).replace(/\\/g, '/');
    const scopeSegment = (rel.split('/')[0] || 'general').toLowerCase() as UploadScope;
    const ext = path.extname(absPath).toLowerCase();
    const legacyUrl = `/uploads/${rel}`;
    const now = new Date().toISOString();

    // Non-feed vector SVGs remain valid SVGs; ensure original_path = ''
    if (ext === '.svg' && scopeSegment !== 'feed') {
      const rawSvg = await fs.promises.readFile(absPath);
      if (isSafeSvgBuffer(rawSvg)) {
        const existingSvg = await getImageAssetByPublicUrl(legacyUrl);
        if (!existingSvg) {
          await registerAndEnqueueImage({
            publicUrl: legacyUrl,
            absolutePath: absPath,
            buffer: rawSvg,
            mimeType: 'image/svg+xml',
            isSvgPassthrough: true,
          });
        } else if (existingSvg.original_path !== '') {
          await database.prepare(`UPDATE image_assets SET original_path = '', updated_at = ? WHERE id = ?`).run(now, existingSvg.id);
          clearedDbPaths++;
        }
        continue;
      }
    }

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
        '.ico',
        '.svg',
      ].includes(ext)
    ) {
      continue;
    }

    const existing = await resolveImageAssetForRequestUrl(legacyUrl);

    try {
      // Case A: Already converted & verified variants exist on disk -> rewrite DB refs & delete original copy
      if (existing && existing.status === 'completed' && verifyVariantsOnDisk(existing.variants_json, Boolean(existing.is_animated))) {
        const targetExt = existing.is_animated ? '.webp' : '.avif';
        const targetUrl = LEGACY_RASTER_EXT_REGEX.test(existing.public_url)
          ? existing.public_url.replace(LEGACY_RASTER_EXT_REGEX, targetExt)
          : existing.public_url;

        if (targetUrl !== existing.public_url && !await getImageAssetByPublicUrl(targetUrl)) {
          await database
            .prepare(`UPDATE image_assets SET public_url = ?, original_path = '', updated_at = ? WHERE id = ?`)
            .run(targetUrl, now, existing.id);
        } else if (existing.original_path !== '') {
          await database
            .prepare(`UPDATE image_assets SET original_path = '', updated_at = ? WHERE id = ?`)
            .run(now, existing.id);
        }

        if (legacyUrl !== targetUrl) {
          await rewriteLegacyUrlReferences(legacyUrl, targetUrl);
        }

        // Only delete original copy after verifying variants exist on disk
        if (verifyVariantsOnDisk(existing.variants_json, Boolean(existing.is_animated))) {
          await safeUnlink(absPath);
          deletedOriginals++;
          clearedDbPaths++;
        }
        continue;
      }

      // Case B: Convert legacy original synchronously into AVIF + WebP, verify outputs, update DB, then unlink original
      const rawBuf = await fs.promises.readFile(absPath);
      const prepared = await prepareUploadedImage({
        buffer: rawBuf,
        originalName: path.basename(absPath),
        scope: ALLOWED_SCOPE_SET.has(scopeSegment) ? scopeSegment : 'general',
      });

      const sha256 = computeSha256(prepared.buffer);
      let reusable = await findCompletedByHashAndVersion(sha256, settings.qualityVersion);

      let manifestJson: string;
      let width: number | null;
      let height: number | null;
      let hasAlpha: number;
      let isAnimated: number;

      if (reusable && reusable.variants_json) {
        manifestJson = reusable.variants_json;
        width = reusable.width;
        height = reusable.height;
        hasAlpha = reusable.has_alpha;
        isAnimated = reusable.is_animated;
      } else {
        const converted = await convertBufferToOptimizedVariants(prepared.buffer, sha256, settings.qualityVersion);
        manifestJson = JSON.stringify(converted.manifest);
        width = converted.origWidth || null;
        height = converted.origHeight || null;
        hasAlpha = converted.hasAlpha ? 1 : 0;
        isAnimated = converted.isAnimated ? 1 : 0;
      }

      if (!verifyVariantsOnDisk(manifestJson, Boolean(isAnimated))) {
        throw new Error(`Converted outputs verification failed for ${legacyUrl}`);
      }

      const targetExt = isAnimated ? '.webp' : '.avif';
      const targetUrl = legacyUrl.replace(/\.[a-z0-9]+$/i, targetExt);
      const assetId = existing?.id || `img_${crypto.randomBytes(10).toString('hex')}`;
      const targetMime = isAnimated ? 'image/webp' : 'image/avif';

      if (existing) {
        const collision = targetUrl !== existing.public_url ? await getImageAssetByPublicUrl(targetUrl) : null;
        if (!collision) {
          await database
            .prepare(
              `UPDATE image_assets
               SET public_url = ?, sha256 = ?, original_path = '', mime_type = ?,
                   width = ?, height = ?, has_alpha = ?, is_animated = ?, is_svg = 0, skip_optimization = 0,
                   quality_version = ?, status = 'completed', variants_json = ?, updated_at = ?
               WHERE id = ?`
            )
            .run(targetUrl, sha256, targetMime, width, height, hasAlpha, isAnimated, settings.qualityVersion, manifestJson, now, assetId);
        }
      } else {
        const collision = await getImageAssetByPublicUrl(targetUrl);
        if (!collision) {
          await database
            .prepare(
              `INSERT INTO image_assets (
                id, public_url, sha256, original_path, mime_type, width, height,
                has_alpha, is_animated, is_svg, skip_optimization, quality_version,
                status, variants_json, created_at, updated_at
              ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 0, 0, ?, 'completed', ?, ?, ?)`
            )
            .run(assetId, targetUrl, sha256, targetMime, width, height, hasAlpha, isAnimated, settings.qualityVersion, manifestJson, now, now);
        }
      }

      if (legacyUrl !== targetUrl) {
        await rewriteLegacyUrlReferences(legacyUrl, targetUrl);
      }

      // Delete original file ONLY after converted AVIF+WebP outputs are verified on disk and DB updated
      await safeUnlink(absPath);
      migratedFiles++;
      deletedOriginals++;
    } catch (err) {
      console.warn(`[ImageCleanup] Could not migrate ${legacyUrl}:`, err);
      // If file is unreadable/unused anywhere in DB, clean it up so stale copies do not accumulate
      if (!existing && !await isUrlReferencedAnywhereInDb(legacyUrl)) {
        await safeUnlink(absPath);
        deletedOriginals++;
      }
    }
  }

  // 5. Ensure zero original_path entries remain in image_assets
  try {
    const res = await database
      .prepare(`UPDATE image_assets SET original_path = '' WHERE original_path != ''`)
      .run();
    clearedDbPaths += Number(res.changes || 0);
  } catch {
    // ignore
  }

  return { migratedFiles, deletedOriginals, deletedTempFiles, clearedDbPaths };
}

const ALLOWED_SCOPE_SET = new Set<UploadScope>([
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

/**
 * Recovers interrupted jobs on startup, cleans up any leftover original backups,
 * and ensures all pre-existing images are converted to AVIF/WebP without keeping originals.
 */
export async function startImageQueueWorker(): Promise<void> {
  try {
    ensureStorageDirs();
    const now = new Date().toISOString();

    const stuckJobs = await database
      .prepare(`SELECT id, asset_id, temp_path FROM image_jobs WHERE status = 'processing'`)
      .all() as Array<{ id: string; asset_id: string; temp_path?: string }>;

    for (const job of stuckJobs) {
      if (job.temp_path && fs.existsSync(job.temp_path)) {
        await database.prepare(`UPDATE image_jobs SET status = 'pending', updated_at = ? WHERE id = ?`).run(now, job.id);
        await database.prepare(`UPDATE image_assets SET status = 'pending', original_path = '', updated_at = ? WHERE id = ?`).run(now, job.asset_id);
      } else {
        await database
          .prepare(`UPDATE image_jobs SET status = 'failed', temp_path = '', error_message = 'Interrupted before completion', updated_at = ? WHERE id = ?`)
          .run(now, job.id);
        await database
          .prepare(`UPDATE image_assets SET status = 'failed', original_path = '', updated_at = ? WHERE id = ?`)
          .run(now, job.asset_id);
      }
    }

    setImmediate(() => {
      void cleanupAndMigrateLegacyUploadsOnStartup()
        .catch((err) => {
          console.warn('[ImageQueueWorker] Startup cleanup/migration warning:', err);
        })
        .finally(() => {
          scheduleQueueDrain();
        });
    });
  } catch (err) {
    console.error('[ImageQueueWorker] Startup initialization failed:', err);
  }
}

export async function enqueueReprocessAllAssets(): Promise<{ queuedCount: number; qualityVersion: number }> {
  ensureStorageDirs();
  const settings = getImageSettings();
  const now = new Date().toISOString();

  const assets = await database
    .prepare(
      `SELECT * FROM image_assets
       WHERE skip_optimization = 0 AND is_svg = 0`
    )
    .all() as unknown as ImageAssetRecord[];

  let queuedCount = 0;
  for (const asset of assets) {
    if (
      asset.quality_version === settings.qualityVersion &&
      asset.status === 'completed' &&
      verifyVariantsOnDisk(asset.variants_json, Boolean(asset.is_animated))
    ) {
      continue;
    }

    // Reprocess from the highest-resolution existing converted variant (no original backup retained)
    let sourcePath: string | null = null;
    if (asset.variants_json) {
      try {
        const manifest = JSON.parse(asset.variants_json) as VariantManifest;
        const candidateRel =
          manifest.webp?.orig ||
          manifest.avif?.orig ||
          Object.values(manifest.webp || {})[0] ||
          Object.values(manifest.avif || {})[0];
        if (candidateRel) {
          const abs = path.resolve(UPLOADS_BASE_DIR, candidateRel);
          if (abs.startsWith(UPLOADS_BASE_DIR + path.sep) && fs.existsSync(abs)) {
            sourcePath = abs;
          }
        }
      } catch {
        // ignore invalid manifest
      }
    }

    if (!sourcePath) continue;

    const tempPath = path.join(TEMP_UPLOADS_DIR, `reproc-${asset.id}-${crypto.randomBytes(4).toString('hex')}.tmp`);
    try {
      fs.copyFileSync(sourcePath, tempPath);
      await database
        .prepare(`UPDATE image_assets SET status = 'pending', original_path = '', quality_version = ?, updated_at = ? WHERE id = ?`)
        .run(settings.qualityVersion, now, asset.id);
      await enqueueConversionJob(asset.id, asset.sha256, settings.qualityVersion, tempPath);
      queuedCount++;
    } catch {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    }
  }

  return { queuedCount, qualityVersion: settings.qualityVersion };
}

export async function getImageQueueStats(): Promise<{
  totalAssets: number;
  completed: number;
  pending: number;
  processing: number;
  skipped: number;
  failed: number;
  queuedJobs: number;
}> {
  const counts = await database
    .prepare(`SELECT status, COUNT(*) as cnt FROM image_assets GROUP BY status`)
    .all() as Array<{ status: string; cnt: number }>;

  const map: Record<string, number> = {};
  let totalAssets = 0;
  for (const row of counts) {
    map[row.status] = Number(row.cnt || 0);
    totalAssets += Number(row.cnt || 0);
  }

  const jobRow = await database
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
