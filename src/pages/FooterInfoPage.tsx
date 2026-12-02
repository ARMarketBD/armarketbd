import React from 'react';
import { ArrowLeft, FileText } from 'lucide-react';
import { FooterLegalLinkItem } from '../services/brandingService';
import { RichContentRenderer } from '../components/RichContentRenderer';

interface FooterInfoPageProps {
  linkItem: FooterLegalLinkItem | null;
  requestedPath: string;
  onNavigatePage: (pageId: string, urlPath: string) => void;
}

const FALLBACK_PAGE_TITLES: Record<string, string> = {
  '/privacy-policy': 'Privacy Policy',
  '/terms-and-conditions': 'Terms & Conditions',
  '/terms': 'Terms of Trade',
  '/privacy': 'Privacy Policy',
};

function formatTitleFromPath(pathStr: string): string {
  const clean = pathStr.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
  if (!clean) return 'Information';
  return clean
    .split(/[-_/]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const FooterInfoPage: React.FC<FooterInfoPageProps> = ({
  linkItem,
  requestedPath,
  onNavigatePage,
}) => {
  const normalizedPath = `/${requestedPath.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase()}`;
  const title =
    linkItem?.label?.trim() ||
    FALLBACK_PAGE_TITLES[normalizedPath] ||
    formatTitleFromPath(normalizedPath);

  const htmlContent = linkItem?.content?.trim() || '';

  return (
    <div className="py-8 bg-[#F8FAFA] min-h-[calc(100vh-200px)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-4">
          <button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008080] hover:text-[#006666] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to AR Market BD</span>
          </button>
        </div>

        <article className="bg-white rounded-3xl border border-slate-200/90 p-8 sm:p-12 shadow-xs space-y-6">
          <div className="flex items-center gap-3.5 pb-6 border-b border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6 text-[#008080]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display break-words">
                {title}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                AR Market BD · Official Marketplace Information &amp; Policy
              </p>
            </div>
          </div>

          {htmlContent ? (
            <RichContentRenderer
              html={htmlContent}
              onNavigateInternal={(internalPath) => {
                const clean = internalPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
                const pageId =
                  clean === '/'
                    ? 'home'
                    : clean === '/about'
                    ? 'about'
                    : clean === '/contact'
                    ? 'contact'
                    : clean === '/shop'
                    ? 'shop'
                    : 'footer-page';
                onNavigatePage(pageId, internalPath);
              }}
            />
          ) : (
            <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
              <p>
                This official information page for <strong>{title}</strong> is published on AR Market BD.
              </p>
              <p className="text-xs text-slate-500">
                Administrators can add or customize formatted details for this page from Admin Dashboard → Marketplace Settings → Footer Legal &amp; Information Links.
              </p>
            </div>
          )}
        </article>
      </div>
    </div>
  );
};
