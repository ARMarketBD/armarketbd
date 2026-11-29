import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import { sqlite } from '../db/drizzle';
import { db } from '../db';

export type BrandingSlot = 'dashboard_logo' | 'storefront_logo' | 'invoice_logo' | 'favicon';

export interface SiteBranding {
  dashboardLogoUrl: string | null;
  storefrontLogoUrl: string | null;
  invoiceLogoUrl: string | null;
  faviconUrl: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface MarketplaceGovernanceSettings {
  isActive: boolean;
  primaryValue: string;
  auditNotes: string;
  updatedAt: string;
  updatedBy: string | null;
}

export interface MarketplaceAdminState {
  branding: SiteBranding;
  governance: MarketplaceGovernanceSettings;
}

export const BRANDING_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'branding');
export const MAX_BRANDING_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const SLOT_COLUMN_MAP: Record<BrandingSlot, keyof SiteBrandingRow> = {
  dashboard_logo: 'dashboard_logo_url',
  storefront_logo: 'storefront_logo_url',
  invoice_logo: 'invoice_logo_url',
  favicon: 'favicon_url',
};

const SLOT_LABEL_MAP: Record<BrandingSlot, string> = {
  dashboard_logo: 'Dashboard Logo',
  storefront_logo: 'Storefront Header & Footer Logo',
  invoice_logo: 'Invoice Logo',
  favicon: 'Search Result Favicon / Site Icon',
};

interface SiteBrandingRow {
  id: string;
  dashboard_logo_url: string | null;
  storefront_logo_url: string | null;
  invoice_logo_url: string | null;
  favicon_url: string | null;
  marketplace_active: number;
  marketplace_primary_value: string | null;
  marketplace_audit_notes: string | null;
  updated_by: string | null;
  updated_at: string;
}

export class BrandingValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'BrandingValidationError';
    this.statusCode = statusCode;
  }
}

export function ensureBrandingDir(): string {
  if (!fs.existsSync(BRANDING_UPLOAD_DIR)) {
    fs.mkdirSync(BRANDING_UPLOAD_DIR, { recursive: true });
  }
  return BRANDING_UPLOAD_DIR;
}

export function isValidBrandingSlot(value: string): value is BrandingSlot {
  return (
    value === 'dashboard_logo' ||
    value === 'storefront_logo' ||
    value === 'invoice_logo' ||
    value === 'favicon'
  );
}

function ensureSingletonRow(): SiteBrandingRow {
  let row = sqlite.prepare("SELECT * FROM site_branding WHERE id = 'singleton'").get() as unknown as
    | SiteBrandingRow
    | undefined;
  if (!row) {
    const nowIso = new Date().toISOString();
    sqlite
      .prepare(
        `INSERT OR IGNORE INTO site_branding (
          id, dashboard_logo_url, storefront_logo_url, invoice_logo_url, favicon_url,
          marketplace_active, marketplace_primary_value, marketplace_audit_notes,
          updated_by, updated_at
        ) VALUES ('singleton', NULL, NULL, NULL, NULL, 1, ?, ?, 'system', ?)`
      )
      .run(
        'Marketplace Commission & Vendor Terms Active',
        'Verified multi-vendor marketplace governance & brand identity settings.',
        nowIso
      );
    row = sqlite.prepare("SELECT * FROM site_branding WHERE id = 'singleton'").get() as unknown as SiteBrandingRow;
  }
  return row;
}

function mapRowToBranding(row: SiteBrandingRow): SiteBranding {
  return {
    dashboardLogoUrl: row.dashboard_logo_url || null,
    storefrontLogoUrl: row.storefront_logo_url || null,
    invoiceLogoUrl: row.invoice_logo_url || null,
    faviconUrl: row.favicon_url || null,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by || null,
  };
}

function mapRowToGovernance(row: SiteBrandingRow): MarketplaceGovernanceSettings {
  return {
    isActive: row.marketplace_active !== 0,
    primaryValue:
      row.marketplace_primary_value || 'Marketplace Commission & Vendor Terms Active',
    auditNotes:
      row.marketplace_audit_notes ||
      'Verified multi-vendor marketplace governance & brand identity settings.',
    updatedAt: row.updated_at,
    updatedBy: row.updated_by || null,
  };
}

export function getSiteBranding(): SiteBranding {
  const row = ensureSingletonRow();
  return mapRowToBranding(row);
}

export function getMarketplaceAdminState(): MarketplaceAdminState {
  const row = ensureSingletonRow();
  return {
    branding: mapRowToBranding(row),
    governance: mapRowToGovernance(row),
  };
}

function validateSafeSvgFullBuffer(buffer: Buffer): { safe: boolean; reason?: string } {
  if (!buffer || buffer.length < 7) {
    return { safe: false, reason: 'SVG payload is empty or malformed.' };
  }
  if (buffer.includes(0x00)) {
    return { safe: false, reason: 'SVG contains invalid null bytes.' };
  }

  let text = buffer.toString('utf-8').replace(/^\uFEFF/, '').trim();
  const lower = text.toLowerCase();

  if (!/<svg[\s>]/i.test(text) || !lower.includes('</svg>')) {
    return { safe: false, reason: 'SVG must contain valid <svg>...</svg> markup.' };
  }

  // Strip XML declarations / comments from start to check leading element
  const withoutXmlHeader = text
    .replace(/^(?:<\?xml[\s\S]*?\?>|<!doctype[\s\S]*?>|<!--[\s\S]*?-->|\s)+/i, '')
    .trim();
  if (!/^<svg[\s>]/i.test(withoutXmlHeader)) {
    return { safe: false, reason: 'SVG root element must be <svg>.' };
  }

  const forbiddenTagPatterns = [
    /<script\b/i,
    /<\/script>/i,
    /<foreignobject\b/i,
    /<iframe\b/i,
    /<object\b/i,
    /<embed\b/i,
    /<base\b/i,
    /<meta\b/i,
    /<link\b/i,
  ];
  for (const pat of forbiddenTagPatterns) {
    if (pat.test(text)) {
      return { safe: false, reason: 'SVG contains forbidden active/embedded element tags.' };
    }
  }

  // Block inline event handlers like onload=, onclick=, onerror=, onmouseover=
  if (/\son[a-z0-9_-]+\s*=/i.test(text)) {
    return { safe: false, reason: 'SVG contains forbidden inline event handlers.' };
  }

  // Block scriptable URI schemes or CSS expression()
  if (/(?:javascript|vbscript)\s*:/i.test(text) || /data\s*:\s*text\/html/i.test(text)) {
    return { safe: false, reason: 'SVG contains forbidden scriptable URI schemes.' };
  }
  if (/expression\s*\(/i.test(text)) {
    return { safe: false, reason: 'SVG contains forbidden CSS expression().' };
  }

  return { safe: true };
}

function isPngMagic(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function isWebpMagic(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function isIcoMagic(buf: Buffer): boolean {
  if (buf.length < 22) return false;
  const reserved = buf.readUInt16LE(0);
  const type = buf.readUInt16LE(2);
  const count = buf.readUInt16LE(4);
  return reserved === 0 && (type === 1 || type === 2) && count >= 1 && count <= 64;
}

interface ParsedIcoResult {
  bestPngSlice: Buffer | null;
}

async function validateIcoBuffer(buf: Buffer): Promise<ParsedIcoResult> {
  if (!isIcoMagic(buf)) {
    throw new BrandingValidationError('Invalid ICO file header.');
  }
  const count = buf.readUInt16LE(4);
  const dirEnd = 6 + count * 16;
  if (buf.length < dirEnd) {
    throw new BrandingValidationError('Corrupted ICO directory table.');
  }

  let bestPngSlice: Buffer | null = null;
  let bestPngArea = -1;
  let hasAtLeastOneValidEntry = false;

  for (let i = 0; i < count; i++) {
    const entryOffset = 6 + i * 16;
    const rawW = buf[entryOffset];
    const rawH = buf[entryOffset + 1];
    const width = rawW === 0 ? 256 : rawW;
    const height = rawH === 0 ? 256 : rawH;
    const bytesInRes = buf.readUInt32LE(entryOffset + 8);
    const imageOffset = buf.readUInt32LE(entryOffset + 12);

    if (bytesInRes < 16 || imageOffset < dirEnd || imageOffset + bytesInRes > buf.length) {
      throw new BrandingValidationError('Corrupted ICO image entry bounds.');
    }

    const slice = buf.subarray(imageOffset, imageOffset + bytesInRes);
    if (isPngMagic(slice)) {
      const meta = await sharp(slice, { limitInputPixels: false }).metadata();
      if (meta.format !== 'png' || !meta.width || !meta.height) {
        throw new BrandingValidationError('ICO contains invalid embedded PNG frame.');
      }
      hasAtLeastOneValidEntry = true;
      const area = meta.width * meta.height;
      if (area > bestPngArea) {
        bestPngArea = area;
        bestPngSlice = Buffer.from(slice);
      }
    } else if (slice.length >= 40) {
      // DIB/BMP header inside ICO
      const dibSize = slice.readUInt32LE(0);
      const dibW = slice.readInt32LE(4);
      const dibH = slice.readInt32LE(8);
      if (dibSize < 40 || dibW <= 0 || Math.abs(dibH) <= 0 || width <= 0 || height <= 0) {
        throw new BrandingValidationError('ICO contains invalid DIB bitmap frame.');
      }
      hasAtLeastOneValidEntry = true;
    } else {
      throw new BrandingValidationError('ICO contains unrecognized image frame format.');
    }
  }

  if (!hasAtLeastOneValidEntry) {
    throw new BrandingValidationError('ICO file does not contain any valid icon frames.');
  }

  return { bestPngSlice };
}

export interface ValidatedBrandingAsset {
  buffer: Buffer;
  ext: '.png' | '.svg' | '.webp' | '.ico';
  mimeType: string;
}

export async function validateAndPrepareBrandingAsset(
  fileBuffer: Buffer,
  slot: BrandingSlot,
  originalName = '',
  declaredMime = ''
): Promise<ValidatedBrandingAsset> {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new BrandingValidationError('Uploaded branding file is empty.');
  }
  if (fileBuffer.length > MAX_BRANDING_FILE_BYTES) {
    throw new BrandingValidationError('Logo file size must not exceed 5 MB.', 413);
  }

  const extLower = path.extname(originalName || '').toLowerCase();
  const mimeLower = String(declaredMime || '').toLowerCase().trim();

  // Strictly only allow PNG, WebP, ICO, SVG (never JPEG/GIF/HTML/etc.)
  if (isPngMagic(fileBuffer)) {
    const meta = await sharp(fileBuffer, { limitInputPixels: false }).metadata();
    if (meta.format !== 'png' || !meta.width || !meta.height) {
      throw new BrandingValidationError('Corrupted or invalid PNG image file.');
    }
    if (meta.width > 8192 || meta.height > 8192) {
      throw new BrandingValidationError('PNG dimensions exceed maximum supported 8192px limit.');
    }
    return { buffer: fileBuffer, ext: '.png', mimeType: 'image/png' };
  }

  if (isWebpMagic(fileBuffer)) {
    const meta = await sharp(fileBuffer, { limitInputPixels: false }).metadata();
    if (meta.format !== 'webp' || !meta.width || !meta.height) {
      throw new BrandingValidationError('Corrupted or invalid WebP image file.');
    }
    if (meta.width > 8192 || meta.height > 8192) {
      throw new BrandingValidationError('WebP dimensions exceed maximum supported 8192px limit.');
    }
    return { buffer: fileBuffer, ext: '.webp', mimeType: 'image/webp' };
  }

  if (isIcoMagic(fileBuffer)) {
    const parsedIco = await validateIcoBuffer(fileBuffer);
    // For invoice_logo, if an embedded PNG exists inside the ICO, store that PNG so html2canvas exports cleanly
    if (slot === 'invoice_logo' && parsedIco.bestPngSlice) {
      return { buffer: parsedIco.bestPngSlice, ext: '.png', mimeType: 'image/png' };
    }
    return { buffer: fileBuffer, ext: '.ico', mimeType: 'image/x-icon' };
  }

  // SVG inspection (check either SVG content or svg ext/mime, then strictly validate full buffer)
  const sampleText = fileBuffer.toString('utf-8', 0, Math.min(fileBuffer.length, 512)).trimStart();
  const looksLikeSvg =
    sampleText.startsWith('<svg') ||
    sampleText.startsWith('<?xml') ||
    sampleText.startsWith('<!--') ||
    extLower === '.svg' ||
    mimeLower === 'image/svg+xml';

  if (looksLikeSvg) {
    const svgCheck = validateSafeSvgFullBuffer(fileBuffer);
    if (!svgCheck.safe) {
      throw new BrandingValidationError(svgCheck.reason || 'Unsafe or invalid SVG file.');
    }
    return { buffer: fileBuffer, ext: '.svg', mimeType: 'image/svg+xml' };
  }

  throw new BrandingValidationError(
    'Unsupported file format. Only PNG, SVG, WebP, and ICO branding files are allowed.'
  );
}

function safelyRemoveUnusedBrandingFile(oldUrl: string | null | undefined, rowAfter: SiteBrandingRow) {
  if (!oldUrl || typeof oldUrl !== 'string') return;
  if (!oldUrl.startsWith('/uploads/branding/')) return;

  const stillReferenced =
    rowAfter.dashboard_logo_url === oldUrl ||
    rowAfter.storefront_logo_url === oldUrl ||
    rowAfter.invoice_logo_url === oldUrl ||
    rowAfter.favicon_url === oldUrl;
  if (stillReferenced) return;

  const filename = path.basename(oldUrl);
  if (!filename) return;
  const dir = ensureBrandingDir();
  const resolved = path.resolve(dir, filename);
  if (!resolved.startsWith(dir + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch (err) {
    console.warn('[BrandingService] Could not remove old branding asset:', err);
  }
}

export async function uploadBrandingLogo(params: {
  slot: BrandingSlot;
  fileBuffer: Buffer;
  originalName?: string;
  mimeType?: string;
  actor?: { id?: string; name?: string; email?: string; role?: string };
  ip?: string;
}): Promise<{ branding: SiteBranding; uploadedUrl: string }> {
  const { slot, fileBuffer, originalName, mimeType, actor, ip } = params;
  const validated = await validateAndPrepareBrandingAsset(
    fileBuffer,
    slot,
    originalName,
    mimeType
  );

  const brandingDir = ensureBrandingDir();
  const hash = crypto.createHash('sha256').update(validated.buffer).digest('hex').slice(0, 12);
  const filename = `${slot}-${Date.now()}-${hash}${validated.ext}`;
  const targetPath = path.resolve(brandingDir, filename);

  if (!targetPath.startsWith(brandingDir + path.sep)) {
    throw new BrandingValidationError('Invalid target branding asset path.', 400);
  }

  const tempPath = path.resolve(brandingDir, `.tmp-${filename}-${crypto.randomBytes(4).toString('hex')}`);
  fs.writeFileSync(tempPath, validated.buffer);
  fs.renameSync(tempPath, targetPath);

  const publicUrl = `/uploads/branding/${filename}`;
  const colName = SLOT_COLUMN_MAP[slot];
  const previousRow = ensureSingletonRow();
  const previousUrl = previousRow[colName] as string | null;
  const nowIso = new Date().toISOString();
  const actorLabel = actor?.email || actor?.name || actor?.id || 'admin';

  // Parameterized update per validated slot key
  switch (slot) {
    case 'dashboard_logo':
      sqlite
        .prepare(
          "UPDATE site_branding SET dashboard_logo_url = ?, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(publicUrl, actorLabel, nowIso);
      break;
    case 'storefront_logo':
      sqlite
        .prepare(
          "UPDATE site_branding SET storefront_logo_url = ?, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(publicUrl, actorLabel, nowIso);
      break;
    case 'invoice_logo':
      sqlite
        .prepare(
          "UPDATE site_branding SET invoice_logo_url = ?, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(publicUrl, actorLabel, nowIso);
      break;
    case 'favicon':
      sqlite
        .prepare(
          "UPDATE site_branding SET favicon_url = ?, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(publicUrl, actorLabel, nowIso);
      break;
  }

  const updatedRow = ensureSingletonRow();
  safelyRemoveUnusedBrandingFile(previousUrl, updatedRow);

  try {
    db.recordActivityLog({
      action: `${SLOT_LABEL_MAP[slot]} Updated`,
      category: 'marketplace_branding',
      actor_id: actor?.id,
      actor_name: actor?.name,
      actor_email: actor?.email,
      actor_role: actor?.role || 'admin',
      ip: ip || '127.0.0.1',
      status: 'success',
      details: `Uploaded new ${SLOT_LABEL_MAP[slot]} (${validated.ext.toUpperCase().replace('.', '')})`,
      metadata: { slot, url: publicUrl, previousUrl },
    });
  } catch (logErr) {
    console.warn('[BrandingService] Failed to write activity log:', logErr);
  }

  return {
    branding: mapRowToBranding(updatedRow),
    uploadedUrl: publicUrl,
  };
}

export function resetBrandingLogo(params: {
  slot: BrandingSlot;
  actor?: { id?: string; name?: string; email?: string; role?: string };
  ip?: string;
}): SiteBranding {
  const { slot, actor, ip } = params;
  const colName = SLOT_COLUMN_MAP[slot];
  const previousRow = ensureSingletonRow();
  const previousUrl = previousRow[colName] as string | null;
  const nowIso = new Date().toISOString();
  const actorLabel = actor?.email || actor?.name || actor?.id || 'admin';

  switch (slot) {
    case 'dashboard_logo':
      sqlite
        .prepare(
          "UPDATE site_branding SET dashboard_logo_url = NULL, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(actorLabel, nowIso);
      break;
    case 'storefront_logo':
      sqlite
        .prepare(
          "UPDATE site_branding SET storefront_logo_url = NULL, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(actorLabel, nowIso);
      break;
    case 'invoice_logo':
      sqlite
        .prepare(
          "UPDATE site_branding SET invoice_logo_url = NULL, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(actorLabel, nowIso);
      break;
    case 'favicon':
      sqlite
        .prepare(
          "UPDATE site_branding SET favicon_url = NULL, updated_by = ?, updated_at = ? WHERE id = 'singleton'"
        )
        .run(actorLabel, nowIso);
      break;
  }

  const updatedRow = ensureSingletonRow();
  safelyRemoveUnusedBrandingFile(previousUrl, updatedRow);

  try {
    db.recordActivityLog({
      action: `${SLOT_LABEL_MAP[slot]} Reset to Default`,
      category: 'marketplace_branding',
      actor_id: actor?.id,
      actor_name: actor?.name,
      actor_email: actor?.email,
      actor_role: actor?.role || 'admin',
      ip: ip || '127.0.0.1',
      status: 'success',
      details: `Reset ${SLOT_LABEL_MAP[slot]} back to default AR Market BD branding`,
      metadata: { slot, previousUrl },
    });
  } catch (logErr) {
    console.warn('[BrandingService] Failed to write reset activity log:', logErr);
  }

  return mapRowToBranding(updatedRow);
}

export function saveMarketplaceGovernanceSettings(params: {
  isActive: boolean;
  primaryValue: string;
  auditNotes: string;
  actor?: { id?: string; name?: string; email?: string; role?: string };
  ip?: string;
}): MarketplaceAdminState {
  const { isActive, primaryValue, auditNotes, actor, ip } = params;
  ensureSingletonRow();
  const nowIso = new Date().toISOString();
  const actorLabel = actor?.email || actor?.name || actor?.id || 'admin';
  const cleanPrimary = String(primaryValue || '').trim().slice(0, 500);
  const cleanNotes = String(auditNotes || '').trim().slice(0, 2000);

  sqlite
    .prepare(
      `UPDATE site_branding
       SET marketplace_active = ?,
           marketplace_primary_value = ?,
           marketplace_audit_notes = ?,
           updated_by = ?,
           updated_at = ?
       WHERE id = 'singleton'`
    )
    .run(isActive ? 1 : 0, cleanPrimary, cleanNotes, actorLabel, nowIso);

  try {
    db.recordActivityLog({
      action: 'Marketplace Governance Settings Saved',
      category: 'marketplace_settings',
      actor_id: actor?.id,
      actor_name: actor?.name,
      actor_email: actor?.email,
      actor_role: actor?.role || 'admin',
      ip: ip || '127.0.0.1',
      status: 'success',
      details: `Marketplace Governance updated (Status: ${isActive ? 'Active' : 'Inactive'})`,
      metadata: { isActive, primaryValue: cleanPrimary },
    });
  } catch (logErr) {
    console.warn('[BrandingService] Failed to write governance activity log:', logErr);
  }

  return getMarketplaceAdminState();
}
