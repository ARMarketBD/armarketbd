import React, { useState, useEffect } from 'react';
import { HeroSlider } from '../components/HeroSlider';
import { PopularCategories } from '../components/PopularCategories';
import { SpecialOfferSection } from '../components/SpecialOfferSection';
import { TrendingProducts } from '../components/TrendingProducts';
import { BestProducts } from '../components/BestProducts';
import { FeaturedProducts } from '../components/FeaturedProducts';
import { PopularBrands } from '../components/PopularBrands';
import { ProductSegments } from '../components/ProductSegments';
import { FeaturedSellers } from '../components/FeaturedSellers';
import { SobaiAIDrawer } from '../components/SobaiAIDrawer';
import { Product, MarketFeedPost, Seller } from '../types/marketplace';

interface HomePageProps {
  products: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
  onNavigatePage: (page: string, urlPath?: string) => void;
  onSelectCategory: (categoryName: string) => void;
  onSelectBrand: (brandName: string) => void;
  onOpenCategoriesModal: () => void;
  onOpenBrandsModal: () => void;
  onJoinDiscussion?: () => void;
  onViewPost?: (post: MarketFeedPost) => void;
  onVisitSeller: (seller: Seller) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
  onNavigatePage,
  onSelectCategory,
  onSelectBrand,
  onOpenCategoriesModal,
  onOpenBrandsModal,
  onJoinDiscussion,
  onViewPost,
  onVisitSeller,
}) => {
  const [isAIAssistantOpen, setIsAIAssistantOpen] = useState(false);
  const [trendingIds, setTrendingIds] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/products/trending')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.products)) {
          setTrendingIds(data.products.slice(0, 8).map((p: Product) => p.id));
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="w-full max-w-full">
      {/* 1. HERO SECTION & 5-COLUMN TRUST BADGES */}
      <HeroSlider
        onShopNow={() => onNavigatePage('shop', '/shop')}
        onExploreWholesale={() => onNavigatePage('wholesale', '/wholesale')}
        onExploreImports={() => onNavigatePage('import', '/import')}
        onOpenAIAssistant={() => setIsAIAssistantOpen(true)}
      />

      {/* 2. SHOP BY CATEGORY GRID SECTION */}
      <PopularCategories
        onSelectCategory={(catName) => {
          onSelectCategory(catName);
          onNavigatePage('shop', '/shop');
        }}
        onBrowseAllCategories={() => onNavigatePage('categories', '/categories')}
      />

      {/* 3. SPECIAL OFFER & MEGA DEAL BANNER */}
      <SpecialOfferSection
        allProducts={products}
        onNavigateToOffer={(offerId) => {
          onNavigatePage('special-offer-detail', `/special-offers/${offerId}`);
        }}
        onShopNow={(targetSegment) => {
          if (targetSegment === 'wholesale') onNavigatePage('wholesale', '/wholesale');
          else if (targetSegment === 'import') onNavigatePage('import', '/import');
          else if (targetSegment === 'retail') onNavigatePage('retail', '/retail');
          else onNavigatePage('shop', '/shop');
        }}
        onAddToCart={onAddToCart}
        onQuickView={onQuickView}
      />

      {/* 4. TRENDING PRODUCTS */}
      <TrendingProducts
        products={products}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={onToggleWishlist}
        wishlistIds={wishlistIds}
        onQuickView={onQuickView}
        onSeeMore={() => onNavigatePage('trending-products', '/trending-products')}
      />

      {/* FEATURED PRODUCTS SECTION */}
      <FeaturedProducts
        products={products}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={onToggleWishlist}
        wishlistIds={wishlistIds}
        onQuickView={onQuickView}
      />

      {/* 5. BEST PRODUCTS SECTION (Mutual Exclusivity: excludes trendingIds) */}
      <BestProducts
        products={products}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={onToggleWishlist}
        wishlistIds={wishlistIds}
        onQuickView={onQuickView}
        onSeeMore={() => onNavigatePage('best-products', '/best-products')}
        excludedProductIds={trendingIds}
      />

      {/* 6. POPULAR BRANDS */}
      <PopularBrands
        onSelectBrand={(brandName) => {
          onSelectBrand(brandName);
          onNavigatePage('shop', '/shop');
        }}
        onBrowseAllBrands={onOpenBrandsModal}
      />

      {/* 7. PRODUCT SEGMENTS */}
      <ProductSegments
        products={products}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={onToggleWishlist}
        wishlistIds={wishlistIds}
        onQuickView={onQuickView}
        onNavigateFile={(filename) => {
          if (filename.includes('retail')) onNavigatePage('retail', '/retail');
          else if (filename.includes('wholesale')) onNavigatePage('wholesale', '/wholesale');
          else if (filename.includes('import')) onNavigatePage('import', '/import');
        }}
      />

      {/* 8. FEATURED SELLERS */}
      <FeaturedSellers
        onVisitSeller={onVisitSeller}
        onViewProfile={(seller) =>
          onNavigatePage('user-profile', `/profile/${encodeURIComponent(seller.id)}`)
        }
        onBrowseAllSellers={() => onNavigatePage('sellers', '/sellers')}
      />

      {/* SOB AI SHOPPING ASSISTANT DRAWER */}
      <SobaiAIDrawer
        isOpen={isAIAssistantOpen}
        onClose={() => setIsAIAssistantOpen(false)}
        onNavigateShop={(cat) => {
          setIsAIAssistantOpen(false);
          if (cat) onSelectCategory(cat);
          onNavigatePage('shop', '/shop');
        }}
      />
    </div>
  );
};
