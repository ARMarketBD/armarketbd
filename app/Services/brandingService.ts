import fs from 'fs';
import path from 'path';
import { UPLOADS_DIR } from '../../config/paths';
import crypto from 'crypto';
import sharp from 'sharp';
import { sqlite } from '../../database/drizzle';
import { db } from '../Repositories/db';
import {
  MAX_RICH_CONTENT_LENGTH,
  sanitizeRichHtml,
  sanitizeSafeLinkHref,
  sanitizeSocialLinkUrl,
} from '../../src/utils/safeRichText';

export type BrandingSlot = 'dashboard_logo' | 'storefront_logo' | 'invoice_logo' | 'favicon';

export interface FooterLegalLinkItem {
  id: string;
  key?: string;
  label: string;
  url: string;
  visible: boolean;
  content?: string;
}

export const DEFAULT_FOOTER_LEGAL_LINKS: FooterLegalLinkItem[] = [
  { id: 'about', key: 'about', label: 'About Us', url: '/about', visible: true },
  { id: 'contact', key: 'contact', label: 'Contact Us', url: '/contact', visible: true },
  {
    id: 'privacy',
    key: 'privacy',
    label: 'Privacy Policy',
    url: '/privacy-policy',
    visible: true,
    content:
      '<h2>Privacy Policy</h2><p><strong>AR Market BD</strong> protects customer, merchant, and importer account information with strict access controls and encrypted session handling.</p><ul><li>We collect only information required to verify accounts, fulfill retail/wholesale/import orders, and provide buyer escrow support.</li><li>Payment credentials are processed through verified payment gateways and are never exposed on public endpoints.</li><li>Contact <strong>support@armarketbd.com</strong> for data export or privacy inquiries.</li></ul>',
  },
  {
    id: 'terms',
    key: 'terms',
    label: 'Terms of Trade',
    url: '/terms-and-conditions',
    visible: true,
    content:
      '<h2>Terms &amp; Conditions of Trade</h2><p>Welcome to <strong>AR Market BD</strong>. By placing retail, wholesale B2B, or direct import orders on our platform, you agree to transparent escrow, MOQ, and shipping policies.</p><ul><li>All multi-vendor orders follow verified merchant fulfillment and inspection windows.</li><li>Wholesale and import shipments adhere to the stated MOQ, air/sea freight calculation, and customs clearance timelines.</li><li>Disputes must be submitted with supporting order documentation inside your customer dashboard.</li></ul>',
  },
];

export const DEFAULT_FOOTER_COPYRIGHT_TEXT =
  '© 2026 AR Market BD. All rights reserved. | Built with ♥ for Bangladesh';

export const DEFAULT_FOOTER_BRAND_DESCRIPTION =
  'The premier unified multi-vendor platform connecting direct retail shoppers, wholesale B2B bulk buyers, and international bonded importers under verified quality standards.';

export const DEFAULT_FOOTER_COMPANY_ADDRESS =
  'Dhaka / Global Commerce Hub: 500 Trade Avenue, Suite 800';

export const DEFAULT_FOOTER_CONTACT_PHONE =
  'Merchant Support: +880 1800-AR-BD / +1 (800) 555-ARBD';

export const DEFAULT_FOOTER_CONTACT_EMAIL =
  'support@armarketbd.com · trade@armarketbd.com';

export const DEFAULT_FOOTER_CONTACT_HOURS =
  'Sat–Thu: 9:00 AM – 10:00 PM · 24/7 Escrow Support';

export type SocialPlatform =
  | 'facebook'
  | 'instagram'
  | 'youtube'
  | 'linkedin'
  | 'twitter'
  | 'whatsapp'
  | 'tiktok'
  | 'telegram'
  | 'website'
  | 'custom';

export interface FooterSocialLinkItem {
  id: string;
  platform: SocialPlatform;
  label: string;
  url: string;
  visible: boolean;
}

export const DEFAULT_FOOTER_SOCIAL_LINKS: FooterSocialLinkItem[] = [];

export interface SiteBranding {
  dashboardLogoUrl: string | null;
  storefrontLogoUrl: string | null;
  invoiceLogoUrl: string | null;
  faviconUrl: string | null;
  customerRegisterWomanImageUrl: string | null;
  customerRegisterMemorialImageUrl: string | null;
  footerLegalLinks: FooterLegalLinkItem[];
  footerCopyrightText: string;
  footerBrandDescription: string;
  footerCompanyAddress: string;
  footerContactPhone: string;
  footerContactEmail: string;
  footerContactHours: string;
  footerSocialLinks: FooterSocialLinkItem[];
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

export const BRANDING_UPLOAD_DIR = path.resolve(UPLOADS_DIR, 'branding');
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
  customer_register_woman_image_url: string | null;
  customer_register_memorial_image_url: string | null;
  marketplace_active: number;
  marketplace_primary_value: string | null;
  marketplace_audit_notes: string | null;
  footer_legal_links_json: string | null;
  footer_copyright_text: string | null;
  footer_brand_description: string | null;
  footer_company_address: string | null;
  footer_contact_phone: string | null;
  footer_contact_email: string | null;
  footer_contact_hours: string | null;
  footer_social_links_json: string | null;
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

export function sanitizeFooterUrlForRead(rawUrl: unknown): string | null {
  return sanitizeSafeLinkHref(rawUrl);
}

export function validateFooterLegalLinksInput(rawLinks: unknown): FooterLegalLinkItem[] {
  if (!Array.isArray(rawLinks)) {
    throw new BrandingValidationError('Footer legal links must be provided as an array.', 400);
  }
  if (rawLinks.length === 0) {
    throw new BrandingValidationError('At least one footer link entry is required.', 400);
  }
  if (rawLinks.length > 20) {
    throw new BrandingValidationError('Maximum 20 footer legal & information links are allowed.', 400);
  }

  const seenIds = new Set<string>();
  return rawLinks.map((entry: any, idx: number) => {
    if (!entry || typeof entry !== 'object') {
      throw new BrandingValidationError(`Footer link at position ${idx + 1} is invalid.`, 400);
    }
    const label = String(entry.label ?? '').replace(/[<>]/g, '').trim();
    if (!label || label.length > 60) {
      throw new BrandingValidationError(
        `Footer link #${idx + 1} label must be between 1 and 60 characters.`,
        400
      );
    }
    const rawUrl = String(entry.url ?? '').trim();
    const safeUrl = sanitizeFooterUrlForRead(rawUrl);
    if (!safeUrl) {
      throw new BrandingValidationError(
        `Footer link "${label}" must use a valid path (/about), anchor (#privacy), or http(s) URL.`,
        400
      );
    }
    if (entry.content !== undefined && entry.content !== null && typeof entry.content !== 'string') {
      throw new BrandingValidationError(
        `Footer link "${label}" details content must be a text/HTML string.`,
        400
      );
    }
    if (typeof entry.content === 'string' && entry.content.length > MAX_RICH_CONTENT_LENGTH * 2) {
      throw new BrandingValidationError(
        `Footer link "${label}" details content exceeds maximum allowed length.`,
        400
      );
    }
    const sanitizedContent =
      typeof entry.content === 'string' ? sanitizeRichHtml(entry.content) : '';

    let id = String(entry.id || entry.key || `link_${idx + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    if (!id || seenIds.has(id)) {
      id = `footer_link_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`;
    }
    seenIds.add(id);

    const key =
      typeof entry.key === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(entry.key.trim())
        ? entry.key.trim()
        : undefined;

    return {
      id,
      ...(key ? { key } : {}),
      label,
      url: safeUrl,
      visible: entry.visible !== false,
      ...(sanitizedContent ? { content: sanitizedContent } : {}),
    };
  });
}

export function validateFooterCopyrightInput(rawText: unknown): string {
  if (typeof rawText !== 'string') {
    throw new BrandingValidationError('Footer copyright text must be a string.', 400);
  }
  const clean = rawText.replace(/[<>]/g, '').trim();
  if (!clean) {
    throw new BrandingValidationError('Footer copyright text cannot be empty.', 400);
  }
  if (clean.length > 300) {
    throw new BrandingValidationError('Footer copyright text must not exceed 300 characters.', 400);
  }
  return clean;
}

export function validateFooterBrandDescriptionInput(rawText: unknown): string {
  if (typeof rawText !== 'string') {
    throw new BrandingValidationError('Footer brand description must be a string.', 400);
  }
  const clean = rawText.replace(/[<>]/g, '').trim();
  if (!clean) {
    throw new BrandingValidationError('Footer brand description cannot be empty.', 400);
  }
  if (clean.length > 500) {
    throw new BrandingValidationError('Footer brand description must not exceed 500 characters.', 400);
  }
  return clean;
}

export function validateFooterCompanyAddressInput(rawText: unknown): string {
  if (typeof rawText !== 'string') {
    throw new BrandingValidationError('Company address must be a string.', 400);
  }
  const clean = rawText.replace(/[<>]/g, '').trim();
  if (!clean) {
    throw new BrandingValidationError('Company address cannot be empty.', 400);
  }
  if (clean.length > 300) {
    throw new BrandingValidationError('Company address must not exceed 300 characters.', 400);
  }
  return clean;
}

export function validateFooterContactPhoneInput(rawText: unknown): string {
  if (typeof rawText !== 'string') {
    throw new BrandingValidationError('Contact phone line must be a string.', 400);
  }
  const clean = rawText.replace(/[<>]/g, '').trim();
  if (clean.length > 160) {
    throw new BrandingValidationError('Contact phone line must not exceed 160 characters.', 400);
  }
  return clean;
}

export function validateFooterContactEmailInput(rawText: unknown): string {
  if (typeof rawText !== 'string') {
    throw new BrandingValidationError('Contact email line must be a string.', 400);
  }
  const clean = rawText.replace(/[<>]/g, '').trim();
  if (clean.length > 160) {
    throw new BrandingValidationError('Contact email line must not exceed 160 characters.', 400);
  }
  return clean;
}

export function validateFooterContactHoursInput(rawText: unknown): string {
  if (typeof rawText !== 'string') {
    throw new BrandingValidationError('Working hours must be a string.', 400);
  }
  const clean = rawText.replace(/[<>]/g, '').trim();
  if (clean.length > 160) {
    throw new BrandingValidationError('Working hours must not exceed 160 characters.', 400);
  }
  return clean;
}

const VALID_SOCIAL_PLATFORMS = new Set<SocialPlatform>([
  'facebook',
  'instagram',
  'youtube',
  'linkedin',
  'twitter',
  'whatsapp',
  'tiktok',
  'telegram',
  'website',
  'custom',
]);

export function validateFooterSocialLinksInput(rawLinks: unknown): FooterSocialLinkItem[] {
  if (!Array.isArray(rawLinks)) {
    throw new BrandingValidationError('Social media links must be provided as an array.', 400);
  }
  if (rawLinks.length > 20) {
    throw new BrandingValidationError('Maximum 20 social media links are allowed.', 400);
  }

  const seenIds = new Set<string>();
  return rawLinks.map((entry: any, idx: number) => {
    if (!entry || typeof entry !== 'object') {
      throw new BrandingValidationError(`Social media link at position ${idx + 1} is invalid.`, 400);
    }

    const rawPlatform = String(entry.platform ?? 'custom').trim().toLowerCase() as SocialPlatform;
    const platform: SocialPlatform = VALID_SOCIAL_PLATFORMS.has(rawPlatform)
      ? rawPlatform
      : 'custom';

    const label = String(entry.label ?? '').replace(/[<>]/g, '').trim();
    if (!label || label.length > 40) {
      throw new BrandingValidationError(
        `Social link #${idx + 1} label must be between 1 and 40 characters.`,
        400
      );
    }

    const safeUrl = sanitizeSocialLinkUrl(entry.url);
    if (!safeUrl) {
      throw new BrandingValidationError(
        `Social link "${label}" must use a valid https:// or http:// URL.`,
        400
      );
    }

    let id = String(entry.id || `${platform}_${idx + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 48);
    if (!id || seenIds.has(id)) {
      id = `social_${platform}_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`;
    }
    seenIds.add(id);

    return {
      id,
      platform,
      label,
      url: safeUrl,
      visible: entry.visible !== false,
    };
  });
}

function parseStoredSocialLinks(rawJson: string | null | undefined): FooterSocialLinkItem[] {
  if (!rawJson || typeof rawJson !== 'string') {
    return [];
  }
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const cleanItems: FooterSocialLinkItem[] = [];
    for (let i = 0; i < Math.min(parsed.length, 20); i++) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') continue;
      const rawPlatform = String(entry.platform ?? 'custom').trim().toLowerCase() as SocialPlatform;
      const platform: SocialPlatform = VALID_SOCIAL_PLATFORMS.has(rawPlatform) ? rawPlatform : 'custom';
      const label = String(entry.label ?? '').replace(/[<>]/g, '').trim().slice(0, 40);
      const safeUrl = sanitizeSocialLinkUrl(entry.url);
      if (!label || !safeUrl) continue;
      const id =
        String(entry.id || `social_${platform}_${i + 1}`)
          .trim()
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 48) || `social_${i + 1}`;
      cleanItems.push({
        id,
        platform,
        label,
        url: safeUrl,
        visible: entry.visible !== false,
      });
    }
    return cleanItems;
  } catch {
    return [];
  }
}

function parseStoredFooterLinks(rawJson: string | null | undefined): FooterLegalLinkItem[] {
  if (!rawJson || typeof rawJson !== 'string') {
    return DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
  }
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
    }
    const cleanItems: FooterLegalLinkItem[] = [];
    for (let i = 0; i < Math.min(parsed.length, 20); i++) {
      const entry = parsed[i];
      if (!entry || typeof entry !== 'object') continue;
      const label = String(entry.label ?? '').replace(/[<>]/g, '').trim().slice(0, 60);
      const safeUrl = sanitizeFooterUrlForRead(entry.url);
      if (!label || !safeUrl) continue;
      const id = String(entry.id || `footer_link_${i + 1}`)
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 48) || `footer_link_${i + 1}`;
      const sanitizedContent =
        typeof entry.content === 'string' ? sanitizeRichHtml(entry.content) : '';
      cleanItems.push({
        id,
        ...(typeof entry.key === 'string' && entry.key.trim() ? { key: entry.key.trim() } : {}),
        label,
        url: safeUrl,
        visible: entry.visible !== false,
        ...(sanitizedContent ? { content: sanitizedContent } : {}),
      });
    }
    return cleanItems.length > 0
      ? cleanItems
      : DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
  } catch {
    return DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
  }
}

function mapRowToBranding(row: SiteBrandingRow): SiteBranding {
  const copyrightText =
    typeof row.footer_copyright_text === 'string' && row.footer_copyright_text.trim().length > 0
      ? row.footer_copyright_text.trim()
      : DEFAULT_FOOTER_COPYRIGHT_TEXT;
  const brandDescription =
    typeof row.footer_brand_description === 'string' && row.footer_brand_description.trim().length > 0
      ? row.footer_brand_description.trim()
      : DEFAULT_FOOTER_BRAND_DESCRIPTION;
  const companyAddress =
    typeof row.footer_company_address === 'string' && row.footer_company_address.trim().length > 0
      ? row.footer_company_address.trim()
      : DEFAULT_FOOTER_COMPANY_ADDRESS;
  const contactPhone =
    row.footer_contact_phone !== null && row.footer_contact_phone !== undefined
      ? row.footer_contact_phone.trim()
      : DEFAULT_FOOTER_CONTACT_PHONE;
  const contactEmail =
    row.footer_contact_email !== null && row.footer_contact_email !== undefined
      ? row.footer_contact_email.trim()
      : DEFAULT_FOOTER_CONTACT_EMAIL;
  const contactHours =
    row.footer_contact_hours !== null && row.footer_contact_hours !== undefined
      ? row.footer_contact_hours.trim()
      : DEFAULT_FOOTER_CONTACT_HOURS;

  return {
    dashboardLogoUrl: row.dashboard_logo_url || null,
    storefrontLogoUrl: row.storefront_logo_url || null,
    invoiceLogoUrl: row.invoice_logo_url || null,
    faviconUrl: row.favicon_url || null,
    customerRegisterWomanImageUrl: row.customer_register_woman_image_url || null,
    customerRegisterMemorialImageUrl: row.customer_register_memorial_image_url || null,
    footerLegalLinks: parseStoredFooterLinks(row.footer_legal_links_json),
    footerCopyrightText: copyrightText,
    footerBrandDescription: brandDescription,
    footerCompanyAddress: companyAddress,
    footerContactPhone: contactPhone,
    footerContactEmail: contactEmail,
    footerContactHours: contactHours,
    footerSocialLinks: parseStoredSocialLinks(row.footer_social_links_json),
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
  footerLegalLinks?: FooterLegalLinkItem[];
  footerCopyrightText?: string;
  footerBrandDescription?: string;
  footerCompanyAddress?: string;
  footerContactPhone?: string;
  footerContactEmail?: string;
  footerContactHours?: string;
  footerSocialLinks?: FooterSocialLinkItem[];
  customerRegisterWomanImageUrl?: string | null;
  customerRegisterMemorialImageUrl?: string | null;
  actor?: { id?: string; name?: string; email?: string; role?: string };
  ip?: string;
}): MarketplaceAdminState {
  const {
    isActive,
    primaryValue,
    auditNotes,
    footerLegalLinks,
    footerCopyrightText,
    footerBrandDescription,
    footerCompanyAddress,
    footerContactPhone,
    footerContactEmail,
    footerContactHours,
    footerSocialLinks,
    customerRegisterWomanImageUrl,
    customerRegisterMemorialImageUrl,
    actor,
    ip,
  } = params;
  const existingRow = ensureSingletonRow();
  const nowIso = new Date().toISOString();
  const actorLabel = actor?.email || actor?.name || actor?.id || 'admin';
  const cleanPrimary = String(primaryValue || '').trim().slice(0, 500);
  const cleanNotes = String(auditNotes || '').trim().slice(0, 2000);

  const nextLinksJson =
    footerLegalLinks !== undefined
      ? JSON.stringify(validateFooterLegalLinksInput(footerLegalLinks))
      : existingRow.footer_legal_links_json;
  const nextCopyrightText =
    footerCopyrightText !== undefined
      ? validateFooterCopyrightInput(footerCopyrightText)
      : existingRow.footer_copyright_text;
  const nextBrandDescription =
    footerBrandDescription !== undefined
      ? validateFooterBrandDescriptionInput(footerBrandDescription)
      : existingRow.footer_brand_description;
  const nextCompanyAddress =
    footerCompanyAddress !== undefined
      ? validateFooterCompanyAddressInput(footerCompanyAddress)
      : existingRow.footer_company_address;
  const nextContactPhone =
    footerContactPhone !== undefined
      ? validateFooterContactPhoneInput(footerContactPhone)
      : existingRow.footer_contact_phone;
  const nextContactEmail =
    footerContactEmail !== undefined
      ? validateFooterContactEmailInput(footerContactEmail)
      : existingRow.footer_contact_email;
  const nextContactHours =
    footerContactHours !== undefined
      ? validateFooterContactHoursInput(footerContactHours)
      : existingRow.footer_contact_hours;
  const nextSocialLinksJson =
    footerSocialLinks !== undefined
      ? JSON.stringify(validateFooterSocialLinksInput(footerSocialLinks))
      : existingRow.footer_social_links_json;

  const validateRegisterImageUrl = (value: string | null | undefined, fieldLabel: string, existing: string | null) => {
    if (value === undefined) return existing;
    if (value === null || value === '') return null;
    if (typeof value !== 'string' || !value.startsWith('/uploads/') || value.includes('..') || value.length > 500) {
      throw new BrandingValidationError(`${fieldLabel} must be a valid uploaded image path.`, 400);
    }
    return value;
  };
  const nextRegisterWomanImageUrl = validateRegisterImageUrl(customerRegisterWomanImageUrl, 'Customer registration portrait', existingRow.customer_register_woman_image_url);
  const nextRegisterMemorialImageUrl = validateRegisterImageUrl(customerRegisterMemorialImageUrl, 'Customer registration memorial image', existingRow.customer_register_memorial_image_url);

  sqlite
    .prepare(
      `UPDATE site_branding
       SET marketplace_active = ?,
           marketplace_primary_value = ?,
           marketplace_audit_notes = ?,
           footer_legal_links_json = ?,
           footer_copyright_text = ?,
           footer_brand_description = ?,
           footer_company_address = ?,
           footer_contact_phone = ?,
           footer_contact_email = ?,
           footer_contact_hours = ?,
           footer_social_links_json = ?,
           customer_register_woman_image_url = ?,
           customer_register_memorial_image_url = ?,
           updated_by = ?,
           updated_at = ?
       WHERE id = 'singleton'`
    )
    .run(
      isActive ? 1 : 0,
      cleanPrimary,
      cleanNotes,
      nextLinksJson ?? null,
      nextCopyrightText ?? null,
      nextBrandDescription ?? null,
      nextCompanyAddress ?? null,
      nextContactPhone ?? null,
      nextContactEmail ?? null,
      nextContactHours ?? null,
      nextSocialLinksJson ?? null,
      nextRegisterWomanImageUrl,
      nextRegisterMemorialImageUrl,
      actorLabel,
      nowIso
    );

  try {
    db.recordActivityLog({
      action: 'Marketplace Settings Saved',
      category: 'marketplace_settings',
      actor_id: actor?.id,
      actor_name: actor?.name,
      actor_email: actor?.email,
      actor_role: actor?.role || 'admin',
      ip: ip || '127.0.0.1',
      status: 'success',
      details: `Marketplace & Footer Settings updated (Status: ${isActive ? 'Active' : 'Inactive'})`,
      metadata: {
        isActive,
        primaryValue: cleanPrimary,
        hasCustomFooterLinks: Boolean(footerLegalLinks),
        hasCustomFooterCopyright: Boolean(footerCopyrightText),
        hasCustomBrandDescription: footerBrandDescription !== undefined,
        hasCustomCompanyAddress: footerCompanyAddress !== undefined,
        hasCustomSocialLinks: footerSocialLinks !== undefined,
      },
    });
  } catch (logErr) {
    console.warn('[BrandingService] Failed to write governance activity log:', logErr);
  }

  return getMarketplaceAdminState();
}
