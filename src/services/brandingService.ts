import { secureFetch } from './authApi';
import {
  sanitizeRichHtml,
  sanitizeSafeLinkHref,
  sanitizeSocialLinkUrl,
} from '../utils/safeRichText';

export type BrandingSlot = 'dashboard_logo' | 'storefront_logo' | 'invoice_logo' | 'favicon';

export interface FooterLegalLinkItem {
  id: string;
  key?: string;
  label: string;
  url: string;
  visible: boolean;
  content?: string;
}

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

export const SOCIAL_PLATFORM_PRESETS: Array<{
  platform: SocialPlatform;
  label: string;
  placeholderUrl: string;
}> = [
  { platform: 'facebook', label: 'Facebook', placeholderUrl: 'https://facebook.com/armarketbd' },
  { platform: 'instagram', label: 'Instagram', placeholderUrl: 'https://instagram.com/armarketbd' },
  { platform: 'youtube', label: 'YouTube', placeholderUrl: 'https://youtube.com/@armarketbd' },
  { platform: 'linkedin', label: 'LinkedIn', placeholderUrl: 'https://linkedin.com/company/armarketbd' },
  { platform: 'twitter', label: 'X / Twitter', placeholderUrl: 'https://x.com/armarketbd' },
  { platform: 'whatsapp', label: 'WhatsApp', placeholderUrl: 'https://wa.me/8801800000000' },
  { platform: 'tiktok', label: 'TikTok', placeholderUrl: 'https://tiktok.com/@armarketbd' },
  { platform: 'telegram', label: 'Telegram', placeholderUrl: 'https://t.me/armarketbd' },
  { platform: 'website', label: 'Website', placeholderUrl: 'https://armarketbd.com' },
  { platform: 'custom', label: 'Custom Link', placeholderUrl: 'https://example.com' },
];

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
  updatedAt?: string;
  updatedBy?: string | null;
}

export interface MarketplaceGovernanceSettings {
  isActive: boolean;
  primaryValue: string;
  auditNotes: string;
  updatedAt?: string;
  updatedBy?: string | null;
}

export interface MarketplaceAdminState {
  branding: SiteBranding;
  governance: MarketplaceGovernanceSettings;
}

export const BRANDING_UPDATED_EVENT = 'marketplace-branding-updated';
export const MAX_BRANDING_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const DEFAULT_BRANDING: SiteBranding = {
  dashboardLogoUrl: null,
  storefrontLogoUrl: null,
  invoiceLogoUrl: null,
  faviconUrl: null,
  customerRegisterWomanImageUrl: null,
  customerRegisterMemorialImageUrl: null,
  footerLegalLinks: DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item })),
  footerCopyrightText: DEFAULT_FOOTER_COPYRIGHT_TEXT,
  footerBrandDescription: DEFAULT_FOOTER_BRAND_DESCRIPTION,
  footerCompanyAddress: DEFAULT_FOOTER_COMPANY_ADDRESS,
  footerContactPhone: DEFAULT_FOOTER_CONTACT_PHONE,
  footerContactEmail: DEFAULT_FOOTER_CONTACT_EMAIL,
  footerContactHours: DEFAULT_FOOTER_CONTACT_HOURS,
  footerSocialLinks: [],
};

let cachedBranding: SiteBranding = {
  ...DEFAULT_BRANDING,
  footerLegalLinks: DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item })),
  footerSocialLinks: [],
};
let inFlightBrandingFetch: Promise<SiteBranding> | null = null;
let brandingMutationVersion = 0;

const ALLOWED_BRANDING_EXT_REGEX = /\.(png|svg|webp|ico)$/i;
const ALLOWED_BRANDING_MIME_TYPES = new Set([
  'image/png',
  'image/svg+xml',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export function sanitizeFooterLinkHref(rawUrl: unknown): string | null {
  return sanitizeSafeLinkHref(rawUrl);
}

export function validateFooterLinkClientUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Page URL is required (use /path, #section, or https://...).' };
  }
  const safe = sanitizeFooterLinkHref(trimmed);
  if (!safe) {
    return {
      valid: false,
      error: 'Unsafe or invalid URL. Only /internal-paths, #anchors, or http(s):// links are allowed.',
    };
  }
  return { valid: true, normalized: safe };
}

export function validateSocialLinkClientUrl(rawUrl: string): { valid: boolean; normalized?: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Social media URL is required (e.g., https://facebook.com/...).' };
  }
  const safe = sanitizeSocialLinkUrl(trimmed);
  if (!safe) {
    return {
      valid: false,
      error: 'Invalid or unsafe URL. Please enter a complete https:// or http:// social link.',
    };
  }
  return { valid: true, normalized: safe };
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

function normalizeFooterSocialLinks(input: unknown): FooterSocialLinkItem[] {
  if (!Array.isArray(input) || input.length === 0) {
    return [];
  }
  const normalized: FooterSocialLinkItem[] = [];
  for (let i = 0; i < Math.min(input.length, 20); i += 1) {
    const raw = input[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const rawPlatform = typeof item.platform === 'string' ? item.platform.trim().toLowerCase() : 'custom';
    const platform: SocialPlatform = VALID_SOCIAL_PLATFORMS.has(rawPlatform as SocialPlatform)
      ? (rawPlatform as SocialPlatform)
      : 'custom';
    const label = typeof item.label === 'string' ? item.label.replace(/[<>]/g, '').trim().slice(0, 40) : '';
    const safeUrl = sanitizeSocialLinkUrl(item.url);
    if (!label || !safeUrl) continue;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `social-${platform}-${i + 1}`;
    const visible = typeof item.visible === 'boolean' ? item.visible : true;
    normalized.push({
      id,
      platform,
      label,
      url: safeUrl,
      visible,
    });
  }
  return normalized;
}

function normalizeFooterLegalLinks(input: unknown): FooterLegalLinkItem[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
  }

  const normalized: FooterLegalLinkItem[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const raw = input[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const label = typeof item.label === 'string' ? item.label.replace(/[<>]/g, '').trim() : '';
    const safeUrl = sanitizeFooterLinkHref(item.url);
    if (!label || !safeUrl) continue;

    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `link-${i + 1}`;
    const key =
      typeof item.key === 'string' && item.key.trim() ? item.key.trim().slice(0, 64) : undefined;
    const visible = typeof item.visible === 'boolean' ? item.visible : true;
    const sanitizedContent =
      typeof item.content === 'string' ? sanitizeRichHtml(item.content) : '';
    normalized.push({
      id,
      ...(key ? { key } : {}),
      label,
      url: safeUrl,
      visible,
      ...(sanitizedContent ? { content: sanitizedContent } : {}),
    });
  }

  return normalized.length > 0
    ? normalized
    : DEFAULT_FOOTER_LEGAL_LINKS.map((item) => ({ ...item }));
}

export function validateBrandingClientFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'Please select a branding file.' };
  }
  if (file.size === 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_BRANDING_UPLOAD_BYTES) {
    return { valid: false, error: 'Logo file size must not exceed 5 MB.' };
  }

  const mime = (file.type || '').trim().toLowerCase();
  const name = (file.name || '').trim().toLowerCase();

  const hasValidExt = ALLOWED_BRANDING_EXT_REGEX.test(name);
  const hasValidMime = mime ? ALLOWED_BRANDING_MIME_TYPES.has(mime) : false;

  // Reject anything that explicitly carries another MIME type (e.g. JPEG, GIF, HTML, video)
  if (mime && mime !== 'application/octet-stream' && mime !== 'binary/octet-stream' && !hasValidMime) {
    return {
      valid: false,
      error: 'Unsupported file type. Only PNG, SVG, WebP, and ICO files are allowed.',
    };
  }

  if (!hasValidMime && !hasValidExt) {
    return {
      valid: false,
      error: 'Unsupported file format. Only PNG, SVG, WebP, and ICO files are allowed.',
    };
  }

  return { valid: true };
}

export function normalizeBranding(input?: Partial<SiteBranding> | null): SiteBranding {
  const rawCopyright =
    typeof input?.footerCopyrightText === 'string' ? input.footerCopyrightText.trim() : '';
  const rawDescription =
    typeof input?.footerBrandDescription === 'string' ? input.footerBrandDescription.trim() : '';
  const rawAddress =
    typeof input?.footerCompanyAddress === 'string' ? input.footerCompanyAddress.trim() : '';
  const contactPhone =
    typeof input?.footerContactPhone === 'string'
      ? input.footerContactPhone.trim()
      : DEFAULT_FOOTER_CONTACT_PHONE;
  const contactEmail =
    typeof input?.footerContactEmail === 'string'
      ? input.footerContactEmail.trim()
      : DEFAULT_FOOTER_CONTACT_EMAIL;
  const contactHours =
    typeof input?.footerContactHours === 'string'
      ? input.footerContactHours.trim()
      : DEFAULT_FOOTER_CONTACT_HOURS;

  return {
    dashboardLogoUrl: input?.dashboardLogoUrl ? String(input.dashboardLogoUrl) : null,
    storefrontLogoUrl: input?.storefrontLogoUrl ? String(input.storefrontLogoUrl) : null,
    invoiceLogoUrl: input?.invoiceLogoUrl ? String(input.invoiceLogoUrl) : null,
    faviconUrl: input?.faviconUrl ? String(input.faviconUrl) : null,
    customerRegisterWomanImageUrl: input?.customerRegisterWomanImageUrl ? String(input.customerRegisterWomanImageUrl) : null,
    customerRegisterMemorialImageUrl: input?.customerRegisterMemorialImageUrl ? String(input.customerRegisterMemorialImageUrl) : null,
    footerLegalLinks: normalizeFooterLegalLinks(input?.footerLegalLinks),
    footerCopyrightText: rawCopyright || DEFAULT_FOOTER_COPYRIGHT_TEXT,
    footerBrandDescription: rawDescription || DEFAULT_FOOTER_BRAND_DESCRIPTION,
    footerCompanyAddress: rawAddress || DEFAULT_FOOTER_COMPANY_ADDRESS,
    footerContactPhone: contactPhone,
    footerContactEmail: contactEmail,
    footerContactHours: contactHours,
    footerSocialLinks: normalizeFooterSocialLinks(input?.footerSocialLinks),
    updatedAt: input?.updatedAt,
    updatedBy: input?.updatedBy ?? null,
  };
}

export function getCachedSiteBranding(): SiteBranding {
  return cachedBranding;
}

export function setCachedSiteBranding(next: Partial<SiteBranding> | null | undefined): SiteBranding {
  brandingMutationVersion += 1;
  cachedBranding = normalizeBranding(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<SiteBranding>(BRANDING_UPDATED_EVENT, {
        detail: cachedBranding,
      })
    );
  }
  return cachedBranding;
}

export function subscribeSiteBranding(listener: (branding: SiteBranding) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<SiteBranding>;
    listener(customEvent.detail || cachedBranding);
  };
  window.addEventListener(BRANDING_UPDATED_EVENT, handler);
  return () => window.removeEventListener(BRANDING_UPDATED_EVENT, handler);
}

export async function fetchSiteBranding(force = false): Promise<SiteBranding> {
  if (!force && inFlightBrandingFetch) {
    return inFlightBrandingFetch;
  }

  const versionAtStart = brandingMutationVersion;
  inFlightBrandingFetch = (async () => {
    try {
      const res = await fetch('/api/marketplace-branding', {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) {
        return cachedBranding;
      }
      const data = await res.json();
      if (data?.success && data?.branding && brandingMutationVersion === versionAtStart) {
        return setCachedSiteBranding(data.branding);
      }
      return cachedBranding;
    } catch {
      return cachedBranding;
    } finally {
      inFlightBrandingFetch = null;
    }
  })();

  return inFlightBrandingFetch;
}

export async function fetchAdminMarketplaceSettings(): Promise<MarketplaceAdminState> {
  const res = await secureFetch('/api/admin/marketplace-branding', { method: 'GET' });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to load marketplace settings.');
  }
  const branding = setCachedSiteBranding(data.branding);
  return {
    branding,
    governance: data.governance,
  };
}

export async function uploadBrandingLogo(slot: BrandingSlot, file: File): Promise<SiteBranding> {
  const check = validateBrandingClientFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid branding image file.');
  }

  const formData = new FormData();
  formData.append('slot', slot);
  formData.append('file', file, file.name);

  const res = await secureFetch('/api/admin/marketplace-branding/upload', {
    method: 'POST',
    body: formData,
  });

  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to upload branding logo.');
  }
  return setCachedSiteBranding(data.branding);
}

export async function resetBrandingLogo(slot: BrandingSlot): Promise<SiteBranding> {
  const res = await secureFetch(`/api/admin/marketplace-branding/${encodeURIComponent(slot)}`, {
    method: 'DELETE',
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to reset branding logo.');
  }
  return setCachedSiteBranding(data.branding);
}

export async function saveAdminMarketplaceSettings(payload: {
  isActive?: boolean;
  primaryValue?: string;
  auditNotes?: string;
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
} = {}): Promise<MarketplaceAdminState> {
  const res = await secureFetch('/api/admin/marketplace-settings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Failed to save marketplace settings.');
  }
  const branding = setCachedSiteBranding(data.branding);
  return {
    branding,
    governance: data.governance,
  };
}
