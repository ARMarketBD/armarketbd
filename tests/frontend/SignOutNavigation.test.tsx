// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import App from '../../src/App';
import { AuthProvider } from '../../src/context/AuthContext';

describe('Sign Out Navigation & Ban Popup Session Cleanup', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('redirects a banned user on a protected dashboard directly to Home Page (/) instead of Sign In upon clicking Sign Out in AccountBannedModal', async () => {
    const bannedUser = {
      id: 'usr_banned_nav_1',
      name: 'Banned Buyer',
      email: 'banned.buyer@example.com',
      role: 'buyer',
      is_verified: true,
      two_factor_enabled: false,
      is_banned: true,
      ban_reason: 'Repeated counterfeit reports',
      is_locked: true,
      created_at: '2026-11-19T00:00:00.000Z',
    };

    sessionStorage.setItem('armarket_auth_user', JSON.stringify(bannedUser));
    localStorage.setItem('armarket_auth_user', JSON.stringify(bannedUser));
    window.history.pushState({}, '', '/customer-dashboard');

    let loggedOutOnServer = false;
    const logoutSpy = vi.fn(async () => {
      loggedOutOnServer = true;
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/logout')) {
        return logoutSpy();
      }
      if (url.includes('/api/auth/csrf-token')) {
        return new Response(JSON.stringify({ csrfToken: 'test_csrf' }), { status: 200 });
      }
      if (url.includes('/api/auth/me')) {
        if (loggedOutOnServer) {
          return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 });
        }
        return new Response(JSON.stringify({ user: bannedUser }), { status: 200 });
      }
      if (url.includes('/api/auth/refresh')) {
        return new Response(JSON.stringify({ error: 'Revoked' }), { status: 401 });
      }
      if (url.includes('/api/auth/dev-emails')) {
        return new Response(JSON.stringify({ emails: [] }), { status: 200 });
      }
      if (url.includes('/api/products/public')) {
        return new Response(JSON.stringify({ success: true, products: [] }), { status: 200 });
      }
      if (url.includes('/api/sellers/public')) {
        return new Response(JSON.stringify({ success: true, sellers: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );

    // Ban Popup renders and locks the protected dashboard while signed in
    const banModal = await screen.findByTestId('account-banned-modal');
    expect(banModal).toBeTruthy();
    expect(screen.getByText('Repeated counterfeit reports')).toBeTruthy();

    // Click Sign Out inside Ban Popup
    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i });
    fireEvent.click(signOutBtn);

    // Wait for logout call & immediate cleanup + Home navigation
    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('account-banned-modal')).toBeNull();
      expect(window.location.pathname).toBe('/');
    });

    // Must NOT redirect to /login or render the Sign In page or Checkout/Admin Lock screen
    expect(window.location.pathname).not.toBe('/login');
    expect(screen.queryByText(/Admin Authorization Required/i)).toBeNull();
    expect(screen.queryByText(/Sign In to Your Account/i)).toBeNull();

    // Storage must be completely cleared
    expect(sessionStorage.getItem('armarket_auth_user')).toBeNull();
    expect(localStorage.getItem('armarket_auth_user')).toBeNull();
  });

  it('redirects a banned seller on Seller Dashboard directly to Home Page (/) on Sign Out', async () => {
    const bannedSeller = {
      id: 'usr_banned_seller_1',
      name: 'Banned Seller',
      email: 'banned.seller@example.com',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      is_verified: true,
      two_factor_enabled: false,
      is_banned: true,
      ban_reason: 'Fake product claim',
      is_locked: true,
      created_at: '2026-11-19T00:00:00.000Z',
    };

    sessionStorage.setItem('armarket_auth_user', JSON.stringify(bannedSeller));
    window.history.pushState({}, '', '/seller/retailer/dashboard');

    let loggedOut = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/logout')) {
        loggedOut = true;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (url.includes('/api/auth/csrf-token')) {
        return new Response(JSON.stringify({ csrfToken: 'test_csrf' }), { status: 200 });
      }
      if (url.includes('/api/auth/me')) {
        if (loggedOut) {
          return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401 });
        }
        return new Response(JSON.stringify({ user: bannedSeller }), { status: 200 });
      }
      if (url.includes('/api/auth/refresh')) {
        return new Response(JSON.stringify({ error: 'Revoked' }), { status: 401 });
      }
      if (url.includes('/api/auth/dev-emails')) {
        return new Response(JSON.stringify({ emails: [] }), { status: 200 });
      }
      if (url.includes('/api/products/public')) {
        return new Response(JSON.stringify({ success: true, products: [] }), { status: 200 });
      }
      if (url.includes('/api/sellers/public')) {
        return new Response(JSON.stringify({ success: true, sellers: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    });

    render(
      <AuthProvider>
        <App />
      </AuthProvider>
    );

    await screen.findByTestId('account-banned-modal');
    fireEvent.click(screen.getByRole('button', { name: /Sign Out/i }));

    await waitFor(() => {
      expect(screen.queryByTestId('account-banned-modal')).toBeNull();
      expect(window.location.pathname).toBe('/');
    });

    expect(window.location.pathname).not.toBe('/login');
    expect(sessionStorage.getItem('armarket_auth_user')).toBeNull();
  });
});
