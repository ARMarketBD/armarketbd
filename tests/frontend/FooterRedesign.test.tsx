// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Footer } from '../../src/components/Footer';

describe('AR Market BD Redesigned Deep Teal Wave Footer', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders all 4 exact Service Benefits, 6 content columns, deep teal theme, and working navigation routes', () => {
    const onNavigatePage = vi.fn();
    render(<Footer onNavigatePage={onNavigatePage} />);

    const footer = document.getElementById('footer')!;
    expect(footer).toBeTruthy();
    expect(footer.className).not.toContain('bg-[#111827]');

    // 1. Exact 4 Service Benefits
    expect(screen.getByText('Worldwide Delivery')).toBeTruthy();
    expect(screen.getByText('Air express & bonded sea freight')).toBeTruthy();
    expect(screen.getByText('Buyer Protection Escrow')).toBeTruthy();
    expect(screen.getByText('Funds released only after inspection')).toBeTruthy();
    expect(screen.getByText('Secure Multi-Currency')).toBeTruthy();
    expect(screen.getByText('Cards, bKash, wire & LC terms')).toBeTruthy();
    expect(screen.getByText('24/7 Trade Support')).toBeTruthy();
    expect(screen.getByText('Dedicated dispute & logistics team')).toBeTruthy();

    // 2. All 6 Column Headings & Brand Description
    expect(screen.getByTestId('footer-brand-description').textContent).toContain(
      'premier unified multi-vendor platform'
    );
    expect(screen.getAllByText('Legal & Information').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Product Segments').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Marketplace Hub').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Account & Portals').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Contact Us' })).toBeTruthy();

    // 3. Verify links navigate to exact SPA routes
    fireEvent.click(screen.getByRole('button', { name: 'About Us' }));
    expect(onNavigatePage).toHaveBeenCalledWith('about', '/about');

    fireEvent.click(screen.getByRole('button', { name: 'Retail Store' }));
    expect(onNavigatePage).toHaveBeenCalledWith('retail', '/retail');

    fireEvent.click(screen.getByRole('button', { name: 'Wholesale B2B' }));
    expect(onNavigatePage).toHaveBeenCalledWith('wholesale', '/wholesale');

    fireEvent.click(screen.getByRole('button', { name: 'Direct Imports' }));
    expect(onNavigatePage).toHaveBeenCalledWith('import', '/import');

    fireEvent.click(screen.getByRole('button', { name: 'All Products Shop' }));
    expect(onNavigatePage).toHaveBeenCalledWith('shop', '/shop');

    fireEvent.click(screen.getByRole('button', { name: 'Market Feed Discussions' }));
    expect(onNavigatePage).toHaveBeenCalledWith('market-feed', '/market-feed');

    fireEvent.click(screen.getByRole('button', { name: 'Become a Seller' }));
    expect(onNavigatePage).toHaveBeenCalledWith('become-a-seller', '/become-a-seller');

    // 4. Verify Contact Us details remain intact
    expect(screen.getByTestId('footer-company-address').textContent).toContain(
      'Dhaka / Global Commerce Hub: 500 Trade Avenue, Suite 800'
    );
    expect(screen.getByTestId('footer-contact-phone').textContent).toContain('+880 1800-AR-BD');
    expect(screen.getByTestId('footer-contact-email').textContent).toContain('support@armarketbd.com');
    expect(screen.getByTestId('footer-contact-email').textContent).toContain('trade@armarketbd.com');
    expect(screen.getByTestId('footer-contact-hours').textContent).toContain(
      'Sat–Thu: 9:00 AM – 10:00 PM · 24/7 Escrow Support'
    );

    // 5. Verify Bottom Bar Copyright & All 5 Payment Methods
    const bottomBar = screen.getByTestId('footer-bottom-bar');
    expect(screen.getByTestId('footer-copyright-text').textContent).toBe(
      '© 2026 AR Market BD. All rights reserved. | Built with ♥ for Bangladesh'
    );
    expect(screen.getByLabelText('bKash')).toBeTruthy();
    expect(screen.getByLabelText('Nagad')).toBeTruthy();
    expect(screen.getByLabelText('Rocket')).toBeTruthy();
    expect(screen.getByLabelText('Bank Transfer')).toBeTruthy();
    expect(screen.getByLabelText('ssl commerce')).toBeTruthy();
    expect(bottomBar.querySelectorAll('a, button')).toHaveLength(0);
  });

  it('supports collapsible mobile accordion toggles for the 4 link groups', () => {
    render(<Footer onNavigatePage={vi.fn()} />);

    const legalToggle = screen.getByRole('button', { name: /Legal & Information/i });
    const segmentsToggle = screen.getByRole('button', { name: /Product Segments/i });
    const hubToggle = screen.getByRole('button', { name: /Marketplace Hub/i });
    const accountToggle = screen.getByRole('button', { name: /Account & Portals/i });

    expect(legalToggle.getAttribute('aria-expanded')).toBe('false');
    expect(segmentsToggle.getAttribute('aria-expanded')).toBe('false');
    expect(hubToggle.getAttribute('aria-expanded')).toBe('false');
    expect(accountToggle.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(legalToggle);
    expect(legalToggle.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(segmentsToggle);
    expect(segmentsToggle.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(legalToggle);
    expect(legalToggle.getAttribute('aria-expanded')).toBe('false');
  });
});
