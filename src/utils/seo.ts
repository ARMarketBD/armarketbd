import { sanitizeRichHtml } from './safeRichText';

export const DEFAULT_SITE_SEO = {
  title: 'AR Market BD - Multi-Vendor Marketplace',
  description:
    'Discover retail, wholesale, and import products from trusted global sellers on AR Market BD.',
  ogType: 'website',
};

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function getCanonicalSiteOrigin(): string {
  if (typeof window === 'undefined') return '';
  const configured = String((import.meta as any).env?.VITE_SITE_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.origin;
    } catch { /* Use the same-origin host during local development. */ }
  }
  return window.location.origin;
}

function setRobotsMeta(noIndex = false) {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
  if (noIndex) {
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  } else if (meta) meta.remove();
}

function setCanonicalLink(href?: string) {
  if (typeof document === 'undefined') return;
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!href) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

let activeSiteIconUrl: string | null = null;

function resolveAbsoluteAssetUrl(url?: string | null): string {
  if (!url) return '';
  if (typeof window === 'undefined') return url;
  return url.startsWith('/') ? `${getCanonicalSiteOrigin()}${url}` : url;
}

function setIconLink(rel: string, href: string | null) {
  if (typeof document === 'undefined') return;
  const selector = `link[rel="${rel}"]`;
  const existing = document.querySelector(selector) as HTMLLinkElement | null;

  if (!href) {
    if (existing && existing.getAttribute('data-ar-managed') === 'true') {
      existing.remove();
    }
    return;
  }

  const link = existing || document.createElement('link');
  link.setAttribute('rel', rel);
  link.setAttribute('data-ar-managed', 'true');
  const lower = href.toLowerCase();
  if (lower.endsWith('.svg')) {
    link.setAttribute('type', 'image/svg+xml');
  } else if (lower.endsWith('.png')) {
    link.setAttribute('type', 'image/png');
  } else if (lower.endsWith('.webp')) {
    link.setAttribute('type', 'image/webp');
  } else if (lower.endsWith('.ico')) {
    link.setAttribute('type', 'image/x-icon');
  } else {
    link.removeAttribute('type');
  }
  link.setAttribute('href', href);
  if (!existing) {
    document.head.appendChild(link);
  }
}

export function applyFaviconAndSiteIcon(faviconUrl: string | null | undefined): void {
  activeSiteIconUrl = faviconUrl ? String(faviconUrl).trim() : null;
  if (typeof document === 'undefined') return;

  const normalizedHref = activeSiteIconUrl || null;
  setIconLink('icon', normalizedHref);
  setIconLink('shortcut icon', normalizedHref);
  setIconLink('apple-touch-icon', normalizedHref);

  const absIcon = resolveAbsoluteAssetUrl(normalizedHref);

  // Sync default og:image and twitter:image only when no page-specific image is active
  const ogImg = document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
  const twImg = document.querySelector('meta[name="twitter:image"]') as HTMLMetaElement | null;

  if (absIcon) {
    if (!ogImg || ogImg.getAttribute('data-ar-fallback') === 'true') {
      const el = ogImg || document.createElement('meta');
      el.setAttribute('property', 'og:image');
      el.setAttribute('content', absIcon);
      el.setAttribute('data-ar-fallback', 'true');
      if (!ogImg) document.head.appendChild(el);
    }
    if (!twImg || twImg.getAttribute('data-ar-fallback') === 'true') {
      const el = twImg || document.createElement('meta');
      el.setAttribute('name', 'twitter:image');
      el.setAttribute('content', absIcon);
      el.setAttribute('data-ar-fallback', 'true');
      if (!twImg) document.head.appendChild(el);
    }
  } else {
    if (ogImg && ogImg.getAttribute('data-ar-fallback') === 'true') ogImg.remove();
    if (twImg && twImg.getAttribute('data-ar-fallback') === 'true') twImg.remove();
  }

  // Sync Schema.org Organization + WebSite JSON-LD
  const origin = getCanonicalSiteOrigin();
  const schemaScript = document.getElementById('ar-site-schema-jsonld');
  const payload: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: 'AR Market BD',
        url: origin,
        ...(absIcon ? { logo: absIcon } : {}),
      },
      {
        '@type': 'WebSite',
        name: 'AR Market BD',
        url: origin,
        description: DEFAULT_SITE_SEO.description,
      },
    ],
  };
  const el = schemaScript || document.createElement('script');
  el.id = 'ar-site-schema-jsonld';
  el.setAttribute('type', 'application/ld+json');
  el.textContent = JSON.stringify(payload);
  if (!schemaScript) {
    document.head.appendChild(el);
  }
}

export function updatePageSeo(options: {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: string;
  canonicalPath?: string;
  noIndex?: boolean;
  breadcrumbs?: Array<{ name: string; url: string }>;
  jsonLd?: Record<string, unknown> | null;
}): void {
  if (typeof document === 'undefined') return;

  const title = options.title || DEFAULT_SITE_SEO.title;
  const description = options.description || DEFAULT_SITE_SEO.description;
  const ogTitle = options.ogTitle || title;
  const ogDescription = options.ogDescription || description;
  const ogType = options.ogType || 'website';

  document.title = title;
  setRobotsMeta(Boolean(options.noIndex));
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', ogTitle);
  setMetaTag('property', 'og:description', ogDescription);
  setMetaTag('property', 'og:type', ogType);
  setMetaTag('name', 'twitter:title', ogTitle);
  setMetaTag('name', 'twitter:description', ogDescription);

  const absoluteImage = resolveAbsoluteAssetUrl(options.ogImage);

  if (absoluteImage) {
    setMetaTag('property', 'og:image', absoluteImage);
    setMetaTag('name', 'twitter:image', absoluteImage);
    document.querySelector('meta[property="og:image"]')?.removeAttribute('data-ar-fallback');
    document.querySelector('meta[name="twitter:image"]')?.removeAttribute('data-ar-fallback');
  } else if (activeSiteIconUrl) {
    const absSiteIcon = resolveAbsoluteAssetUrl(activeSiteIconUrl);
    setMetaTag('property', 'og:image', absSiteIcon);
    setMetaTag('name', 'twitter:image', absSiteIcon);
    document.querySelector('meta[property="og:image"]')?.setAttribute('data-ar-fallback', 'true');
    document.querySelector('meta[name="twitter:image"]')?.setAttribute('data-ar-fallback', 'true');
  }

  if (options.canonicalPath && typeof window !== 'undefined') {
    setCanonicalLink(`${getCanonicalSiteOrigin()}${options.canonicalPath}`);
  } else {
    setCanonicalLink(undefined);
  }

  const existingScript = document.getElementById('ar-blog-jsonld');
  if (options.jsonLd || (options.breadcrumbs && options.breadcrumbs.length > 0)) {
    const graph: Record<string, unknown>[] = [];
    if (options.jsonLd) {
      const pageSchema: Record<string, unknown> = { ...options.jsonLd };
      delete pageSchema['@context'];
      graph.push(pageSchema);
    }
    if (options.breadcrumbs?.length) {
      const origin = getCanonicalSiteOrigin();
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: options.breadcrumbs.map((item, index) => ({
          '@type': 'ListItem', position: index + 1, name: item.name, item: new URL(item.url, origin).toString(),
        })),
      });
    }
    const payload = { '@context': 'https://schema.org', '@graph': graph };
    const scriptEl = existingScript || document.createElement('script');
    scriptEl.id = 'ar-blog-jsonld';
    scriptEl.setAttribute('type', 'application/ld+json');
    scriptEl.textContent = JSON.stringify(payload);
    if (!existingScript) {
      document.head.appendChild(scriptEl);
    }
  } else if (existingScript) {
    existingScript.remove();
  }
}

export function resetDefaultSeo(): void {
  updatePageSeo({
    title: DEFAULT_SITE_SEO.title,
    description: DEFAULT_SITE_SEO.description,
    ogType: DEFAULT_SITE_SEO.ogType,
    canonicalPath: '/',
    noIndex: false,
    jsonLd: null,
  });
}

export function slugifyBlogTitle(input: string): string {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
}

export function formatBlogDate(dateStr?: string | null): string {
  if (!dateStr) return 'Draft';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'Draft';
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function sanitizeBlogDisplayHtml(rawHtml: string): string {
  return sanitizeRichHtml(rawHtml);
}
