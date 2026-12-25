import { describe, expect, it } from 'vitest';
import { getRobotsTxt, getSitemapSiteOrigin } from '../../app/Services/seoSitemapService';

describe('SEO crawler endpoints', () => {
  it('uses the current configured/request origin in the sitemap directive', () => {
    const robots = getRobotsTxt('http://localhost:3000');
    expect(robots).toContain('Sitemap: http://localhost:3000/sitemap.xml');
    expect(robots).not.toContain('armarket.com');
  });

  it('normalizes the sitemap origin without a trailing slash', () => {
    expect(getSitemapSiteOrigin('http://localhost:3000/')).toBe('http://localhost:3000');
  });
});
