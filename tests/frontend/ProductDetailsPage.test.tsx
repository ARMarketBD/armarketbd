// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ProductDetailsPage } from '../../src/pages/ProductDetailsPage';
import { Product } from '../../src/types/marketplace';

const retailProduct: Product = {
  id: 'prod_cam_1',
  title: 'Indoor PTZ Smart WiFi Camera',
  segment: 'retail',
  category: 'Electronics',
  price: 2000,
  originalPrice: 2800,
  rating: 4.5,
  reviewsCount: 124,
  image: '/uploads/cam-1.png',
  images: ['/uploads/cam-1.png', '/uploads/cam-2.png', '/uploads/cam-3.png'],
  seller: {
    id: 'sel_1',
    name: 'TechZone BD',
    badge: 'Verified Mall',
    verified: true,
    location: 'Dhaka',
  },
  inStock: true,
  stock: 50,
  description: 'This Indoor PTZ Smart WiFi Camera is perfect for home, office and shop security.',
  weight_kg: 0.6,
};

const wholesaleProduct: Product = {
  ...retailProduct,
  id: 'prod_ws_1',
  title: 'Bulk Industrial WiFi Security Camera Pack',
  segment: 'wholesale',
  price: 1500,
  originalPrice: 2000,
  moq: 10,
};

const importProduct: Product = {
  ...retailProduct,
  id: 'prod_imp_1',
  title: 'Direct Shenzhen 4K PTZ Camera',
  segment: 'import',
  originCountry: 'China',
  price: 3200,
  originalPrice: 4000,
  bd_import_cost: 350,
};

const relatedPool: Product[] = [
  retailProduct,
  { ...retailProduct, id: 'rel_1', title: 'Wireless Earbuds Pro', price: 1500, originalPrice: 1980, rating: 4.6, reviewsCount: 98 },
  { ...retailProduct, id: 'rel_2', title: 'Smart Watch Series 8', price: 3500, originalPrice: 4999, rating: 4.7, reviewsCount: 120 },
  { ...retailProduct, id: 'rel_3', title: '10000mAh Power Bank', price: 1200, originalPrice: 1800, rating: 4.5, reviewsCount: 87 },
  { ...retailProduct, id: 'rel_4', title: 'Bluetooth Speaker', price: 1800, originalPrice: 2250, rating: 4.5, reviewsCount: 72 },
  { ...retailProduct, id: 'rel_5', title: 'LED Ring Light', price: 1700, originalPrice: 2250, rating: 4.5, reviewsCount: 84 },
];

describe('ProductDetailsPage Reference UI & Business Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/reviews')) {
        return new Response(JSON.stringify({ success: true, reviews: [] }), { status: 200 });
      }
      if (url.includes('/api/user/reviews/eligibility')) {
        return new Response(JSON.stringify({ success: false, isEligible: false }), { status: 401 });
      }
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify({ error: 'Not logged in' }), { status: 401 });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Retail product with Add to Cart, Buy Now, 4 highlight cards, promo banner, 4 tabs, review summary, and Homepage-sized related products', () => {
    const onAddToCart = vi.fn();
    const onBuyNow = vi.fn();
    const onToggleWishlist = vi.fn();
    const onNavigatePage = vi.fn();

    render(
      <ProductDetailsPage
        productId="prod_cam_1"
        allProducts={relatedPool}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={onToggleWishlist}
        wishlistIds={[]}
        onNavigatePage={onNavigatePage}
        onShowToast={vi.fn()}
      />
    );

    // Core gallery & pricing badges
    expect(screen.getByText('In Stock')).toBeTruthy();
    expect(screen.getByText('Hover to Zoom')).toBeTruthy();
    expect(screen.getByText('৳2,000')).toBeTruthy();
    expect(screen.getByText('৳2,800')).toBeTruthy();
    expect(screen.getAllByText('29% OFF').length).toBeGreaterThan(0);

    // Decorative side accents & bottom curved wave remain non-blocking, and main container uses wider layout
    const sideAccents = screen.getByTestId('pdp-side-accents');
    const bottomWave = screen.getByTestId('pdp-bottom-wave');
    const mainContainer = screen.getByTestId('pdp-main-container');
    const thumbRail = screen.getByTestId('pdp-thumbnail-rail');
    const mainCanvas = screen.getByTestId('pdp-main-canvas');
    const mainImg = mainCanvas.querySelector('img');
    expect(sideAccents.className).toContain('pointer-events-none');
    expect(bottomWave.className).toContain('pointer-events-none');
    expect(bottomWave.querySelector('svg')).toBeTruthy();
    expect(mainContainer.className).toContain('max-w-[1660px]');
    expect(thumbRail.className).toContain('w-[94px]');
    expect(mainCanvas.className).toContain('p-0');
    expect(mainImg?.className).toContain('w-full h-full object-cover');

    // Retail CTA buttons: Add to Cart + Buy Now (no Pay Advance)
    const addToCartBtn = screen.getByRole('button', { name: /Add to Cart/i });
    const buyNowBtn = screen.getByRole('button', { name: /Buy Now/i });
    expect(addToCartBtn).toBeTruthy();
    expect(buyNowBtn).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Pay Advance/i })).toBeNull();

    // Right column 4 highlights & Smart Choice Better Life promo banner
    expect(screen.getByText('100% Original Product')).toBeTruthy();
    expect(screen.getByText('Fast Delivery')).toBeTruthy();
    expect(screen.getByText('Cash on Delivery')).toBeTruthy();
    expect(screen.getByText('Secure Payment')).toBeTruthy();
    expect(screen.getByText(/Smart Choice/i)).toBeTruthy();
    expect(screen.getByText(/Better Life/i)).toBeTruthy();

    // 4 Tabs + Rating Summary Card
    expect(screen.getByRole('button', { name: 'Product Details' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Specifications' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Customer Reviews/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'FAQs' })).toBeTruthy();
    expect(screen.getByText('View All Reviews')).toBeTruthy();
    expect(screen.getByText('5 Star')).toBeTruthy();

    // Related products rendered in 4-column Homepage-sized grid with square full-box images
    expect(screen.getByText('Related Products')).toBeTruthy();
    expect(screen.getByText('Wireless Earbuds Pro')).toBeTruthy();
    expect(screen.getByText('Bluetooth Speaker')).toBeTruthy();
    const relatedGrid = screen.getByTestId('pdp-related-grid');
    const relatedImageBoxes = screen.getAllByTestId('pdp-related-image-box');
    expect(relatedGrid.className).toContain('lg:grid-cols-4');
    expect(relatedImageBoxes.length).toBe(4);
    expect(relatedImageBoxes[0].className).toContain('aspect-square');
    expect(relatedImageBoxes[0].querySelector('img')?.className).toContain('w-full h-full object-cover');

    // Quantity increment & button callbacks
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(addToCartBtn);
    expect(onAddToCart).toHaveBeenCalledWith(retailProduct, 2);

    fireEvent.click(buyNowBtn);
    expect(onBuyNow).toHaveBeenCalledWith(retailProduct, 2);

    // Scrolling down must NOT render an extra fixed/sticky bottom action bar
    Object.defineProperty(window, 'scrollY', { value: 900, configurable: true });
    fireEvent.scroll(window);
    expect(document.querySelector('.fixed.bottom-0')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Add to Cart/i })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Buy Now/i })).toHaveLength(1);
  });

  it('renders Wholesale product with Pay Advance and Add to Cart (enforcing MOQ and 20% advance)', () => {
    const onAddToCart = vi.fn();
    const onBuyNow = vi.fn();

    render(
      <ProductDetailsPage
        productId="prod_ws_1"
        allProducts={[wholesaleProduct]}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onNavigatePage={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    const addToCartBtn = screen.getByRole('button', { name: /Add to Cart/i });
    const payAdvanceBtn = screen.getByRole('button', { name: /Pay Advance/i });
    expect(addToCartBtn).toBeTruthy();
    expect(payAdvanceBtn).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Buy Now/i })).toBeNull();

    // 10 * 1500 = 15,000 -> 20% advance = 3,000
    expect(screen.getByText('৳3,000')).toBeTruthy();
    fireEvent.click(payAdvanceBtn);
    expect(onBuyNow).toHaveBeenCalledWith(wholesaleProduct, 10);
  });

  it('renders Import product with Pay Advance and Add to Cart and supports Specifications / FAQs tabs', () => {
    const onBuyNow = vi.fn();

    render(
      <ProductDetailsPage
        productId="prod_imp_1"
        allProducts={[importProduct]}
        onAddToCart={vi.fn()}
        onBuyNow={onBuyNow}
        onToggleWishlist={vi.fn()}
        wishlistIds={['prod_imp_1']}
        onNavigatePage={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Pay Advance/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add to Cart/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Buy Now/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Specifications' }));
    expect(screen.getByText('Customs & Port Cost')).toBeTruthy();
    expect(screen.getByText('৳350')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'FAQs' }));
    expect(screen.getByText('Is this product 100% original and quality-verified?')).toBeTruthy();
  });

  it('hides Attribute section completely when no Color or Size is configured or attributesEnabled is false', () => {
    render(
      <ProductDetailsPage
        productId="prod_no_attr"
        allProducts={[
          {
            ...retailProduct,
            id: 'prod_no_attr',
            attributesEnabled: false,
            colors: [{ name: 'Red', hex: '#DC2626' }],
            sizes: ['L'],
          },
        ]}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onNavigatePage={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    expect(screen.queryByTestId('pdp-attributes-section')).toBeNull();
    expect(screen.queryByTestId('pdp-color-row')).toBeNull();
    expect(screen.queryByTestId('pdp-size-row')).toBeNull();
  });

  it('renders Color first then Size when both are configured, requires buyer selection first, and passes selected attributes', () => {
    const onAddToCart = vi.fn();
    const onBuyNow = vi.fn();
    const onShowToast = vi.fn();
    const attrProduct: Product = {
      ...retailProduct,
      id: 'prod_both_attr',
      attributesEnabled: true,
      colors: [
        { name: 'Midnight Black', hex: '#0F172A' },
        { name: 'Emerald Teal', hex: '#008080' },
      ],
      sizes: ['M', 'L'],
    };

    render(
      <ProductDetailsPage
        productId="prod_both_attr"
        allProducts={[attrProduct]}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onNavigatePage={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    const section = screen.getByTestId('pdp-attributes-section');
    const colorRow = screen.getByTestId('pdp-color-row');
    const sizeRow = screen.getByTestId('pdp-size-row');
    expect(section).toBeTruthy();
    expect(colorRow.compareDocumentPosition(sizeRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Nothing pre-selected
    expect(screen.getByText('Select a color')).toBeTruthy();
    expect(screen.getByText('Select a size')).toBeTruthy();

    // Clicking Add to Cart without picking options must block & warn
    fireEvent.click(screen.getByRole('button', { name: /Add to Cart/i }));
    expect(onAddToCart).not.toHaveBeenCalled();
    expect(onShowToast).toHaveBeenCalledWith('Please select a Color and Size first.');

    // Pick Color only -> still requires Size
    fireEvent.click(screen.getByRole('button', { name: 'Select color Midnight Black' }));
    fireEvent.click(screen.getByRole('button', { name: /Buy Now/i }));
    expect(onBuyNow).not.toHaveBeenCalled();
    expect(onShowToast).toHaveBeenCalledWith('Please select a Size first.');

    // Pick Size -> allows Add to Cart & Buy Now with both attributes
    fireEvent.click(screen.getByRole('button', { name: 'Select size L' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to Cart/i }));
    expect(onAddToCart).toHaveBeenCalledWith(attrProduct, 1, {
      selectedColor: 'Midnight Black',
      selectedSize: 'L',
    });

    fireEvent.click(screen.getByRole('button', { name: /Buy Now/i }));
    expect(onBuyNow).toHaveBeenCalledWith(attrProduct, 1, {
      selectedColor: 'Midnight Black',
      selectedSize: 'L',
    });
  });

  it('renders only Size directly in the attribute slot when seller configured Size without Color', () => {
    const onAddToCart = vi.fn();
    const onShowToast = vi.fn();
    const sizeOnlyProduct: Product = {
      ...retailProduct,
      id: 'prod_size_only',
      attributesEnabled: true,
      colors: [],
      sizes: ['41', '42'],
    };

    render(
      <ProductDetailsPage
        productId="prod_size_only"
        allProducts={[sizeOnlyProduct]}
        onAddToCart={onAddToCart}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onNavigatePage={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    expect(screen.getByTestId('pdp-attributes-section')).toBeTruthy();
    expect(screen.queryByTestId('pdp-color-row')).toBeNull();
    expect(screen.getByTestId('pdp-size-row')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Add to Cart/i }));
    expect(onAddToCart).not.toHaveBeenCalled();
    expect(onShowToast).toHaveBeenCalledWith('Please select a Size first.');

    fireEvent.click(screen.getByRole('button', { name: 'Select size 42' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to Cart/i }));
    expect(onAddToCart).toHaveBeenCalledWith(sizeOnlyProduct, 1, {
      selectedSize: '42',
    });
  });

  it('renders only Color when seller configured Color without Size', () => {
    const onBuyNow = vi.fn();
    const onShowToast = vi.fn();
    const colorOnlyProduct: Product = {
      ...retailProduct,
      id: 'prod_color_only',
      attributesEnabled: true,
      colors: [{ name: 'Crimson Red', hex: '#DC2626' }],
      sizes: [],
    };

    render(
      <ProductDetailsPage
        productId="prod_color_only"
        allProducts={[colorOnlyProduct]}
        onAddToCart={vi.fn()}
        onBuyNow={onBuyNow}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onNavigatePage={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    expect(screen.getByTestId('pdp-attributes-section')).toBeTruthy();
    expect(screen.getByTestId('pdp-color-row')).toBeTruthy();
    expect(screen.queryByTestId('pdp-size-row')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Buy Now/i }));
    expect(onBuyNow).not.toHaveBeenCalled();
    expect(onShowToast).toHaveBeenCalledWith('Please select a Color first.');

    fireEvent.click(screen.getByRole('button', { name: 'Select color Crimson Red' }));
    fireEvent.click(screen.getByRole('button', { name: /Buy Now/i }));
    expect(onBuyNow).toHaveBeenCalledWith(colorOnlyProduct, 1, {
      selectedColor: 'Crimson Red',
    });
  });

  it('renders all 26+ Colors and 26+ Sizes without skipping any and supports horizontal wheel scrolling', () => {
    const onAddToCart = vi.fn();
    const manyColors = Array.from({ length: 26 }, (_, idx) => ({
      name: `Shade ${idx + 1}`,
      hex: `#${String((idx * 9 + 16) % 90 + 10)}${String((idx * 7 + 22) % 90 + 10)}80`,
    }));
    const manySizes = Array.from({ length: 26 }, (_, idx) => `SZ-${idx + 1}`);

    const manyAttrProduct: Product = {
      ...retailProduct,
      id: 'prod_many_attr',
      attributesEnabled: true,
      colors: manyColors,
      sizes: manySizes,
    };

    render(
      <ProductDetailsPage
        productId="prod_many_attr"
        allProducts={[manyAttrProduct]}
        onAddToCart={onAddToCart}
        onBuyNow={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onNavigatePage={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    const colorScroll = screen.getByTestId('pdp-color-scroll');
    const sizeScroll = screen.getByTestId('pdp-size-scroll');

    expect(colorScroll.className).toContain('overflow-x-auto');
    expect(colorScroll.className).toContain('flex-nowrap');
    expect(colorScroll.className).toContain('custom-scrollbar');
    expect(sizeScroll.className).toContain('overflow-x-auto');
    expect(sizeScroll.className).toContain('flex-nowrap');
    expect(sizeScroll.className).toContain('custom-scrollbar');

    // Every single one of the 26 colors & 26 sizes must be rendered
    for (const c of manyColors) {
      expect(screen.getByRole('button', { name: `Select color ${c.name}` })).toBeTruthy();
    }
    for (const sz of manySizes) {
      expect(screen.getByRole('button', { name: `Select size ${sz}` })).toBeTruthy();
    }

    // Mock overflowing container dimensions and verify vertical wheel translates to horizontal scrollLeft
    Object.defineProperty(colorScroll, 'scrollWidth', { value: 900, configurable: true });
    Object.defineProperty(colorScroll, 'clientWidth', { value: 300, configurable: true });
    colorScroll.scrollLeft = 0;

    fireEvent.wheel(colorScroll, { deltaY: 140 });
    expect(colorScroll.scrollLeft).toBe(140);

    Object.defineProperty(sizeScroll, 'scrollWidth', { value: 900, configurable: true });
    Object.defineProperty(sizeScroll, 'clientWidth', { value: 300, configurable: true });
    sizeScroll.scrollLeft = 0;

    fireEvent.wheel(sizeScroll, { deltaY: 110 });
    expect(sizeScroll.scrollLeft).toBe(110);

    // Selecting the 26th Color and 26th Size works cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Select color Shade 26' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select size SZ-26' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to Cart/i }));

    expect(onAddToCart).toHaveBeenCalledWith(manyAttrProduct, 1, {
      selectedColor: 'Shade 26',
      selectedSize: 'SZ-26',
    });
  });
});

