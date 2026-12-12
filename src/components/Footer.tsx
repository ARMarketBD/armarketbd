import React, { useState } from 'react';
import {
  Store,
  Mail,
  ShieldCheck,
  Truck,
  CreditCard,
  Phone,
  MapPin,
  Clock,
  Headphones,
  ChevronRight,
  ChevronDown,
  Landmark,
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

type MobileAccordionKey = 'legal' | 'segments' | 'hub' | 'account';

function renderCopyrightWithTealHeart(text: string): React.ReactNode {
  if (!text.includes('♥')) return text;
  const parts = text.split('♥');
  return parts.map((part, idx) => (
    <React.Fragment key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className="text-[#00D6C7]" aria-label="love">
          ♥
        </span>
      )}
    </React.Fragment>
  ));
}

export const Footer: React.FC<FooterProps> = ({ onNavigatePage }) => {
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
  const [openMobileSections, setOpenMobileSections] = useState<Record<MobileAccordionKey, boolean>>({
    legal: false,
    segments: false,
    hub: false,
    account: false,
  });

  React.useEffect(() => {
    setLogoError(false);
  }, [storefrontLogoUrl]);

  const toggleMobileSection = (key: MobileAccordionKey) => {
    setOpenMobileSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const resolvedCopyrightText = footerCopyrightText?.trim() || DEFAULT_FOOTER_COPYRIGHT_TEXT;
  const resolvedBrandDescription =
    footerBrandDescription?.trim() || DEFAULT_FOOTER_BRAND_DESCRIPTION;
  const resolvedAddress = footerCompanyAddress?.trim() || DEFAULT_FOOTER_COMPANY_ADDRESS;
  const resolvedHours = footerContactHours?.trim() || DEFAULT_FOOTER_CONTACT_HOURS;

  const emailEntries = (footerContactEmail || '')
    .split(/\s*·\s*/)
    .map((e) => e.trim())
    .filter(Boolean);

  const visibleSocials = (footerSocialLinks || [])
    .filter((item) => item.visible && item.label.trim())
    .map((item) => ({
      ...item,
      safeHref: sanitizeSocialLinkUrl(item.url),
    }))
    .filter((item): item is typeof item & { safeHref: string } => Boolean(item.safeHref));

  const activeLegalLinks = (
    footerLegalLinks && footerLegalLinks.length > 0 ? footerLegalLinks : DEFAULT_FOOTER_LEGAL_LINKS
  ).filter((link) => link.visible && link.label.trim());

  return (
    <footer id="footer" className="relative overflow-hidden text-[#E0EEEE] bg-[#00343A]">
      {/* =====================================================================
          1. TOP SERVICE BENEFITS BAR (Light Mint/Cyan + Teal Icons + Wave)
         ===================================================================== */}
      <div className="relative bg-[linear-gradient(180deg,#F2FEFD_0%,#DFF9F7_62%,#C8F3F0_100%)] text-[#003B40]">
        {/* Subtle Upper Highlight Wave Contour */}
        <svg
          className="pointer-events-none absolute inset-x-0 top-0 h-8 w-full"
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0,18 C320,42 740,2 1120,26 C1280,36 1380,22 1440,12 L1440,0 L0,0 Z"
            fill="#FFFFFF"
            fillOpacity="0.65"
          />
        </svg>

        <div className="relative z-10 max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-6 sm:pt-8 sm:pb-7">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[#18777A]/25">
            {/* Benefit 1 */}
            <div className="flex items-center gap-3.5 py-3 sm:py-2 lg:px-6 lg:first:pl-0">
              <div className="w-12 h-12 rounded-2xl bg-[linear-gradient(145deg,#00C6B7_0%,#007C82_55%,#003B40_100%)] text-white flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#00343A] leading-snug">
                  Worldwide Delivery
                </div>
                <div className="text-xs text-[#235D62] mt-0.5 leading-snug">
                  Air express &amp; bonded sea freight
                </div>
              </div>
            </div>

            {/* Benefit 2 */}
            <div className="flex items-center gap-3.5 py-3 sm:py-2 lg:px-6">
              <div className="w-12 h-12 rounded-2xl bg-[linear-gradient(145deg,#00C6B7_0%,#007C82_55%,#003B40_100%)] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#00343A] leading-snug">
                  Buyer Protection Escrow
                </div>
                <div className="text-xs text-[#235D62] mt-0.5 leading-snug">
                  Funds released only after inspection
                </div>
              </div>
            </div>

            {/* Benefit 3 */}
            <div className="flex items-center gap-3.5 py-3 sm:py-2 lg:px-6">
              <div className="w-12 h-12 rounded-2xl bg-[linear-gradient(145deg,#00C6B7_0%,#007C82_55%,#003B40_100%)] text-white flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#00343A] leading-snug">
                  Secure Multi-Currency
                </div>
                <div className="text-xs text-[#235D62] mt-0.5 leading-snug">
                  Cards, bKash, wire &amp; LC terms
                </div>
              </div>
            </div>

            {/* Benefit 4 */}
            <div className="flex items-center gap-3.5 py-3 sm:py-2 lg:px-6 lg:last:pr-0">
              <div className="w-12 h-12 rounded-2xl bg-[linear-gradient(145deg,#00C6B7_0%,#007C82_55%,#003B40_100%)] text-white flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#00343A] leading-snug">
                  24/7 Trade Support
                </div>
                <div className="text-xs text-[#235D62] mt-0.5 leading-snug">
                  Dedicated dispute &amp; logistics team
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Curved Wave Transition into Deep Teal Main Footer */}
        <svg
          className="block w-full h-11 sm:h-14"
          viewBox="0 0 1440 72"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="arFooterWaveRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00D6C7" />
              <stop offset="45%" stopColor="#00C6B7" />
              <stop offset="100%" stopColor="#00898D" />
            </linearGradient>
            <linearGradient id="arFooterMainFill" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00343A" />
              <stop offset="50%" stopColor="#003B40" />
              <stop offset="100%" stopColor="#005B60" />
            </linearGradient>
          </defs>
          {/* Bright Aqua Accent Wave Ribbon */}
          <path
            d="M0,18 C240,62 560,56 890,26 C1130,4 1300,14 1440,2 L1440,72 L0,72 Z"
            fill="url(#arFooterWaveRibbon)"
          />
          {/* Deep Teal Main Footer Body Crest */}
          <path
            d="M0,48 C290,70 610,36 960,26 C1210,19 1350,24 1440,10 L1440,72 L0,72 Z"
            fill="url(#arFooterMainFill)"
          />
        </svg>
      </div>

      {/* =====================================================================
          2. MAIN 6-COLUMN FOOTER (Deep Teal Gradient + Dotted Sides + Wave)
         ===================================================================== */}
      <div className="relative bg-[linear-gradient(135deg,#00343A_0%,#003B40_48%,#005B60_100%)]">
        {/* Subtle Left Dotted Pattern */}
        <svg
          className="hidden sm:block pointer-events-none absolute left-0 top-6 h-48 w-24 opacity-45"
          viewBox="0 0 96 192"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="footerDotsLeft" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="3" r="1.4" fill="#00D6C7" />
            </pattern>
            <linearGradient id="footerDotsLeftFade" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <mask id="footerDotsLeftMask">
              <rect width="96" height="192" fill="url(#footerDotsLeftFade)" />
            </mask>
          </defs>
          <rect width="96" height="192" fill="url(#footerDotsLeft)" mask="url(#footerDotsLeftMask)" />
        </svg>

        {/* Subtle Right Dotted Pattern */}
        <svg
          className="hidden sm:block pointer-events-none absolute right-0 top-4 h-52 w-28 opacity-45"
          viewBox="0 0 112 208"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <pattern id="footerDotsRight" x="0" y="0" width="12" height="12" patternUnits="userSpaceOnUse">
              <circle cx="3" cy="3" r="1.4" fill="#00D6C7" />
            </pattern>
            <linearGradient id="footerDotsRightFade" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <mask id="footerDotsRightMask">
              <rect width="112" height="208" fill="url(#footerDotsRightFade)" />
            </mask>
          </defs>
          <rect width="112" height="208" fill="url(#footerDotsRight)" mask="url(#footerDotsRightMask)" />
        </svg>

        <div className="relative z-10 max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 sm:pt-8 sm:pb-10">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-[1.45fr_1fr_1fr_1.08fr_0.92fr_1.35fr] gap-y-5 md:gap-8 lg:gap-0">
            {/* Column 1: Brand */}
            <div className="md:col-span-3 lg:col-span-1 space-y-4 pb-5 border-b border-[#18777A]/50 lg:pb-0 lg:border-b-0 lg:pr-6 lg:border-r lg:border-[#18777A]/60">
              <div className="flex items-center gap-3">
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
                    <div className="w-11 h-11 rounded-2xl bg-[linear-gradient(145deg,#00D6C7_0%,#008B8F_55%,#004950_100%)] text-white flex items-center justify-center font-bold border border-[#00C6B7]/30 shrink-0">
                      <Store className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xl sm:text-2xl font-bold tracking-tight text-white font-display block leading-tight">
                        AR <span className="text-[#00D6C7]">Market BD</span>
                      </span>
                    </div>
                  </>
                )}
              </div>

              <p
                data-testid="footer-brand-description"
                className="text-xs sm:text-[13px] text-[#E0EEEE] leading-relaxed max-w-sm"
              >
                {resolvedBrandDescription}
              </p>

              {visibleSocials.length > 0 && (
                <div data-testid="footer-social-links" className="pt-1 flex flex-wrap items-center gap-2.5">
                  {visibleSocials.map((item) => (
                    <a
                      key={item.id}
                      href={item.safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.label}
                      title={item.label}
                      className="w-9 h-9 rounded-full bg-[#005B60]/80 hover:bg-[#00C6B7] border border-[#18777A] hover:border-[#00D6C7] text-[#E0EEEE] hover:text-[#00343A] transition-colors duration-200 inline-flex items-center justify-center"
                    >
                      <SocialPlatformIcon platform={item.platform} className="w-4 h-4" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Column 2: LEGAL & INFORMATION */}
            <div
              className="pb-3 border-b border-[#18777A]/45 md:pb-0 md:border-b-0 lg:px-5 lg:border-r lg:border-[#18777A]/60"
              data-testid="footer-legal-links-section"
            >
              <button
                type="button"
                onClick={() => toggleMobileSection('legal')}
                aria-expanded={openMobileSections.legal}
                className="w-full md:hidden flex items-center justify-between min-h-[44px] py-1.5 text-left text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                <span>Legal &amp; Information</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#00C6B7] transition-transform duration-200 ${
                    openMobileSections.legal ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <h3 className="hidden md:block text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Legal &amp; Information
              </h3>
              <ul
                className={`${
                  openMobileSections.legal ? 'block pt-1 pb-2' : 'hidden'
                } md:block space-y-2.5 text-[13px]`}
              >
                {activeLegalLinks.map((link) => {
                  const safeHref = sanitizeFooterLinkHref(link.url);
                  if (!safeHref) return null;

                  const spaPageId = resolveFooterSpaRoute(safeHref);
                  if (spaPageId) {
                    return (
                      <li key={link.id}>
                        <button
                          type="button"
                          onClick={() => onNavigatePage(spaPageId, safeHref)}
                          className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                        >
                          <ChevronRight
                            className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                          <span>{link.label}</span>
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
                          className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                        >
                          <ChevronRight
                            className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                          <span>{link.label}</span>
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
                        className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 py-0.5"
                      >
                        <ChevronRight
                          className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                        <span>{link.label}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Column 3: PRODUCT SEGMENTS */}
            <div className="pb-3 border-b border-[#18777A]/45 md:pb-0 md:border-b-0 lg:px-5 lg:border-r lg:border-[#18777A]/60">
              <button
                type="button"
                onClick={() => toggleMobileSection('segments')}
                aria-expanded={openMobileSections.segments}
                className="w-full md:hidden flex items-center justify-between min-h-[44px] py-1.5 text-left text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                <span>Product Segments</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#00C6B7] transition-transform duration-200 ${
                    openMobileSections.segments ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <h3 className="hidden md:block text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Product Segments
              </h3>
              <ul
                className={`${
                  openMobileSections.segments ? 'block pt-1 pb-2' : 'hidden'
                } md:block space-y-2.5 text-[13px]`}
              >
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('retail', '/retail')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Retail Store</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('wholesale', '/wholesale')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Wholesale B2B</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('import', '/import')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Direct Imports</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('shop', '/shop')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>All Products Shop</span>
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: MARKETPLACE HUB */}
            <div className="pb-3 border-b border-[#18777A]/45 md:pb-0 md:border-b-0 lg:px-5 lg:border-r lg:border-[#18777A]/60">
              <button
                type="button"
                onClick={() => toggleMobileSection('hub')}
                aria-expanded={openMobileSections.hub}
                className="w-full md:hidden flex items-center justify-between min-h-[44px] py-1.5 text-left text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                <span>Marketplace Hub</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#00C6B7] transition-transform duration-200 ${
                    openMobileSections.hub ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <h3 className="hidden md:block text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Marketplace Hub
              </h3>
              <ul
                className={`${
                  openMobileSections.hub ? 'block pt-1 pb-2' : 'hidden'
                } md:block space-y-2.5 text-[13px]`}
              >
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('home', '/')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Home Page</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('sellers', '/sellers')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Featured Seller Profiles</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('market-feed', '/market-feed')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Market Feed Discussions</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('blog', '/blog')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Blog</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('categories', '/categories')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Category</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('shop', '/shop')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Brand</span>
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 5: ACCOUNT & PORTALS */}
            <div className="pb-3 border-b border-[#18777A]/45 md:pb-0 md:border-b-0 lg:px-5 lg:border-r lg:border-[#18777A]/60">
              <button
                type="button"
                onClick={() => toggleMobileSection('account')}
                aria-expanded={openMobileSections.account}
                className="w-full md:hidden flex items-center justify-between min-h-[44px] py-1.5 text-left text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
              >
                <span>Account &amp; Portals</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#00C6B7] transition-transform duration-200 ${
                    openMobileSections.account ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <h3 className="hidden md:block text-xs font-bold uppercase tracking-wider text-white mb-3.5">
                Account &amp; Portals
              </h3>
              <ul
                className={`${
                  openMobileSections.account ? 'block pt-1 pb-2' : 'hidden'
                } md:block space-y-2.5 text-[13px]`}
              >
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('register', '/register')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Sign Up</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('login', '/login')}
                    className="group inline-flex items-center gap-1.5 text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00C6B7] group-hover:text-[#00D6C7] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Login</span>
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
                    className="group inline-flex items-center gap-1.5 text-[#00D6C7] hover:text-white font-semibold transition-colors duration-200 text-left cursor-pointer py-0.5"
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 text-[#00D6C7] group-hover:text-white shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                    <span>Become a Seller</span>
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 6: CONTACT US */}
            <div className="lg:pl-6 space-y-3" data-testid="footer-contact-us-section">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Contact Us
              </h3>
              <div className="space-y-2.5 text-xs sm:text-[13px] text-[#E0EEEE]">
                <div data-testid="footer-company-address" className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#00C6B7] shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-snug text-[#E0EEEE]">{resolvedAddress}</span>
                </div>

                {footerContactPhone?.trim() &&
                  (() => {
                    const telHref = buildSafeTelHref(footerContactPhone);
                    return (
                      <div data-testid="footer-contact-phone" className="flex items-start gap-2.5">
                        <Phone className="w-4 h-4 text-[#00C6B7] shrink-0 mt-0.5" aria-hidden="true" />
                        {telHref ? (
                          <a
                            href={telHref}
                            className="text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 leading-snug"
                          >
                            {footerContactPhone.trim()}
                          </a>
                        ) : (
                          <span className="leading-snug text-[#E0EEEE]">
                            {footerContactPhone.trim()}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                {emailEntries.length > 0 && (
                  <div data-testid="footer-contact-email" className="space-y-2">
                    {emailEntries.map((emailVal, idx) => {
                      const mailtoHref = buildSafeMailtoHref(emailVal);
                      return (
                        <div key={`${emailVal}-${idx}`} className="flex items-start gap-2.5">
                          <Mail className="w-4 h-4 text-[#00C6B7] shrink-0 mt-0.5" aria-hidden="true" />
                          {mailtoHref ? (
                            <a
                              href={mailtoHref}
                              className="text-[#E0EEEE] hover:text-[#00D6C7] transition-colors duration-200 break-all leading-snug"
                            >
                              {emailVal}
                            </a>
                          ) : (
                            <span className="break-all leading-snug text-[#E0EEEE]">{emailVal}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {resolvedHours && (
                  <div data-testid="footer-contact-hours" className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-[#00C6B7] shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-snug text-[#B7CECE]">{resolvedHours}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Decorative Teal Wave Shape */}
        <svg
          className="block w-full h-7 sm:h-9"
          viewBox="0 0 1440 44"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="arFooterBottomWave" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00C6B7" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#005B60" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#00D6C7" stopOpacity="0.5" />
            </linearGradient>
          </defs>
          <path
            d="M0,26 C260,6 520,38 860,22 C1140,8 1310,20 1440,6 L1440,44 L0,44 Z"
            fill="url(#arFooterBottomWave)"
          />
          <path
            d="M0,34 C340,18 680,44 1020,28 C1220,18 1360,28 1440,20 L1440,44 L0,44 Z"
            fill="#00343A"
          />
        </svg>
      </div>

      {/* =====================================================================
          3. BOTTOM COPYRIGHT & PAYMENT METHODS BAR
         ===================================================================== */}
      <div className="bg-[#00343A] border-t border-[#18777A]">
        <div
          data-testid="footer-bottom-bar"
          className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col md:flex-row items-center justify-between gap-4 text-xs"
        >
          <div
            data-testid="footer-copyright-text"
            className="text-[#E0EEEE] text-center md:text-left leading-relaxed"
          >
            {renderCopyrightWithTealHeart(resolvedCopyrightText)}
          </div>

          <div
            aria-label="Accepted Payment Methods"
            className="flex flex-wrap items-center justify-center md:justify-end gap-4 sm:gap-5"
          >
            <span className="hidden md:inline-block h-5 w-px bg-[#18777A]" aria-hidden="true" />

            {/* bKash */}
            <div className="inline-flex items-center gap-1.5 select-none" aria-label="bKash">
              <span className="text-[13px] font-bold tracking-tight text-white">
                bKash
              </span>
              <svg viewBox="0 0 24 20" className="w-5 h-4 shrink-0" aria-hidden="true">
                <polygon points="2,3 13,9 7,17" fill="#E2136E" />
                <polygon points="13,9 22,4 16,16" fill="#FF3D91" />
                <polygon points="10,11 16,16 7,17" fill="#B80C56" />
              </svg>
            </div>

            {/* Nagad */}
            <div className="inline-flex items-center gap-1.5 select-none" aria-label="Nagad">
              <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="#F26522" />
                <path
                  d="M7 13.5c1.6-3.8 5.8-5.4 9.5-3.4-2.5-.2-4.8 1.1-5.6 3.5l2.3-1c-1.1 2-3.4 3.4-6.2.9z"
                  fill="#FFF200"
                />
              </svg>
              <span className="text-[13px] font-bold tracking-tight text-white">
                Nagad
              </span>
            </div>

            {/* Rocket */}
            <div className="inline-flex items-center gap-1.5 select-none" aria-label="Rocket">
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  d="M19.5 3.5c-4.5.2-8.7 2.2-11.6 5.6L5 12l3.8 1.2 1.2 3.8 2.9-2.9c3.4-2.9 5.4-7.1 5.6-10.6z"
                  fill="#8C3494"
                />
                <circle cx="14" cy="9" r="1.6" fill="#FFFFFF" />
              </svg>
              <span className="text-[13px] font-bold tracking-tight text-white">
                Rocket
              </span>
            </div>

            {/* Bank Transfer */}
            <div className="inline-flex items-center gap-1.5 select-none text-[#E0EEEE]" aria-label="Bank Transfer">
              <Landmark className="w-4 h-4 text-[#00C6B7] shrink-0" aria-hidden="true" />
              <span className="text-[12px] font-semibold tracking-tight text-white">
                Bank Transfer
              </span>
            </div>

            {/* SSLCommerz */}
            <div className="inline-flex items-center gap-1 select-none" aria-label="ssl commerce">
              <span className="text-[12px] font-extrabold tracking-tight text-[#00D6C7] uppercase">
                SSL
              </span>
              <span className="text-[12px] font-semibold tracking-tight text-white">
                Commerce
              </span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
