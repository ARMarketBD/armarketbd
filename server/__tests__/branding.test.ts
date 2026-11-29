import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { initializeDatabase, sqlite } from '../db/drizzle';
import {
  BRANDING_UPLOAD_DIR,
  BrandingValidationError,
  getMarketplaceAdminState,
  getSiteBranding,
  resetBrandingLogo,
  saveMarketplaceGovernanceSettings,
  uploadBrandingLogo,
  validateAndPrepareBrandingAsset,
} from '../services/brandingService';
import { canManageMarketplaceSettings } from '../routes/adminRoutes';

function buildIcoWrappingPng(pngBuffer: Buffer, width = 32, height = 32): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(1, 4); // 1 image

  const dirEntry = Buffer.alloc(16);
  dirEntry[0] = width >= 256 ? 0 : width;
  dirEntry[1] = height >= 256 ? 0 : height;
  dirEntry[2] = 0;
  dirEntry[3] = 0;
  dirEntry.writeUInt16LE(1, 4);
  dirEntry.writeUInt16LE(32, 6);
  dirEntry.writeUInt32LE(pngBuffer.length, 8);
  dirEntry.writeUInt32LE(22, 12);

  return Buffer.concat([header, dirEntry, pngBuffer]);
}

describe('Branding Service & RBAC Validation', () => {
  let initialSnapshot: any = null;
  let validPngBuffer: Buffer;
  let validWebpBuffer: Buffer;
  let validJpegBuffer: Buffer;
  let validIcoBuffer: Buffer;

  beforeAll(async () => {
    initializeDatabase();
    initialSnapshot = sqlite
      .prepare("SELECT * FROM site_branding WHERE id = 'singleton'")
      .get();

    validPngBuffer = await sharp({
      create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 128, b: 128, alpha: 1 } },
    })
      .png()
      .toBuffer();

    validWebpBuffer = await sharp({
      create: { width: 64, height: 64, channels: 4, background: { r: 0, g: 128, b: 128, alpha: 1 } },
    })
      .webp()
      .toBuffer();

    validJpegBuffer = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 0, g: 128, b: 128 } },
    })
      .jpeg()
      .toBuffer();

    validIcoBuffer = buildIcoWrappingPng(validPngBuffer, 64, 64);
  });

  afterAll(() => {
    // Restore original DB row and remove any leftover test branding files
    if (initialSnapshot) {
      const current = sqlite.prepare("SELECT * FROM site_branding WHERE id = 'singleton'").get() as any;
      for (const col of ['dashboard_logo_url', 'storefront_logo_url', 'invoice_logo_url', 'favicon_url']) {
        const curVal = current?.[col];
        const origVal = initialSnapshot?.[col];
        if (curVal && curVal !== origVal && typeof curVal === 'string' && curVal.startsWith('/uploads/branding/')) {
          const p = path.resolve(BRANDING_UPLOAD_DIR, path.basename(curVal));
          if (p.startsWith(BRANDING_UPLOAD_DIR + path.sep) && fs.existsSync(p)) {
            fs.unlinkSync(p);
          }
        }
      }
      sqlite
        .prepare(
          `UPDATE site_branding SET
            dashboard_logo_url = ?,
            storefront_logo_url = ?,
            invoice_logo_url = ?,
            favicon_url = ?,
            marketplace_active = ?,
            marketplace_primary_value = ?,
            marketplace_audit_notes = ?,
            updated_by = ?,
            updated_at = ?
          WHERE id = 'singleton'`
        )
        .run(
          initialSnapshot.dashboard_logo_url,
          initialSnapshot.storefront_logo_url,
          initialSnapshot.invoice_logo_url,
          initialSnapshot.favicon_url,
          initialSnapshot.marketplace_active,
          initialSnapshot.marketplace_primary_value,
          initialSnapshot.marketplace_audit_notes,
          initialSnapshot.updated_by,
          initialSnapshot.updated_at
        );
    }
  });

  it('validates PNG, WebP, ICO, and clean SVG while rejecting JPEG and malicious SVGs', async () => {
    const pngRes = await validateAndPrepareBrandingAsset(validPngBuffer, 'dashboard_logo', 'logo.png', 'image/png');
    expect(pngRes.ext).toBe('.png');

    const webpRes = await validateAndPrepareBrandingAsset(validWebpBuffer, 'storefront_logo', 'logo.webp', 'image/webp');
    expect(webpRes.ext).toBe('.webp');

    const icoFavRes = await validateAndPrepareBrandingAsset(validIcoBuffer, 'favicon', 'favicon.ico', 'image/x-icon');
    expect(icoFavRes.ext).toBe('.ico');

    // Invoice slot extracts PNG slice from ICO so html2canvas renders cleanly
    const icoInvRes = await validateAndPrepareBrandingAsset(validIcoBuffer, 'invoice_logo', 'inv.ico', 'image/x-icon');
    expect(icoInvRes.ext).toBe('.png');

    const cleanSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#008080"/></svg>', 'utf-8');
    const svgRes = await validateAndPrepareBrandingAsset(cleanSvg, 'storefront_logo', 'logo.svg', 'image/svg+xml');
    expect(svgRes.ext).toBe('.svg');

    await expect(
      validateAndPrepareBrandingAsset(validJpegBuffer, 'dashboard_logo', 'photo.jpg', 'image/jpeg')
    ).rejects.toThrow(BrandingValidationError);

    const scriptSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(
      validateAndPrepareBrandingAsset(scriptSvg, 'storefront_logo', 'xss.svg', 'image/svg+xml')
    ).rejects.toThrow(/forbidden/i);

    const eventHandlerSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>');
    await expect(
      validateAndPrepareBrandingAsset(eventHandlerSvg, 'dashboard_logo', 'onload.svg', 'image/svg+xml')
    ).rejects.toThrow(/event handlers/i);

    const foreignObjectSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>hi</div></foreignObject></svg>');
    await expect(
      validateAndPrepareBrandingAsset(foreignObjectSvg, 'favicon', 'fo.svg', 'image/svg+xml')
    ).rejects.toThrow(/forbidden/i);
  });

  it('persists uploaded branding logos per slot, resets cleanly, and cleans up files', async () => {
    const firstUpload = await uploadBrandingLogo({
      slot: 'dashboard_logo',
      fileBuffer: validPngBuffer,
      originalName: 'dash.png',
      mimeType: 'image/png',
      actor: { id: 'admin_1', email: 'admin@armarket.com', role: 'super_admin' },
    });
    expect(firstUpload.uploadedUrl).toMatch(/^\/uploads\/branding\/dashboard_logo-.*\.png$/);
    const firstDiskPath = path.resolve(BRANDING_UPLOAD_DIR, path.basename(firstUpload.uploadedUrl));
    expect(fs.existsSync(firstDiskPath)).toBe(true);

    const branding = getSiteBranding();
    expect(branding.dashboardLogoUrl).toBe(firstUpload.uploadedUrl);

    const afterReset = resetBrandingLogo({
      slot: 'dashboard_logo',
      actor: { id: 'admin_1', email: 'admin@armarket.com', role: 'super_admin' },
    });
    expect(afterReset.dashboardLogoUrl).toBeNull();
    expect(fs.existsSync(firstDiskPath)).toBe(false);
  });

  it('persists marketplace governance settings in SQLite', () => {
    const saved = saveMarketplaceGovernanceSettings({
      isActive: false,
      primaryValue: 'Updated Parameter Value',
      auditNotes: 'Updated audit note for branding test',
      actor: { id: 'admin_1', email: 'admin@armarket.com', role: 'super_admin' },
    });
    expect(saved.governance.isActive).toBe(false);
    expect(saved.governance.primaryValue).toBe('Updated Parameter Value');
    expect(saved.governance.auditNotes).toBe('Updated audit note for branding test');

    const reloaded = getMarketplaceAdminState();
    expect(reloaded.governance.isActive).toBe(false);
    expect(reloaded.governance.primaryValue).toBe('Updated Parameter Value');
  });

  it('enforces RBAC permissions on Marketplace Settings management', () => {
    expect(canManageMarketplaceSettings(undefined)).toBe(false);
    expect(canManageMarketplaceSettings({ id: 'u1', role: 'buyer' } as any)).toBe(false);
    expect(
      canManageMarketplaceSettings({ id: 'e1', role: 'admin', admin_type: 'employee', permissions: ['overview'] } as any)
    ).toBe(false);
    expect(
      canManageMarketplaceSettings({
        id: 'e2',
        role: 'admin',
        admin_type: 'employee',
        permissions: ['marketplace-settings'],
      } as any)
    ).toBe(true);
    expect(
      canManageMarketplaceSettings({ id: 'sa1', role: 'admin', admin_type: 'super_admin', permissions: ['all'] } as any)
    ).toBe(true);
  });
});
