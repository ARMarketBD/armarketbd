import React from 'react';
import { ShoppingBag, Package, Globe, ArrowRight } from 'lucide-react';
import { Product } from '../types/marketplace';
import { ProductCard } from './ProductCard';

interface ProductSegmentsProps {
  products: Product[];
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  onNavigateFile: (filename: string) => void;
}

export const ProductSegments: React.FC<ProductSegmentsProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  onNavigateFile,
}) => {
  const retailProducts = products.filter((p) => p.segment === 'retail');
  const wholesaleProducts = products.filter((p) => p.segment === 'wholesale');
  const importProducts = products.filter((p) => p.segment === 'import');

  return (
    <div className="space-y-10 py-8 sm:py-10">
      {/* 1. RETAIL PRODUCTS SECTION */}
      <section id="retail-section" className="scroll-mt-24">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="flex items-center justify-between gap-2 sm:gap-4 pb-3 sm:pb-4 mb-4 sm:mb-6 border-b-2 border-primary/20">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-success/8 text-success flex items-center justify-center shrink-0 border border-success/30">
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-success" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-2xl font-black sm:font-bold text-foreground tracking-tight font-display leading-snug">
                  Retail Products Section
                </h2>
              </div>
            </div>

            {/* 'See More' (mobile when >4) / 'View All' (desktop) Link to retail.php */}
            <a
              href="retail.php"
              onClick={(e) => {
                e.preventDefault();
                onNavigateFile('retail.php');
              }}
              className={`${
                retailProducts.length > 4 ? 'inline-flex' : 'hidden md:inline-flex'
              } items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-bold text-primary-foreground bg-primary hover:bg-primary/90 rounded-xl shadow-xs transition-all cursor-pointer shrink-0 group`}
            >
              <span className="md:hidden">See More</span>
              <span className="hidden md:inline">View All Retail</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </a>
          </div>

          {/* Retail Products Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
            {retailProducts.slice(0, 4).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onToggleWishlist={onToggleWishlist}
                isWishlisted={wishlistIds.includes(product.id)}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 2. WHOLESALE PRODUCTS SECTION */}
      <section id="wholesale-section" className="scroll-mt-24 py-8 bg-muted border-y border-border">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="flex items-center justify-between gap-2 sm:gap-4 pb-3 sm:pb-4 mb-4 sm:mb-6 border-b-2 border-warning/20">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-warning/8 text-warning flex items-center justify-center shrink-0 border border-warning/30">
                <Package className="w-4 h-4 sm:w-5 sm:h-5 text-warning" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-2xl font-black sm:font-bold text-foreground tracking-tight font-display leading-snug">
                  Wholesale Products Section
                </h2>
              </div>
            </div>

            {/* 'See More' (mobile when >4) / 'View All' (desktop) Link to wholesale.php */}
            <a
              href="wholesale.php"
              onClick={(e) => {
                e.preventDefault();
                onNavigateFile('wholesale.php');
              }}
              className={`${
                wholesaleProducts.length > 4 ? 'inline-flex' : 'hidden md:inline-flex'
              } items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-bold text-primary-foreground bg-primary hover:bg-primary/90 rounded-xl shadow-xs transition-all cursor-pointer shrink-0 group`}
            >
              <span className="md:hidden">See More</span>
              <span className="hidden md:inline">View All Wholesale</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </a>
          </div>

          {/* Wholesale Products Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
            {wholesaleProducts.slice(0, 4).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onToggleWishlist={onToggleWishlist}
                isWishlisted={wishlistIds.includes(product.id)}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 3. IMPORT PRODUCTS SECTION */}
      <section id="import-section" className="scroll-mt-24">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="flex items-center justify-between gap-2 sm:gap-4 pb-3 sm:pb-4 mb-4 sm:mb-6 border-b-2 border-primary/30">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center shrink-0 border border-primary/30">
                <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-2xl font-black sm:font-bold text-foreground tracking-tight font-display leading-snug">
                  Import Products Section
                </h2>
              </div>
            </div>

            {/* 'See More' (mobile when >4) / 'View All' (desktop) Link to import.php */}
            <a
              href="import.php"
              onClick={(e) => {
                e.preventDefault();
                onNavigateFile('import.php');
              }}
              className={`${
                importProducts.length > 4 ? 'inline-flex' : 'hidden md:inline-flex'
              } items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-bold text-primary-foreground bg-primary hover:bg-primary/90 rounded-xl shadow-xs transition-all cursor-pointer shrink-0 group`}
            >
              <span className="md:hidden">See More</span>
              <span className="hidden md:inline">View All Imports</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </a>
          </div>

          {/* Import Products Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
            {importProducts.slice(0, 4).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onToggleWishlist={onToggleWishlist}
                isWishlisted={wishlistIds.includes(product.id)}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
