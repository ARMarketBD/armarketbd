import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { buildPublicProfilePayload } from '../../app/Services/profileService';

describe('Facebook-Style User & Seller Profile Service', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdPostIds: string[] = [];

  let sellerUser: User;
  let buyerUser: User;
  let sellerPostId: string;
  let buyerPostId: string;

  beforeAll(async () => {
    sellerUser = await db.createUser({
      name: `Owner ${unique}`,
      email: `seller_prof_${unique}@example.com`,
      password_hash: 'hash',
      role: 'seller',
      business_type: 'Retailer',
      seller_status: 'approved',
      store_name: `Artisan Studio ${unique}`,
      store_description: 'Handcrafted ceramic and home goods studio.',
      address: 'Banani, Dhaka',
      avatar: '/uploads/profiles/seller-avatar.webp',
      cover_photo: '/uploads/profiles/seller-cover.webp',
      phone: '01700001111',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(sellerUser.id);

    sellerPostId = `post_seller_${unique}`;
    await db.updateUser(sellerUser.id, {
      posts: [
        {
          id: sellerPostId,
          article_title: `Studio Launch ${unique}`,
          content: 'New handcrafted porcelain arrivals now available in store.',
          image_url: '/uploads/feed/launch.webp',
          status: 'published',
          created_at: new Date().toISOString(),
        },
        {
          id: `post_seller_draft_${unique}`,
          content: 'Hidden unpublished post',
          status: 'unpublished',
          created_at: new Date().toISOString(),
        },
      ],
    });
    createdPostIds.push(sellerPostId, `post_seller_draft_${unique}`);

    const activeProd = await db.createProduct({
      seller_id: sellerUser.id,
      seller_name: sellerUser.store_name,
      title: `Ceramic Vase ${unique}`,
      description: 'Matte teal stoneware vase',
      price: 1250,
      category: 'Home & Kitchen',
      stock: 15,
      status: 'active',
      vendor_type: 'Retailer',
      image_url: '/uploads/products/vase.webp',
    });
    createdProductIds.push(activeProd.id);

    const draftProd = await db.createProduct({
      seller_id: sellerUser.id,
      seller_name: sellerUser.store_name,
      title: `Draft Item ${unique}`,
      description: 'Draft hidden product',
      price: 500,
      category: 'Home & Kitchen',
      stock: 10,
      status: 'draft',
      vendor_type: 'Retailer',
    });
    createdProductIds.push(draftProd.id);

    buyerUser = await db.createUser({
      name: `Buyer Member ${unique}`,
      email: `buyer_prof_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      address: 'Uttara, Dhaka',
      phone: '01800002222',
      is_verified: true,
      two_factor_enabled: false,
      following_sellers: [
        {
          id: sellerUser.id,
          name: sellerUser.store_name,
          role: 'Retailer',
        },
      ],
    } as any);
    createdUserIds.push(buyerUser.id);

    buyerPostId = `post_buyer_${unique}`;
    await db.updateUser(buyerUser.id, {
      posts: [
        {
          id: buyerPostId,
          content: 'Looking for wholesale ceramic suppliers in Dhaka.',
          status: 'published',
          created_at: new Date().toISOString(),
        },
      ],
    });
    createdPostIds.push(buyerPostId);
  });

  afterAll(async () => {
    for (const pId of createdProductIds) {
      try {
        await db.deleteProductAdmin(pId);
      } catch {}
    }
    for (const postId of createdPostIds) {
      try {
        await db.deleteFeedPost(postId);
      } catch {}
    }
    for (const uId of createdUserIds) {
      try {
        await database.prepare('DELETE FROM users WHERE id = ?').run(uId);
      } catch {}
    }
  });

  it('computes real follower/following counts, published Market Feed posts, store products, and strips PII for sellers', async () => {
    const payload = await buildPublicProfilePayload(sellerUser.id, {
      id: buyerUser.id,
      role: 'buyer',
    });

    expect(payload).not.toBeNull();
    expect(payload!.profile.id).toBe(sellerUser.id);
    expect(payload!.profile.store_name).toBe(`Artisan Studio ${unique}`);
    expect((payload!.profile as any).email).toBeUndefined();
    expect((payload!.profile as any).phone).toBeUndefined();
    expect((payload!.profile as any).password_hash).toBeUndefined();

    // Real DB followers count derived from buyerUser.following_sellers
    expect(payload!.stats.followersCount).toBe(1);
    expect(payload!.stats.followingCount).toBe(0);
    expect(payload!.isFollowingByViewer).toBe(true);
    expect(payload!.isOwnProfile).toBe(false);
    expect(payload!.followers[0].id).toBe(buyerUser.id);
    expect((payload!.followers[0] as any).email).toBeUndefined();

    // Published posts only
    expect(payload!.posts.map((p) => p.id)).toEqual([sellerPostId]);
    expect(payload!.stats.postsCount).toBe(1);

    // Active products only (draft excluded)
    expect(payload!.products.length).toBe(1);
    expect(payload!.products[0].title).toBe(`Ceramic Vase ${unique}`);
    expect(payload!.stats.productsCount).toBe(1);
  });

  it('supports buyer profiles with published posts, resolved following list, and zero store products', async () => {
    const payload = await buildPublicProfilePayload(buyerUser.id, {
      id: buyerUser.id,
      role: 'buyer',
    });

    expect(payload).not.toBeNull();
    expect(payload!.isOwnProfile).toBe(true);
    expect(payload!.stats.followersCount).toBe(0);
    expect(payload!.stats.followingCount).toBe(1);
    expect(payload!.following[0].id).toBe(sellerUser.id);
    expect(payload!.following[0].name).toBe(`Artisan Studio ${unique}`);
    expect(payload!.posts.map((p) => p.id)).toEqual([buyerPostId]);
    expect(payload!.products).toEqual([]);
  });
});
