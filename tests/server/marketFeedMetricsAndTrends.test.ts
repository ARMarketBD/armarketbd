import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { recordProfileView } from '../../app/Services/profileService';
import {
  getMarketFeedTrends,
  getRankedMarketFeed,
  getUserFeedSidebarSummary,
  invalidateFeedRankingCache,
  trackFeedImpressions,
} from '../../app/Services/marketFeedRankingService';
import { upsertFeedPostRecord } from '../../app/Services/marketFeedSyncService';

const NOW = new Date().toISOString();

describe('Real Market Feed Sidebar Metrics & Market Trends Service', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdGroupIds: string[] = [];
  const uniqueHashtagA = `#DhakaWholesale_${unique}`;
  const uniqueHashtagB = `#WinterStock_${unique}`;
  const uniqueHashtagHidden = `#HiddenDraftTag_${unique}`;

  let ownerUser: User;
  let viewerUserA: User;
  let viewerUserB: User;
  let activePost1Id: string;
  let activePost2Id: string;
  let draftPostId: string;
  let activeGroupId: string;
  let blockedGroupId: string;

  beforeAll(async () => {
    ownerUser = await db.createUser({
      name: `Metrics Owner ${unique}`,
      email: `metrics_owner_${unique}@example.com`,
      password_hash: 'hash',
      role: 'seller',
      business_type: 'Wholesaler',
      seller_status: 'approved',
      store_name: `Metrics Store ${unique}`,
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(ownerUser.id);

    viewerUserA = await db.createUser({
      name: `Viewer A ${unique}`,
      email: `viewer_a_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(viewerUserA.id);

    viewerUserB = await db.createUser({
      name: `Viewer B ${unique}`,
      email: `viewer_b_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(viewerUserB.id);

    activePost1Id = `post_m1_${unique}`;
    activePost2Id = `post_m2_${unique}`;
    draftPostId = `post_mdraft_${unique}`;

    const testPosts = [
      {
        id: activePost1Id,
        article_title: `Lot 1 ${uniqueHashtagA}`,
        content: `Fresh stock ${uniqueHashtagA} and ${uniqueHashtagA.toLowerCase()} arriving today. ${uniqueHashtagB}`,
        status: 'published',
        created_at: new Date().toISOString(),
      },
      {
        id: activePost2Id,
        article_title: `Lot 2`,
        content: `More details on ${uniqueHashtagA} for verified buyers.`,
        status: 'published',
        created_at: new Date().toISOString(),
      },
      {
        id: draftPostId,
        article_title: `Draft Hidden`,
        content: `Should not count ${uniqueHashtagHidden} or ${uniqueHashtagA}`,
        status: 'unpublished',
        created_at: new Date().toISOString(),
      },
    ];
    await db.updateUser(ownerUser.id, { posts: testPosts });
    const refreshedOwner = await db.findUserById(ownerUser.id) || ownerUser;
    for (const p of testPosts) {
      await upsertFeedPostRecord(p, refreshedOwner);
    }
    createdPostIds.push(activePost1Id, activePost2Id, draftPostId);

    // Give activePost1 some likes so topPost selects it deterministically
    await database.prepare('UPDATE feed_posts SET likes_count = 4, comments_count = 2 WHERE id = ?').run(activePost1Id);
    await database.prepare('UPDATE feed_posts SET likes_count = 1, comments_count = 0 WHERE id = ?').run(activePost2Id);

    activeGroupId = `grp_active_${unique}`;
    blockedGroupId = `grp_blocked_${unique}`;
    createdGroupIds.push(activeGroupId, blockedGroupId);

    await database
      .prepare(
        `INSERT INTO feed_groups (id, name, slug, description, category, privacy, status, is_blocked, members_count, created_by, created_at, updated_at)
         VALUES (?, ?, ?, 'Active Group', 'Trade', 'public', 'active', 0, 1, ?, '${NOW}', '${NOW}')`
      )
      .run(activeGroupId, `Active Group ${unique}`, `active-group-${unique}`, ownerUser.id);

    await database
      .prepare(
        `INSERT INTO feed_groups (id, name, slug, description, category, privacy, status, is_blocked, members_count, created_by, created_at, updated_at)
         VALUES (?, ?, ?, 'Blocked Group', 'Trade', 'public', 'active', 1, 1, ?, '${NOW}', '${NOW}')`
      )
      .run(blockedGroupId, `Blocked Group ${unique}`, `blocked-group-${unique}`, ownerUser.id);

    invalidateFeedRankingCache();
  });

  afterAll(async () => {
    for (const pId of createdPostIds) {
      try {
        await database.prepare('DELETE FROM feed_impressions WHERE post_id = ?').run(pId);
        await database.prepare('DELETE FROM feed_saves WHERE post_id = ?').run(pId);
        await database.prepare('DELETE FROM feed_posts WHERE id = ?').run(pId);
      } catch {}
    }
    for (const gId of createdGroupIds) {
      try {
        await database.prepare('DELETE FROM feed_group_members WHERE group_id = ?').run(gId);
        await database.prepare('DELETE FROM feed_groups WHERE id = ?').run(gId);
      } catch {}
    }
    for (const uId of createdUserIds) {
      try {
        await database.prepare('DELETE FROM profile_views WHERE profile_user_id = ? OR viewer_id = ?').run(uId, uId);
        await database.prepare('DELETE FROM user_follows WHERE follower_id = ? OR following_id = ?').run(uId, uId);
        await db.deleteUser(uId);
      } catch {}
    }
    invalidateFeedRankingCache();
  });

  it('returns exact zeros when a user has no followers, views, impressions, saves, or joined groups', async () => {
    const emptySummary = await getUserFeedSidebarSummary(viewerUserB.id);
    expect(emptySummary).toEqual({
      followersCount: 0,
      followingCount: 0,
      profileViewsCount: 0,
      postImpressionsCount: 0,
      savedItemsCount: 0,
      joinedGroupsCount: 0,
      topPost: null,
    });
  });

  it('calculates real followers, following, deduplicated profile viewers (skipping self), impressions, saves, and active joined groups', async () => {
    // 1. Follow relations: viewerUserA -> ownerUser, ownerUser -> viewerUserB
    await database
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, '${NOW}')`
      )
      .run(viewerUserA.id, ownerUser.id);
    await database
      .prepare(
        `INSERT INTO user_follows (follower_id, following_id, created_at) VALUES (?, ?, '${NOW}')`
      )
      .run(ownerUser.id, viewerUserB.id);

    // 2. Profile views: self-view ignored, duplicate within 15m deduplicated, second viewer counted
    const selfVisit = await recordProfileView(ownerUser.id, ownerUser.id, 'sess_self');
    expect(selfVisit).toBe(false);

    const firstVisit = await recordProfileView(ownerUser.id, viewerUserA.id, 'sess_a');
    expect(firstVisit).toBe(true);

    const duplicateVisit = await recordProfileView(ownerUser.id, viewerUserA.id, 'sess_a');
    expect(duplicateVisit).toBe(false);

    const secondVisit = await recordProfileView(ownerUser.id, viewerUserB.id, 'sess_b');
    expect(secondVisit).toBe(true);

    const guestVisit = await recordProfileView(ownerUser.id, null, `guest_${unique}`);
    expect(guestVisit).toBe(true);

    const guestDuplicate = await recordProfileView(ownerUser.id, null, `guest_${unique}`);
    expect(guestDuplicate).toBe(false);

    // 3. Post impressions: record for activePost1Id twice (two different viewers -> total views = 2) and non-existent fake ID (ignored)
    await trackFeedImpressions(viewerUserA.id, [{ postId: activePost1Id }, { postId: 'fake_post_does_not_exist' }]);
    await trackFeedImpressions(viewerUserB.id, [{ postId: activePost1Id }, { postId: activePost2Id }]);

    // 4. Saved items: save 1 active post + 1 draft post -> only active post should count!
    await database
      .prepare(`INSERT INTO feed_saves (post_id, user_id, created_at) VALUES (?, ?, '${NOW}')`)
      .run(activePost2Id, ownerUser.id);
    await database
      .prepare(`INSERT INTO feed_saves (post_id, user_id, created_at) VALUES (?, ?, '${NOW}')`)
      .run(draftPostId, ownerUser.id);

    // 5. Joined groups: 1 active + 1 blocked -> only active group should count!
    await database
      .prepare(
        `INSERT INTO feed_group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', '${NOW}')`
      )
      .run(activeGroupId, ownerUser.id);
    await database
      .prepare(
        `INSERT INTO feed_group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', '${NOW}')`
      )
      .run(blockedGroupId, ownerUser.id);

    const summary = await getUserFeedSidebarSummary(ownerUser.id);
    expect(summary.followersCount).toBe(1);
    expect(summary.followingCount).toBe(1);
    expect(summary.profileViewsCount).toBe(3); // viewerUserA + viewerUserB + guest
    expect(summary.postImpressionsCount).toBe(3); // 2 on activePost1Id + 1 on activePost2Id
    expect(summary.savedItemsCount).toBe(1); // activePost2Id only (draftPostId excluded)
    expect(summary.joinedGroupsCount).toBe(1); // activeGroupId only (blockedGroupId excluded)
    expect(summary.topPost).not.toBeNull();
    expect(summary.topPost?.id).toBe(activePost1Id);
    expect(summary.topPost?.likesCount).toBe(4);
    expect(summary.topPost?.commentsCount).toBe(2);
  });

  it('computes real Market Trends hashtags excluding draft/deleted posts and filters ranked feed by hashtag', async () => {
    const trends = await getMarketFeedTrends(20);
    const trendA = trends.find((t) => t.tag.toLowerCase() === uniqueHashtagA.toLowerCase());
    const trendB = trends.find((t) => t.tag.toLowerCase() === uniqueHashtagB.toLowerCase());
    const trendHidden = trends.find((t) => t.tag.toLowerCase() === uniqueHashtagHidden.toLowerCase());

    // activePost1 has #DhakaWholesale twice (deduped to 1) + activePost2 has it once => exact count 2
    expect(trendA).toBeDefined();
    expect(trendA?.postsCount).toBe(2);

    expect(trendB).toBeDefined();
    expect(trendB?.postsCount).toBe(1);

    // Draft post hashtag must never appear
    expect(trendHidden).toBeUndefined();

    // Filtering ranked feed by hashtag matches both active published posts and excludes draft
    const filtered = await getRankedMarketFeed({ tag: uniqueHashtagA, limit: 20 });
    const returnedIds = filtered.posts.map((p) => p.id);
    expect(returnedIds).toContain(activePost1Id);
    expect(returnedIds).toContain(activePost2Id);
    expect(returnedIds).not.toContain(draftPostId);
  });
});
