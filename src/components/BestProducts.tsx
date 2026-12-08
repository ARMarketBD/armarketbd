import React, { useEffect, useState } from 'react';
import { Award, ArrowRight } from 'lucide-react';
import { Product } from '../types/marketplace';
import { ProductCard } from './ProductCard';
import { normalizeRawProductToFrontend } from '../utils/productAttributes';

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
    <section id="best-products" className="py-8 sm:py-10 bg-white border-b border-slate-100">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex items-center justify-between mb-6 sm:mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center shadow-xs">
              <Award className="w-5 h-5 text-[#008080]" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#008080]">
                Customer Favorites & Top Vendors
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight font-display">
                Best Products
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onSeeMore}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#008080] hover:text-[#006666] bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors cursor-pointer"
          >
            <span>See More Products</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Product Cards Grid: Max 4 on mobile, Max 8 on desktop */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5 lg:gap-6">
          {displayProducts.map((product, idx) => (
            <div
              key={product.id}
              className={idx >= 4 ? 'hidden sm:block' : ''}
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
