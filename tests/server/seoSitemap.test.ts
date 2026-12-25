import { describe, expect, it } from 'vitest';
import { getRobotsTxt, getSitemapSiteOrigin, isPublicIndexableProduct } from '../../app/Services/seoSitemapService';

describe('SEO crawler endpoints', () => {
  it('uses the current configured/request origin in the sitemap directive', () => {
    const robots = getRobotsTxt('http://localhost:3000');
    expect(robots).toContain('Sitemap: http://localhost:3000/sitemap.xml');
    expect(robots).not.toContain('armarket.com');
  });

  it('normalizes the sitemap origin without a trailing slash', () => {
    expect(getSitemapSiteOrigin('http://localhost:3000/')).toBe('http://localhost:3000');
  });

  it('keeps public out-of-stock products indexable and excludes private/draft products', () => {
    expect(isPublicIndexableProduct({ status: 'out_of_stock', stock: 0 })).toBe(true);
    expect(isPublicIndexableProduct({ status: 'active', stock: 0 })).toBe(true);
    expect(isPublicIndexableProduct({ status: 'draft', stock: 8 })).toBe(false);
    expect(isPublicIndexableProduct({ status: 'archived', stock: 8 })).toBe(false);
    expect(isPublicIndexableProduct({ status: 'active', noindex: true })).toBe(false);
    expect(isPublicIndexableProduct({ status: 'active', meta_robots: 'noindex, nofollow' })).toBe(false);
  });

  it('leaves noindex pages crawlable and only disallows API endpoints', () => {
    const robots = getRobotsTxt('https://armarketbd.com');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).not.toContain('Disallow: /login');
    expect(robots).not.toContain('Disallow: /admin');
  });
});
