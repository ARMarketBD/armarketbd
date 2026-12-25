// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MarketFeedPage } from '../../src/pages/MarketFeedPage';
import { MarketFeedSearchPage } from '../../src/pages/MarketFeedSearchPage';
import { withFeedPosts } from './feedPosts';
import { MentionInput, renderTextWithMentions } from '../../src/utils/mentions';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'usr_buyer_1',
    name: 'Rahim Uddin',
    email: 'rahim@example.com',
    phone: '01711112222',
    role: 'buyer',
    is_verified: true,
    feed_restricted: false,
    feed_restriction_reason: '',
    joined_groups: [],
  } as any,
  refreshUser: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

describe('Market Feed Search, Profile Clicks & Real-time @ Mentions', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('Requirement 1: Search bar navigates to /market-feed/search?q=query on Enter or submit', () => {
    const onNavigatePage = vi.fn();
    render(<MarketFeedPage onNavigatePage={onNavigatePage} />);

    const searchInput = screen.getByPlaceholderText('Search posts, topics, vendors...');
    expect(searchInput).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: 'Tangail saree' } });
    fireEvent.keyDown(searchInput, { key: 'Enter', code: 'Enter' });

    expect(onNavigatePage).toHaveBeenCalledWith(
      'market-feed-search',
      '/market-feed/search?q=Tangail%20saree'
    );
  });

  it('Requirement 1 (Dedicated Page): MarketFeedSearchPage renders matched posts, profiles and groups with filter tabs', async () => {
    window.history.pushState({}, '', '/market-feed/search?q=Tangail');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          posts: [
            {
              id: 'post_search_1',
              title: 'Tangail handloom wholesale lot',
              content: 'Premium cotton sarees available directly from weavers.',
              author_name: 'Weaver Hub Pabna',
              author_id: 'usr_pabna',
              created_at: new Date().toISOString(),
            },
          ],
          profiles: [
            {
              id: 'usr_mehedi',
              name: 'Mehedi Enterprise Store',
              role: 'seller',
              business_type: 'Wholesaler',
              shop_id: 'WHL-5001',
              avatar: '',
            },
          ],
          groups: [
            {
              id: 'grp_textiles',
              name: 'Tangail & Pabna Weavers Guild',
              category: 'Textiles & Apparel',
              members_count: 320,
            },
          ],
        }),
      })
    );

    const onSelectProfile = vi.fn();
    const onNavigatePage = vi.fn();

    render(
      <MarketFeedSearchPage
        initialQuery="Tangail"
        onNavigatePage={onNavigatePage}
        onSelectProfile={onSelectProfile}
        onShowToast={vi.fn()}
      />
    );

    expect(await screen.findByText('Mehedi Enterprise Store')).toBeTruthy();
    expect(screen.getByText('Tangail handloom wholesale lot')).toBeTruthy();
    expect(screen.getByText('Tangail & Pabna Weavers Guild')).toBeTruthy();

    // Clicking profile navigates
    fireEvent.click(screen.getByText('Mehedi Enterprise Store'));
    expect(onSelectProfile).toHaveBeenCalledWith('usr_mehedi');
  });

  it('Requirement 2: Post author avatar/name click navigates to dedicated profile page', async () => {
    const onSelectProfile = vi.fn();
    vi.stubGlobal('fetch', vi.fn(withFeedPosts()));
    render(<MarketFeedPage onSelectProfile={onSelectProfile} />);

    const authorBtn = (await screen.findAllByTestId('post-author-name-btn'))[0];
    expect(authorBtn).toBeTruthy();

    fireEvent.click(authorBtn);
    expect(onSelectProfile).toHaveBeenCalledWith('usr_author');
  });

  it('Requirement 3: Typing @ in MentionInput displays real-time profile suggestions and inserts @Name', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          users: [
            {
              id: 'usr_tariqul',
              name: 'Tariqul Islam',
              role: 'seller',
              store_name: 'Tariqul Electronics',
            },
            {
              id: 'usr_nusrat',
              name: 'Nusrat Jahan',
              role: 'buyer',
            },
          ],
        }),
      })
    );

    const StatefulMentionInput = () => {
      const [val, setVal] = React.useState('');
      return (
        <MentionInput
          value={val}
          onChange={setVal}
          placeholder="Add a comment..."
        />
      );
    };

    render(<StatefulMentionInput />);

    const input = screen.getByPlaceholderText('Add a comment...');
    fireEvent.change(input, { target: { value: 'Hello @Tari', selectionStart: 11 } });

    await waitFor(() => {
      expect(screen.getByText('Mention User or Merchant')).toBeTruthy();
      expect(screen.getByText('Tariqul Electronics')).toBeTruthy();
    });

    // Selecting suggestion inserts @Name
    fireEvent.mouseDown(screen.getByText('Tariqul Electronics'));
    await waitFor(() => {
      const textarea = screen.getByPlaceholderText('Add a comment...') as HTMLTextAreaElement;
      expect(textarea.value).toBe('Hello @Tariqul Electronics ');
    });
  });

  it('Requirement 3 (Rendering): renderTextWithMentions renders teal styled clickable button that navigates to profile', () => {
    const onSelectProfile = vi.fn();
    render(
      <div>
        {renderTextWithMentions('Thanks @Tariqul Islam for fast delivery!', onSelectProfile, [
          { id: 'usr_tariqul', name: 'Tariqul Islam' },
        ])}
      </div>
    );

    const mentionBtn = screen.getByRole('button', { name: '@Tariqul Islam' });
    expect(mentionBtn).toBeTruthy();
    expect(mentionBtn.getAttribute('data-slot')).toBe('button');

    fireEvent.click(mentionBtn);
    expect(onSelectProfile).toHaveBeenCalledWith('usr_tariqul');
  });

  it('Comment MentionInput renders suggestions popup ABOVE the input box with high z-index and no clipping', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(withFeedPosts((url: string) => {
        if (String(url).includes('/api/market-feed/users-list')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              users: [
                {
                  id: 'usr_tariqul',
                  name: 'Tariqul Islam',
                  role: 'seller',
                  store_name: 'Tariqul Electronics',
                },
              ],
            }),
          });
        }
        return Promise.resolve({ ok: true, json: async () => ({ success: true }) });
      }))
    );

    render(<MarketFeedPage />);
    fireEvent.click((await screen.findAllByRole('button', { name: /comment/i }))[0]);

    const commentInputs = await screen.findAllByPlaceholderText('Add a comment or ask for pricing...');
    const commentInput = commentInputs[0];
    expect(commentInput).toBeTruthy();

    fireEvent.change(commentInput, { target: { value: 'Hi @Tari', selectionStart: 8 } });

    const dropdown = await screen.findByTestId('mention-suggestions-dropdown');
    expect(dropdown.getAttribute('data-position')).toBe('above');
    expect(dropdown.className).toContain('bottom-full');
    expect(dropdown.className).toContain('z-[90]');

    const articleEl = commentInput.closest('article');
    expect(articleEl?.className).toContain('overflow-visible');
    expect(articleEl?.className).not.toContain('overflow-hidden');

    fireEvent.mouseDown(screen.getByText('Tariqul Electronics'));
    await waitFor(() => {
      expect((commentInput as HTMLInputElement).value).toBe('Hi @Tariqul Electronics ');
    });
  });

  it('Clicking post photo in MarketFeedPage opens Full Image Lightbox and closes via X button, outside click, and Esc key', async () => {
    vi.stubGlobal('fetch', vi.fn(withFeedPosts()));
    render(<MarketFeedPage />);

    const photoButtons = await screen.findAllByLabelText(/View post photo/i);
    expect(photoButtons.length).toBeGreaterThan(0);

    // 1. Open lightbox and close via X button
    fireEvent.click(photoButtons[0]);
    const lightbox = await screen.findByTestId('post-image-lightbox');
    expect(lightbox).toBeTruthy();
    const lightboxImg = lightbox.querySelector('img');
    expect(lightboxImg?.className).toContain('object-contain');

    fireEvent.click(screen.getByTestId('lightbox-close-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('post-image-lightbox')).toBeNull();
    });

    // 2. Open again and close via outside backdrop click
    fireEvent.click(photoButtons[0]);
    const lightbox2 = await screen.findByTestId('post-image-lightbox');
    fireEvent.click(lightbox2);
    await waitFor(() => {
      expect(screen.queryByTestId('post-image-lightbox')).toBeNull();
    });

    // 3. Open again and close via Escape key
    fireEvent.click(photoButtons[0]);
    await screen.findByTestId('post-image-lightbox');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('post-image-lightbox')).toBeNull();
    });
  });
});

