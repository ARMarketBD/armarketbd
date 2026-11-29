// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { applyFaviconAndSiteIcon, updatePageSeo, resetDefaultSeo } from '../utils/seo';
import { setCachedSiteBranding, validateBrandingClientFile } from '../services/brandingService';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { AdminSidebar } from '../components/admin/AdminSidebar';
import { InvoiceView } from '../components/InvoiceView';
import { GeneralModuleView } from '../components/admin/views/GeneralModuleView';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'admin_1',
      name: 'AR Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
    },
    devEmails: [],
    setIsMailboxOpen: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')),
  },
}));

describe('Marketplace Branding Multi-Surface Propagation & SEO Sync', () => {
  beforeEach(() => {
    setCachedSiteBranding({
      dashboardLogoUrl: null,
      storefrontLogoUrl: null,
      invoiceLogoUrl: null,
      faviconUrl: null,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (String(url).includes('/api/marketplace-branding')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                success: true,
                branding: {
                  dashboardLogoUrl: null,
                  storefrontLogoUrl: null,
                  invoiceLogoUrl: null,
                  faviconUrl: null,
                },
              }),
          });
        }
        if (String(url).includes('/api/admin/marketplace-branding')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                success: true,
                branding: {
                  dashboardLogoUrl: null,
                  storefrontLogoUrl: null,
                  invoiceLogoUrl: null,
                  faviconUrl: null,
                },
                governance: {
                  isActive: true,
                  primaryValue: 'Marketplace Governance Active',
                  auditNotes: 'Production audit verified.',
                },
              }),
          });
        }
        if (String(url).includes('/api/admin/marketplace-settings')) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                success: true,
                branding: {
                  dashboardLogoUrl: null,
                  storefrontLogoUrl: null,
                  invoiceLogoUrl: null,
                  faviconUrl: null,
                },
                governance: {
                  isActive: true,
                  primaryValue: 'Marketplace Governance Active',
                  auditNotes: 'Production audit verified.',
                },
              }),
          });
        }
        return Promise.resolve({
          ok: false,
          json: () => Promise.resolve({}),
        });
      })
    );
  });

  afterEach(() => {
    cleanup();
    applyFaviconAndSiteIcon(null);
    document.getElementById('ar-site-schema-jsonld')?.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('syncs favicon links, fallback OG/Twitter meta, and Schema.org JSON-LD without overriding item og:image', () => {
    applyFaviconAndSiteIcon('/uploads/branding/favicon-test.ico');

    const iconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement;
    const shortcutLink = document.querySelector('link[rel="shortcut icon"]') as HTMLLinkElement;
    const appleLink = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement;
    expect(iconLink?.getAttribute('href')).toBe('/uploads/branding/favicon-test.ico');
    expect(iconLink?.getAttribute('type')).toBe('image/x-icon');
    expect(shortcutLink?.getAttribute('href')).toBe('/uploads/branding/favicon-test.ico');
    expect(appleLink?.getAttribute('href')).toBe('/uploads/branding/favicon-test.ico');

    const ogImg = document.querySelector('meta[property="og:image"]') as HTMLMetaElement;
    expect(ogImg?.getAttribute('content')).toContain('/uploads/branding/favicon-test.ico');

    const schemaScript = document.getElementById('ar-site-schema-jsonld');
    expect(schemaScript).not.toBeNull();
    expect(schemaScript?.textContent).toContain('Organization');
    expect(schemaScript?.textContent).toContain('/uploads/branding/favicon-test.ico');

    // Page-specific product/blog og:image takes precedence and is not overwritten by applyFaviconAndSiteIcon
    updatePageSeo({
      title: 'Blog Post',
      description: 'Post desc',
      ogImage: '/uploads/blog/cover.webp',
    });
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toContain(
      '/uploads/blog/cover.webp'
    );

    applyFaviconAndSiteIcon('/uploads/branding/favicon-2.png');
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toContain(
      '/uploads/blog/cover.webp'
    );

    resetDefaultSeo();
    applyFaviconAndSiteIcon(null);
    expect(document.querySelector('link[rel="icon"]')).toBeNull();
  });

  it('replaces entire AR Market BD lockup across Navbar, Footer, AdminSidebar, and InvoiceView when custom logos are active', async () => {
    render(
      <>
        <Navbar
          cartCount={0}
          wishlistCount={0}
          onOpenCart={() => {}}
          onOpenWishlist={() => {}}
          onOpenAuth={() => {}}
          onSearch={() => {}}
          activePage="home"
          onNavigatePage={() => {}}
          searchQuery=""
          setSearchQuery={() => {}}
        />
        <Footer onNavigatePage={() => {}} />
        <AdminSidebar
          activeView="overview"
          onSelectView={() => {}}
          isOpenMobile={false}
          onCloseMobile={() => {}}
          onExitDashboard={() => {}}
        />
        <InvoiceView
          order={{
            id: '#AR11223344',
            created_at: '2026-11-20T10:00:00.000Z',
            buyer_name: 'Karim',
            buyer_phone: '01712345678',
            delivery_address: 'Dhaka',
            district: 'Dhaka',
            items: [{ product_id: 'p1', title: 'Item', quantity: 1, price: 500 }],
            total_amount: 500,
          }}
          onNavigatePage={() => {}}
        />
      </>
    );

    expect(screen.getAllByText('Multi-Vendor Marketplace').length).toBeGreaterThan(0);
    expect(screen.getByText('AR MARKET BD')).toBeTruthy();

    act(() => {
      setCachedSiteBranding({
        dashboardLogoUrl: '/uploads/branding/dashboard_logo-custom.png',
        storefrontLogoUrl: '/uploads/branding/storefront_logo-custom.svg',
        invoiceLogoUrl: '/uploads/branding/invoice_logo-custom.webp',
        faviconUrl: '/uploads/branding/favicon-custom.ico',
      });
    });

    await waitFor(() => {
      const storefrontImgs = screen.getAllByAltText('Storefront Logo');
      expect(storefrontImgs).toHaveLength(2);
      expect(storefrontImgs[0].getAttribute('src')).toBe('/uploads/branding/storefront_logo-custom.svg');
    });
    expect(screen.queryByText('Multi-Vendor Marketplace')).toBeNull();

    const adminImg = screen.getByAltText('Admin Dashboard Logo');
    expect(adminImg.getAttribute('src')).toBe('/uploads/branding/dashboard_logo-custom.png');
    expect(screen.getByText('Admin')).toBeTruthy();
    expect(screen.getByText('Super Admin Control Hub')).toBeTruthy();

    const invoiceImg = screen.getByAltText('Invoice Logo');
    expect(invoiceImg.getAttribute('src')).toBe('/uploads/branding/invoice_logo-custom.webp');
    expect(screen.queryByText('AR MARKET BD')).toBeNull();

    // Resetting dashboard logo restores default AR Market BD lockup alongside Admin badge & subtitle
    act(() => {
      setCachedSiteBranding({
        dashboardLogoUrl: null,
        storefrontLogoUrl: '/uploads/branding/storefront_logo-custom.svg',
        invoiceLogoUrl: '/uploads/branding/invoice_logo-custom.webp',
        faviconUrl: '/uploads/branding/favicon-custom.ico',
      });
    });

    await waitFor(() => {
      expect(screen.queryByAltText('Admin Dashboard Logo')).toBeNull();
    });
    expect(screen.getByText('AR Market BD')).toBeTruthy();
    expect(screen.getByText('Admin')).toBeTruthy();
    expect(screen.getByText('Super Admin Control Hub')).toBeTruthy();
  });

  it('renders all 4 branding upload options and Save Settings without removed governance fields in Marketplace Settings', async () => {
    const toastSpy = vi.fn();
    render(
      <GeneralModuleView
        viewKey="marketplace-settings"
        onShowToast={toastSpy}
        onNavigateView={() => {}}
      />
    );

    expect(screen.getByText('Marketplace Governance Settings')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Save Settings/i })).toBeTruthy();
    expect(screen.getByText('Dashboard Logo')).toBeTruthy();
    expect(screen.getByText('Storefront Header & Footer Logo')).toBeTruthy();
    expect(screen.getByText('Invoice Logo')).toBeTruthy();
    expect(screen.getByText('Search Result Favicon / Site Icon')).toBeTruthy();

    // Removed sections must NOT be present on Marketplace Settings
    expect(screen.queryByText('Module Status')).toBeNull();
    expect(screen.queryByText(/Enable or temporarily disable this module functionality/i)).toBeNull();
    expect(screen.queryByText('Primary Parameter Value')).toBeNull();
    expect(screen.queryByText(/Audit Documentation/i)).toBeNull();
    expect(screen.queryByText(/Active under authenticated Super Admin session/i)).toBeNull();
    expect(screen.queryByText(/Synchronized/i)).toBeNull();

    // Client-side format validation rejects JPEG
    const badFile = new File(['dummy'], 'photo.jpg', { type: 'image/jpeg' });
    const badRes = validateBrandingClientFile(badFile);
    expect(badRes.valid).toBe(false);

    const fileInput = document.getElementById('branding-upload-dashboard_logo') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith(
        'Unsupported file type. Only PNG, SVG, WebP, and ICO files are allowed.'
      );
    });

    const saveButton = screen.getByRole('button', { name: /Save Settings/i });
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Marketplace Settings saved and synchronized!');
    });
  });

  it('preserves standard governance controls on other GeneralModuleView modules', () => {
    render(
      <GeneralModuleView
        viewKey="advance-payment"
        onShowToast={() => {}}
        onNavigateView={() => {}}
      />
    );

    expect(screen.getByText('Module Status')).toBeTruthy();
    expect(screen.getByText('Primary Parameter Value')).toBeTruthy();
    expect(screen.getByText(/Audit Documentation/i)).toBeTruthy();
    expect(screen.getByText(/Synchronized/i)).toBeTruthy();
  });
});
