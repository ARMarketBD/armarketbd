// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MarketFeedPage } from '../../src/pages/MarketFeedPage';

const mockAuthState = vi.hoisted(() => ({
  user: {
    id: 'usr_buyer_poll_1',
    name: 'Tariqul Islam',
    email: 'tariqul@example.com',
    phone: '01755556666',
    role: 'buyer',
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

describe('MarketFeedPage Composer, Facebook-Style Polls & Content Restrictions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockAuthState.user = {
      id: 'usr_buyer_poll_1',
      name: 'Tariqul Islam',
      email: 'tariqul@example.com',
      phone: '01755556666',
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

  it('removes Photo and Write article buttons from composer bar and shows inline Poll button', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        posts: [],
        moderationState: { hiddenPostIds: [], hiddenCommentIds: [], commentsByPost: {} },
        statusMap: {},
        groups: [],
        products: [],
      }),
    } as Response);

    render(<MarketFeedPage />);

    expect(await screen.findByText(/Start a post, share bulk inquiry/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Photo$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Write article/i })).toBeNull();
    expect(screen.getByRole('button', { name: /^Poll$/i })).toBeTruthy();
  });

  it('validates phone numbers and 3rd-party links on polls/posts while allowing current runtime origin links and voting', async () => {
    const serverPollPost = {
      id: 'post_poll_ui_1',
      author_id: 'usr_buyer_poll_1',
      author_name: 'Tariqul Islam',
      author_role: 'buyer',
      content: `Check details at ${window.location.origin}/shop`,
      tag: 'Community Feed',
      status: 'published',
      created_at: new Date().toISOString(),
      poll: {
        question: 'Which courier gives fastest Dhaka delivery?',
        options: [
          { id: 'opt_1', text: 'Steadfast', votesCount: 0, percentage: 0 },
          { id: 'opt_2', text: 'Pathao', votesCount: 0, percentage: 0 },
          { id: 'opt_3', text: 'RedX', votesCount: 0, percentage: 0 },
        ],
        totalVotes: 0,
        userSelectedOptionId: null as string | null,
        allowMultiple: false,
      },
      comments: [],
    };

    let createdOnServer = false;
    let currentVote: string | null = null;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();

      if (url.includes('/api/user/posts/post_poll_ui_1/poll-vote') && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}'));
        currentVote = body.optionId;
        serverPollPost.poll = {
          ...serverPollPost.poll,
          totalVotes: 1,
          userSelectedOptionId: currentVote,
          options: serverPollPost.poll.options.map((o) => ({
            ...o,
            votesCount: o.id === currentVote ? 1 : 0,
            percentage: o.id === currentVote ? 100 : 0,
          })),
        };
        return {
          ok: true,
          json: async () => ({ success: true, poll: serverPollPost.poll }),
        } as Response;
      }

      if (url.endsWith('/api/user/posts') && method === 'POST') {
        createdOnServer = true;
        return {
          ok: true,
          json: async () => ({ success: true, post: serverPollPost }),
        } as Response;
      }

      if (url.includes('/api/user/posts/post_poll_ui_1/comments') && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}'));
        return {
          ok: true,
          json: async () => ({
            success: true,
            comment: {
              id: 'comm_ok_1',
              post_id: 'post_poll_ui_1',
              user_id: 'usr_buyer_poll_1',
              author_name: 'Tariqul Islam',
              author_role: 'Community Member',
              content: body.content,
              status: 'published',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
          }),
        } as Response;
      }

      if (url.includes('/api/posts')) {
        return {
          ok: true,
          json: async () => ({
            success: true,
            posts: createdOnServer ? [serverPollPost] : [],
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

    // Open Poll modal via inline Poll button
    const inlinePollBtn = await screen.findByRole('button', { name: /^Poll$/i });
    fireEvent.click(inlinePollBtn);

    const questionInput = await screen.findByLabelText(/Poll Question/i);
    const opt1Input = screen.getByLabelText('Poll option 1');
    const opt2Input = screen.getByLabelText('Poll option 2');

    // Add a 3rd option
    fireEvent.click(screen.getByRole('button', { name: /Add Option/i }));
    const opt3Input = screen.getByLabelText('Poll option 3');

    // 1. Test blocking phone number in poll option
    fireEvent.change(questionInput, { target: { value: 'Which courier gives fastest Dhaka delivery?' } });
    fireEvent.change(opt1Input, { target: { value: 'Steadfast' } });
    fireEvent.change(opt2Input, { target: { value: 'Call 01712345678' } });
    fireEvent.change(opt3Input, { target: { value: 'RedX' } });
    fireEvent.click(screen.getByRole('button', { name: /Publish Poll/i }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(createdOnServer).toBe(false);

    // 2. Test blocking 3rd-party external link in poll question
    fireEvent.change(opt2Input, { target: { value: 'Pathao' } });
    fireEvent.change(questionInput, { target: { value: 'Vote here https://outside-site.com/poll' } });
    fireEvent.click(screen.getByRole('button', { name: /Publish Poll/i }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/External 3rd-party links/i);
    expect(createdOnServer).toBe(false);

    // 3. Valid poll + current website runtime origin link in context succeeds
    fireEvent.change(questionInput, { target: { value: 'Which courier gives fastest Dhaka delivery?' } });
    const contextTextarea = screen.getByPlaceholderText(/Add optional context about this poll/i);
    fireEvent.change(contextTextarea, { target: { value: `Check details at ${window.location.origin}/shop` } });
    fireEvent.click(screen.getByRole('button', { name: /Publish Poll/i }));

    await waitFor(() => {
      expect(createdOnServer).toBe(true);
    });

    // Poll appears in feed stream and user can vote & switch vote
    expect(await screen.findByText('Which courier gives fastest Dhaka delivery?')).toBeTruthy();
    const radioOpt1 = screen.getByRole('radio', { name: /Steadfast/i });
    fireEvent.click(radioOpt1);

    await waitFor(() => {
      const voteCall = fetchSpy.mock.calls.find(([u]) => String(u).includes('/poll-vote'));
      expect(voteCall).toBeTruthy();
    });

    expect(await screen.findByText('100%')).toBeTruthy();

    // Switch choice to Pathao
    const radioOpt2 = screen.getByRole('radio', { name: /Pathao/i });
    fireEvent.click(radioOpt2);

    await waitFor(() => {
      expect(radioOpt2.getAttribute('aria-checked')).toBe('true');
      expect(radioOpt1.getAttribute('aria-checked')).toBe('false');
    });

    // Open comments on the poll post and test phone/3rd-party link blocking vs own-origin link
    const commentToggleButtons = screen.getAllByRole('button', { name: /^Comment$/i });
    fireEvent.click(commentToggleButtons[0]);

    const commentInputs = await screen.findAllByPlaceholderText(/Add a comment or ask for pricing/i);
    const commentInput = commentInputs[0];
    fireEvent.change(commentInput, { target: { value: 'Call me ০১৭১২-৩৪৫৬৭৮' } });
    fireEvent.keyDown(commentInput, { key: 'Enter' });
    expect((await screen.findByRole('alert')).textContent).toMatch(/Mobile\/phone numbers/i);

    fireEvent.change(commentInput, { target: { value: 'See https://competitor.com/item' } });
    fireEvent.keyDown(commentInput, { key: 'Enter' });
    expect((await screen.findByRole('alert')).textContent).toMatch(/External 3rd-party links/i);

    // Valid own-origin link in comment succeeds
    fireEvent.change(commentInput, { target: { value: `Compare here ${window.location.origin}/product/12` } });
    fireEvent.keyDown(commentInput, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText(`Compare here ${window.location.origin}/product/12`)).toBeTruthy();
    });
  });
});
