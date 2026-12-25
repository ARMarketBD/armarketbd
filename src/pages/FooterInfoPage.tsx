import React from 'react';
import { ArrowLeft, FileText } from 'lucide-react';
import { FooterLegalLinkItem } from '../services/brandingService';
import { RichContentRenderer } from '../components/RichContentRenderer';
import { Button } from '../components/ui/button';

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
    <div className="py-8 bg-muted/40 min-h-[calc(100vh-200px)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-4">
          <Button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            variant="ghost" size="sm"
          >
            <ArrowLeft data-icon="inline-start" />
            <span>Back to AR Market BD</span>
          </Button>
        </div>

        <article className="bg-card rounded-3xl border border-border p-8 sm:p-12 shadow-xs space-y-6">
          <div className="flex items-center gap-3.5 pb-6 border-b border-border">
            <div className="w-12 h-12 rounded-2xl bg-primary/8 text-primary flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6 text-primary" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground font-display break-words">
                {title}
              </h1>
              <p className="text-xs text-muted-foreground mt-1">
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
            <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
              <p>
                This official information page for <strong>{title}</strong> is published on AR Market BD.
              </p>
              <p className="text-xs text-muted-foreground">
                Administrators can add or customize formatted details for this page from Admin Dashboard → Marketplace Settings → Footer Legal &amp; Information Links.
              </p>
            </div>
          )}
        </article>
      </div>
    </div>
  );
};
