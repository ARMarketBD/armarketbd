import { db } from '../Repositories/db';
import { blogService } from './blogService';
import { buildPublicSellersDirectory } from './publicSellerService';
import { APP_URL, FRONTEND_URL, NODE_ENV } from '../../config/app';

export interface SitemapEntry {
  loc: string;
  lastmod?: string;
}

interface SitemapDocument {
  name: string;
  entries: SitemapEntry[];
}

interface SitemapSnapshot {
  expiresAt: number;
  documents: Map<string, string>;
  indexXml: string;
}

const MAX_URLS_PER_SITEMAP = 50000;
const MAX_SITEMAP_BYTES = 45 * 1024 * 1024;
const CACHE_TTL_MS = 60_000;
const sitemapCache = new Map<string, SitemapSnapshot>();

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function validLastmod(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function getSitemapSiteOrigin(requestOrigin?: string): string {
  const preferred = NODE_ENV === 'production'
    ? FRONTEND_URL || APP_URL
    : requestOrigin || FRONTEND_URL || APP_URL;
  try {
    return new URL(preferred).origin;
  } catch {
    return new URL(APP_URL).origin;
  }
}

export function getRobotsTxt(siteOrigin: string): string {
  const origin = getSitemapSiteOrigin(siteOrigin);
  return [
    'User-agent: *',
    'Allow: /',
    // Private SPA routes are marked noindex by X-Robots-Tag; keep them crawlable.
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

function buildUrlSet(entries: SitemapEntry[]): string {
  const urls = entries.map((entry) => {
    const lastmod = validLastmod(entry.lastmod);
    return [
      '  <url>',
      `    <loc>${xmlEscape(entry.loc)}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      '  </url>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

function buildIndex(documents: Array<{ path: string; lastmod?: string }>): string {
  const rows = documents.map((doc) => [
    '  <sitemap>',
    `    <loc>${xmlEscape(doc.path)}</loc>`,
    ...(doc.lastmod ? [`    <lastmod>${xmlEscape(doc.lastmod)}</lastmod>`] : []),
    '  </sitemap>',
  ].join('\n'));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...rows,
    '</sitemapindex>',
    '',
  ].join('\n');
}

async function collectPublishedBlogs(): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await blogService.listPublicBlogs({ page, limit: 50 });
    totalPages = result.totalPages;
    for (const blog of result.blogs) {
      entries.push({
        loc: blog.slug,
        lastmod: validLastmod(blog.updated_at || blog.published_at || blog.created_at),
      });
    }
    page += 1;
  } while (page <= totalPages);
  return entries;
}

export function isPublicIndexableProduct(product: any): boolean {
  const status = String(product?.status || '').trim().toLowerCase();
  if (['draft', 'archived', 'deleted', 'private'].includes(status)) return false;
  if (product?.noindex === true || product?.is_indexable === false || product?.indexable === false) return false;
  if (/noindex/i.test(String(product?.meta_robots || product?.robots || ''))) return false;
  return status === 'active' || status === 'out_of_stock' || (!status && Number(product?.stock || 0) > 0);
}

function normalizeSitemapEntries(entries: SitemapEntry[], origin: string): SitemapEntry[] {
  const seen = new Set<string>();
  const result: SitemapEntry[] = [];
  for (const entry of entries) {
    try {
      const url = new URL(entry.loc, origin);
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin) continue;
      url.hash = '';
      url.searchParams.sort();
      const loc = url.toString();
      if (seen.has(loc)) continue;
      seen.add(loc);
      const lastmod = validLastmod(entry.lastmod);
      result.push({ loc, ...(lastmod ? { lastmod } : {}) });
    } catch { /* Skip malformed sitemap locations. */ }
  }
  return result;
}

function splitSitemapEntries(entries: SitemapEntry[]): SitemapEntry[][] {
  const chunks: SitemapEntry[][] = [];
  const overhead = Buffer.byteLength('<?xml version="1.0" encoding="UTF-8"?>\\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\\n</urlset>\\n');
  let current: SitemapEntry[] = [];
  let bytes = overhead;
  for (const entry of entries) {
    const row = ['  <url>', `    <loc>${xmlEscape(entry.loc)}</loc>`, ...(validLastmod(entry.lastmod) ? [`    <lastmod>${validLastmod(entry.lastmod)}</lastmod>`] : []), '  </url>'].join('\\n');
    const rowBytes = Buffer.byteLength(`${row}\\n`);
    if (current.length && (current.length >= MAX_URLS_PER_SITEMAP || bytes + rowBytes > MAX_SITEMAP_BYTES)) {
      chunks.push(current);
      current = [];
      bytes = overhead;
    }
    if (bytes + rowBytes <= MAX_SITEMAP_BYTES) {
      current.push(entry);
      bytes += rowBytes;
    }
  }
  if (current.length || chunks.length === 0) chunks.push(current);
  return chunks;
}

async function buildSnapshot(siteOrigin: string): Promise<SitemapSnapshot> {
  const origin = getSitemapSiteOrigin(siteOrigin);
  const products = db.getAllProducts().filter(isPublicIndexableProduct);

  const categories = Array.from(new Set(
    products.map((product) => String(product.category || '').trim()).filter(Boolean)
  )).sort((a, b) => a.localeCompare(b));

  const pages: SitemapEntry[] = [
    '/', '/shop', '/retail', '/wholesale', '/import', '/sellers',
    '/about', '/contact', '/brands',
    '/trending-products', '/best-products', '/blog',
  ].map((route) => ({ loc: `${origin}${route}` }));

  const productEntries: SitemapEntry[] = products.map((product) => ({
    loc: `${origin}/product/${encodeURIComponent(product.id)}`,
    lastmod: validLastmod(product.updated_at || product.created_at),
  }));

  const categoryEntries: SitemapEntry[] = [
    { loc: `${origin}/categories` },
    ...categories.map((category) => ({
      loc: `${origin}/shop?category=${encodeURIComponent(category)}`,
    })),
  ];

  const publicSellers = await buildPublicSellersDirectory();
  const storeEntries: SitemapEntry[] = publicSellers
    .filter((seller) => seller.seller_status === 'approved' && !seller.is_locked && !(seller as any).noindex)
    .map((seller) => ({
      loc: `${origin}/profile/${encodeURIComponent(seller.id)}`,
    }));

  const blogEntries = (await collectPublishedBlogs()).map((entry) => ({
    ...entry,
    loc: `${origin}/blog/${encodeURIComponent(entry.loc)}`,
  }));

  const groups: SitemapDocument[] = [
    { name: 'pages', entries: pages },
    { name: 'products', entries: productEntries },
    { name: 'categories', entries: categoryEntries },
    { name: 'stores', entries: storeEntries },
    ...(blogEntries.length > 0 ? [{ name: 'blog', entries: blogEntries }] : []),
  ];

  const documents = new Map<string, string>();
  const indexEntries: Array<{ path: string; lastmod?: string }> = [];
  for (const group of groups) {
    const chunks = splitSitemapEntries(normalizeSitemapEntries(group.entries, origin));
    chunks.forEach((chunk, index) => {
      const suffix = index === 0 ? '' : `-${index + 1}`;
      const fileName = `sitemap-${group.name}${suffix}.xml`;
      const lastmodValues = chunk.map((entry) => validLastmod(entry.lastmod)).filter(Boolean) as string[];
      indexEntries.push({
        path: `${origin}/${fileName}`,
        ...(lastmodValues.length ? { lastmod: lastmodValues.sort()[lastmodValues.length - 1] } : {}),
      });
      documents.set(fileName, buildUrlSet(chunk));
    });
  }

  return {
    expiresAt: Date.now() + CACHE_TTL_MS,
    documents,
    indexXml: buildIndex(indexEntries),
  };
}

async function getSnapshot(siteOrigin: string): Promise<SitemapSnapshot> {
  const origin = getSitemapSiteOrigin(siteOrigin);
  const cached = sitemapCache.get(origin);
  if (cached && cached.expiresAt > Date.now()) return cached;
  const snapshot = await buildSnapshot(origin);
  sitemapCache.set(origin, snapshot);
  return snapshot;
}

export async function getSitemapIndexXml(siteOrigin: string): Promise<string> {
  return (await getSnapshot(siteOrigin)).indexXml;
}

export async function getSitemapXml(
  siteOrigin: string,
  type: string,
  part = 1
): Promise<string | null> {
  if (!['pages', 'products', 'categories', 'stores', 'blog'].includes(type)) return null;
  const safePart = Number.isInteger(part) && part > 0 ? part : 1;
  const suffix = safePart === 1 ? '' : `-${safePart}`;
  return (await getSnapshot(siteOrigin)).documents.get(`sitemap-${type}${suffix}.xml`) || null;
}
