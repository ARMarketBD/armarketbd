import { secureFetch } from './authApi';

export type BrandingSlot = 'dashboard_logo' | 'storefront_logo' | 'invoice_logo' | 'favicon';

export interface SiteBranding {
  dashboardLogoUrl: string | null;
  storefrontLogoUrl: string | null;
  invoiceLogoUrl: string | null;
  faviconUrl: string | null;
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
};

let cachedBranding: SiteBranding = { ...DEFAULT_BRANDING };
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
  return {
    dashboardLogoUrl: input?.dashboardLogoUrl ? String(input.dashboardLogoUrl) : null,
    storefrontLogoUrl: input?.storefrontLogoUrl ? String(input.storefrontLogoUrl) : null,
    invoiceLogoUrl: input?.invoiceLogoUrl ? String(input.invoiceLogoUrl) : null,
    faviconUrl: input?.faviconUrl ? String(input.faviconUrl) : null,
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
