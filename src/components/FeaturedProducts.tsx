import React, { useState } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import { Product } from '../types/marketplace';
import { ProductCard } from './ProductCard';
import { Button } from './ui/button';

interface FeaturedProductsProps {
  products: Product[];
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
}

export const FeaturedProducts: React.FC<FeaturedProductsProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
}) => {
  const [showAllMobile, setShowAllMobile] = useState(false);
  const featuredItems = products.filter((p) => p.isFeatured === true);

  if (featuredItems.length === 0) {
    return null; // Keep completely hidden if no featured products exist
  }

  return (
    <section id="featured-products" className="py-8 sm:py-10 bg-gradient-to-b from-primary/5 to-transparent border-b border-border scroll-mt-24">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex items-center justify-between gap-2 mb-4 md:block md:text-center md:max-w-2xl md:mx-auto md:mb-10">
          <div>
            <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/8 text-primary text-xs font-bold uppercase tracking-wider mb-2 animate-bounce">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              Promoted Highlights
            </div>
            <h2 className="text-lg md:text-3xl lg:text-4xl font-black md:font-bold text-foreground tracking-tight font-display">
              Featured Products Section
            </h2>
            <p className="hidden md:block text-sm text-muted-foreground mt-2">
              Specially highlighted items verified by our quality assurance team for fast-tracked elite delivery.
            </p>
          </div>

          {featuredItems.length > 4 && !showAllMobile && (
            <Button
              type="button"
              onClick={() => setShowAllMobile(true)}
              variant="secondary" size="sm" className="md:hidden"
            >
              <span>See More</span>
              <ArrowRight data-icon="inline-end" />
            </Button>
          )}
        </div>

        {/* Product Cards Grid: Max 4 on mobile unless See More clicked */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5 lg:gap-6">
          {featuredItems.map((product, idx) => (
            <div
              key={product.id}
              className={!showAllMobile && idx >= 4 ? 'hidden md:block' : ''}
            >
              <ProductCard
                product={product}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onToggleWishlist={onToggleWishlist}
                isWishlisted={wishlistIds.includes(product.id)}
                onQuickView={onQuickView}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
