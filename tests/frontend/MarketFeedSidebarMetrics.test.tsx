// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MarketFeedPage } from '../../src/pages/MarketFeedPage';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'usr_real_metrics_1',
    name: 'Real Metrics Merchant',
    email: 'merchant@example.com',
    phone: '01711002200',
    role: 'seller',
    seller_status: 'approved',
    is_verified: true,
    feed_restricted: false,
    joined_groups: [],
  } as any,
  refreshUser: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

describe('Market Feed Left Column Real Profile Summary & Market Trends', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    mockAuthState.user = {
      id: 'usr_real_metrics_1',
      name: 'Real Metrics Merchant',
      email: 'merchant@example.com',
      phone: '01711002200',
      role: 'seller',
      seller_status: 'approved',
      is_verified: true,
      feed_restricted: false,
      joined_groups: [],
    };
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('displays exact zeros when user has no real activity and renders zero fake/static numbers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/market-feed/sidebar-summary')) {
          return {
            ok: true,
            json: async () => ({
              success: true,
              summary: {
                followersCount: 0,
                followingCount: 0,
                profileViewsCount: 0,
                postImpressionsCount: 0,
                savedItemsCount: 0,
                joinedGroupsCount: 0,
                topPost: null,
              },
            }),
          } as Response;
        }
        if (url.includes('/api/market-feed/trends')) {
          return {
            ok: true,
            json: async () => ({ success: true, trends: [] }),
          } as Response;
        }
        if (url.includes('/api/market-feed?')) {
          return {
            ok: true,
            json: async () => ({
              success: true,
              posts: [],
              nextCursor: null,
              hasMore: false,
              filterCounts: { all: 0, sellers: 0, community: 0, own: 0, saved: 0 },
            }),
          } as Response;
        }
        return {
          ok: true,
          json: async () => ({ success: true, products: [], groups: [] }),
        } as Response;
      })
    );

    render(<MarketFeedPage />);

    await waitFor(() => {
      expect(screen.getByText('No trending topics yet')).toBeTruthy();
    });

    // Zero fake hardcoded numbers or badges
    expect(screen.queryByText('1,482')).toBeNull();
    expect(screen.queryByText('8,920')).toBeNull();
    expect(screen.queryByText('+14%')).toBeNull();
    expect(screen.queryByText('+28%')).toBeNull();
    expect(screen.queryByText('1.4k posts')).toBeNull();
    expect(screen.queryByText('3.8k posts')).toBeNull();
    expect(screen.queryByText('#CustomsTariff2026')).toBeNull();
    expect(screen.getByText('0 posts')).toBeTruthy();
  });

  it('renders live DB stats in Profile Summary Card, Trade Analytics Modal, and dynamic Market Trends hashtags', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/market-feed/sidebar-summary')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            summary: {
              followersCount: 19,
              followingCount: 7,
              profileViewsCount: 43,
              postImpressionsCount: 215,
              savedItemsCount: 4,
              joinedGroupsCount: 3,
              topPost: {
                id: 'post_top_1',
                title: 'Direct Garments Lot #DhakaGarments',
                preview: 'Direct Garments Lot',
                likesCount: 18,
                commentsCount: 6,
                sharesCount: 2,
                viewsCount: 120,
              },
            },
          }),
        } as Response;
      }
      if (url.includes('/api/profile/usr_real_metrics_1')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            followers: [],
            following: [],
            profile: { stats: { followersCount: 19, followingCount: 7 } },
          }),
        } as Response;
      }
      if (url.includes('/api/market-feed/trends')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            trends: [
              { tag: '#DhakaGarments', label: '#DhakaGarments', postsCount: 11 },
              { tag: '#RajshahiMango', label: '#RajshahiMango', postsCount: 1 },
            ],
          }),
        } as Response;
      }
      if (url.includes('/api/market-feed?')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            posts: [],
            nextCursor: null,
            hasMore: false,
            filterCounts: { all: 0, sellers: 0, community: 0, own: 0, saved: 0 },
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, products: [], groups: [] }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<MarketFeedPage />);

    await waitFor(() => {
      expect(screen.getByText('43')).toBeTruthy();
      expect(screen.getByText('215')).toBeTruthy();
    });

    expect(screen.getByText('19')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('#DhakaGarments')).toBeTruthy();
    expect(screen.getByText('11 posts')).toBeTruthy();
    expect(screen.getByText('#RajshahiMango')).toBeTruthy();
    expect(screen.getByText('1 post')).toBeTruthy();

    // Clicking hashtag trend requests filtered feed with ?tag=%23DhakaGarments
    fireEvent.click(screen.getByText('#DhakaGarments'));
    await waitFor(() => {
      const calledWithHashtag = fetchMock.mock.calls.some((args) =>
        String(args[0]).includes('tag=%23DhakaGarments')
      );
      expect(calledWithHashtag).toBe(true);
    });

    // Opening Trade Analytics Modal displays real top performing post and zero fake percentages
    fireEvent.click(screen.getByText('View Detailed Analytics'));
    await waitFor(() => {
      expect(screen.getByText('Trade Analytics')).toBeTruthy();
    });
    expect(screen.getByText('Direct Garments Lot #DhakaGarments')).toBeTruthy();
    expect(screen.getByText('18 likes · 6 comments · 2 shares')).toBeTruthy();
    expect(screen.queryByText('▲ 14% vs last week')).toBeNull();
    expect(screen.queryByText('▲ 28% engagement')).toBeNull();
  });
});
