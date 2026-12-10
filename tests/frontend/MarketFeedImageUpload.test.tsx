// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MarketFeedPage } from '../../src/pages/MarketFeedPage';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'usr_seller_1',
    name: 'Dhaka Electronics Hub',
    email: 'seller@dhaka.com',
    phone: '01822223333',
    role: 'seller',
    seller_status: 'Approved',
    is_verified: true,
    feed_restricted: false,
    feed_restriction_reason: '',
    joined_groups: [],
  } as any,
  refreshUser: vi.fn(),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

describe('MarketFeedPage Unlimited Image Size & Format Upload', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: 'usr_seller_1',
      name: 'Dhaka Electronics Hub',
      email: 'seller@dhaka.com',
      phone: '01822223333',
      role: 'seller',
      seller_status: 'Approved',
      is_verified: true,
      feed_restricted: false,
      feed_restriction_reason: '',
      joined_groups: [],
    };
  });

  afterEach(() => {
    cleanup();
  });

  it('allows selecting >5MB images and any image format (TIFF/BMP/HEIC) in post modal while blocking videos', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/upload/feed-assets')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            urls: [
              '/uploads/feed/feed-img-large.png',
              '/uploads/feed/feed-img-tiff.png',
              '/uploads/feed/feed-img-heic.png',
            ],
          }),
        } as Response;
      }
      if (url.includes('/api/posts')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            posts: [],
            moderationState: { hiddenPostIds: [], hiddenCommentIds: [], commentsByPost: {} },
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, statusMap: {}, groups: [], products: [] }),
      } as Response;
    });

    render(<MarketFeedPage />);

    // Open Create Post modal
    const openComposerBtn = await screen.findByText(/Start a post, share bulk inquiry/i);
    fireEvent.click(openComposerBtn);

    expect(await screen.findByText('All image formats · Auto AVIF/WebP')).toBeTruthy();
    const fileInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();
    expect(fileInput.getAttribute('accept')).toBe('image/*');

    // Create a mock >5MB image file + extended format files (TIFF, HEIC)
    const largeImage = new File(['x'], 'high-res-catalog.png', { type: 'image/png' });
    Object.defineProperty(largeImage, 'size', { value: 12 * 1024 * 1024 });
    const tiffImage = new File(['tiff'], 'studio-scan.tiff', { type: 'image/tiff' });
    const heicImage = new File(['heic'], 'iphone-photo.heic', { type: 'image/heic' });

    fireEvent.change(fileInput, {
      target: { files: [largeImage, tiffImage, heicImage] },
    });

    await waitFor(() => {
      const uploadCall = fetchSpy.mock.calls.find(([reqUrl]) => String(reqUrl).includes('/api/upload/feed-assets'));
      expect(uploadCall).toBeTruthy();
    });

    expect(screen.queryByText(/exceeds the 5MB size limit/i)).toBeNull();
    expect(await screen.findByText(/Upload Photos \(3\/8\)/i)).toBeTruthy();

    // Still rejects explicit video files cleanly
    const videoFile = new File(['mp4'], 'clip.mp4', { type: 'video/mp4' });
    fireEvent.change(fileInput, {
      target: { files: [videoFile] },
    });

    const videoErrors = await screen.findAllByText(/Only image files are allowed\. Videos and other files are not permitted\./i);
    expect(videoErrors.length).toBeGreaterThan(0);
  });
});
