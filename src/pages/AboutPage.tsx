import React from 'react';
import { Store } from 'lucide-react';
import { FooterLegalLinkItem } from '../services/brandingService';
import { RichContentRenderer } from '../components/RichContentRenderer';
import { Card } from '../components/ui/card';

interface AboutPageProps {
  customLink?: FooterLegalLinkItem | null;
  onNavigatePage?: (pageId: string, urlPath: string) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ customLink, onNavigatePage }) => {
  const customTitle = customLink?.label?.trim();
  const customContent = customLink?.content?.trim();

  return (
    <div className="py-8 bg-muted/40 min-h-[calc(100vh-200px)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <Card className="block p-8 sm:p-12 gap-0 overflow-visible">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-2xl bg-primary/8 text-primary flex items-center justify-center font-bold text-2xl shadow-xs">
              <Store className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground font-display">
                {customTitle || 'About AR Market BD'}
              </h1>
              <p className="text-xs text-muted-foreground">
                Pioneering Bangladesh & Global Multi-Vendor Commerce Architecture
              </p>
            </div>
          </div>

          {customContent ? (
            <RichContentRenderer
              html={customContent}
              onNavigateInternal={(path) =>
                onNavigatePage?.(path === '/' ? 'home' : 'footer-page', path)
              }
            />
          ) : (
            <div className="prose text-xs sm:text-sm text-muted-foreground space-y-4 leading-relaxed">
              <p>
                <strong>AR Market BD</strong> was founded with a singular mission: to bridge the gap between individual retail consumers, commercial B2B wholesalers, and foreign bonded importers within one transparent, protected, and technologically superior digital ecosystem.
              </p>
              <p>
                Traditional marketplaces force buyers to navigate disjointed platforms or deal with uncertain MOQ requirements and ambiguous customs duties. AR Market BD unifies all three procurement pillars:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-6">
                <div className="p-4 bg-success/6 border border-success/30 rounded-2xl">
                  <div className="text-sm font-bold text-success mb-1">1. Retail Store</div>
                  <p className="text-xs text-success">
                    Zero minimum order quantities, single piece purchases, rapid local dispatch, and 30-day money-back escrow protection.
                  </p>
                </div>

                <div className="p-4 bg-warning/6 border border-warning/30 rounded-2xl">
                  <div className="text-sm font-bold text-warning mb-1">2. Wholesale B2B</div>
                  <p className="text-xs text-warning">
                    Direct factory crate pricing, tiered MOQs, commercial VAT/tax invoices, and consolidated sea/air cargo freight.
                  </p>
                </div>

                <div className="p-4 bg-primary/6 border border-primary/30 rounded-2xl">
                  <div className="text-sm font-bold text-primary mb-1">3. Direct Imports</div>
                  <p className="text-xs text-primary">
                    Pre-cleared customs tariffs, authentic foreign certificates, direct express air freight from Switzerland, Germany, Japan & Korea.
                  </p>
                </div>
              </div>

              <h3 className="text-base font-bold text-foreground pt-4">Our Integrity & Escrow Promise</h3>
              <p>
                Every transaction on AR Market BD is backed by an automated escrow system. Funds are released to vendors and wholesalers only when you inspect and confirm fulfillment specifications.
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
