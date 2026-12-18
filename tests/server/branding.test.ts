import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { initializeDatabase, sqlite } from '../../database/drizzle';
import {
  BRANDING_UPLOAD_DIR,
  BrandingValidationError,
  DEFAULT_FOOTER_BRAND_DESCRIPTION,
  DEFAULT_FOOTER_COMPANY_ADDRESS,
  DEFAULT_FOOTER_CONTACT_EMAIL,
  DEFAULT_FOOTER_CONTACT_PHONE,
  DEFAULT_FOOTER_COPYRIGHT_TEXT,
  DEFAULT_FOOTER_LEGAL_LINKS,
  getMarketplaceAdminState,
  getSiteBranding,
  resetBrandingLogo,
  saveMarketplaceGovernanceSettings,
  uploadBrandingLogo,
  validateAndPrepareBrandingAsset,
} from '../../app/Services/brandingService';
import { canManageMarketplaceSettings } from '../../routes/adminRoutes';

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
            footer_legal_links_json = ?,
            footer_copyright_text = ?,
            footer_brand_description = ?,
            footer_company_address = ?,
            footer_contact_phone = ?,
            footer_contact_email = ?,
            footer_contact_hours = ?,
            footer_social_links_json = ?,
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
          initialSnapshot.footer_legal_links_json ?? null,
          initialSnapshot.footer_copyright_text ?? null,
          initialSnapshot.footer_brand_description ?? null,
          initialSnapshot.footer_company_address ?? null,
          initialSnapshot.footer_contact_phone ?? null,
          initialSnapshot.footer_contact_email ?? null,
          initialSnapshot.footer_contact_hours ?? null,
          initialSnapshot.footer_social_links_json ?? null,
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

  it('persists customer registration banner image URLs for the public registration page', () => {
    const womanUrl = '/uploads/banners/customer-portrait-test.avif';
    const memorialUrl = '/uploads/banners/customer-memorial-test.avif';

    const saved = saveMarketplaceGovernanceSettings({
      isActive: true,
      primaryValue: 'Customer registration images',
      auditNotes: 'Verify public customer registration artwork persistence',
      customerRegisterWomanImageUrl: womanUrl,
      customerRegisterMemorialImageUrl: memorialUrl,
    });

    expect(saved.branding.customerRegisterWomanImageUrl).toBe(womanUrl);
    expect(saved.branding.customerRegisterMemorialImageUrl).toBe(memorialUrl);

    const reloaded = getSiteBranding();
    expect(reloaded.customerRegisterWomanImageUrl).toBe(womanUrl);
    expect(reloaded.customerRegisterMemorialImageUrl).toBe(memorialUrl);
  });

  it('persists footer legal links and copyright text in SQLite and rejects unsafe URLs or empty copyright', () => {
    const defaults = getSiteBranding();
    expect(defaults.footerLegalLinks.length).toBeGreaterThanOrEqual(4);
    expect(defaults.footerCopyrightText.length).toBeGreaterThan(0);

    const customLinks = [
      { id: 'about', key: 'about', label: 'About AR Market', url: '/about', visible: true },
      { id: 'contact', key: 'contact', label: 'Contact Support', url: '/contact', visible: true },
      { id: 'privacy', key: 'privacy', label: 'Privacy Policy', url: '#privacy', visible: false },
      {
        id: 'terms',
        key: 'terms',
        label: 'Terms & Conditions',
        url: 'https://armarketbd.com/terms',
        visible: true,
      },
    ];
    const customCopyright = '© 2027 AR Market BD Ltd. Trusted B2B & Retail Commerce.';

    const saved = saveMarketplaceGovernanceSettings({
      isActive: true,
      primaryValue: DEFAULT_FOOTER_LEGAL_LINKS[0].label,
      auditNotes: 'Footer customization saved',
      footerLegalLinks: customLinks,
      footerCopyrightText: customCopyright,
      actor: { id: 'admin_1', email: 'admin@armarket.com', role: 'super_admin' },
    });

    expect(saved.branding.footerCopyrightText).toBe(customCopyright);
    expect(saved.branding.footerLegalLinks).toEqual(customLinks);

    const reloaded = getSiteBranding();
    expect(reloaded.footerCopyrightText).toBe(customCopyright);
    expect(reloaded.footerLegalLinks).toEqual(customLinks);

    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerLegalLinks: [
          { id: 'xss', label: 'Bad Link', url: 'javascript:alert(1)', visible: true },
        ],
      })
    ).toThrow(BrandingValidationError);

    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerLegalLinks: [
          { id: 'proto', label: 'Protocol Relative', url: '//evil.example/phish', visible: true },
        ],
      })
    ).toThrow(BrandingValidationError);

    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerCopyrightText: '   ',
      })
    ).toThrow(BrandingValidationError);

    // Verify rich-text page content sanitization & SQLite persistence
    const richSaved = saveMarketplaceGovernanceSettings({
      isActive: true,
      primaryValue: 'Rich Content Test',
      auditNotes: 'Rich content saved',
      footerLegalLinks: [
        {
          id: 'refund-policy',
          label: 'Refund Policy',
          url: '/refund-policy',
          visible: true,
          content:
            '<script>alert(1)</script><h2 onclick="hack()">Refund Rules</h2><p><strong>7-Day</strong> <em>easy returns</em>.</p><ul><li>Original packaging</li></ul><a href="javascript:alert(2)">Bad</a>',
        },
      ],
      footerCopyrightText: customCopyright,
    });
    const savedRefund = richSaved.branding.footerLegalLinks[0];
    expect(savedRefund.content).toContain('<h2>Refund Rules</h2>');
    expect(savedRefund.content).toContain('<strong>7-Day</strong>');
    expect(savedRefund.content).toContain('<em>easy returns</em>');
    expect(savedRefund.content).not.toContain('<script');
    expect(savedRefund.content).not.toContain('onclick');
    expect(savedRefund.content).not.toContain('javascript:');

    const reloadedRich = getSiteBranding();
    expect(reloadedRich.footerLegalLinks[0].content).toBe(savedRefund.content);

    // Restore clean defaults inside test run too
    const restored = saveMarketplaceGovernanceSettings({
      isActive: true,
      primaryValue: 'Marketplace Commission & Vendor Terms Active',
      auditNotes: 'Restored defaults',
      footerLegalLinks: DEFAULT_FOOTER_LEGAL_LINKS,
      footerCopyrightText: DEFAULT_FOOTER_COPYRIGHT_TEXT,
    });
    expect(restored.branding.footerCopyrightText).toBe(DEFAULT_FOOTER_COPYRIGHT_TEXT);
  });

  it('persists footer brand description, company address, contact info, and validated social media links in SQLite', () => {
    const customSocials = [
      {
        id: 'fb_main',
        platform: 'facebook' as const,
        label: 'Facebook',
        url: 'https://facebook.com/armarketbd',
        visible: true,
      },
      {
        id: 'yt_main',
        platform: 'youtube' as const,
        label: 'YouTube',
        url: 'https://youtube.com/@armarketbd',
        visible: false,
      },
      {
        id: 'wa_support',
        platform: 'whatsapp' as const,
        label: 'WhatsApp',
        url: 'https://wa.me/8801800000000',
        visible: true,
      },
    ];

    const saved = saveMarketplaceGovernanceSettings({
      isActive: true,
      primaryValue: 'Brand & Social Test',
      auditNotes: 'Brand & social test saved',
      footerBrandDescription: 'Trusted cross-border wholesale and retail trade hub across Bangladesh.',
      footerCompanyAddress: 'Gulshan Trade Tower, Level 9, Dhaka 1212',
      footerContactPhone: '+880 1700-112233',
      footerContactEmail: 'care@armarketbd.com',
      footerSocialLinks: customSocials,
      actor: { id: 'admin_1', email: 'admin@armarket.com', role: 'super_admin' },
    });

    expect(saved.branding.footerBrandDescription).toBe(
      'Trusted cross-border wholesale and retail trade hub across Bangladesh.'
    );
    expect(saved.branding.footerCompanyAddress).toBe('Gulshan Trade Tower, Level 9, Dhaka 1212');
    expect(saved.branding.footerContactPhone).toBe('+880 1700-112233');
    expect(saved.branding.footerContactEmail).toBe('care@armarketbd.com');
    expect(saved.branding.footerSocialLinks).toEqual(customSocials);

    const reloaded = getSiteBranding();
    expect(reloaded.footerBrandDescription).toBe(
      'Trusted cross-border wholesale and retail trade hub across Bangladesh.'
    );
    expect(reloaded.footerCompanyAddress).toBe('Gulshan Trade Tower, Level 9, Dhaka 1212');
    expect(reloaded.footerContactPhone).toBe('+880 1700-112233');
    expect(reloaded.footerContactEmail).toBe('care@armarketbd.com');
    expect(reloaded.footerSocialLinks).toEqual(customSocials);

    // Reject unsafe social link schemes or relative paths
    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerSocialLinks: [
          {
            id: 'bad1',
            platform: 'facebook',
            label: 'Facebook',
            url: 'javascript:alert(1)',
            visible: true,
          },
        ],
      })
    ).toThrow(BrandingValidationError);

    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerSocialLinks: [
          {
            id: 'bad2',
            platform: 'instagram',
            label: 'Instagram',
            url: '/internal-only',
            visible: true,
          },
        ],
      })
    ).toThrow(BrandingValidationError);

    // Reject empty brand description or address
    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerBrandDescription: '   ',
      })
    ).toThrow(BrandingValidationError);

    expect(() =>
      saveMarketplaceGovernanceSettings({
        isActive: true,
        primaryValue: 'Test',
        auditNotes: 'Test',
        footerCompanyAddress: '   ',
      })
    ).toThrow(BrandingValidationError);

    // Restore clean defaults
    saveMarketplaceGovernanceSettings({
      isActive: true,
      primaryValue: 'Marketplace Commission & Vendor Terms Active',
      auditNotes: 'Restored defaults',
      footerBrandDescription: DEFAULT_FOOTER_BRAND_DESCRIPTION,
      footerCompanyAddress: DEFAULT_FOOTER_COMPANY_ADDRESS,
      footerContactPhone: DEFAULT_FOOTER_CONTACT_PHONE,
      footerContactEmail: DEFAULT_FOOTER_CONTACT_EMAIL,
      footerSocialLinks: [],
    });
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
