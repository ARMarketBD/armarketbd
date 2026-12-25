import express from 'express';
import http from 'http';
import cookieParser from 'cookie-parser';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { tokenService } from '../../app/Services/tokenService';
import { userRouter } from '../../routes/userRoutes';
import { marketplaceRouter } from '../../routes/marketplaceRoutes';
import {
  containsExternalLink,
  containsPhoneNumber,
  validateFeedPostText,
  validateFeedPollInput,
} from '../../src/utils/feedPostValidation';

describe('Market Feed Polls, Mobile Number Blocking & Dynamic Own-Domain Link Validation', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdPostIds: string[] = [];

  let authorUser: User;
  let voterUser: User;
  let authorToken: string;
  let voterToken: string;
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    authorUser = await db.createUser({
      name: `Poll Author ${unique}`,
      email: `poll_author_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      phone: '01711000888',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(authorUser.id);
    authorToken = tokenService.generateAccessToken({
      userId: authorUser.id,
      email: authorUser.email,
      role: authorUser.role,
    });

    voterUser = await db.createUser({
      name: `Poll Voter ${unique}`,
      email: `poll_voter_${unique}@example.com`,
      password_hash: 'hash',
      role: 'buyer',
      phone: '01811000999',
      is_verified: true,
      two_factor_enabled: false,
    } as any);
    createdUserIds.push(voterUser.id);
    voterToken = tokenService.generateAccessToken({
      userId: voterUser.id,
      email: voterUser.email,
      role: voterUser.role,
    });

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/user', userRouter);
    app.use('/api', marketplaceRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));

    for (const pId of createdPostIds) {
      try {
        await database.prepare('DELETE FROM feed_poll_votes WHERE post_id = ?').run(pId);
      } catch {}
      try {
        await database.prepare('DELETE FROM feed_comments WHERE post_id = ?').run(pId);
      } catch {}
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

  describe('Shared dynamic link and phone guardrails', () => {
    it('dynamically permits the active host/domain without hardcoded domain names and blocks 3rd-party links', () => {
      const ctxDomainA = { host: 'market-alpha.example.bd' };
      expect(
        containsExternalLink('Check our catalog https://market-alpha.example.bd/product/123', ctxDomainA)
      ).toBe(false);
      expect(
        containsExternalLink('Visit www.market-alpha.example.bd/sellers', ctxDomainA)
      ).toBe(false);
      expect(
        containsExternalLink('Open relative link /product/123 for bulk price', ctxDomainA)
      ).toBe(false);

      // Same link from previous name is rejected once the site host changes to Domain B
      const ctxDomainB = { host: 'brand-beta.com.bd' };
      expect(
        containsExternalLink('Check https://brand-beta.com.bd/shop?cat=tech', ctxDomainB)
      ).toBe(false);
      expect(
        containsExternalLink('Check https://market-alpha.example.bd/product/123', ctxDomainB)
      ).toBe(true);

      // 3rd-party links, shorteners, social links, obfuscated domains always blocked
      expect(containsExternalLink('https://evil-phish.com/offer', ctxDomainA)).toBe(true);
      expect(containsExternalLink('Message me wa.me/8801712345678', ctxDomainA)).toBe(true);
      expect(containsExternalLink('Join t.me/mygroup', ctxDomainA)).toBe(true);
      expect(containsExternalLink('Visit bit.ly/wholesale', ctxDomainA)).toBe(true);
      expect(containsExternalLink('Go to competitor . com', ctxDomainA)).toBe(true);

      // Prices & decimal numbers are NOT flagged as domains
      expect(containsExternalLink('Wholesale price is ৳129.99 per unit', ctxDomainA)).toBe(false);
    });

    it('detects English, Bengali, dotted, hyphenated, and spaced phone numbers while allowing currency totals', () => {
      expect(containsPhoneNumber('Call me at 01712345678')).toBe(true);
      expect(containsPhoneNumber('WhatsApp +880 1712-345678')).toBe(true);
      expect(containsPhoneNumber('018.123.45678')).toBe(true);
      expect(containsPhoneNumber('যোগাযোগ করুন ০১৭১২-৩৪৫৬৭৮')).toBe(true);
      expect(containsPhoneNumber('017\u200B12345678')).toBe(true);

      // Currency & order quantities allowed
      expect(containsPhoneNumber('Order total is ৳10,000 for 500 units')).toBe(false);
    });

    it('validates poll questions and choices against phone numbers and external links', () => {
      const badQuestion = validateFeedPollInput(
        {
          question: 'Should we move chat to https://whatsapp.com/group?',
          options: ['Yes', 'No'],
        },
        { host: 'mystore.bd' }
      );
      expect(badQuestion.valid).toBe(false);

      const badOption = validateFeedPollInput(
        {
          question: 'Best payment option?',
          options: ['Escrow', 'Call 01712345678'],
        },
        { host: 'mystore.bd' }
      );
      expect(badOption.valid).toBe(false);

      const goodPoll = validateFeedPollInput(
        {
          question: 'Check details at https://mystore.bd/shop — which category first?',
          options: ['Electronics', 'Apparel', 'Home Decor'],
        },
        { host: 'mystore.bd' }
      );
      expect(goodPoll.valid).toBe(true);
      expect(goodPoll.options).toHaveLength(3);
    });
  });

  describe('Server routes: Poll creation, live voting, vote switching, and comment enforcement', () => {
    let pollPostId = '';
    let optAId = '';
    let optBId = '';

    it('blocks phone numbers and 3rd-party links when creating posts or polls', async () => {
      const phoneRes = await fetch(`${baseUrl}/api/user/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authorToken}`,
        },
        body: JSON.stringify({
          content: 'Contact me on 01711223344 for wholesale rates',
        }),
      });
      expect(phoneRes.status).toBe(400);

      const extLinkRes = await fetch(`${baseUrl}/api/user/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authorToken}`,
        },
        body: JSON.stringify({
          poll: {
            question: 'Which site is faster?',
            options: ['Our platform', 'https://other-site.com'],
          },
        }),
      });
      expect(extLinkRes.status).toBe(400);
    });

    it('creates a poll post, allows own-host runtime links, supports single-choice voting and switching, and hydrates /api/posts', async () => {
      const reqHost = new URL(baseUrl).host;
      const createRes = await fetch(`${baseUrl}/api/user/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authorToken}`,
          Host: reqHost,
        },
        body: JSON.stringify({
          content: `Vote on our next sourcing batch (${baseUrl}/shop)`,
          poll: {
            question: 'Which wholesale batch should arrive next week?',
            options: ['Smart Watches', 'Wireless Earbuds', 'Power Banks'],
          },
        }),
      });
      expect(createRes.status).toBe(200);
      const createJson = await createRes.json();
      expect(createJson.success).toBe(true);
      expect(createJson.post?.poll?.question).toBe('Which wholesale batch should arrive next week?');
      expect(createJson.post?.poll?.options).toHaveLength(3);

      pollPostId = createJson.post.id;
      createdPostIds.push(pollPostId);
      optAId = createJson.post.poll.options[0].id;
      optBId = createJson.post.poll.options[1].id;

      // Author votes for Option A
      const voteARes = await fetch(`${baseUrl}/api/user/posts/${pollPostId}/poll-vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authorToken}`,
        },
        body: JSON.stringify({ optionId: optAId }),
      });
      expect(voteARes.status).toBe(200);
      const voteAJson = await voteARes.json();
      expect(voteAJson.poll.totalVotes).toBe(1);
      expect(voteAJson.poll.userSelectedOptionId).toBe(optAId);
      expect(voteAJson.poll.options[0].percentage).toBe(100);

      // Voter votes for Option B
      const voteBRes = await fetch(`${baseUrl}/api/user/posts/${pollPostId}/poll-vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${voterToken}`,
        },
        body: JSON.stringify({ optionId: optBId }),
      });
      expect(voteBRes.status).toBe(200);
      const voteBJson = await voteBRes.json();
      expect(voteBJson.poll.totalVotes).toBe(2);
      expect(voteBJson.poll.options[0].percentage).toBe(50);
      expect(voteBJson.poll.options[1].percentage).toBe(50);

      // Author switches vote from Option A to Option B (total remains 2, Option B = 100%)
      const switchRes = await fetch(`${baseUrl}/api/user/posts/${pollPostId}/poll-vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authorToken}`,
        },
        body: JSON.stringify({ optionId: optBId }),
      });
      expect(switchRes.status).toBe(200);
      const switchJson = await switchRes.json();
      expect(switchJson.poll.totalVotes).toBe(2);
      expect(switchJson.poll.userSelectedOptionId).toBe(optBId);
      expect(switchJson.poll.options[0].votesCount).toBe(0);
      expect(switchJson.poll.options[1].votesCount).toBe(2);
      expect(switchJson.poll.options[1].percentage).toBe(100);

      // Verify GET /api/posts hydrates viewer's vote and counts
      const feedRes = await fetch(`${baseUrl}/api/posts`, {
        headers: {
          Authorization: `Bearer ${voterToken}`,
        },
      });
      expect(feedRes.status).toBe(200);
      const feedJson = await feedRes.json();
      const hydrated = (feedJson.posts || []).find((p: any) => p.id === pollPostId);
      expect(hydrated).toBeTruthy();
      expect(hydrated.poll.totalVotes).toBe(2);
      expect(hydrated.poll.userSelectedOptionId).toBe(optBId);
      expect(hydrated.poll.options[1].percentage).toBe(100);
    });

    it('rejects phone numbers and 3rd-party links in comments while allowing current website links', async () => {
      const phoneCommentRes = await fetch(`${baseUrl}/api/user/posts/${pollPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${voterToken}`,
        },
        body: JSON.stringify({ content: 'Call my number ০১৭১২৩৪৫৬৭৮' }),
      });
      expect(phoneCommentRes.status).toBe(400);

      const thirdPartyCommentRes = await fetch(`${baseUrl}/api/user/posts/${pollPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${voterToken}`,
        },
        body: JSON.stringify({ content: 'Order here https://external-marketplace.net/deals' }),
      });
      expect(thirdPartyCommentRes.status).toBe(400);

      const ownSiteCommentRes = await fetch(`${baseUrl}/api/user/posts/${pollPostId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${voterToken}`,
          Host: new URL(baseUrl).host,
        },
        body: JSON.stringify({ content: `Looks great! Compare at ${baseUrl}/sellers` }),
      });
      expect(ownSiteCommentRes.status).toBe(201);
      const ownCommentJson = await ownSiteCommentRes.json();
      expect(ownCommentJson.success).toBe(true);
      expect(ownCommentJson.comment?.content).toContain('/sellers');
    });
  });
});
