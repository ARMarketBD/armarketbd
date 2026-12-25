// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { ManageMarketFeedView } from '../../src/components/admin/views/ManageMarketFeedView';
import { MarketFeedPage } from '../../src/pages/MarketFeedPage';
import { withFeedPosts } from './feedPosts';
import { AccountBannedModal } from '../../src/components/AccountBannedModal';
import {
  FeedReportRecord,
  MARKET_FEED_REPORT_REASONS,
  marketFeedReportApi,
} from '../../src/services/marketFeedReportService';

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

const samplePostReport: FeedReportRecord = {
  id: 'mfr_post_1',
  report_type: 'post',
  reason: 'Spam or Scam Content',
  details: 'Suspicious external link posted.',
  status: 'pending',
  reporter_user_id: 'usr_buyer_1',
  reporter_name: 'Rahim Uddin',
  reporter_phone: '01711112222',
  reporter_email: 'rahim@example.com',
  reported_user_id: 'usr_seller_1',
  reported_name: 'Dhaka Electronics Hub',
  reported_phone: '01822223333',
  reported_email: 'seller@dhaka.com',
  post_id: 'post-own-1',
  comment_id: null,
  content_title: 'Bulk Smart Watch Lot',
  content_snapshot: 'DM for off-platform flash pricing!',
  content_media: [],
  content_status: 'published',
  last_action: null,
  admin_notes: '',
  escalation_note: '',
  reviewed_by: null,
  reviewed_at: null,
  action_history: [],
  created_at: '2026-11-19T08:00:00.000Z',
  updated_at: '2026-11-19T08:00:00.000Z',
  reported_user_state: {
    exists: true,
    role: 'seller',
    is_locked: false,
    is_suspended: false,
    is_banned: false,
    feed_restricted: false,
    warnings_count: 0,
  },
};

const sampleCommentReport: FeedReportRecord = {
  id: 'mfr_comment_1',
  report_type: 'comment',
  reason: 'Harassment or Hate Speech',
  details: 'Rude personal attack in comment thread.',
  status: 'pending',
  reporter_user_id: 'usr_buyer_2',
  reporter_name: 'Karim Traders',
  reporter_phone: '01933334444',
  reporter_email: 'karim@example.com',
  reported_user_id: 'usr_buyer_3',
  reported_name: 'Bad Actor Account',
  reported_phone: '01644445555',
  reported_email: 'badactor@example.com',
  post_id: 'post-own-1',
  comment_id: 'c-1',
  content_title: 'Wholesale Sourcing Thread',
  content_snapshot: 'Offensive reply comment snapshot',
  content_media: [],
  content_status: 'published',
  last_action: null,
  admin_notes: '',
  escalation_note: '',
  reviewed_by: null,
  reviewed_at: null,
  action_history: [],
  created_at: '2026-11-19T08:05:00.000Z',
  updated_at: '2026-11-19T08:05:00.000Z',
  reported_user_state: {
    exists: true,
    role: 'buyer',
    is_locked: false,
    is_suspended: false,
    is_banned: false,
    feed_restricted: false,
    warnings_count: 0,
  },
};

describe('Market Feed Post & Comment Report UI Workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: 'usr_buyer_1',
      name: 'Rahim Uddin',
      email: 'rahim@example.com',
      phone: '01711112222',
      role: 'buyer',
      is_verified: true,
      feed_restricted: false,
      feed_restriction_reason: '',
      joined_groups: [],
    };
  });

  afterEach(() => {
    cleanup();
  });

  it('ManageMarketFeedView renders Post Report & Comment Report tabs, displays Reporter & Reported User details, receives live SSE reports, and triggers moderation actions', async () => {
    let streamHandlers: any = null;
    vi.spyOn(marketFeedReportApi, 'listAdminReports').mockResolvedValue({
      success: true,
      reports: [samplePostReport, sampleCommentReport],
      counts: {
        total: 2,
        postTotal: 1,
        commentTotal: 1,
        postPending: 1,
        commentPending: 1,
        escalated: 0,
        resolved: 0,
        dismissed: 0,
      },
    });
    vi.spyOn(marketFeedReportApi, 'connectReportStream').mockImplementation((handlers) => {
      streamHandlers = handlers;
      handlers.onConnected?.();
      return () => {};
    });
    const actionSpy = vi.spyOn(marketFeedReportApi, 'executeAction').mockResolvedValue({
      success: true,
      report: { ...samplePostReport, content_status: 'removed', last_action: 'Removed Content' },
      message: 'Post removed from public Market Feed.',
    });

    const onShowToast = vi.fn();
    const onPendingCountChange = vi.fn();

    mockAuthState.user = {
      id: 'usr_armarket_super_admin',
      name: 'AR Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
    };

    render(
      <ManageMarketFeedView
        onShowToast={onShowToast}
        onPendingCountChange={onPendingCountChange}
      />
    );

    // Wait for initial load on Post Report tab
    await waitFor(() => {
      expect(screen.getByText('Dhaka Electronics Hub')).toBeTruthy();
    });
    expect(screen.getByText('Rahim Uddin')).toBeTruthy();
    expect(screen.getByText('01711112222')).toBeTruthy();
    expect(screen.getByText('seller@dhaka.com')).toBeTruthy();
    expect(screen.getByText('Live Sync Active')).toBeTruthy();

    // Switch to Comment Report tab
    fireEvent.click(screen.getByRole('tab', { name: /Comment Report/i }));
    await waitFor(() => {
      expect(screen.getByText('Bad Actor Account')).toBeTruthy();
      expect(screen.getByText('Karim Traders')).toBeTruthy();
    });

    // Live SSE report arrives on Comment tab
    streamHandlers.onReportCreated?.({
      ...sampleCommentReport,
      id: 'mfr_comment_live',
      reported_name: 'Live Reported Commenter',
    });

    await waitFor(() => {
      expect(screen.getByText('Live Reported Commenter')).toBeTruthy();
    });

    // Switch back to Post Report tab, open View Content modal, and click Remove Content
    fireEvent.click(screen.getByRole('tab', { name: /Post Report/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /View Content/i })[0]);

    await waitFor(() => {
      expect(screen.getByText(/Report Inspection — Spam or Scam Content/i)).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /^Remove Content$/i })[0]);
    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith('mfr_post_1', 'remove_content', undefined);
    });
  });

  it('ManageMarketFeedView portals the 12-action dropdown outside table overflow with upward-aware placement for bottom rows', async () => {
    vi.spyOn(marketFeedReportApi, 'listAdminReports').mockResolvedValue({
      success: true,
      reports: [samplePostReport],
      counts: {
        total: 1,
        postTotal: 1,
        commentTotal: 0,
        postPending: 1,
        commentPending: 0,
        escalated: 0,
        resolved: 0,
        dismissed: 0,
      },
    });
    vi.spyOn(marketFeedReportApi, 'connectReportStream').mockImplementation((handlers) => {
      handlers.onConnected?.();
      return () => {};
    });
    const actionSpy = vi.spyOn(marketFeedReportApi, 'executeAction').mockResolvedValue({
      success: true,
      report: { ...samplePostReport, status: 'dismissed', last_action: 'Dismissed Report' },
      message: 'Report dismissed.',
    });

    mockAuthState.user = {
      id: 'usr_armarket_super_admin',
      name: 'AR Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
    };

    const { container } = render(
      <ManageMarketFeedView onShowToast={vi.fn()} onPendingCountChange={vi.fn()} />
    );

    // Outside in table row: ONLY View Content and 3-dot More moderation actions buttons exist (no Resolve/Remove/Restore/Warn/Dismiss outside)
    expect(screen.queryByRole('button', { name: /^Resolve$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Remove$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Restore$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Warn$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Dismiss$/i })).toBeNull();

    const moreBtn = await screen.findByRole('button', { name: /More moderation actions/i });
    // Simulate a bottom-of-viewport row trigger so the menu flips upward
    vi.spyOn(moreBtn, 'getBoundingClientRect').mockReturnValue({
      top: 700,
      bottom: 730,
      left: 900,
      right: 932,
      width: 32,
      height: 30,
      x: 900,
      y: 700,
      toJSON: () => ({}),
    } as DOMRect);

    fireEvent.click(moreBtn);

    const menu = await screen.findByRole('menu');
    expect(menu.getAttribute('data-placement')).toBe('top');
    expect(menu.className).toContain('z-50');
    // Portaled outside the table container so overflow-x-auto never clips it
    expect(container.contains(menu)).toBe(false);
    expect(document.body.contains(menu)).toBe(true);

    // All 12 actions are rendered inside the portaled menu
    const expectedActions = [
      'View Content',
      'Remove Content',
      'Suspend Content',
      'Restore Content',
      'Delete Permanently',
      'Send Warning',
      'Restrict User',
      'Suspend User',
      'Ban User',
      'Dismiss Report',
      'Mark as Resolved',
      'Escalate Report',
    ];
    for (const label of expectedActions) {
      expect(screen.getByRole('menuitem', { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole('menuitem', { name: 'Dismiss Report' }));
    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith('mfr_post_1', 'dismiss_report', undefined);
    });
  });

  it('ManageMarketFeedView toggles Unsuspend User & Unban User inside 3-dot menu and AccountBannedModal locks until unbanned', async () => {
    const suspendedReport: FeedReportRecord = {
      ...samplePostReport,
      id: 'mfr_suspended_1',
      reported_user_state: {
        exists: true,
        role: 'buyer',
        is_locked: false,
        is_suspended: true,
        is_banned: false,
        feed_restricted: false,
        warnings_count: 0,
      },
    };
    const bannedReport: FeedReportRecord = {
      ...samplePostReport,
      id: 'mfr_banned_1',
      reported_name: 'Banned Merchant Account',
      reported_user_id: 'usr_banned_1',
      reported_user_state: {
        exists: true,
        role: 'buyer',
        is_locked: true,
        is_suspended: false,
        is_banned: true,
        feed_restricted: false,
        warnings_count: 0,
      },
    };

    vi.spyOn(marketFeedReportApi, 'listAdminReports').mockResolvedValue({
      success: true,
      reports: [suspendedReport, bannedReport],
      counts: {
        total: 2,
        postTotal: 2,
        commentTotal: 0,
        postPending: 2,
        commentPending: 0,
        escalated: 0,
        resolved: 0,
        dismissed: 0,
      },
    });
    vi.spyOn(marketFeedReportApi, 'connectReportStream').mockImplementation((handlers) => {
      handlers.onConnected?.();
      return () => {};
    });
    const actionSpy = vi.spyOn(marketFeedReportApi, 'executeAction').mockResolvedValue({
      success: true,
      report: {
        ...suspendedReport,
        reported_user_state: {
          ...suspendedReport.reported_user_state!,
          is_suspended: false,
        },
      },
      message: 'Restored',
    });

    mockAuthState.user = {
      id: 'usr_armarket_super_admin',
      name: 'AR Super Admin',
      email: 'admin@armarket.com',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
    };

    render(<ManageMarketFeedView onShowToast={vi.fn()} onPendingCountChange={vi.fn()} />);

    const moreBtns = await screen.findAllByRole('button', { name: /More moderation actions/i });
    expect(moreBtns).toHaveLength(2);

    // Row 1 (suspended user) -> shows Unsuspend User in 3-dot menu
    fireEvent.click(moreBtns[0]);
    const unsuspendItem = await screen.findByRole('menuitem', { name: 'Unsuspend User' });
    fireEvent.click(unsuspendItem);
    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith('mfr_suspended_1', 'unsuspend_user', undefined);
    });

    // Row 2 (banned user) -> shows Unban User in 3-dot menu
    fireEvent.click(moreBtns[1]);
    const unbanItem = await screen.findByRole('menuitem', { name: 'Unban User' });
    fireEvent.click(unbanItem);
    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith('mfr_banned_1', 'unban_user', undefined);
    });

    cleanup();

    // AccountBannedModal renders persistent lock dialog while is_banned === true and closes when unbanned
    mockAuthState.user = {
      id: 'usr_buyer_1',
      name: 'Rahim Uddin',
      email: 'rahim@example.com',
      role: 'buyer',
      is_banned: true,
      ban_reason: 'Repeated counterfeit listings',
    };
    const { rerender } = render(<AccountBannedModal />);
    expect(screen.getByTestId('account-banned-modal')).toBeTruthy();
    expect(screen.getByText('Your Account Has Been Banned')).toBeTruthy();
    expect(screen.getByText('Repeated counterfeit listings')).toBeTruthy();

    mockAuthState.user = {
      ...mockAuthState.user,
      is_banned: false,
      ban_reason: '',
    };
    rerender(<AccountBannedModal />);
    expect(screen.queryByTestId('account-banned-modal')).toBeNull();
  });

  it('MarketFeedPage opens Report Comment & Report Post modals with standardized reasons and shows feed restriction notice when feed_restricted', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(withFeedPosts(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/posts')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            posts: [],
            moderationState: {
              hiddenPostIds: [],
              hiddenCommentIds: [],
              commentsByPost: {},
            },
          }),
        } as Response;
      }
      return {
        ok: true,
        json: async () => ({ success: true, statusMap: {}, groups: [], products: [] }),
      } as Response;
    }));

    const submitSpy = vi.spyOn(marketFeedReportApi, 'submitReport').mockResolvedValue({
      success: true,
      message: 'Report submitted successfully.',
    });

    render(<MarketFeedPage />);

    fireEvent.click((await screen.findAllByRole('button', { name: /comment/i }))[0]);
    const commentMenuBtns = await screen.findAllByLabelText(/Comment actions for/i);
    expect(commentMenuBtns.length).toBeGreaterThan(0);
    fireEvent.click(commentMenuBtns[0]);

    fireEvent.click(screen.getByRole('button', { name: /Report Comment/i }));

    await waitFor(() => {
      expect(screen.getByText(/Why are you reporting this comment\?/i)).toBeTruthy();
    });

    for (const reason of MARKET_FEED_REPORT_REASONS) {
      expect(screen.getByText(reason)).toBeTruthy();
    }

    fireEvent.click(screen.getByLabelText('Harassment or Hate Speech'));
    fireEvent.click(screen.getByRole('button', { name: /Submit Report/i }));

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          report_type: 'comment',
          reason: 'Harassment or Hate Speech',
        }),
        'usr_buyer_1'
      );
    });

    cleanup();

    // Verify feed_restricted user sees restriction banner blocking Market Feed posting/commenting only
    mockAuthState.user = {
      ...mockAuthState.user,
      feed_restricted: true,
      feed_restriction_reason: 'Repeated spam comments',
    };

    render(<MarketFeedPage />);
    expect(screen.getByText('Market Feed Posting & Commenting Restricted')).toBeTruthy();

    cleanup();

    // Verify suspended user sees Market Feed suspension banner (posts & comments disabled)
    mockAuthState.user = {
      ...mockAuthState.user,
      feed_restricted: false,
      is_suspended: true,
      suspension_reason: 'Temporary Market Feed suspension for policy review',
    };

    render(<MarketFeedPage />);
    expect(screen.getByText('Market Feed Suspended — Posts & Comments Disabled')).toBeTruthy();
  });
});
