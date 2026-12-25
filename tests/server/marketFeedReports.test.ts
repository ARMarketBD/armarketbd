import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { authenticate } from '../../app/Http/Middleware/security';
import { tokenService } from '../../app/Services/tokenService';
import {
  getActiveSseClientCount,
  marketFeedReportService,
  subscribeReportSseClient,
} from '../../app/Services/marketFeedReportService';

describe('Real-Time Market Feed Post & Comment Report Management System', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];
  const createdCommentIds: string[] = [];
  const createdReportIds: string[] = [];
  const createdOverrideKeys: string[] = [];

  let adminUser: User;
  let reporterUser: User;
  let offenderUser: User;
  let offenderPostId: string;

  beforeAll(async () => {
    const existingAdmin = await db.findUserByEmail('admin@armarket.com');
    if (existingAdmin) {
      adminUser = existingAdmin;
    } else {
      adminUser = await db.createUser({
        name: 'Test Super Admin',
        email: `admin_mfr_${unique}@armarket.com`,
        password_hash: 'hash',
        role: 'admin',
        phone: '01711000000',
        is_verified: true,
        two_factor_enabled: false,
      } as any);
      createdUserIds.push(adminUser.id);
    }

    reporterUser = await db.createUser({
      name: `Reporter User ${unique}`,
      email: `reporter_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      phone: '01799000111',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(reporterUser.id);

    offenderUser = await db.createUser({
      name: `Offender Merchant ${unique}`,
      email: `offender_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      phone: '01888000222',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(offenderUser.id);

    offenderPostId = `post_test_${unique}`;
    await db.updateUser(offenderUser.id, {
      posts: [
        {
          id: offenderPostId,
          article_title: `Bulk Offer ${unique}`,
          content: 'Original promotional trade listing content',
          image_url: '/uploads/feed/sample.webp',
          image_urls: ['/uploads/feed/sample.webp'],
          tag: '#Wholesale',
          status: 'published',
          created_at: new Date().toISOString(),
        },
      ],
    });
    createdPostIds.push(offenderPostId);
    createdOverrideKeys.push(`post:${offenderPostId}`);
  });

  afterAll(async () => {
    for (const rId of createdReportIds) {
      try {
        await database.prepare('DELETE FROM feed_reports WHERE id = ?').run(rId);
      } catch {}
    }
    for (const cId of createdCommentIds) {
      try {
        await database.prepare('DELETE FROM feed_comments WHERE id = ?').run(cId);
      } catch {}
    }
    for (const key of createdOverrideKeys) {
      try {
        await database.prepare('DELETE FROM feed_content_overrides WHERE target_key = ?').run(key);
      } catch {}
    }
    for (const pId of createdPostIds) {
      try {
        await db.deleteFeedPost(pId);
      } catch {}
    }
    for (const uId of createdUserIds) {
      try {
        await database.prepare('DELETE FROM users WHERE id = ?').run(uId);
      } catch {}
    }
  });

  it('persists comments, broadcasts SSE events on report creation & moderation, and separates post vs comment tabs', async () => {
    const sseWrites: string[] = [];
    const mockRes: any = {
      setHeader: () => {},
      flushHeaders: () => {},
      write: (chunk: string) => {
        sseWrites.push(chunk);
        return true;
      },
    };

    const beforeClientCount = getActiveSseClientCount();
    const unsubscribe = subscribeReportSseClient(mockRes);
    expect(getActiveSseClientCount()).toBe(beforeClientCount + 1);
    expect(sseWrites.some((w) => w.includes('event: connected'))).toBe(true);

    // Create comment
    const comment = await marketFeedReportService.createComment({
      postId: offenderPostId,
      user: offenderUser,
      content: `Suspicious off-platform payment comment ${unique}`,
    });
    createdCommentIds.push(comment.id);
    createdOverrideKeys.push(`comment:${comment.id}`);

    // Submit Post Report
    const postReport = await marketFeedReportService.submitReport({
      reporterUser,
      reportType: 'post',
      postId: offenderPostId,
      reason: 'Spam or Scam Content',
      details: 'Duplicate spam solicitation.',
    });
    createdReportIds.push(postReport.id);

    expect(postReport.report_type).toBe('post');
    expect(postReport.reporter_name).toBe(reporterUser.name);
    expect(postReport.reporter_phone).toBe('01799000111');
    expect(postReport.reporter_email).toBe(reporterUser.email);
    expect(postReport.reported_name).toBe(offenderUser.name);
    expect(postReport.reported_phone).toBe('01888000222');
    expect(postReport.reported_email).toBe(offenderUser.email);
    expect(postReport.content_status).toBe('published');

    // Submit Comment Report
    const commentReport = await marketFeedReportService.submitReport({
      reporterUser,
      reportType: 'comment',
      postId: offenderPostId,
      commentId: comment.id,
      reason: 'Harassment or Hate Speech',
      details: 'Abusive reply in thread.',
    });
    createdReportIds.push(commentReport.id);

    expect(commentReport.report_type).toBe('comment');
    expect(commentReport.comment_id).toBe(comment.id);
    expect(commentReport.reported_name).toBe(offenderUser.name);
    expect(commentReport.content_snapshot).toContain('Suspicious off-platform payment comment');

    // SSE stream received real-time report:created payloads
    const createdEvents = sseWrites.filter((w) => w.includes('event: report:created'));
    expect(createdEvents.length).toBeGreaterThanOrEqual(2);
    expect(createdEvents.some((w) => w.includes(postReport.id))).toBe(true);
    expect(createdEvents.some((w) => w.includes(commentReport.id))).toBe(true);

    // Tab filtering separates Post Reports from Comment Reports
    const postList = await marketFeedReportService.listReports({ reportType: 'post' });
    const commentList = await marketFeedReportService.listReports({ reportType: 'comment' });
    expect(postList.reports.some((r) => r.id === postReport.id)).toBe(true);
    expect(postList.reports.some((r) => r.id === commentReport.id)).toBe(false);
    expect(commentList.reports.some((r) => r.id === commentReport.id)).toBe(true);
    expect(commentList.reports.some((r) => r.id === postReport.id)).toBe(false);

    unsubscribe();
    expect(getActiveSseClientCount()).toBe(beforeClientCount);
  });

  it('executes all 12 moderation actions with soft-hide/restore semantics and feed-only restriction', async () => {
    const comment = await marketFeedReportService.createComment({
      postId: offenderPostId,
      user: offenderUser,
      content: `Moderatable comment ${unique}`,
    });
    createdCommentIds.push(comment.id);
    createdOverrideKeys.push(`comment:${comment.id}`);

    const postReport = await marketFeedReportService.submitReport({
      reporterUser,
      reportType: 'post',
      postId: offenderPostId,
      reason: 'Counterfeit or Illegal Products',
    });
    createdReportIds.push(postReport.id);

    const commentReport = await marketFeedReportService.submitReport({
      reporterUser,
      reportType: 'comment',
      postId: offenderPostId,
      commentId: comment.id,
      reason: 'Impersonation or False Identity',
    });
    createdReportIds.push(commentReport.id);

    // 1. View Content
    const viewed = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'view_content',
      adminUser,
    });
    expect(viewed.targetContent?.id).toBe(offenderPostId);

    // 2. Remove Content (soft-hide post)
    const removed = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'remove_content',
      adminUser,
      note: 'Removed pending inspection',
    });
    expect(removed.report.content_status).toBe('removed');
    expect((await marketFeedReportService.getPublicModerationState()).hiddenPostIds).toContain(offenderPostId);
    expect(db.findPostById(offenderPostId)?.post.status).toBe('unpublished');

    // 3. Restore Content (recovers removed post)
    const restored = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'restore_content',
      adminUser,
    });
    expect(restored.report.content_status).toBe('published');
    expect((await marketFeedReportService.getPublicModerationState()).hiddenPostIds).not.toContain(
      offenderPostId
    );
    expect(db.findPostById(offenderPostId)?.post.status).toBe('published');

    // 4. Suspend Content (soft-hide comment) & Restore Content
    const suspendedContent = await marketFeedReportService.executeAction({
      reportId: commentReport.id,
      action: 'suspend_content',
      adminUser,
    });
    expect(suspendedContent.report.content_status).toBe('suspended');
    expect((await marketFeedReportService.getPublicModerationState()).hiddenCommentIds).toContain(comment.id);

    const restoredComment = await marketFeedReportService.executeAction({
      reportId: commentReport.id,
      action: 'restore_content',
      adminUser,
    });
    expect(restoredComment.report.content_status).toBe('published');
    expect((await marketFeedReportService.getPublicModerationState()).hiddenCommentIds).not.toContain(
      comment.id
    );

    // 5. Send Warning
    const warned = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'send_warning',
      adminUser,
      warningMessage: 'First warning for policy compliance.',
    });
    expect(warned.report.reported_user_state?.warnings_count).toBeGreaterThanOrEqual(1);
    expect(
      (await db.findUserById(offenderUser.id))?.notifications?.some((n) => n.title === 'Community Guidelines Warning')
    ).toBe(true);

    // 6. Restrict User (blocks Market Feed posts & comments ONLY)
    const restricted = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'restrict_user',
      adminUser,
      note: 'Spam links in feed',
    });
    expect(restricted.report.reported_user_state?.feed_restricted).toBe(true);
    const refreshedRestrictedUser = (await db.findUserById(offenderUser.id))!;
    expect(refreshedRestrictedUser.feed_restricted).toBe(true);
    expect(refreshedRestrictedUser.is_suspended).toBe(false);
    expect(refreshedRestrictedUser.is_banned).toBe(false);

    await expect(async () =>
      await marketFeedReportService.createComment({
        postId: offenderPostId,
        user: refreshedRestrictedUser,
        content: 'Should be blocked while restricted',
      })
    ).rejects.toThrowError(/restricted from creating Market Feed posts and comments/i);

    // 7. Escalate Report
    const escalated = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'escalate_report',
      adminUser,
      note: 'Needs senior compliance review',
    });
    expect(escalated.report.status).toBe('escalated');
    expect(escalated.report.escalation_note).toContain('senior compliance');

    // 8. Mark as Resolved
    const resolved = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'mark_resolved',
      adminUser,
    });
    expect(resolved.report.status).toBe('resolved');

    // 9. Dismiss Report
    const dismissed = await marketFeedReportService.executeAction({
      reportId: commentReport.id,
      action: 'dismiss_report',
      adminUser,
    });
    expect(dismissed.report.status).toBe('dismissed');

    // 10. Delete Permanently (irreversible)
    const deleted = await marketFeedReportService.executeAction({
      reportId: commentReport.id,
      action: 'delete_permanently',
      adminUser,
    });
    expect(deleted.report.content_status).toBe('deleted');
    expect(await marketFeedReportService.getCommentById(comment.id)).toBeNull();
    await expect(async () =>
      await marketFeedReportService.executeAction({
        reportId: commentReport.id,
        action: 'restore_content',
        adminUser,
      })
    ).rejects.toThrowError(/cannot be restored/i);

    // 11. Suspend User (Market Feed posts & comments ONLY; account stays unlocked for login/shopping/orders/dashboard)
    const suspendedUser = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'suspend_user',
      adminUser,
      note: 'Temporary Market Feed suspension',
    });
    expect(suspendedUser.report.reported_user_state?.is_suspended).toBe(true);
    const suspendedRecord = (await db.findUserById(offenderUser.id))!;
    expect(suspendedRecord.is_suspended).toBe(true);
    expect(Boolean(suspendedRecord.is_locked)).toBe(false);

    await expect(async () =>
      await marketFeedReportService.createComment({
        postId: offenderPostId,
        user: suspendedRecord,
        content: 'Blocked while suspended',
      })
    ).rejects.toThrowError(/suspended/i);

    // Suspended user still passes authenticate middleware for normal shopping/profile/dashboard routes
    const accessToken = tokenService.generateAccessToken({
      userId: offenderUser.id,
      email: offenderUser.email,
      role: offenderUser.role,
    });
    let suspendedProfileNextCalled = false;
    await authenticate(
      {
        headers: { authorization: `Bearer ${accessToken}` },
        cookies: {},
        originalUrl: '/api/user/profile',
        baseUrl: '/api/user',
        path: '/profile',
        method: 'GET',
      } as any,
      {
        status: () => ({ json: () => {} }),
      } as any,
      () => {
        suspendedProfileNextCalled = true;
      }
    );
    expect(suspendedProfileNextCalled).toBe(true);

    // 12. Unsuspend User restores Market Feed commenting
    const unsuspendedUser = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'unsuspend_user',
      adminUser,
    });
    expect(unsuspendedUser.report.reported_user_state?.is_suspended).toBe(false);
    expect((await db.findUserById(offenderUser.id))?.is_suspended).toBe(false);

    // Clear feed_restricted for comment restore check
    await db.updateUser(offenderUser.id, { feed_restricted: false, feed_restriction_reason: '' });
    const restoredFeedComment = await marketFeedReportService.createComment({
      postId: offenderPostId,
      user: (await db.findUserById(offenderUser.id))!,
      content: `Allowed after unsuspend ${unique}`,
    });
    createdCommentIds.push(restoredFeedComment.id);
    expect(restoredFeedComment.id).toBeTruthy();

    // 13. Ban User locks dashboard & protected APIs while keeping /api/auth/me accessible for Ban Popup
    const bannedUser = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'ban_user',
      adminUser,
      note: 'Severe permanent ban',
    });
    expect(bannedUser.report.reported_user_state?.is_banned).toBe(true);
    expect((await db.findUserById(offenderUser.id))?.is_banned).toBe(true);
    expect((await db.findUserById(offenderUser.id))?.is_locked).toBe(true);

    let authMeAllowed = false;
    await authenticate(
      {
        headers: { authorization: `Bearer ${accessToken}` },
        cookies: {},
        originalUrl: '/api/auth/me',
        baseUrl: '/api/auth',
        path: '/me',
        method: 'GET',
      } as any,
      {
        status: () => ({ json: () => {} }),
      } as any,
      () => {
        authMeAllowed = true;
      }
    );
    expect(authMeAllowed).toBe(true);

    let bannedProfileStatus = 0;
    let bannedProfileBody: any = null;
    await authenticate(
      {
        headers: { authorization: `Bearer ${accessToken}` },
        cookies: {},
        originalUrl: '/api/user/profile',
        baseUrl: '/api/user',
        path: '/profile',
        method: 'GET',
      } as any,
      {
        status: (code: number) => {
          bannedProfileStatus = code;
          return {
            json: (body: any) => {
              bannedProfileBody = body;
            },
          };
        },
      } as any,
      () => {}
    );
    expect(bannedProfileStatus).toBe(403);
    expect(bannedProfileBody?.code).toBe('ACCOUNT_BANNED');

    // 14. Unban User clears ban & lock and restores dashboard/API access
    const unbannedUser = await marketFeedReportService.executeAction({
      reportId: postReport.id,
      action: 'unban_user',
      adminUser,
    });
    expect(unbannedUser.report.reported_user_state?.is_banned).toBe(false);
    const clearedUser = (await db.findUserById(offenderUser.id))!;
    expect(clearedUser.is_banned).toBe(false);
    expect(clearedUser.is_locked).toBe(false);
    expect(clearedUser.is_suspended).toBe(false);
    expect(clearedUser.feed_restricted).toBe(false);

    let unbannedProfileNextCalled = false;
    await authenticate(
      {
        headers: { authorization: `Bearer ${accessToken}` },
        cookies: {},
        originalUrl: '/api/user/profile',
        baseUrl: '/api/user',
        path: '/profile',
        method: 'GET',
      } as any,
      {
        status: () => ({ json: () => {} }),
      } as any,
      () => {
        unbannedProfileNextCalled = true;
      }
    );
    expect(unbannedProfileNextCalled).toBe(true);
  });
});
