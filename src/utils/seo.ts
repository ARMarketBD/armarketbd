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

export function updatePageSeo(options: {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogType?: string;
  canonicalPath?: string;
  jsonLd?: Record<string, unknown> | null;
}): void {
  if (typeof document === 'undefined') return;

  const title = options.title || DEFAULT_SITE_SEO.title;
  const description = options.description || DEFAULT_SITE_SEO.description;
  const ogTitle = options.ogTitle || title;
  const ogDescription = options.ogDescription || description;
  const ogType = options.ogType || 'website';

  document.title = title;
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', ogTitle);
  setMetaTag('property', 'og:description', ogDescription);
  setMetaTag('property', 'og:type', ogType);
  setMetaTag('name', 'twitter:title', ogTitle);
  setMetaTag('name', 'twitter:description', ogDescription);

  const absoluteImage =
    options.ogImage && typeof window !== 'undefined'
      ? options.ogImage.startsWith('/')
        ? `${window.location.origin}${options.ogImage}`
        : options.ogImage
      : '';

  if (absoluteImage) {
    setMetaTag('property', 'og:image', absoluteImage);
    setMetaTag('name', 'twitter:image', absoluteImage);
  }

  if (options.canonicalPath && typeof window !== 'undefined') {
    setCanonicalLink(`${window.location.origin}${options.canonicalPath}`);
  } else {
    setCanonicalLink(undefined);
  }

  const existingScript = document.getElementById('ar-blog-jsonld');
  if (options.jsonLd) {
    const scriptEl = existingScript || document.createElement('script');
    scriptEl.id = 'ar-blog-jsonld';
    scriptEl.setAttribute('type', 'application/ld+json');
    scriptEl.textContent = JSON.stringify(options.jsonLd);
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
  let html = String(rawHtml || '');
  const dangerousTags = ['script', 'style', 'iframe', 'object', 'embed', 'form', 'svg', 'math'];
  for (const tag of dangerousTags) {
    html = html.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), '');
    html = html.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  html = html.replace(/\b(href|src)\s*=\s*(['"])\s*(?:javascript|vbscript|data:text\/html):[^'"]*\2/gi, '$1="#"');
  return html;
}
