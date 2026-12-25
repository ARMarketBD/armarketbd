import { describe, expect, it, vi } from 'vitest';
import { authenticate, csrfProtection } from '../../app/Http/Middleware/security';
import { isSafeSvgBuffer, prepareUploadedImage } from '../../app/Services/imageOptimizationService';
import { sanitizeBlogDisplayHtml } from '../../src/utils/seo';

describe('OWASP security remediation regressions', () => {
  it('does not accept client identity or admin headers as authentication', async () => {
    for (const headers of [
      { 'x-user-id': 'usr_armarket_super_admin' },
      { 'x-customer-id': 'CUST-10001' },
      { 'x-admin-request': 'true' },
      { 'x-admin-role': 'admin' },
    ]) {
      const req: any = {
        method: 'GET',
        path: '/api/admin/users',
        originalUrl: '/api/admin/users',
        headers,
        cookies: {},
        query: {},
      };
      const status = vi.fn().mockReturnThis();
      const json = vi.fn();
      const res: any = { status, json };
      const next = vi.fn();

      await authenticate(req, res, next);

      expect(status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('requires CSRF tokens for password recovery and OTP state changes', () => {
    for (const path of [
      '/reset-password',
      '/forgot-password/send-otp',
      '/forgot-password/verify-otp',
      '/forgot-password/reset',
      '/otp/resend',
    ]) {
      const req: any = { method: 'POST', path, cookies: {}, headers: {} };
      const status = vi.fn().mockReturnThis();
      const json = vi.fn();
      const next = vi.fn();

      csrfProtection(req, { status, json } as any, next);

      expect(status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    }
  });

  it('uses the allowlist blog sanitizer instead of preserving active markup', () => {
    const html = sanitizeBlogDisplayHtml(
      '<h2 onclick="alert(1)">Title</h2><script>alert(2)</script><a href="javascript:alert(3)">bad</a><a href="https://example.com">safe</a>'
    );

    expect(html).toContain('<h2>Title</h2>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('href="https://example.com/"');
  });

  it('rejects SVG external references and active markup', () => {
    expect(isSafeSvgBuffer(Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    ))).toBe(false);
    expect(isSafeSvgBuffer(Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/pixel.svg"/></svg>'
    ))).toBe(false);
  });

  it('rasterizes accepted SVG uploads to PNG before persistence', async () => {
    const prepared = await prepareUploadedImage({
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#fff"/></svg>'),
      reportedMime: 'image/svg+xml',
      originalName: 'logo.svg',
      scope: 'tickets',
    });

    expect(prepared.mimeType).toBe('image/png');
    expect(prepared.ext).toBe('.png');
    expect(prepared.isSvgPassthrough).toBe(false);
  });
});
