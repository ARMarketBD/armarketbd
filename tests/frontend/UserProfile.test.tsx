// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { SellerDashboardPage } from '../../src/pages/SellerDashboardPage';
import { CustomerDashboardPage } from '../../src/pages/CustomerDashboardPage';
import { UserProfilePage } from '../../src/pages/UserProfilePage';
import { openMenu } from './openMenu';

const mockAuth = vi.hoisted(() => ({
  user: {
    id: 'usr_seller_test',
    name: 'Elena Rostova',
    store_name: 'Artisan Haven Studio',
    email: 'artisan@armarketbd.com',
    role: 'seller',
    business_type: 'Retailer',
    seller_status: 'approved',
    is_verified: true,
    shop_id: 'RTL-10024',
    joined_groups: [],
  } as any,
  setUser: vi.fn(),
  updateUserSession: vi.fn(),
  logout: vi.fn(),
  refreshUser: vi.fn().mockResolvedValue(undefined),
  setIsMailboxOpen: vi.fn(),
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

describe('View Profile Dropdown & Facebook-Style Profile Page', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuth.user = {
      id: 'usr_seller_test',
      name: 'Elena Rostova',
      store_name: 'Artisan Haven Studio',
      email: 'artisan@armarketbd.com',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      is_verified: true,
      shop_id: 'RTL-10024',
      joined_groups: [],
    };
  });

  afterEach(() => {
    cleanup();
  });

  it('adds View Profile before Shop Profile Settings in SellerDashboardPage dropdown without disturbing existing items', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ success: true, orders: [], products: [], notifications: [], tickets: [], groups: [], reviews: [], withdrawals: [], paymentMethods: [] }),
      })
    );

    const onNavigatePage = vi.fn();
    render(
      <SellerDashboardPage
        onNavigateHome={vi.fn()}
        onShowToast={vi.fn()}
        onNavigatePage={onNavigatePage}
      />
    );

    const profileTrigger = await screen.findByLabelText('Open profile menu');
    openMenu(profileTrigger);

    const viewProfileBtn = (await screen.findByText('View Profile')).closest('[role="menuitem"]');
    const shopSettingsBtns = screen.getAllByText('Shop Profile Settings');
    const visitStoreBtn = screen.getByText('Visit Marketplace Store');
    const logoutBtn = screen.getAllByText('Logout').find((el) => el.closest('[role="menuitem"]'));

    expect(viewProfileBtn).toBeTruthy();
    expect(shopSettingsBtns.length).toBeGreaterThanOrEqual(1);
    expect(visitStoreBtn).toBeTruthy();
    expect(logoutBtn).toBeTruthy();

    fireEvent.click(viewProfileBtn!);
    expect(onNavigatePage).toHaveBeenCalledWith('user-profile', '/profile/usr_seller_test');
  });

  it('includes View Profile in CustomerDashboardPage dropdown and preserves existing options', async () => {
    mockAuth.user = {
      id: 'usr_buyer_test',
      name: 'Alex Merchant',
      email: 'alex@example.com',
      role: 'buyer',
      customer_id: 'CUST-10001',
      is_verified: true,
      joined_groups: [],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ success: true, orders: [], notifications: [], tickets: [], addresses: [], paymentMethods: [], following: [], reviews: [], groups: [], posts: [] }),
      })
    );

    const onNavigatePage = vi.fn();
    render(
      <CustomerDashboardPage
        onNavigateHome={vi.fn()}
        onNavigatePage={onNavigatePage}
        onShowToast={vi.fn()}
        cart={[]}
        onUpdateCartQuantity={vi.fn()}
        onRemoveFromCart={vi.fn()}
        wishlistProducts={[]}
        onRemoveFromWishlist={vi.fn()}
        onAddToCart={vi.fn()}
      />
    );

    const trigger = await screen.findByLabelText('Open profile menu');
    openMenu(trigger);

    const viewProfileBtn = await screen.findByText('View Profile');
    expect(screen.getAllByText('My Social Profile').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Edit Profile / Security Settings')).toBeTruthy();
    expect(screen.getByText('Visit Marketplace Storefront')).toBeTruthy();

    fireEvent.click(viewProfileBtn);
    expect(onNavigatePage).toHaveBeenCalledWith('user-profile', '/profile/usr_buyer_test');
  });

  it('renders Facebook-style UserProfilePage with cover/avatar, clickable Followers/Following stats, Post tab, and Store tab', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          profile: {
            id: 'usr_seller_test',
            name: 'Elena Rostova',
            store_name: 'Artisan Haven Studio',
            store_description: 'Curated artisan pottery and stoneware for Dhaka homes.',
            bio: '',
            avatar: '',
            cover_photo: '',
            address: 'Gulshan-2, Dhaka',
            role: 'seller',
            business_type: 'Retailer',
            seller_status: 'approved',
            is_verified: true,
            is_locked: false,
            shop_id: 'RTL-10024',
            customer_id: '',
            created_at: '2026-01-01T00:00:00.000Z',
          },
          stats: {
            followersCount: 1,
            followingCount: 1,
            postsCount: 1,
            productsCount: 1,
          },
          followers: [
            {
              id: 'usr_follower_1',
              name: 'Rahim Trader',
              store_name: '',
              avatar: '',
              role: 'buyer',
              business_type: '',
              is_verified: true,
              shop_id: '',
              customer_id: 'CUST-10010',
            },
          ],
          following: [
            {
              id: 'usr_following_1',
              name: 'Bengal Imports Ltd',
              store_name: 'Bengal Imports Ltd',
              avatar: '',
              role: 'seller',
              business_type: 'Importer',
              is_verified: true,
              shop_id: 'IMP-10042',
              customer_id: '',
            },
          ],
          isFollowingByViewer: false,
          isOwnProfile: true,
          posts: [
            {
              id: 'post_101',
              author_id: 'usr_seller_test',
              author_name: 'Artisan Haven Studio',
              article_title: 'New Ceramic Collection Live',
              content: 'Handmade stoneware teapots are now restocked!',
              created_at: new Date().toISOString(),
              comments: [],
            },
          ],
          products: [
            {
              id: 'prod_101',
              seller_id: 'usr_seller_test',
              seller_name: 'Artisan Haven Studio',
              title: 'Handcrafted Ceramic Teapot Set',
              description: 'Matte teal ceramic teapot',
              price: 1850,
              category: 'Home & Kitchen',
              stock: 12,
              status: 'active',
              vendor_type: 'Retailer',
              image_url: '/uploads/products/teapot.webp',
            },
          ],
        }),
      })
    );

    const onSelectProduct = vi.fn();
    const onNavigatePage = vi.fn();

    render(
      <UserProfilePage
        profileId="usr_seller_test"
        onNavigatePage={onNavigatePage}
        onSelectProduct={onSelectProduct}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Artisan Haven Studio' })).toBeTruthy();
    });

    // Cover banner contains no overlapping profile name or metadata text; identity sits cleanly below cover
    const coverBanner = screen.getByTestId('profile-cover-banner');
    expect(coverBanner.textContent?.trim()).toBe('');
    const identityDetails = screen.getByTestId('profile-identity-details');
    expect(identityDetails.className).not.toContain('-mt-');
    expect(identityDetails.textContent).toContain('Artisan Haven Studio');
    expect(identityDetails.textContent).toContain('Gulshan-2, Dhaka');

    expect(screen.getByText('Curated artisan pottery and stoneware for Dhaka homes.')).toBeTruthy();

    // Real Followers & Following counts + interactive modal
    const followersTrigger = screen.getByTestId('profile-followers-trigger');
    expect(followersTrigger.textContent).toContain('1');
    expect(followersTrigger.textContent).toContain('Followers');

    const followingTrigger = screen.getByTestId('profile-following-trigger');
    expect(followingTrigger.textContent).toContain('1');
    expect(followingTrigger.textContent).toContain('Following');

    fireEvent.click(followersTrigger);
    expect(await screen.findByText('Rahim Trader')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close modal'));

    // Own profile Post tab displays Market Feed composer and existing post aligned to full header width
    const postsSection = screen.getByRole('region', { name: 'User Market Feed posts' });
    expect(postsSection.className).toContain('w-full');
    expect(postsSection.className).not.toContain('max-w-3xl');
    expect(screen.getByTestId('profile-post-composer')).toBeTruthy();
    expect(screen.getByText('New Ceramic Collection Live')).toBeTruthy();
    expect(screen.getByText('Handmade stoneware teapots are now restocked!')).toBeTruthy();

    // Switch to Store tab and click product to open Product Details
    const storeTab = screen.getByRole('tab', { name: /Store/i });
    fireEvent.click(storeTab);

    const productCardTitle = await screen.findByText('Handcrafted Ceramic Teapot Set');
    expect(productCardTitle).toBeTruthy();
    fireEvent.click(productCardTitle);
    expect(onSelectProduct).toHaveBeenCalledTimes(1);
    expect(onSelectProduct.mock.calls[0][0].id).toBe('prod_101');
  });

  it('allows creating and publishing a Market Feed post directly from own profile Post tab and hides composer on others profiles', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/user/posts') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}'));
        return {
          ok: true,
          json: async () => ({
            success: true,
            post: {
              id: 'post_new_202',
              author_id: 'usr_seller_test',
              author_name: 'Artisan Haven Studio',
              article_title: body.article_title,
              content: body.content,
              tag: body.tag || 'Community Feed',
              status: 'published',
              created_at: new Date().toISOString(),
            },
          }),
        } as Response;
      }

      return {
        ok: true,
        json: async () => ({
          success: true,
          profile: {
            id: 'usr_seller_test',
            name: 'Elena Rostova',
            store_name: 'Artisan Haven Studio',
            store_description: '',
            bio: '',
            avatar: '',
            cover_photo: '',
            address: 'Gulshan-2, Dhaka',
            role: 'seller',
            business_type: 'Retailer',
            seller_status: 'approved',
            is_verified: true,
            is_locked: false,
            shop_id: 'RTL-10024',
            customer_id: '',
            created_at: '2026-01-01T00:00:00.000Z',
          },
          followers: [],
          following: [],
          isFollowingByViewer: false,
          isOwnProfile: true,
          posts: [
            {
              id: 'post_101',
              author_id: 'usr_seller_test',
              author_name: 'Artisan Haven Studio',
              content: 'Initial store update post',
              created_at: new Date().toISOString(),
              comments: [],
            },
          ],
          products: [],
        }),
      } as Response;
    });

    vi.stubGlobal('fetch', fetchMock);
    const onShowToast = vi.fn();

    render(
      <UserProfilePage
        profileId="usr_seller_test"
        onNavigatePage={vi.fn()}
        onSelectProduct={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onOpenAuth={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    const composer = await screen.findByTestId('profile-post-composer');
    expect(composer).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Post/i }).textContent).toContain('(1)');

    // Open Create Post Modal via Write article button
    fireEvent.click(screen.getByRole('button', { name: /Write article/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Create Market Feed post' });
    expect(dialog).toBeTruthy();

    const titleInput = screen.getByPlaceholderText('Headline / Article title (optional)');
    const contentInput = screen.getByPlaceholderText(
      'What do you want to talk about? Share trade updates or sourcing requests...'
    );

    // Phone numbers are blocked by feedPostValidation
    fireEvent.change(contentInput, { target: { value: 'Call me at 01712345678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post to Feed' }));
    expect(await screen.findByRole('alert')).toBeTruthy();

    // Publish valid article post
    fireEvent.change(titleInput, { target: { value: 'Wholesale Ceramics Open' } });
    fireEvent.change(contentInput, {
      target: { value: 'Fresh stoneware mugs ready for nationwide B2B dispatch.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post to Feed' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Create Market Feed post' })).toBeNull();
    });

    expect(await screen.findByText('Wholesale Ceramics Open')).toBeTruthy();
    expect(screen.getByText('Fresh stoneware mugs ready for nationwide B2B dispatch.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Post/i }).textContent).toContain('(2)');
    expect(onShowToast).toHaveBeenCalledWith('Your post has been published to the Market Feed!');
  });

  it('renders clean empty states in Post and Store tabs and hides composer when viewing another user profile', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          profile: {
            id: 'usr_seller_empty',
            name: 'Nadia Karim Studio',
            store_name: 'Nadia Craft Studio',
            store_description: '',
            bio: '',
            avatar: '',
            cover_photo: '',
            address: '',
            role: 'seller',
            business_type: 'Retailer',
            seller_status: 'approved',
            is_verified: true,
            is_locked: false,
            shop_id: 'SH-10099',
            customer_id: '',
            created_at: '2026-01-01T00:00:00.000Z',
          },
          stats: { followersCount: 0, followingCount: 0, postsCount: 0, productsCount: 0 },
          followers: [],
          following: [],
          isFollowingByViewer: false,
          isOwnProfile: false,
          posts: [],
          products: [],
        }),
      })
    );

    render(
      <UserProfilePage
        profileId="usr_seller_empty"
        onNavigatePage={vi.fn()}
        onSelectProduct={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    expect(await screen.findByText('No Market Feed posts yet')).toBeTruthy();
    expect(screen.queryByTestId('profile-post-composer')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /Store/i }));
    expect(await screen.findByText('No products listed in Store yet')).toBeTruthy();
  });

  it('renders only Post tab and hides Store tab for customer profiles', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          profile: {
            id: 'usr_buyer_empty',
            name: 'Nadia Karim',
            store_name: '',
            store_description: '',
            bio: 'Wholesale buyer from Chittagong',
            avatar: '',
            cover_photo: '',
            address: 'Chittagong',
            role: 'buyer',
            business_type: '',
            seller_status: 'unverified',
            is_verified: true,
            is_locked: false,
            shop_id: '',
            customer_id: 'CUST-10099',
            created_at: '2026-01-01T00:00:00.000Z',
          },
          stats: { followersCount: 2, followingCount: 5, postsCount: 0, productsCount: 0 },
          followers: [],
          following: [],
          isFollowingByViewer: false,
          isOwnProfile: false,
          posts: [],
          products: [],
        }),
      })
    );

    render(
      <UserProfilePage
        profileId="usr_buyer_empty"
        onNavigatePage={vi.fn()}
        onSelectProduct={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    expect(await screen.findByText('No Market Feed posts yet')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Post/i })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Store/i })).toBeNull();
  });

  it('supports editing and deleting posts via the 3-dot menu on own profile and updates Post count', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/user/posts/post_101') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body || '{}'));
        return {
          ok: true,
          json: async () => ({
            success: true,
            post: {
              id: 'post_101',
              author_id: 'usr_seller_test',
              author_name: 'Artisan Haven Studio',
              article_title: body.article_title,
              content: body.content,
              created_at: new Date().toISOString(),
            },
          }),
        } as Response;
      }
      if (url.includes('/api/user/posts/post_101') && init?.method === 'DELETE') {
        return {
          ok: true,
          json: async () => ({
            success: true,
            message: 'Post deleted successfully.',
          }),
        } as Response;
      }

      return {
        ok: true,
        json: async () => ({
          success: true,
          profile: {
            id: 'usr_seller_test',
            name: 'Elena Rostova',
            store_name: 'Artisan Haven Studio',
            store_description: '',
            bio: '',
            avatar: '',
            cover_photo: '',
            address: 'Gulshan-2, Dhaka',
            role: 'seller',
            business_type: 'Retailer',
            seller_status: 'approved',
            is_verified: true,
            is_locked: false,
            shop_id: 'RTL-10024',
            customer_id: '',
            created_at: '2026-01-01T00:00:00.000Z',
          },
          followers: [],
          following: [],
          isFollowingByViewer: false,
          isOwnProfile: true,
          posts: [
            {
              id: 'post_101',
              author_id: 'usr_seller_test',
              author_name: 'Artisan Haven Studio',
              article_title: 'Original Post Title',
              content: 'Original post body content',
              created_at: new Date().toISOString(),
              comments: [],
            },
          ],
          products: [],
        }),
      } as Response;
    });

    vi.stubGlobal('fetch', fetchMock);
    const onShowToast = vi.fn();

    render(
      <UserProfilePage
        profileId="usr_seller_test"
        onNavigatePage={vi.fn()}
        onSelectProduct={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onOpenAuth={vi.fn()}
        onShowToast={onShowToast}
      />
    );

    expect(await screen.findByText('Original post body content')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Post/i }).textContent).toContain('(1)');

    // Open 3-dot menu and click Edit Post
    const trigger = screen.getByTestId('post-actions-trigger-post_101');
    openMenu(trigger);

    const editMenuItem = await screen.findByRole('menuitem', { name: 'Edit Post' });
    expect(screen.getByRole('menuitem', { name: 'Delete Post' })).toBeTruthy();
    fireEvent.click(editMenuItem);

    const editDialog = await screen.findByRole('dialog', { name: 'Edit Market Feed post' });
    expect(editDialog).toBeTruthy();

    const contentInput = screen.getByPlaceholderText(
      'What do you want to talk about? Share trade updates or sourcing requests...'
    ) as HTMLTextAreaElement;
    expect(contentInput.value).toBe('Original post body content');

    fireEvent.change(contentInput, { target: { value: 'Updated stoneware launch announcement!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit Market Feed post' })).toBeNull();
    });
    expect(await screen.findByText('Updated stoneware launch announcement!')).toBeTruthy();
    expect(onShowToast).toHaveBeenCalledWith('Post updated successfully!');

    // Open 3-dot menu and click Delete Post -> confirm deletion
    openMenu(screen.getByTestId('post-actions-trigger-post_101'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete Post' }));

    expect(await screen.findByRole('dialog', { name: 'Delete Post?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Delete' }));

    await waitFor(() => {
      expect(screen.queryByText('Updated stoneware launch announcement!')).toBeNull();
    });
    expect(screen.getByRole('tab', { name: /Post/i }).textContent).toContain('(0)');
    expect(screen.getByText('No Market Feed posts yet')).toBeTruthy();
    expect(onShowToast).toHaveBeenCalledWith('Post deleted successfully.');
  });

  it('hides Edit and Delete options in 3-dot menu and shows Report Post when viewing another user post', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          profile: {
            id: 'usr_other_seller',
            name: 'Dhaka Loom House',
            store_name: 'Dhaka Loom House',
            store_description: '',
            bio: '',
            avatar: '',
            cover_photo: '',
            address: 'Mirpur, Dhaka',
            role: 'seller',
            business_type: 'Wholesaler',
            seller_status: 'approved',
            is_verified: true,
            is_locked: false,
            shop_id: 'WHL-10088',
            customer_id: '',
            created_at: '2026-01-01T00:00:00.000Z',
          },
          followers: [],
          following: [],
          isFollowingByViewer: false,
          isOwnProfile: false,
          posts: [
            {
              id: 'post_other_901',
              author_id: 'usr_other_seller',
              author_name: 'Dhaka Loom House',
              content: 'Jamdani wholesale lots now shipping.',
              created_at: new Date().toISOString(),
              comments: [],
            },
          ],
          products: [],
        }),
      })
    );

    render(
      <UserProfilePage
        profileId="usr_other_seller"
        onNavigatePage={vi.fn()}
        onSelectProduct={vi.fn()}
        onToggleWishlist={vi.fn()}
        wishlistIds={[]}
        onOpenAuth={vi.fn()}
        onShowToast={vi.fn()}
      />
    );

    expect(await screen.findByText('Jamdani wholesale lots now shipping.')).toBeTruthy();
    openMenu(screen.getByTestId('post-actions-trigger-post_other_901'));

    expect(await screen.findByRole('menuitem', { name: 'Report Post' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Edit Post' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Delete Post' })).toBeNull();
  });
});
