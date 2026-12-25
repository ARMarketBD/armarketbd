import React, { useEffect, useState } from 'react';
import { Award, ArrowRight } from 'lucide-react';
import { Product } from '../types/marketplace';
import { ProductCard } from './ProductCard';
import { normalizeRawProductToFrontend } from '../utils/productAttributes';
import { cn } from '../lib/utils';
import { Button } from './ui/button';

interface BestProductsProps {
  products: Product[];
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  onSeeMore?: () => void;
  excludedProductIds?: string[];
}

export const BestProducts: React.FC<BestProductsProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  onSeeMore,
  excludedProductIds = [],
}) => {
  const [bestList, setBestList] = useState<Product[]>([]);

  useEffect(() => {
    fetch('/api/products/top-rated')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.products) && data.products.length > 0) {
          setBestList(data.products.map(normalizeRawProductToFrontend));
        } else {
          setBestList(products);
        }
      })
      .catch(() => {
        setBestList(products);
      });
  }, [products]);

  // Mutual Exclusivity: Exclude any product ID that is already present in Trending Products
  const filteredBest = bestList.filter((p) => !excludedProductIds.includes(p.id));

  // Max 8 products on desktop, max 4 on mobile
  const displayProducts = filteredBest.slice(0, 8);

  return (
    <section id="best-products" className="py-8 sm:py-10 bg-card border-b border-border">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex items-center justify-between gap-2 mb-4 sm:mb-8">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center shadow-xs shrink-0">
              <Award className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
            </div>
            <div>
              <div className="hidden md:block text-xs font-bold uppercase tracking-wider text-primary">
                Customer Favorites & Top Vendors
              </div>
              <h2 className="text-lg sm:text-2xl md:text-3xl font-black md:font-bold text-foreground tracking-tight font-display">
                Best Products
              </h2>
            </div>
          </div>

          <Button
            type="button"
            onClick={onSeeMore}
            variant="secondary" size="sm" className={cn(filteredBest.length > 4 ? '' : 'hidden md:inline-flex')}
          >
            <span className="md:hidden">See More</span>
            <span className="hidden md:inline">See More Products</span>
            <ArrowRight data-icon="inline-end" className="sm:w-4 sm:h-4" />
          </Button>
        </div>

        {/* Product Cards Grid: Max 4 on mobile (2x2), Max 8 on desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5 lg:gap-6">
          {displayProducts.map((product, idx) => (
            <div
              key={product.id}
              className={idx >= 4 ? 'hidden md:block' : ''}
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
