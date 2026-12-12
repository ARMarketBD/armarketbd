// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { Navbar } from '../../src/components/Navbar';

const mockUseAuth = vi.fn();

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../../src/hooks/useSiteBranding', () => ({
  useSiteBranding: () => ({
    storefrontLogoUrl: null,
  }),
}));

describe('Mobile Header 3-bar (≡) Side Drawer & Login Conditions', () => {
  const onNavigatePage = vi.fn();
  const onOpenCart = vi.fn();
  const onOpenWishlist = vi.fn();
  const onOpenAuth = vi.fn();
  const onSearch = vi.fn();
  const setSearchQuery = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const renderNavbar = () =>
    render(
      <Navbar
        cartCount={2}
        wishlistCount={1}
        onOpenCart={onOpenCart}
        onOpenWishlist={onOpenWishlist}
        onOpenAuth={onOpenAuth}
        onSearch={onSearch}
        activePage="home"
        onNavigatePage={onNavigatePage}
        searchQuery=""
        setSearchQuery={setSearchQuery}
      />
    );

  it('removes Notification icon, orders mobile header right icons as Cart -> Account -> 3-bar (≡), and opens Login/Sign Up popover for guests', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    renderNavbar();

    expect(screen.queryByTitle('Notifications')).toBeNull();

    const cartBtn = screen.getByRole('button', { name: 'Cart' });
    const accountBtn = screen.getByRole('button', { name: 'Account' });
    const menuBtn = screen.getByRole('button', { name: 'Toggle Menu' });

    expect(cartBtn.className).toContain('order-1');
    expect(accountBtn.parentElement?.className).toContain('order-2');
    expect(menuBtn.className).toContain('order-3');

    // DOM order of mobile action buttons is Cart -> Account -> Toggle Menu
    expect(cartBtn.compareDocumentPosition(accountBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(accountBtn.compareDocumentPosition(menuBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(cartBtn);
    expect(onOpenCart).toHaveBeenCalledTimes(1);

    // Clicking Account when logged out opens Login + Sign Up popover
    expect(screen.queryByTestId('mobile-account-popover')).toBeNull();
    fireEvent.click(accountBtn);
    const popover = screen.getByTestId('mobile-account-popover');
    expect(popover).toBeTruthy();

    const loginBtn = within(popover).getByRole('button', { name: 'Login' });
    const signUpBtn = within(popover).getByRole('button', { name: 'Sign Up' });
    expect(loginBtn).toBeTruthy();
    expect(signUpBtn).toBeTruthy();

    fireEvent.click(loginBtn);
    expect(onOpenAuth).toHaveBeenCalledWith('signin');
    expect(screen.queryByTestId('mobile-account-popover')).toBeNull();

    fireEvent.click(accountBtn);
    fireEvent.click(within(screen.getByTestId('mobile-account-popover')).getByRole('button', { name: 'Sign Up' }));
    expect(onOpenAuth).toHaveBeenCalledWith('register');
    expect(screen.queryByTestId('mobile-account-popover')).toBeNull();
  });

  it('shows logged-in user profile pic inside circular Account frame, and falls back to name initial when avatar is missing or errors', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'buyer_1',
        name: 'Rahim Mia',
        email: 'rahim@example.com',
        role: 'buyer',
        avatar: '/uploads/avatars/rahim.png',
      },
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    const { rerender } = renderNavbar();
    const accountBtnWithImg = screen.getByRole('button', { name: 'Account' });
    const avatarImg = within(accountBtnWithImg).getByAltText('Rahim Mia') as HTMLImageElement;
    expect(avatarImg.getAttribute('src')).toBe('/uploads/avatars/rahim.png');
    expect(avatarImg.className).toContain('object-cover');

    // Clicking Account when logged in navigates directly to dashboard without opening Login/Sign Up popover
    fireEvent.click(accountBtnWithImg);
    expect(screen.queryByTestId('mobile-account-popover')).toBeNull();
    expect(onNavigatePage).toHaveBeenCalledWith('customer-dashboard', '/customer-dashboard');

    // If avatar image errors, falls back cleanly to initial letter
    fireEvent.error(avatarImg);
    expect(within(accountBtnWithImg).getByText('R')).toBeTruthy();

    // Logged-in seller without avatar displays store name initial and navigates to seller dashboard
    mockUseAuth.mockReturnValue({
      user: {
        id: 'seller_2',
        name: 'Karim',
        store_name: 'Dhaka Mart',
        email: 'dhaka@example.com',
        role: 'seller',
        avatar: '',
      },
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    rerender(
      <Navbar
        cartCount={2}
        wishlistCount={1}
        onOpenCart={onOpenCart}
        onOpenWishlist={onOpenWishlist}
        onOpenAuth={onOpenAuth}
        onSearch={onSearch}
        activePage="home"
        onNavigatePage={onNavigatePage}
        searchQuery=""
        setSearchQuery={setSearchQuery}
      />
    );

    const sellerAccountBtn = screen.getByRole('button', { name: 'Account' });
    expect(within(sellerAccountBtn).getByText('D')).toBeTruthy();
    fireEvent.click(sellerAccountBtn);
    expect(onNavigatePage).toHaveBeenCalledWith('seller-dashboard', '/seller-dashboard');
  });

  it('opens a white side drawer containing ONLY Contact Us and Become a Seller (stacked vertically) + Close (×) button for guests', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    renderNavbar();

    expect(screen.queryByTestId('mobile-menu-drawer')).toBeNull();
    expect(screen.queryByText('Contact Us')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));

    const drawer = screen.getByTestId('mobile-menu-drawer');
    expect(drawer).toBeTruthy();
    expect(drawer.className).toContain('bg-white');
    expect(drawer.className).toContain('right-0');

    // Close (×) button exists in the drawer and closes it
    const closeBtn = within(drawer).getByRole('button', { name: 'Close Menu' });
    expect(closeBtn).toBeTruthy();

    // Only Contact Us and Become a Seller exist inside the drawer (no nav links or login/signup)
    const contactBtn = within(drawer).getByRole('button', { name: 'Contact Us' });
    const becomeSellerBtn = within(drawer).getByRole('button', { name: 'Become a Seller' });
    expect(contactBtn).toBeTruthy();
    expect(becomeSellerBtn).toBeTruthy();
    expect(contactBtn.parentElement?.className).toContain('flex-col');

    for (const removedLabel of ['Home', 'Shop', 'Retail', 'Wholesale', 'Import', 'Sellers', 'Market Feed', 'Login', 'Sign Up']) {
      expect(within(drawer).queryByRole('button', { name: removedLabel })).toBeNull();
    }

    // Clicking Close (×) closes the side drawer
    fireEvent.click(closeBtn);
    expect(screen.queryByTestId('mobile-menu-drawer')).toBeNull();

    // Re-open and test navigation
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));
    fireEvent.click(within(screen.getByTestId('mobile-menu-drawer')).getByRole('button', { name: 'Contact Us' }));
    expect(onNavigatePage).toHaveBeenCalledWith('contact', '/contact');
    expect(screen.queryByTestId('mobile-menu-drawer')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));
    fireEvent.click(within(screen.getByTestId('mobile-menu-drawer')).getByRole('button', { name: 'Become a Seller' }));
    expect(onNavigatePage).toHaveBeenCalledWith('become-a-seller', '/become-a-seller');
  });

  it('shows BOTH Contact Us and Become a Seller inside side drawer when logged in as a Customer (buyer)', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'buyer_1',
        name: 'Rahim Mia',
        email: 'rahim@example.com',
        role: 'buyer',
        customer_id: 'CUST-1001',
      },
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    renderNavbar();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));

    const drawer = screen.getByTestId('mobile-menu-drawer');
    expect(within(drawer).getByRole('button', { name: 'Contact Us' })).toBeTruthy();
    expect(within(drawer).getByRole('button', { name: 'Become a Seller' })).toBeTruthy();
  });

  it('shows ONLY Contact Us and hides Become a Seller inside side drawer when logged in as a Seller', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'seller_1',
        name: 'Karim Enterprise',
        store_name: 'Karim Store',
        email: 'seller@example.com',
        role: 'seller',
        shop_id: 'SHOP-2001',
        business_type: 'Retailer',
      },
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    renderNavbar();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));

    const drawer = screen.getByTestId('mobile-menu-drawer');
    expect(within(drawer).getByRole('button', { name: 'Contact Us' })).toBeTruthy();
    expect(within(drawer).queryByRole('button', { name: /Become a.*Seller/i })).toBeNull();
  });

  it('closes the side drawer when Escape key is pressed or user clicks outside', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    renderNavbar();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));
    expect(screen.getByTestId('mobile-menu-drawer')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('mobile-menu-drawer')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Menu' }));
    expect(screen.getByTestId('mobile-menu-drawer')).toBeTruthy();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('mobile-menu-drawer')).toBeNull();
  });

  it('renders dark teal 7-item single-row horizontal nav bar (Home, Shop, Retail, Wholesale, Import, Sellers, Market Feed) with touch & mouse drag scroll', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      devEmails: [],
      setIsMailboxOpen: vi.fn(),
      logout: vi.fn(),
    });

    renderNavbar();

    const navEl = screen.getByRole('navigation', { name: 'Primary Navigation' });
    expect(navEl.className).toContain('from-[#042f24]');
    expect(navEl.className).not.toContain('hidden md:block');

    const track = screen.getByTestId('primary-nav-track') as HTMLDivElement;
    expect(track.className).toContain('flex-nowrap');
    expect(track.className).toContain('overflow-x-auto');
    expect(track.className).toContain('touch-pan-x');
    expect(track.className).toContain('whitespace-nowrap');

    const buttons = within(track).getAllByRole('button');
    expect(buttons.map((b) => b.textContent?.trim())).toEqual([
      'Home',
      'Shop',
      'Retail',
      'Wholesale',
      'Import',
      'Sellers',
      'Market Feed',
    ]);
    expect(buttons.every((b) => b.className.includes('shrink-0'))).toBe(true);
    expect(buttons[0].className).toContain('bg-white');

    // Mouse drag scrolls cleanly and suppresses accidental click
    let navScroll = 0;
    Object.defineProperty(track, 'scrollLeft', {
      configurable: true,
      get: () => navScroll,
      set: (v: number) => {
        navScroll = v;
      },
    });

    fireEvent.mouseDown(buttons[2], { button: 0, clientX: 250 });
    fireEvent.mouseMove(window, { clientX: 160 });
    fireEvent.mouseUp(window);
    expect(navScroll).toBe(90);

    fireEvent.click(buttons[2]);
    expect(onNavigatePage).not.toHaveBeenCalled();

    // Regular clicks on all 7 items navigate to expected routes
    const expectedRoutes: Array<[string, string]> = [
      ['home', '/'],
      ['shop', '/shop'],
      ['retail', '/retail'],
      ['wholesale', '/wholesale'],
      ['import', '/import'],
      ['sellers', '/sellers'],
      ['market-feed', '/market-feed'],
    ];

    buttons.forEach((btn, idx) => {
      fireEvent.mouseDown(btn, { button: 0, clientX: 100 });
      fireEvent.mouseUp(window);
      fireEvent.click(btn);
      expect(onNavigatePage).toHaveBeenCalledWith(expectedRoutes[idx][0], expectedRoutes[idx][1]);
    });
  });
});
