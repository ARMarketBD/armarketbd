import React, { useState } from 'react';
import {
  Store,
  Mail,
  ShieldCheck,
  Truck,
  CreditCard,
  Phone,
  MapPin,
  Clock
} from 'lucide-react';
import { useSiteBranding } from '../hooks/useSiteBranding';
import {
  DEFAULT_FOOTER_BRAND_DESCRIPTION,
  DEFAULT_FOOTER_COMPANY_ADDRESS,
  DEFAULT_FOOTER_COPYRIGHT_TEXT,
  DEFAULT_FOOTER_LEGAL_LINKS,
  DEFAULT_FOOTER_CONTACT_HOURS,
  sanitizeFooterLinkHref,
} from '../services/brandingService';
import { sanitizeSocialLinkUrl, buildSafeTelHref, buildSafeMailtoHref } from '../utils/safeRichText';
import { SocialPlatformIcon } from './SocialPlatformIcon';

const INTERNAL_PAGE_ROUTE_MAP: Record<string, string> = {
  '/': 'home',
  '/about': 'about',
  '/contact': 'contact',
  '/shop': 'shop',
  '/retail': 'retail',
  '/wholesale': 'wholesale',
  '/import': 'import',
  '/sellers': 'sellers',
  '/become-a-seller': 'become-a-seller',
  '/market-feed': 'market-feed',
  '/categories': 'categories',
  '/blog': 'blog',
  '/login': 'login',
  '/register': 'register',
};

function resolveFooterSpaRoute(safeUrl: string): string | null {
  if (!safeUrl.startsWith('/')) return null;
  const cleanPath = safeUrl.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  if (INTERNAL_PAGE_ROUTE_MAP[cleanPath]) {
    return INTERNAL_PAGE_ROUTE_MAP[cleanPath];
  }
  if (/^\/blog\/[^/]+$/i.test(cleanPath)) return 'blog-detail';
  if (/^\/track\/[^/]+$/i.test(cleanPath)) return 'order-tracking';
  return 'footer-page';
}

interface FooterProps {
  onNavigatePage: (pageId: string, urlPath: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onNavigatePage,
}) => {
  const {
    storefrontLogoUrl,
    footerLegalLinks,
    footerCopyrightText,
    footerBrandDescription,
    footerCompanyAddress,
    footerContactPhone,
    footerContactEmail,
    footerContactHours,
    footerSocialLinks,
  } = useSiteBranding();
  const [logoError, setLogoError] = useState(false);

  React.useEffect(() => {
    setLogoError(false);
  }, [storefrontLogoUrl]);

  return (
    <footer id="footer" className="bg-[#111827] text-slate-300 pt-12 pb-10 border-t border-slate-800">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Feature Highlights Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pb-12 border-b border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#008080]/20 text-[#008080] flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Worldwide Delivery</div>
              <div className="text-xs text-slate-400 mt-0.5">Air express & bonded sea freight</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#008080]/20 text-[#008080] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Buyer Protection Escrow</div>
              <div className="text-xs text-slate-400 mt-0.5">Funds released only after inspection</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#008080]/20 text-[#008080] flex items-center justify-center shrink-0">
              <CreditCard className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Secure Multi-Currency</div>
              <div className="text-xs text-slate-400 mt-0.5">Cards, bKash, wire & LC terms</div>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#008080]/20 text-[#008080] flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">24/7 Trade Support</div>
              <div className="text-xs text-slate-400 mt-0.5">Dedicated dispute & logistics team</div>
            </div>
          </div>
        </div>

        {/* Main Footer Links & Contact Us */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 py-12">
          {/* Company Brand Column */}
          <div className="md:col-span-2 lg:col-span-2 space-y-4">
            <div className="flex items-center gap-2.5">
              {storefrontLogoUrl && !logoError ? (
                <img
                  src={storefrontLogoUrl}
                  alt="Storefront Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-10 sm:h-12 w-auto max-w-[220px] object-contain"
                />
              ) : (
                <>
                  <div className="w-9 h-9 rounded-xl bg-[#008080] text-white flex items-center justify-center font-bold shadow-md">
                    <Store className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold tracking-tight text-white font-display">
                      AR <span className="text-[#008080]">Market BD</span>
                    </span>
                  </div>
                </>
              )}
            </div>

            <p
              data-testid="footer-brand-description"
              className="text-xs text-slate-400 leading-relaxed max-w-sm"
            >
              {footerBrandDescription?.trim() || DEFAULT_FOOTER_BRAND_DESCRIPTION}
            </p>

            {(() => {
              const visibleSocials = (footerSocialLinks || [])
                .filter((item) => item.visible && item.label.trim())
                .map((item) => ({
                  ...item,
                  safeHref: sanitizeSocialLinkUrl(item.url),
                }))
                .filter((item): item is typeof item & { safeHref: string } => Boolean(item.safeHref));

              if (visibleSocials.length === 0) return null;

              return (
                <div data-testid="footer-social-links" className="pt-2 flex flex-wrap items-center gap-2">
                  {visibleSocials.map((item) => (
                    <a
                      key={item.id}
                      href={item.safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.label}
                      title={item.label}
                      className="w-9 h-9 rounded-xl bg-slate-800/90 hover:bg-[#008080] border border-slate-700/80 hover:border-[#008080] text-slate-300 hover:text-white transition-colors inline-flex items-center justify-center"
                    >
                      <SocialPlatformIcon platform={item.platform} className="w-4 h-4" />
                    </a>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Legal & Information Links Column (Dynamic Serial Order from Marketplace Settings) */}
          <div className="lg:col-span-2 space-y-3" data-testid="footer-legal-links-section">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Legal &amp; Information
            </h3>
            <ul className="space-y-2.5 text-xs">
              {(footerLegalLinks && footerLegalLinks.length > 0
                ? footerLegalLinks
                : DEFAULT_FOOTER_LEGAL_LINKS
              )
                .filter((link) => link.visible && link.label.trim())
                .map((link) => {
                  const safeHref = sanitizeFooterLinkHref(link.url);
                  if (!safeHref) return null;

                  const spaPageId = resolveFooterSpaRoute(safeHref);
                  if (spaPageId) {
                    return (
                      <li key={link.id}>
                        <button
                          type="button"
                          onClick={() => onNavigatePage(spaPageId, safeHref)}
                          className="hover:text-white hover:underline transition-colors text-left cursor-pointer"
                        >
                          {link.label}
                        </button>
                      </li>
                    );
                  }

                  if (safeHref.startsWith('#') && link.content?.trim()) {
                    return (
                      <li key={link.id}>
                        <button
                          type="button"
                          onClick={() => onNavigatePage('footer-page', `/${safeHref.slice(1)}`)}
                          className="hover:text-white hover:underline transition-colors text-left cursor-pointer"
                        >
                          {link.label}
                        </button>
                      </li>
                    );
                  }

                  const isExternal = /^https?:\/\//i.test(safeHref);
                  return (
                    <li key={link.id}>
                      <a
                        href={safeHref}
                        {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        className="hover:text-white hover:underline transition-colors inline-block"
                      >
                        {link.label}
                      </a>
                    </li>
                  );
                })}
            </ul>
          </div>

          {/* Product Segments Links (Crucial Routing) */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Product Segments
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('retail', '/retail')}
                  className="hover:text-white hover:underline transition-colors flex items-center gap-1.5 cursor-pointer text-left"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Retail Store
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('wholesale', '/wholesale')}
                  className="hover:text-white hover:underline transition-colors flex items-center gap-1.5 cursor-pointer text-left"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  Wholesale B2B
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('import', '/import')}
                  className="hover:text-white hover:underline transition-colors flex items-center gap-1.5 cursor-pointer text-left"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#008080]" />
                  Direct Imports
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('shop', '/shop')}
                  className="hover:text-white hover:underline transition-colors flex items-center gap-1.5 cursor-pointer text-left"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                  All Products Shop
                </button>
              </li>
            </ul>
          </div>

          {/* Marketplace Hub */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Marketplace Hub
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('home', '/')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Home Page
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('sellers', '/sellers')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Featured Seller Profiles
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('market-feed', '/market-feed')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Market Feed Discussions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('blog', '/blog')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Blog
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('categories', '/categories')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Category
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('shop', '/shop')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Brand
                </button>
              </li>
            </ul>
          </div>

          {/* Account & Portals */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Account &amp; Portals
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('register', '/register')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Sign Up
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('login', '/login')}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  Login
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
                  className="hover:text-white transition-colors text-left cursor-pointer text-[#008080] font-semibold"
                >
                  Become a Seller
                </button>
              </li>
            </ul>
          </div>

          {/* Contact Us Column */}
          <div className="lg:col-span-2 space-y-3" data-testid="footer-contact-us-section">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Contact Us
            </h3>
            <div className="space-y-2 text-xs text-slate-400">
              <div data-testid="footer-company-address" className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
                <span>{footerCompanyAddress?.trim() || DEFAULT_FOOTER_COMPANY_ADDRESS}</span>
              </div>
              {footerContactPhone?.trim() && (() => {
                const telHref = buildSafeTelHref(footerContactPhone);
                return (
                  <div data-testid="footer-contact-phone" className="flex items-start gap-2">
                    <Phone className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
                    {telHref ? (
                      <a href={telHref} className="hover:text-white transition-colors">
                        {footerContactPhone.trim()}
                      </a>
                    ) : (
                      <span>{footerContactPhone.trim()}</span>
                    )}
                  </div>
                );
              })()}
              {footerContactEmail?.trim() && (() => {
                const mailtoHref = buildSafeMailtoHref(footerContactEmail);
                return (
                  <div data-testid="footer-contact-email" className="flex items-start gap-2">
                    <Mail className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
                    {mailtoHref ? (
                      <a href={mailtoHref} className="hover:text-white transition-colors">
                        {footerContactEmail.trim()}
                      </a>
                    ) : (
                      <span>{footerContactEmail.trim()}</span>
                    )}
                  </div>
                );
              })()}
              {(() => {
                const hoursText = footerContactHours?.trim() || DEFAULT_FOOTER_CONTACT_HOURS;
                if (!hoursText) return null;
                return (
                  <div data-testid="footer-contact-hours" className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
                    <span>{hoursText}</span>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Bottom Bar: Copyright Only */}
        <div
          data-testid="footer-bottom-bar"
          className="pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500"
        >
          <div data-testid="footer-copyright-text">
            {footerCopyrightText?.trim() || DEFAULT_FOOTER_COPYRIGHT_TEXT}
          </div>
          <div className="hidden sm:block" aria-hidden="true" />
        </div>
      </div>
    </footer>
  );
};
