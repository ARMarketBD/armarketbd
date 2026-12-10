// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { OptimizedImage } from '../../src/components/OptimizedImage';
import { SpecialOfferSection } from '../../src/components/SpecialOfferSection';
import { PopularCategories } from '../../src/components/PopularCategories';
import { Product } from '../../src/types/marketplace';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('OptimizedImage component behavior', () => {
  it('builds responsive srcSet and lazy loading for /uploads/* raster images without modifying className', () => {
    const { container } = render(
      <OptimizedImage
        src="/uploads/products/shirt.png"
        alt="Cotton Shirt"
        className="w-full h-full object-cover aspect-square"
      />
    );
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('src')).toBe('/uploads/products/shirt.png');
    expect(img?.getAttribute('class')).toBe('w-full h-full object-cover aspect-square');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(img?.getAttribute('decoding')).toBe('async');
    const srcSet = img?.getAttribute('srcset') || '';
    expect(srcSet).toContain('/uploads/products/shirt.png?w=320 320w');
    expect(srcSet).toContain('/uploads/products/shirt.png?w=640 640w');
    expect(srcSet).toContain('/uploads/products/shirt.png?w=960 960w');
    expect(srcSet).toContain('/uploads/products/shirt.png?w=1280 1280w');
  });

  it('sets eager loading when priority is true', () => {
    const { container } = render(
      <OptimizedImage src="/uploads/banners/hero.jpg" alt="Hero Banner" priority />
    );
    const img = container.querySelector('img');
    expect(img?.getAttribute('loading')).toBe('eager');
    expect(img?.getAttribute('decoding')).toBe('async');
  });

  it('never builds responsive srcSet for KYC documents, SVGs, or external URLs', () => {
    const kyc = render(<OptimizedImage src="/uploads/kyc/nid-front.png" alt="NID" />);
    const svg = render(<OptimizedImage src="/uploads/brands/logo.svg" alt="Brand" />);
    const ext = render(<OptimizedImage src="https://example.com/photo.jpg" alt="External" />);

    expect(kyc.container.querySelector('img')?.getAttribute('srcset')).toBeNull();
    expect(svg.container.querySelector('img')?.getAttribute('srcset')).toBeNull();
    expect(ext.container.querySelector('img')?.getAttribute('srcset')).toBeNull();
  });

  it('returns null and logs no React empty-src errors when src is empty, whitespace, or undefined', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const emptyRes = render(<OptimizedImage src="" alt="Empty" />);
    const spaceRes = render(<OptimizedImage src="   " alt="Whitespace" />);
    const undefRes = render(<OptimizedImage src={undefined} alt="Undefined" />);

    expect(emptyRes.container.querySelector('img')).toBeNull();
    expect(spaceRes.container.querySelector('img')).toBeNull();
    expect(undefRes.container.querySelector('img')).toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('renders SpecialOfferSection and PopularCategories with empty image URLs without emitting React src="" errors', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const mockProducts: Product[] = [
      {
        id: 'p-empty-1',
        title: 'No Image Deal Item',
        category: 'Electronics',
        price: 1200,
        originalPrice: 1800,
        rating: 4.8,
        reviewsCount: 12,
        image: '',
        segment: 'retail',
        moq: 1,
        stock: 15,
        inStock: true,
        description: 'Deal item without image',
        seller: {
          id: 'seller-1',
          name: 'Test Store',
          badge: 'Verified',
          verified: true,
        },
        specialOfferId: 'offer-empty-1',
      },
    ];

    const offerRender = render(
      <SpecialOfferSection
        onShopNow={() => {}}
        onAddToCart={() => {}}
        onQuickView={() => {}}
        customBanners={[
          {
            id: 'offer-empty-1',
            tag: 'FLASH DEAL',
            title: 'Empty Banner Offer',
            subtitle: 'Test banner without image',
            image: '',
            ctaText: 'Shop',
            status: 'active',
          },
        ]}
        allProducts={mockProducts}
      />
    );

    const catRender = render(
      <PopularCategories
        onSelectCategory={() => {}}
        onBrowseAllCategories={() => {}}
      />
    );

    const emptyImgsInOffer = Array.from(offerRender.container.querySelectorAll('img')).filter(
      (img) => !img.getAttribute('src')?.trim()
    );
    const emptyImgsInCats = Array.from(catRender.container.querySelectorAll('img')).filter(
      (img) => !img.getAttribute('src')?.trim()
    );

    expect(emptyImgsInOffer).toHaveLength(0);
    expect(emptyImgsInCats).toHaveLength(0);

    const emptySrcErrors = errorSpy.mock.calls.filter((call) =>
      call.some((arg) => typeof arg === 'string' && arg.includes('empty string'))
    );
    expect(emptySrcErrors).toHaveLength(0);
  });
});
