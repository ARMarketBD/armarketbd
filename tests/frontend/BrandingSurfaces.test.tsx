// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { applyFaviconAndSiteIcon, updatePageSeo, resetDefaultSeo } from '../../src/utils/seo';
import { setCachedSiteBranding, validateBrandingClientFile } from '../../src/services/brandingService';
import { Navbar } from '../../src/components/Navbar';
import { Footer } from '../../src/components/Footer';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { InvoiceView } from '../../src/components/InvoiceView';
import { GeneralModuleView } from '../../src/components/admin/views/GeneralModuleView';
import { FooterInfoPage } from '../../src/pages/FooterInfoPage';

vi.mock('../../src/context/AuthContext', () => ({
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

  it('opens Add/Edit modal with rich-text details editor, updates Footer dynamically, and renders sanitized page content', async () => {
    const toastSpy = vi.fn();
    let storedLinks: any[] | undefined;
    let storedCopyright: string | undefined;

    const fetchMock = vi.fn((url: string, options?: RequestInit) => {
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
        const parsed = options?.body ? JSON.parse(String(options.body)) : {};
        storedLinks = parsed.footerLegalLinks ?? storedLinks;
        storedCopyright = parsed.footerCopyrightText ?? storedCopyright;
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
                footerLegalLinks: storedLinks,
                footerCopyrightText: storedCopyright,
              },
              governance: {
                isActive: true,
                primaryValue: 'Marketplace Governance Active',
                auditNotes: 'Production audit verified.',
              },
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const navSpy = vi.fn();
    render(
      <>
        <GeneralModuleView
          viewKey="marketplace-settings"
          onShowToast={toastSpy}
          onNavigateView={() => {}}
        />
        <Footer onNavigatePage={navSpy} />
      </>
    );

    await waitFor(() => {
      expect(screen.getByText('Footer Legal & Information Links')).toBeTruthy();
      expect(screen.getByText('Footer Copyright & Bottom Bar Text')).toBeTruthy();
    });

    // 1. Edit existing "Terms of Trade" via modal
    fireEvent.click(screen.getByRole('button', { name: 'Edit Terms of Trade' }));
    const pageNameInput = document.getElementById('modal-footer-page-name') as HTMLInputElement;
    const pageUrlInput = document.getElementById('modal-footer-page-url') as HTMLInputElement;
    expect(pageNameInput.value).toBe('Terms of Trade');
    expect(pageUrlInput.value).toBe('/terms-and-conditions');
    fireEvent.change(pageNameInput, { target: { value: 'Terms & Conditions' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Link & Page/i }));

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Footer link and page content updated!');
    });

    // 2. Toggle Privacy Policy visibility to Hidden
    fireEvent.click(screen.getByRole('button', { name: 'Hide Privacy Policy' }));
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Privacy Policy is now hidden in the footer.');
    });

    // 3. Open "+ Add Link" modal, test unsafe URL blocking, then add formatted custom page
    fireEvent.click(screen.getByRole('button', { name: /\+ Add Link/i }));
    const addNameInput = document.getElementById('modal-footer-page-name') as HTMLInputElement;
    const addUrlInput = document.getElementById('modal-footer-page-url') as HTMLInputElement;
    fireEvent.change(addNameInput, { target: { value: 'Buyer Protection' } });
    // Auto-slugs to /buyer-protection
    expect(addUrlInput.value).toBe('/buyer-protection');

    const callCountBeforeBadUrl = fetchMock.mock.calls.length;
    fireEvent.change(addUrlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /Add Link & Page/i }));
    await waitFor(() => {
      expect(screen.getByText(/Unsafe or invalid URL/i)).toBeTruthy();
    });
    expect(fetchMock.mock.calls.length).toBe(callCountBeforeBadUrl);

    // Fix URL, add rich-text formatted content using HTML Source mode + toolbar, and save
    fireEvent.change(addUrlInput, { target: { value: '/buyer-protection' } });
    fireEvent.click(screen.getByRole('button', { name: /HTML Source/i }));
    const sourceTextarea = document.getElementById('modal-footer-details-editor') as HTMLTextAreaElement;
    fireEvent.change(sourceTextarea, {
      target: {
        value:
          '<script>alert("xss")</script><h2>Escrow Protection</h2><p>Every order is <strong>100% protected</strong> with <em>verified delivery</em>.</p><ul><li>Full refund guarantee</li></ul>',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Link & Page/i }));

    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('New footer link and page content added!');
    });

    // 4. Update copyright text and click Save Settings
    const copyrightInput = document.getElementById('footer-copyright-input') as HTMLInputElement;
    fireEvent.change(copyrightInput, {
      target: { value: '© 2027 AR Market BD. Verified Global Trade Platform.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() => {
      expect(screen.getByTestId('footer-copyright-text').textContent).toBe(
        '© 2027 AR Market BD. Verified Global Trade Platform.'
      );
    });

    // 5. Footer middle Legal & Information section reflects saved links in serial order, while bottom bar contains only copyright text
    const legalSection = screen.getByTestId('footer-legal-links-section');
    const bottomBar = screen.getByTestId('footer-bottom-bar');

    expect(bottomBar.textContent).toContain('© 2027 AR Market BD. Verified Global Trade Platform.');
    expect(bottomBar.querySelectorAll('a, button')).toHaveLength(0);

    const renderedLabels = Array.from(legalSection.querySelectorAll('li')).map((li) =>
      li.textContent?.trim()
    );
    expect(renderedLabels).toEqual([
      'About Us',
      'Contact Us',
      'Terms & Conditions',
      'Buyer Protection',
    ]);
    expect(legalSection.textContent).not.toContain('Privacy Policy');

    const buyerProtectionBtn = Array.from(legalSection.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Buyer Protection'
    );
    expect(buyerProtectionBtn).not.toBeNull();
    fireEvent.click(buyerProtectionBtn!);
    expect(navSpy).toHaveBeenCalledWith('footer-page', '/buyer-protection');

    // 6. FooterInfoPage renders saved Page Name and sanitized rich Details without scripts
    const savedBuyerLink = storedLinks?.find((l) => l.url === '/buyer-protection');
    expect(savedBuyerLink).toBeTruthy();
    render(
      <FooterInfoPage
        linkItem={savedBuyerLink}
        requestedPath="/buyer-protection"
        onNavigatePage={navSpy}
      />
    );
    expect(screen.getByRole('heading', { name: 'Buyer Protection' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Escrow Protection' })).toBeTruthy();
    expect(screen.getByText('100% protected')).toBeTruthy();
    expect(screen.getByText('verified delivery')).toBeTruthy();
    expect(screen.getByText('Full refund guarantee')).toBeTruthy();
    expect(document.querySelector('script')).toBeNull();
  });

  it('updates Footer brand description, company address, contact details, and social media links dynamically from Marketplace Settings', async () => {
    const toastSpy = vi.fn();
    let storedBrandDescription: string | undefined;
    let storedCompanyAddress: string | undefined;
    let storedContactPhone: string | undefined;
    let storedContactEmail: string | undefined;
    let storedSocialLinks: any[] = [];

    const fetchMock = vi.fn((url: string, options?: RequestInit) => {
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
                footerBrandDescription: storedBrandDescription,
                footerCompanyAddress: storedCompanyAddress,
                footerContactPhone: storedContactPhone,
                footerContactEmail: storedContactEmail,
                footerSocialLinks: storedSocialLinks,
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
        const parsed = options?.body ? JSON.parse(String(options.body)) : {};
        storedBrandDescription = parsed.footerBrandDescription ?? storedBrandDescription;
        storedCompanyAddress = parsed.footerCompanyAddress ?? storedCompanyAddress;
        storedContactPhone =
          parsed.footerContactPhone !== undefined ? parsed.footerContactPhone : storedContactPhone;
        storedContactEmail =
          parsed.footerContactEmail !== undefined ? parsed.footerContactEmail : storedContactEmail;
        storedSocialLinks = parsed.footerSocialLinks ?? storedSocialLinks;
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
                footerBrandDescription: storedBrandDescription,
                footerCompanyAddress: storedCompanyAddress,
                footerContactPhone: storedContactPhone,
                footerContactEmail: storedContactEmail,
                footerSocialLinks: storedSocialLinks,
              },
              governance: {
                isActive: true,
                primaryValue: 'Marketplace Governance Active',
                auditNotes: 'Production audit verified.',
              },
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <>
        <GeneralModuleView
          viewKey="marketplace-settings"
          onShowToast={toastSpy}
          onNavigateView={() => {}}
        />
        <Footer onNavigatePage={() => {}} />
      </>
    );

    await waitFor(() => {
      expect(screen.getByText('Footer Brand Description & Company Contact Info')).toBeTruthy();
      expect(screen.getByText('Social Media Links')).toBeTruthy();
    });

    // 1. Update Brand Description, Company Address, Phone, and Email
    const descInput = document.getElementById('footer-brand-description-input') as HTMLTextAreaElement;
    const addressInput = document.getElementById('footer-company-address-input') as HTMLInputElement;
    const phoneInput = document.getElementById('footer-contact-phone-input') as HTMLInputElement;
    const emailInput = document.getElementById('footer-contact-email-input') as HTMLInputElement;

    fireEvent.change(descInput, {
      target: { value: 'Direct B2B wholesale, retail, and global bonded import hub.' },
    });
    fireEvent.change(addressInput, {
      target: { value: 'Motijheel Trade Complex, Floor 12, Dhaka 1000' },
    });
    fireEvent.change(phoneInput, {
      target: { value: '+880 1711-000999' },
    });
    fireEvent.change(emailInput, {
      target: { value: 'desk@armarketbd.com' },
    });

    // 2. Add Facebook link with unsafe URL validation check first
    fireEvent.click(screen.getByRole('button', { name: /\+ Add Social Link/i }));
    const urlInput = document.getElementById('modal-social-url') as HTMLInputElement;
    fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add Social Link$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Invalid or unsafe URL/i)).toBeTruthy();
    });

    fireEvent.change(urlInput, { target: { value: 'https://facebook.com/armarketbd' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add Social Link$/i }));
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Facebook social link added!');
    });

    // 3. Quick-add YouTube and Instagram, then hide Instagram and move YouTube up
    fireEvent.click(screen.getByRole('button', { name: /\+ YouTube/i }));
    fireEvent.change(document.getElementById('modal-social-url') as HTMLInputElement, {
      target: { value: 'https://youtube.com/@armarketbd' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Add Social Link$/i }));
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('YouTube social link added!');
    });

    fireEvent.click(screen.getByRole('button', { name: /\+ Instagram/i }));
    fireEvent.change(document.getElementById('modal-social-url') as HTMLInputElement, {
      target: { value: 'https://instagram.com/armarketbd' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Add Social Link$/i }));
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Instagram social link added!');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hide Instagram social link' }));
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Instagram social link is now hidden in the footer.');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Move YouTube social link up' }));

    // 4. Save Settings and verify Storefront Footer updates dynamically
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    await waitFor(() => {
      expect(screen.getByTestId('footer-brand-description').textContent).toBe(
        'Direct B2B wholesale, retail, and global bonded import hub.'
      );
    });

    expect(screen.getByTestId('footer-company-address').textContent).toContain(
      'Motijheel Trade Complex, Floor 12, Dhaka 1000'
    );
    expect(screen.getByTestId('footer-contact-phone').textContent).toContain('+880 1711-000999');
    expect(screen.getByTestId('footer-contact-email').textContent).toContain(
      'desk@armarketbd.com'
    );

    const socialContainer = screen.getByTestId('footer-social-links');
    const renderedSocialAnchors = Array.from(socialContainer.querySelectorAll('a'));
    expect(renderedSocialAnchors.map((a) => a.getAttribute('aria-label'))).toEqual([
      'YouTube',
      'Facebook',
    ]);
    expect(renderedSocialAnchors[0].getAttribute('href')).toBe('https://youtube.com/@armarketbd');
    expect(renderedSocialAnchors[0].getAttribute('target')).toBe('_blank');
    expect(renderedSocialAnchors[0].getAttribute('rel')).toBe('noopener noreferrer');
    expect(renderedSocialAnchors[1].getAttribute('href')).toBe('https://facebook.com/armarketbd');
  });
});
