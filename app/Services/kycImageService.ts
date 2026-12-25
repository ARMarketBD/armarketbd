import fs from 'fs';
import path from 'path';
import { PRIVATE_STORAGE_DIR } from '../../config/paths';
import crypto from 'crypto';
import sharp from 'sharp';
import { database } from '../../database/drizzle';
import { db, User, KycData } from '../Repositories/db';
import { UPLOADS_BASE_DIR, ImageValidationError } from './imageOptimizationService';
import { hasModuleActionPermission, isFullAdminSubject } from '../../src/utils/rbacCatalog';

export const PRIVATE_STORAGE_ROOT = PRIVATE_STORAGE_DIR;
export const PRIVATE_KYC_ROOT = path.resolve(PRIVATE_STORAGE_ROOT, 'kyc');
export const PRIVATE_KYC_VAULT_DIR = path.resolve(PRIVATE_KYC_ROOT, 'vault');
export const TEMP_KYC_DIR = path.resolve(PRIVATE_STORAGE_ROOT, 'tmp-kyc');

export const KYC_MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const KYC_MAX_DIMENSION = 6000; // 6000x6000 px max input dimensions
export const KYC_FULL_MAX_DIMENSION = 2400; // Preserves aspect ratio cleanly without enlarging
export const KYC_THUMB_WIDTH = 400; // Lightweight thumbnail for Admin Verification Hub lists
export const KYC_DEFAULT_QUALITY = 85; // 80-85% range; crisp readable NID & Trade License text
export const KYC_THUMB_QUALITY = 82;

export const KYC_ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export type KycFieldType = 'nid_front' | 'nid_back' | 'trade_license' | 'photo' | 'general';

export interface KycDocumentRecord {
  id: string;
  seller_id: string;
  field_type: KycFieldType;
  sha256: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  avif_path: string | null;
  webp_path: string | null;
  thumb_avif_path: string | null;
  thumb_webp_path: string | null;
  width: number | null;
  height: number | null;
  quality: number;
  size_bytes: number | null;
  thumb_size_bytes: number | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface KycUploadQueueResponse {
  docId: string;
  url: string;
  thumbUrl: string;
  status: 'pending' | 'processing' | 'ready' | 'failed';
  format: 'avif';
  quality: number;
  width: number | null;
  height: number | null;
  size: number | null;
}

function ensurePrivateDirs(): void {
  for (const dir of [PRIVATE_STORAGE_ROOT, PRIVATE_KYC_ROOT, PRIVATE_KYC_VAULT_DIR, TEMP_KYC_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

ensurePrivateDirs();

function isAvifIsoBmff(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (buffer.subarray(4, 8).toString('ascii') !== 'ftyp') return false;
  const brandWindow = buffer.subarray(8, Math.min(buffer.length, 32)).toString('ascii').toLowerCase();
  return brandWindow.includes('avif') || brandWindow.includes('avis');
}

function detectStrictKycFormatFromMagicBytes(buffer: Buffer): 'jpeg' | 'png' | 'webp' | 'avif' | null {
  if (!buffer || buffer.length < 12) return null;
  const hex = buffer.subarray(0, 12).toString('hex').toLowerCase();
  if (hex.startsWith('ffd8ff')) return 'jpeg';
  if (hex.startsWith('89504e47')) return 'png';
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  if (isAvifIsoBmff(buffer)) return 'avif';
  return null;
}

export interface ValidatedKycImage {
  detectedFormat: 'jpeg' | 'png' | 'webp' | 'avif';
  width: number;
  height: number;
  sha256: string;
}

/**
 * Strictly validates KYC uploads:
 * - Max file size: 15 MB
 * - Allowed formats: strictly JPG, JPEG, PNG, WebP, and AVIF (verified via MIME + magic bytes + Sharp decode)
 * - Max image dimensions: 6000x6000 px
 */
export async function validateKycImageBuffer(opts: {
  buffer: Buffer;
  reportedMime?: string;
  originalName?: string;
}): Promise<ValidatedKycImage> {
  const { buffer } = opts;
  const reportedMime = String(opts.reportedMime || '').trim().toLowerCase();

  if (!buffer || buffer.length < 12) {
    throw new ImageValidationError('Empty or invalid KYC image file.', 400);
  }

  if (buffer.length > KYC_MAX_FILE_BYTES) {
    throw new ImageValidationError('File size exceeds the 15 MB limit. Please upload a smaller image.', 413);
  }

  if (
    reportedMime &&
    !KYC_ALLOWED_MIME_TYPES.has(reportedMime) &&
    reportedMime !== 'application/octet-stream' &&
    reportedMime !== 'binary/octet-stream'
  ) {
    throw new ImageValidationError(
      'Unsupported file format. Strictly JPG, JPEG, PNG, WebP, or AVIF images are allowed.',
      400
    );
  }

  const magicFormat = detectStrictKycFormatFromMagicBytes(buffer);
  if (!magicFormat) {
    throw new ImageValidationError(
      'Invalid or unsupported image signature. Strictly JPG, JPEG, PNG, WebP, or AVIF images are allowed.',
      400
    );
  }

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(buffer, { animated: true, limitInputPixels: false }).metadata();
  } catch {
    throw new ImageValidationError('Corrupted or unreadable KYC image file.', 400);
  }

  if (!meta.format || !meta.width || !meta.height) {
    throw new ImageValidationError('Unable to verify KYC image dimensions.', 400);
  }

  if (meta.pages && meta.pages > 1) {
    throw new ImageValidationError('Animated images are not permitted for KYC documents.', 400);
  }

  const expectedSharpFormat = magicFormat === 'avif' ? 'heif' : magicFormat;
  if (meta.format !== expectedSharpFormat) {
    throw new ImageValidationError(
      'File signature mismatch. Strictly JPG, JPEG, PNG, WebP, or AVIF images are allowed.',
      400
    );
  }

  if (meta.width > KYC_MAX_DIMENSION || meta.height > KYC_MAX_DIMENSION) {
    throw new ImageValidationError(
      `Image dimensions (${meta.width}x${meta.height}) exceed the maximum ${KYC_MAX_DIMENSION}x${KYC_MAX_DIMENSION} px limit.`,
      400
    );
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    detectedFormat: magicFormat,
    width: meta.width,
    height: meta.height,
    sha256,
  };
}

export function buildPrivateKycUrl(docId: string, variant: 'full' | 'thumb' = 'full'): string {
  return variant === 'thumb'
    ? `/api/kyc/documents/${encodeURIComponent(docId)}/image?variant=thumb`
    : `/api/kyc/documents/${encodeURIComponent(docId)}/image`;
}

export function extractKycDocIdFromUrl(url: string | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const match = /^\/api\/kyc\/documents\/([^/?#]+)\/image(?:\?.*)?$/i.exec(url.trim());
  return match ? decodeURIComponent(match[1]) : null;
}

export async function getKycDocumentById(docId: string): Promise<KycDocumentRecord | null> {
  try {
    const row = await database
      .prepare('SELECT * FROM kyc_documents WHERE id = ? LIMIT 1')
      .get(docId) as KycDocumentRecord | undefined;
    return row || null;
  } catch {
    return null;
  }
}

export function canUserAccessKycDocument(user: User | undefined, doc: KycDocumentRecord): boolean {
  if (!user) return false;

  if (user.role === 'admin') {
    if (isFullAdminSubject(user)) {
      return true;
    }
    if (hasModuleActionPermission(user, 'seller-verification', 'view') || hasModuleActionPermission(user, 'manage-sellers', 'view')) {
      return true;
    }
    const perms = Array.isArray(user.permissions) ? user.permissions.map((p) => String(p).toLowerCase()) : [];
    return (
      perms.includes('*') ||
      perms.includes('kyc') ||
      perms.includes('verification')
    );
  }

  if (user.role === 'seller') {
    return doc.seller_id === user.id;
  }

  return false;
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

function getVaultPaths(sha256: string) {
  const relDir = path.posix.join('vault', sha256);
  const absDir = path.resolve(PRIVATE_KYC_ROOT, relDir);
  return {
    relDir,
    absDir,
    avifRel: path.posix.join(relDir, 'full.avif'),
    webpRel: path.posix.join(relDir, 'full.webp'),
    thumbAvifRel: path.posix.join(relDir, 'thumb.avif'),
    thumbWebpRel: path.posix.join(relDir, 'thumb.webp'),
  };
}

export function resolvePrivateKycPath(relPath: string | null | undefined): string | null {
  if (!relPath) return null;
  const resolved = path.resolve(PRIVATE_KYC_ROOT, relPath);
  if (!resolved.startsWith(PRIVATE_KYC_ROOT + path.sep) && resolved !== PRIVATE_KYC_ROOT) {
    return null;
  }
  return resolved;
}

async function verifyVaultReadyOnDisk(sha256: string): Promise<{
  avifRel: string;
  webpRel: string;
  thumbAvifRel: string;
  thumbWebpRel: string;
  width: number;
  height: number;
  sizeBytes: number;
  thumbSizeBytes: number;
} | null> {
  const existing = await database
    .prepare(
      `SELECT avif_path, webp_path, thumb_avif_path, thumb_webp_path, width, height, size_bytes, thumb_size_bytes
       FROM kyc_documents
       WHERE sha256 = ? AND status = 'ready' AND quality = ?
       LIMIT 1`
    )
    .get(sha256, KYC_DEFAULT_QUALITY) as
    | {
        avif_path: string | null;
        webp_path: string | null;
        thumb_avif_path: string | null;
        thumb_webp_path: string | null;
        width: number | null;
        height: number | null;
        size_bytes: number | null;
        thumb_size_bytes: number | null;
      }
    | undefined;

  if (
    !existing ||
    !existing.avif_path ||
    !existing.webp_path ||
    !existing.thumb_avif_path ||
    !existing.thumb_webp_path
  ) {
    return null;
  }

  const paths = [
    resolvePrivateKycPath(existing.avif_path),
    resolvePrivateKycPath(existing.webp_path),
    resolvePrivateKycPath(existing.thumb_avif_path),
    resolvePrivateKycPath(existing.thumb_webp_path),
  ];

  for (const p of paths) {
    if (!p || !fs.existsSync(p)) return null;
    const st = fs.statSync(p);
    if (st.size <= 0) return null;
  }

  return {
    avifRel: existing.avif_path,
    webpRel: existing.webp_path,
    thumbAvifRel: existing.thumb_avif_path,
    thumbWebpRel: existing.thumb_webp_path,
    width: existing.width || 0,
    height: existing.height || 0,
    sizeBytes: existing.size_bytes || 0,
    thumbSizeBytes: existing.thumb_size_bytes || 0,
  };
}

/**
 * Converts a validated KYC image buffer into private AVIF (primary, 85% 4:4:4),
 * WebP (fallback, 85%), and crisp Admin list thumbnails (AVIF + WebP), strips EXIF metadata,
 * preserves aspect ratio, and verifies readability of the written outputs.
 */
async function convertAndVerifyPrivateVault(buffer: Buffer, sha256: string): Promise<{
  avifRel: string;
  webpRel: string;
  thumbAvifRel: string;
  thumbWebpRel: string;
  width: number;
  height: number;
  sizeBytes: number;
  thumbSizeBytes: number;
}> {
  const reused = await verifyVaultReadyOnDisk(sha256);
  if (reused) {
    return reused;
  }

  ensurePrivateDirs();
  const vault = getVaultPaths(sha256);
  const absAvif = path.join(PRIVATE_KYC_ROOT, vault.avifRel);
  const absWebp = path.join(PRIVATE_KYC_ROOT, vault.webpRel);
  const absThumbAvif = path.join(PRIVATE_KYC_ROOT, vault.thumbAvifRel);
  const absThumbWebp = path.join(PRIVATE_KYC_ROOT, vault.thumbWebpRel);

  try {
    // By omitting .withMetadata(), Sharp automatically strips EXIF/GPS/ICC bloat after .rotate()
    const makeFullPipeline = () =>
      sharp(buffer, { limitInputPixels: false })
        .rotate()
        .resize({
          width: KYC_FULL_MAX_DIMENSION,
          height: KYC_FULL_MAX_DIMENSION,
          fit: 'inside',
          withoutEnlargement: true,
        });

    const makeThumbPipeline = () =>
      sharp(buffer, { limitInputPixels: false })
        .rotate()
        .resize({
          width: KYC_THUMB_WIDTH,
          height: KYC_THUMB_WIDTH,
          fit: 'inside',
          withoutEnlargement: true,
        });

    const [avifBuf, webpBuf, thumbAvifBuf, thumbWebpBuf] = await Promise.all([
      makeFullPipeline()
        .avif({
          quality: KYC_DEFAULT_QUALITY,
          effort: 4,
          chromaSubsampling: '4:4:4', // Critical for crisp Bengali/English NID & Trade License text
        })
        .toBuffer(),
      makeFullPipeline()
        .webp({
          quality: KYC_DEFAULT_QUALITY,
          alphaQuality: 90,
          effort: 4,
        })
        .toBuffer(),
      makeThumbPipeline()
        .avif({
          quality: KYC_THUMB_QUALITY,
          effort: 4,
          chromaSubsampling: '4:4:4',
        })
        .toBuffer(),
      makeThumbPipeline()
        .webp({
          quality: KYC_THUMB_QUALITY,
          alphaQuality: 85,
          effort: 4,
        })
        .toBuffer(),
    ]);

    // Verify decoded integrity before writing permanently
    const [avifMeta, webpMeta, thumbMeta] = await Promise.all([
      sharp(avifBuf, { limitInputPixels: false }).metadata(),
      sharp(webpBuf, { limitInputPixels: false }).metadata(),
      sharp(thumbAvifBuf, { limitInputPixels: false }).metadata(),
    ]);

    if (
      !avifMeta.width ||
      !avifMeta.height ||
      !webpMeta.width ||
      !webpMeta.height ||
      !thumbMeta.width ||
      !thumbMeta.height
    ) {
      throw new Error('Converted KYC image verification failed.');
    }

    await Promise.all([
      writeFileAtomic(absAvif, avifBuf),
      writeFileAtomic(absWebp, webpBuf),
      writeFileAtomic(absThumbAvif, thumbAvifBuf),
      writeFileAtomic(absThumbWebp, thumbWebpBuf),
    ]);

    return {
      avifRel: vault.avifRel,
      webpRel: vault.webpRel,
      thumbAvifRel: vault.thumbAvifRel,
      thumbWebpRel: vault.thumbWebpRel,
      width: avifMeta.width,
      height: avifMeta.height,
      sizeBytes: avifBuf.length,
      thumbSizeBytes: thumbAvifBuf.length,
    };
  } catch (err) {
    // Clean up any partial vault files on failure
    await Promise.all([
      safeUnlink(absAvif),
      safeUnlink(absWebp),
      safeUnlink(absThumbAvif),
      safeUnlink(absThumbWebp),
    ]);
    throw err;
  }
}

const docWaiters = new Map<string, Array<(doc: KycDocumentRecord | null) => void>>();

async function notifyDocWaiters(docId: string): Promise<void> {
  const callbacks = docWaiters.get(docId);
  if (!callbacks || callbacks.length === 0) return;
  docWaiters.delete(docId);
  const record = await getKycDocumentById(docId);
  for (const cb of callbacks) {
    try {
      cb(record);
    } catch {
      // ignore waiter error
    }
  }
}

export async function waitForKycDocumentReady(
  docId: string,
  timeoutMs = 15000
): Promise<KycDocumentRecord | null> {
  const current = await getKycDocumentById(docId);
  if (!current || current.status === 'ready' || current.status === 'failed') {
    return current;
  }

  return new Promise<KycDocumentRecord | null>((resolve) => {
    const timer = setTimeout(async () => {
      const list = docWaiters.get(docId);
      if (list) {
        const filtered = list.filter((fn) => fn !== onDone);
        if (filtered.length > 0) docWaiters.set(docId, filtered);
        else docWaiters.delete(docId);
      }
      resolve(await getKycDocumentById(docId).catch(() => null));
    }, timeoutMs);

    const onDone = (doc: KycDocumentRecord | null) => {
      clearTimeout(timer);
      resolve(doc);
    };

    const existing = docWaiters.get(docId) || [];
    existing.push(onDone);
    docWaiters.set(docId, existing);
  });
}

let isKycWorkerRunning = false;
let kycDrainScheduled = false;

function scheduleKycQueueDrain(): void {
  if (kycDrainScheduled || isKycWorkerRunning) return;
  kycDrainScheduled = true;
  database.afterCommit(() => {
    setImmediate(() => {
      kycDrainScheduled = false;
      void drainKycQueue();
    });
  });
}

async function processSingleKycJob(job: {
  id: string;
  doc_id: string;
  seller_id: string;
  sha256: string;
  temp_path: string;
  attempts: number;
}): Promise<void> {
  const now = new Date().toISOString();
  await database
    .prepare(`UPDATE kyc_jobs SET status = 'processing', attempts = attempts + 1, updated_at = ? WHERE id = ?`)
    .run(now, job.id);
  await database
    .prepare(`UPDATE kyc_documents SET status = 'processing', updated_at = ? WHERE id = ?`)
    .run(now, job.doc_id);

  let succeeded = false;
  try {
    if (!fs.existsSync(job.temp_path)) {
      throw new Error('Temporary KYC staging file missing.');
    }

    const tempBuffer = await fs.promises.readFile(job.temp_path);
    const converted = await convertAndVerifyPrivateVault(tempBuffer, job.sha256);
    const doneAt = new Date().toISOString();

    await database
      .prepare(
        `UPDATE kyc_documents
         SET status = 'ready',
             avif_path = ?, webp_path = ?, thumb_avif_path = ?, thumb_webp_path = ?,
             width = ?, height = ?, quality = ?, size_bytes = ?, thumb_size_bytes = ?,
             error_message = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(
        converted.avifRel,
        converted.webpRel,
        converted.thumbAvifRel,
        converted.thumbWebpRel,
        converted.width,
        converted.height,
        KYC_DEFAULT_QUALITY,
        converted.sizeBytes,
        converted.thumbSizeBytes,
        doneAt,
        job.doc_id
      );

    await database
      .prepare(`UPDATE kyc_jobs SET status = 'completed', temp_path = '', error_message = NULL, updated_at = ? WHERE id = ?`)
      .run(doneAt, job.id);

    succeeded = true;
  } catch (err: any) {
    const errAt = new Date().toISOString();
    const message = err?.message || 'KYC image conversion failed.';
    console.error(`[KycImageWorker] Failed job ${job.id} (${job.doc_id}):`, message);

    await database
      .prepare(`UPDATE kyc_jobs SET status = 'failed', temp_path = '', error_message = ?, updated_at = ? WHERE id = ?`)
      .run(message, errAt, job.id);

    await database
      .prepare(
        `UPDATE kyc_documents
         SET status = 'failed', avif_path = NULL, webp_path = NULL, thumb_avif_path = NULL, thumb_webp_path = NULL,
             error_message = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(message, errAt, job.doc_id);
  } finally {
    // Original temporary file MUST ALWAYS be removed regardless of success or failure
    await safeUnlink(job.temp_path);
    await database.prepare(`UPDATE kyc_jobs SET temp_path = '' WHERE id = ?`).run(job.id);
    if (succeeded || (await getKycDocumentById(job.doc_id))?.status === 'failed') {
      await notifyDocWaiters(job.doc_id);
    }
  }
}

export async function drainKycQueue(): Promise<void> {
  if (isKycWorkerRunning) return;
  isKycWorkerRunning = true;

  try {
    while (true) {
      const nextJob = await database
        .prepare(
          `SELECT id, doc_id, seller_id, sha256, temp_path, attempts
           FROM kyc_jobs
           WHERE status = 'pending'
           ORDER BY created_at ASC
           LIMIT 1`
        )
        .get() as
        | {
            id: string;
            doc_id: string;
            seller_id: string;
            sha256: string;
            temp_path: string;
            attempts: number;
          }
        | undefined;

      if (!nextJob) break;

      await processSingleKycJob(nextJob);
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
  } finally {
    isKycWorkerRunning = false;
  }
}

/**
 * Validates and enqueues a seller's KYC image upload without blocking HTTP on heavy AVIF encoding.
 * Never persists an unoptimized original permanently.
 */
export async function enqueueKycDocumentUpload(opts: {
  buffer: Buffer;
  reportedMime?: string;
  originalName?: string;
  sellerId: string;
  fieldType?: KycFieldType;
}): Promise<KycUploadQueueResponse> {
  const validated = await validateKycImageBuffer({
    buffer: opts.buffer,
    reportedMime: opts.reportedMime,
    originalName: opts.originalName,
  });

  ensurePrivateDirs();
  const now = new Date().toISOString();
  const docId = `kycdoc_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const fieldType: KycFieldType = opts.fieldType || 'general';

  // Deduplication check: if matching SHA-256 already has verified private outputs, reuse immediately!
  const reusable = await verifyVaultReadyOnDisk(validated.sha256);
  if (reusable) {
    await database
      .prepare(
        `INSERT INTO kyc_documents (
          id, seller_id, field_type, sha256, status,
          avif_path, webp_path, thumb_avif_path, thumb_webp_path,
          width, height, quality, size_bytes, thumb_size_bytes,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        docId,
        opts.sellerId,
        fieldType,
        validated.sha256,
        reusable.avifRel,
        reusable.webpRel,
        reusable.thumbAvifRel,
        reusable.thumbWebpRel,
        reusable.width,
        reusable.height,
        KYC_DEFAULT_QUALITY,
        reusable.sizeBytes,
        reusable.thumbSizeBytes,
        now,
        now
      );

    return {
      docId,
      url: buildPrivateKycUrl(docId, 'full'),
      thumbUrl: buildPrivateKycUrl(docId, 'thumb'),
      status: 'ready',
      format: 'avif',
      quality: KYC_DEFAULT_QUALITY,
      width: reusable.width,
      height: reusable.height,
      size: reusable.sizeBytes,
    };
  }

  // Write ephemeral temporary file only for the duration of the background worker job
  const jobId = `kycjob_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const tempPath = path.join(TEMP_KYC_DIR, `${jobId}.upload.tmp`);
  await fs.promises.writeFile(tempPath, opts.buffer);

  try {
    await database
      .prepare(
        `INSERT INTO kyc_documents (
          id, seller_id, field_type, sha256, status,
          width, height, quality, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`
      )
      .run(docId, opts.sellerId, fieldType, validated.sha256, validated.width, validated.height, KYC_DEFAULT_QUALITY, now, now);

    await database
      .prepare(
        `INSERT INTO kyc_jobs (id, doc_id, seller_id, sha256, temp_path, status, attempts, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)`
      )
      .run(jobId, docId, opts.sellerId, validated.sha256, tempPath, now, now);
  } catch (err) {
    await safeUnlink(tempPath);
    throw err;
  }

  scheduleKycQueueDrain();

  return {
    docId,
    url: buildPrivateKycUrl(docId, 'full'),
    thumbUrl: buildPrivateKycUrl(docId, 'thumb'),
    status: 'pending',
    format: 'avif',
    quality: KYC_DEFAULT_QUALITY,
    width: validated.width,
    height: validated.height,
    size: null,
  };
}

/**
 * Synchronously validates, converts, verifies, and stores an image buffer into the private KYC vault.
 * Used for inline data-URI normalization and startup migration of legacy KYC images.
 */
export async function convertAndStorePrivateKycBuffer(opts: {
  buffer: Buffer;
  reportedMime?: string;
  originalName?: string;
  sellerId: string;
  fieldType?: KycFieldType;
}): Promise<KycDocumentRecord> {
  const validated = await validateKycImageBuffer({
    buffer: opts.buffer,
    reportedMime: opts.reportedMime,
    originalName: opts.originalName,
  });

  const converted = await convertAndVerifyPrivateVault(opts.buffer, validated.sha256);
  const now = new Date().toISOString();
  const docId = `kycdoc_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

  await database
    .prepare(
      `INSERT INTO kyc_documents (
        id, seller_id, field_type, sha256, status,
        avif_path, webp_path, thumb_avif_path, thumb_webp_path,
        width, height, quality, size_bytes, thumb_size_bytes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      docId,
      opts.sellerId,
      opts.fieldType || 'general',
      validated.sha256,
      converted.avifRel,
      converted.webpRel,
      converted.thumbAvifRel,
      converted.thumbWebpRel,
      converted.width,
      converted.height,
      KYC_DEFAULT_QUALITY,
      converted.sizeBytes,
      converted.thumbSizeBytes,
      now,
      now
    );

  return (await getKycDocumentById(docId))!;
}

/**
 * Resolves any submitted KYC URL during final form submission:
 * - If it's a private /api/kyc/documents/:docId/image ref, verifies ownership & awaits background conversion completion
 * - If it's an inline data:image/* payload, converts and stores privately
 * - Refuses unverified, failed, or cross-seller documents
 */
export async function resolveSubmittedKycFieldValue(opts: {
  value: string | undefined;
  sellerId: string;
  fieldType: KycFieldType;
}): Promise<string | undefined> {
  if (!opts.value || typeof opts.value !== 'string') return opts.value;
  const trimmed = opts.value.trim();
  if (!trimmed) return trimmed;

  const docId = extractKycDocIdFromUrl(trimmed);
  if (docId) {
    let doc = await getKycDocumentById(docId);
    if (!doc) {
      throw new ImageValidationError('Referenced KYC document was not found. Please re-upload.', 400);
    }
    if (doc.seller_id !== opts.sellerId) {
      throw new ImageValidationError('Unauthorized KYC document reference.', 403);
    }
    if (doc.status === 'pending' || doc.status === 'processing') {
      doc = await waitForKycDocumentReady(docId, 20000);
    }
    if (!doc || doc.status !== 'ready') {
      throw new ImageValidationError(
        doc?.error_message || 'KYC image conversion did not complete cleanly. Please re-upload.',
        400
      );
    }
    return buildPrivateKycUrl(doc.id, 'full');
  }

  const dataMatch = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(trimmed);
  if (dataMatch) {
    const reportedMime = dataMatch[1].toLowerCase();
    const buffer = Buffer.from(dataMatch[2], 'base64');
    const doc = await convertAndStorePrivateKycBuffer({
      buffer,
      reportedMime,
      sellerId: opts.sellerId,
      fieldType: opts.fieldType,
    });
    return buildPrivateKycUrl(doc.id, 'full');
  }

  if (trimmed.startsWith('/uploads/')) {
    const rel = trimmed.replace(/^\/uploads\/+/i, '');
    const absPath = path.resolve(UPLOADS_BASE_DIR, rel);
    if (
      absPath.startsWith(UPLOADS_BASE_DIR + path.sep) &&
      fs.existsSync(absPath)
    ) {
      const buf = await fs.promises.readFile(absPath);
      const doc = await convertAndStorePrivateKycBuffer({
        buffer: buf,
        originalName: path.basename(absPath),
        sellerId: opts.sellerId,
        fieldType: opts.fieldType,
      });
      await safeUnlink(absPath);
      return buildPrivateKycUrl(doc.id, 'full');
    }
  }

  return trimmed;
}

const KYC_FIELD_KEY_MAP: Array<{ key: keyof KycData; fieldType: KycFieldType }> = [
  { key: 'nid_front_url', fieldType: 'nid_front' },
  { key: 'nid_back_url', fieldType: 'nid_back' },
  { key: 'trade_license_url', fieldType: 'trade_license' },
  { key: 'photo_url', fieldType: 'photo' },
];

/**
 * Automatically migrates any legacy KYC files (/uploads/kyc/*, /uploads/*) or inline data:image/*
 * payloads on server startup into Private KYC Storage (AVIF + WebP + Thumbnail).
 * Legacy files are deleted ONLY after the converted private outputs are verified and DB paths updated.
 */
export async function migrateLegacyKycImagesOnStartup(): Promise<{
  migratedUsers: number;
  migratedFields: number;
  deletedLegacyFiles: number;
}> {
  const allUsers = db.getAllUsersSnapshot();
  const pendingDeletes = new Set<string>();
  let migratedUsers = 0;
  let migratedFields = 0;

  for (const user of allUsers) {
    if (!user.kyc_data) continue;
    const kyc = user.kyc_data;
    const updates: Partial<KycData> = {};
    let userChanged = false;

    for (const { key, fieldType } of KYC_FIELD_KEY_MAP) {
      const rawVal = kyc[key];
      if (!rawVal || typeof rawVal !== 'string') continue;
      const trimmed = rawVal.trim();
      if (!trimmed || extractKycDocIdFromUrl(trimmed)) continue;

      try {
        if (trimmed.startsWith('/uploads/')) {
          const rel = trimmed.replace(/^\/uploads\/+/i, '');
          const absPath = path.resolve(UPLOADS_BASE_DIR, rel);
          if (absPath.startsWith(UPLOADS_BASE_DIR + path.sep) && fs.existsSync(absPath)) {
            const buf = await fs.promises.readFile(absPath);
            // Allow legacy migration even if legacy file used another raster format by normalizing via Sharp
            const doc = await migrateLegacyBufferToPrivateVault(buf, user.id, fieldType);
            (updates as any)[key] = buildPrivateKycUrl(doc.id, 'full');
            pendingDeletes.add(absPath);
            userChanged = true;
            migratedFields++;
          }
        } else if (/^data:image\//i.test(trimmed)) {
          const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(trimmed);
          if (match) {
            const buf = Buffer.from(match[2], 'base64');
            const doc = await migrateLegacyBufferToPrivateVault(buf, user.id, fieldType);
            (updates as any)[key] = buildPrivateKycUrl(doc.id, 'full');
            userChanged = true;
            migratedFields++;
          }
        }
      } catch (err) {
        console.warn(`[KycStartupMigration] Skipped field ${key} for user ${user.id}:`, err);
      }
    }

    if (userChanged) {
      await db.updateUserKycPaths(user.id, updates);
      migratedUsers++;
    }
  }

  // Delete legacy files ONLY after verifying DB updates completed and no other user still references them
  const stillReferenced = new Set<string>();
  for (const user of db.getAllUsersSnapshot()) {
    if (!user.kyc_data) continue;
    for (const { key } of KYC_FIELD_KEY_MAP) {
      const val = user.kyc_data[key];
      if (typeof val === 'string' && val.startsWith('/uploads/')) {
        const rel = val.replace(/^\/uploads\/+/i, '');
        stillReferenced.add(path.resolve(UPLOADS_BASE_DIR, rel));
      }
    }
  }

  let deletedLegacyFiles = 0;
  for (const absLegacyPath of pendingDeletes) {
    if (!stillReferenced.has(absLegacyPath)) {
      await safeUnlink(absLegacyPath);
      deletedLegacyFiles++;
    }
  }

  // Also clean up any leftover unreferenced files inside legacy uploads/kyc/ folder
  const legacyKycDir = path.resolve(UPLOADS_BASE_DIR, 'kyc');
  if (fs.existsSync(legacyKycDir)) {
    try {
      const entries = await fs.promises.readdir(legacyKycDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const full = path.join(legacyKycDir, entry.name);
        if (!stillReferenced.has(full)) {
          await safeUnlink(full);
          deletedLegacyFiles++;
        }
      }
    } catch {
      // ignore directory cleanup errors
    }
  }

  return { migratedUsers, migratedFields, deletedLegacyFiles };
}

async function migrateLegacyBufferToPrivateVault(
  buffer: Buffer,
  sellerId: string,
  fieldType: KycFieldType
): Promise<KycDocumentRecord> {
  const meta = await sharp(buffer, { limitInputPixels: false }).metadata();
  if (!meta.width || !meta.height) {
    throw new Error('Legacy KYC image unreadable.');
  }
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const converted = await convertAndVerifyPrivateVault(buffer, sha256);
  const now = new Date().toISOString();
  const docId = `kycdoc_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

  await database
    .prepare(
      `INSERT INTO kyc_documents (
        id, seller_id, field_type, sha256, status,
        avif_path, webp_path, thumb_avif_path, thumb_webp_path,
        width, height, quality, size_bytes, thumb_size_bytes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      docId,
      sellerId,
      fieldType,
      sha256,
      converted.avifRel,
      converted.webpRel,
      converted.thumbAvifRel,
      converted.thumbWebpRel,
      converted.width,
      converted.height,
      KYC_DEFAULT_QUALITY,
      converted.sizeBytes,
      converted.thumbSizeBytes,
      now,
      now
    );

  return (await getKycDocumentById(docId))!;
}

/**
 * Starts the KYC background optimization worker, cleans up orphaned temp files,
 * and triggers non-blocking legacy KYC migration on server startup.
 */
export async function startKycBackgroundService(): Promise<void> {
  try {
    ensurePrivateDirs();
    const now = new Date().toISOString();

    // Recover any interrupted 'processing' jobs cleanly
    const stuckJobs = await database
      .prepare(`SELECT id, doc_id, temp_path FROM kyc_jobs WHERE status = 'processing'`)
      .all() as Array<{ id: string; doc_id: string; temp_path: string }>;

    for (const job of stuckJobs) {
      if (job.temp_path && fs.existsSync(job.temp_path)) {
        await database.prepare(`UPDATE kyc_jobs SET status = 'pending', updated_at = ? WHERE id = ?`).run(now, job.id);
        await database.prepare(`UPDATE kyc_documents SET status = 'pending', updated_at = ? WHERE id = ?`).run(now, job.doc_id);
      } else {
        await database
          .prepare(`UPDATE kyc_jobs SET status = 'failed', error_message = 'Interrupted before completion', updated_at = ? WHERE id = ?`)
          .run(now, job.id);
        await database
          .prepare(`UPDATE kyc_documents SET status = 'failed', error_message = 'Interrupted before completion', updated_at = ? WHERE id = ?`)
          .run(now, job.doc_id);
      }
    }

    // Clear any leftover temp_path values from completed/failed jobs
    await database
      .prepare(`UPDATE kyc_jobs SET temp_path = '' WHERE status IN ('completed', 'failed') AND temp_path != ''`)
      .run();

    // Sweep stale temporary upload files not referenced by any pending job
    const activeTempPaths = new Set(
      (
        await database
          .prepare(`SELECT temp_path FROM kyc_jobs WHERE status IN ('pending', 'processing') AND temp_path != ''`)
          .all() as Array<{ temp_path: string }>
      ).map((r) => path.resolve(r.temp_path))
    );

    if (fs.existsSync(TEMP_KYC_DIR)) {
      for (const fileName of fs.readdirSync(TEMP_KYC_DIR)) {
        const absTemp = path.resolve(TEMP_KYC_DIR, fileName);
        if (!activeTempPaths.has(absTemp)) {
          try {
            fs.unlinkSync(absTemp);
          } catch {
            // ignore
          }
        }
      }
    }

    setImmediate(() => {
      void drainKycQueue();
      void migrateLegacyKycImagesOnStartup().catch((err) => {
        console.warn('[KycStartupMigration] Background migration error:', err);
      });
    });
  } catch (err) {
    console.error('[KycImageService] Startup initialization error:', err);
  }
}
