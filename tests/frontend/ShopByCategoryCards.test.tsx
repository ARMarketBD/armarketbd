// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { PopularCategories } from '../../src/components/PopularCategories';

describe('Shop by Category - Redesigned Right-Side Category Cards', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps the left slider untouched and renders all 11 redesigned right-side category cards with preserved outline icons, pill count badges, and #008080 circular arrow buttons', () => {
    const onSelectCategory = vi.fn();
    const onBrowseAllCategories = vi.fn();

    render(
      <PopularCategories
        onSelectCategory={onSelectCategory}
        onBrowseAllCategories={onBrowseAllCategories}
        activeCategory="Electronics & Tech"
      />
    );

    // 1. Left slider remains compact & intact
    expect(screen.getAllByText('Find what you need, all in one place.').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Browse All').length).toBeGreaterThanOrEqual(2);

    // 2. Right desktop 2-row category grid preserves exact 11 categories & order
    const desktopGrid = screen.getByTestId('desktop-categories-grid');
    expect(desktopGrid.className).toContain('md:col-span-8');
    expect(desktopGrid.className).toContain('sm:grid-cols-6');

    const buttons = within(desktopGrid).getAllByRole('button');
    expect(buttons).toHaveLength(11);

    const expectedNames = [
      'Fashion',
      'Electronics',
      'Home & Living',
      'Beauty & Health',
      'Sports',
      'Toys & Games',
      'Books & Stationery',
      'Automotive',
      'Groceries',
      'Tools & Hardware',
      'More',
    ];
    const renderedNames = buttons.map((btn) => btn.querySelector('h3')?.textContent?.trim());
    expect(renderedNames).toEqual(expectedNames);

    // 3. No replacement <img> thumbnails inside category cards (only small outline Lucide icons + decorative wave SVG)
    buttons.forEach((btn) => {
      expect(btn.querySelectorAll('img')).toHaveLength(0);
      expect(btn.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
      expect(btn.className).toContain('rounded-2xl');
      expect(btn.innerHTML).toContain('data-slot="badge"');
      expect(btn.innerHTML).toContain('bg-primary');
    });

    // 4. Existing product count values preserved cleanly inside pill badges
    expect(within(buttons[0]).getByText('12k+ products')).toBeTruthy();
    expect(within(buttons[3]).getByText('6k+ products')).toBeTruthy();
    expect(within(buttons[10]).getByText('10+ categories')).toBeTruthy();

    // 5. Active state highlighted cleanly on Electronics & Tech
    expect(buttons[1].className).toContain('border-primary');

    // 6. Click handlers remain intact
    fireEvent.click(buttons[0]);
    expect(onSelectCategory).toHaveBeenCalledWith('Fashion & Apparel');

    fireEvent.click(buttons[10]);
    expect(onBrowseAllCategories).toHaveBeenCalledTimes(1);
  });

  it('renders mobile category cards with unified wave styling inside horizontal track', () => {
    const onSelectCategory = vi.fn();
    render(
      <PopularCategories
        onSelectCategory={onSelectCategory}
        onBrowseAllCategories={vi.fn()}
      />
    );

    const mobileTrack = screen.getByTestId('mobile-categories-track');
    const mobileButtons = within(mobileTrack).getAllByRole('button');
    expect(mobileButtons).toHaveLength(8);
    mobileButtons.forEach((btn) => {
      expect(btn.querySelectorAll('img')).toHaveLength(0);
      expect(btn.innerHTML).toContain('data-slot="badge"');
      expect(btn.innerHTML).toContain('bg-primary');
    });

    fireEvent.click(mobileButtons[0]);
    expect(onSelectCategory).toHaveBeenCalledWith('Fashion & Apparel');
  });
});
