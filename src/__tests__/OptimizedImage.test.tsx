// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { OptimizedImage } from '../components/OptimizedImage';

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
});
