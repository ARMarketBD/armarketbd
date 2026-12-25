import http from 'http';
import express from 'express';
import cookieParser from 'cookie-parser';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { liveChatService, getEligibleChatStaff, canStaffAccessSession } from '../../app/Services/liveChatService';
import { attachChatWebSocketServer, signChatWsToken } from '../../app/Services/chatWebSocketHub';
import { tokenService } from '../../app/Services/tokenService';
import { chatRouter, adminChatRouter } from '../../routes/chatRoutes';

function waitForWsEvent<T = any>(
  ws: WebSocket,
  predicate: (data: any) => boolean,
  timeoutMs = 4000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error('Timed out waiting for WebSocket event'));
    }, timeoutMs);

    const onMsg = (raw: any) => {
      try {
        const parsed = JSON.parse(String(raw || '{}'));
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(parsed);
        }
      } catch {
        // ignore
      }
    };
    ws.on('message', onMsg);
  });
}

describe('Live Chat, Chat Settings, RBAC & Real-Time WebSocket System', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdUserIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdFaqIds: string[] = [];

  let originalSettings: Awaited<ReturnType<typeof liveChatService.getSettings>>;
  let superAdmin: User;
  let chatEmployee: User;
  let otherEmployee: User;
  let buyerUser: User;
  let superAdminAccessToken = '';
  let chatEmployeeAccessToken = '';
  let otherEmployeeAccessToken = '';
  let buyerAccessToken = '';

  let testServer: http.Server;
  let baseUrl = '';
  let wsBaseUrl = '';

  beforeAll(async () => {
    originalSettings = await liveChatService.getSettings();

    superAdmin = await db.createUser({
      name: `Super Admin Chat ${unique}`,
      email: `lc_super_${unique}@example.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'super_admin',
      designation: 'Head of Operations',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(superAdmin.id);

    chatEmployee = await db.createUser({
      name: `Nusrat Support ${unique}`,
      email: `lc_emp_chat_${unique}@example.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      designation: 'Senior Support Executive',
      permissions: ['live-chat'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(chatEmployee.id);

    otherEmployee = await db.createUser({
      name: `Catalog Emp ${unique}`,
      email: `lc_emp_other_${unique}@example.com`,
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      designation: 'Catalog Moderator',
      permissions: ['manage-product'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(otherEmployee.id);

    buyerUser = await db.createUser({
      name: `Registered Buyer ${unique}`,
      email: `lc_buyer_${unique}@example.com`,
      password_hash: 'super_secret_bcrypt_hash',
      role: 'buyer',
      phone: '01799887766',
      address: 'Banani, Dhaka',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: 'secret_refresh_hash',
      two_factor_secret: 'secret_2fa_key',
      two_factor_enabled: true,
    });
    createdUserIds.push(buyerUser.id);

    const issueAccessToken = (user: User) =>
      tokenService.generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        sessionVersion: Number(user.session_version || 1),
      });
    superAdminAccessToken = issueAccessToken(superAdmin);
    chatEmployeeAccessToken = issueAccessToken(chatEmployee);
    otherEmployeeAccessToken = issueAccessToken(otherEmployee);
    buyerAccessToken = issueAccessToken(buyerUser);

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api/chat', chatRouter);
    app.use('/api/admin/chat', adminChatRouter);

    testServer = http.createServer(app);
    await new Promise<void>((resolve) => {
      testServer.listen(0, '127.0.0.1', () => {
        const addr = testServer.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws/chat`;
        attachChatWebSocketServer(testServer);
        resolve();
      });
    });
  });

  afterAll(async () => {
    try {
      await liveChatService.updateSettings({
        assistant_name: originalSettings.assistant_name,
        subtitle: originalSettings.subtitle,
        welcome_message: originalSettings.welcome_message,
        theme_color: originalSettings.theme_color,
        logo_url: originalSettings.logo_url,
      });
    } catch {
      // ignore
    }

    for (const faqId of createdFaqIds) {
      await database.prepare('DELETE FROM chat_faqs WHERE id = ?').run(faqId);
    }
    for (const sessionId of createdSessionIds) {
      await database.prepare('DELETE FROM chat_messages WHERE session_id = ?').run(sessionId);
      await database.prepare('DELETE FROM chat_sessions WHERE id = ?').run(sessionId);
    }
    for (const uid of createdUserIds) {
      await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
    }

    await new Promise<void>((resolve) => {
      testServer.close(() => resolve());
    });
  });

  it('validates and persists Chat Settings (Name, Colour, Logo) and FAQ CRUD', async () => {
    const badColor = await liveChatService.updateSettings({ theme_color: 'not-a-color' });
    expect(badColor.success).toBe(false);

    const badLogo = await liveChatService.updateSettings({ logo_url: 'javascript:alert(1)' });
    expect(badLogo.success).toBe(false);

    const updated = await liveChatService.updateSettings({
      assistant_name: 'AR Support Desk',
      subtitle: 'Fast Order & Wholesale Help',
      theme_color: '#008080',
      logo_url: '/uploads/general/chat-logo-test.webp',
    });
    expect(updated.success).toBe(true);
    if (updated.success) {
      expect(updated.settings.assistant_name).toBe('AR Support Desk');
      expect(updated.settings.theme_color).toBe('#008080');
      expect(updated.settings.logo_url).toBe('/uploads/general/chat-logo-test.webp');
    }

    const createdFaq = await liveChatService.createFaq({
      question: `Where is my order ${unique}?`,
      answer: 'Track any order live using your Order ID on the Track Order page.',
      sort_order: 99,
      is_active: true,
    });
    expect(createdFaq.success).toBe(true);
    if (!createdFaq.success) return;
    createdFaqIds.push(createdFaq.faq.id);

    const editedFaq = await liveChatService.updateFaq(createdFaq.faq.id, {
      answer: 'Updated tracking instructions for customers.',
      is_active: false,
    });
    expect(editedFaq.success).toBe(true);
    if (editedFaq.success) {
      expect(editedFaq.faq.is_active).toBe(false);
    }

    const publicCfg = await liveChatService.getPublicConfig();
    expect(publicCfg.settings.assistant_name).toBe('AR Support Desk');
    expect(publicCfg.faqs.some((f) => f.id === createdFaq.faq.id)).toBe(false);
  });

  it('requires valid Guest Pre-Chat form, isolates guest tokens, and notifies only Super Admin & live-chat employees', async () => {
    const invalidGuest = await liveChatService.startGuestSession({
      name: 'A',
      phone: '123',
      email: 'bad-email',
      problem: 'Hi',
    });
    expect(invalidGuest.success).toBe(false);

    const started = await liveChatService.startGuestSession({
      name: 'Guest Visitor',
      phone: '01711223344',
      email: 'guest@example.com',
      problem: 'Need bulk invoice details for my cart.',
    });
    expect(started.success).toBe(true);
    if (!started.success) return;
    createdSessionIds.push(started.session.id);

    expect(started.messages).toHaveLength(1);
    expect(started.messages[0].content).toBe('Need bulk invoice details for my cart.');

    // Token isolation check
    expect(await liveChatService.getGuestSession(started.session.id, 'wrong-token')).toBeNull();
    const validLookup = await liveChatService.getGuestSession(started.session.id, started.guestToken);
    expect(validLookup?.session.id).toBe(started.session.id);

    // Notification isolation check
    const adminNotifs = (await db.findUserById(superAdmin.id))?.notifications || [];
    const empChatNotifs = (await db.findUserById(chatEmployee.id))?.notifications || [];
    const otherEmpNotifs = (await db.findUserById(otherEmployee.id))?.notifications || [];

    expect(adminNotifs.some((n: any) => n.sessionId === started.session.id && n.category === 'live_chat')).toBe(true);
    expect(empChatNotifs.some((n: any) => n.sessionId === started.session.id && n.category === 'live_chat')).toBe(true);
    expect(otherEmpNotifs.some((n: any) => n.sessionId === started.session.id)).toBe(false);
  });

  it('enforces Employee RBAC, exposes safe user profile details, and preserves full history on chat assignment', async () => {
    const started = await liveChatService.getOrStartRegisteredSession(buyerUser, { forceNew: true });
    createdSessionIds.push(started.session.id);

    // Customer sends message
    const custMsg = await liveChatService.sendCustomerMessage({
      sessionId: started.session.id,
      content: 'Hello, can I check my delivery slot?',
      user: buyerUser,
    });
    expect(custMsg.success).toBe(true);

    // Unpermitted employee is blocked
    const denied = await liveChatService.getSessionDetailForStaff(otherEmployee, started.session.id);
    expect(denied.success).toBe(false);
    if (!denied.success) {
      expect(denied.status).toBe(403);
    }

    // Eligible staff list includes Name & Designation for permitted employees + super admin
    const staffList = getEligibleChatStaff();
    const matchedEmp = staffList.find((s) => s.id === chatEmployee.id);
    expect(matchedEmp?.name).toBe(chatEmployee.name);
    expect(matchedEmp?.designation).toBe('Senior Support Executive');
    expect(staffList.some((s) => s.id === otherEmployee.id)).toBe(false);

    // Super Admin inspects registered user profile (never exposes password/2FA/refresh hashes)
    const detail = await liveChatService.getSessionDetailForStaff(superAdmin, started.session.id);
    expect(detail.success).toBe(true);
    if (detail.success) {
      expect(detail.userProfile?.name).toBe(buyerUser.name);
      expect(detail.userProfile?.email).toBe(buyerUser.email);
      expect((detail.userProfile as any)?.password_hash).toBeUndefined();
      expect((detail.userProfile as any)?.two_factor_secret).toBeUndefined();
      expect((detail.userProfile as any)?.refresh_token_hash).toBeUndefined();
    }

    // Super Admin assigns chat to chatEmployee
    const assigned = await liveChatService.assignChatToEmployee(
      superAdmin,
      started.session.id,
      chatEmployee.id
    );
    expect(assigned.success).toBe(true);
    if (!assigned.success) return;

    expect(assigned.session.assigned_employee_id).toBe(chatEmployee.id);
    expect(assigned.session.assigned_employee_name).toBe(chatEmployee.name);
    expect(assigned.session.assigned_employee_designation).toBe('Senior Support Executive');

    // Notification delivered to assigned employee
    const targetNotifs = (await db.findUserById(chatEmployee.id))?.notifications || [];
    expect(
      targetNotifs.some(
        (n: any) =>
          n.sessionId === started.session.id &&
          String(n.title || '').toLowerCase().includes('assigned')
      )
    ).toBe(true);

    // Assigned employee sees ALL prior messages, and Super Admin still monitors
    expect(canStaffAccessSession(superAdmin, assigned.session)).toBe(true);
    const empDetail = await liveChatService.getSessionDetailForStaff(chatEmployee, started.session.id);
    expect(empDetail.success).toBe(true);
    if (empDetail.success) {
      expect(empDetail.messages.some((m) => m.content === 'Hello, can I check my delivery slot?')).toBe(true);
      expect(empDetail.messages.some((m) => m.sender_type === 'system')).toBe(true);
    }

    // Employee replies and resolves chat into Previous Chats
    const staffReply = await liveChatService.sendStaffMessage(
      chatEmployee,
      started.session.id,
      'Your delivery is scheduled for tomorrow afternoon!'
    );
    expect(staffReply.success).toBe(true);

    const closed = await liveChatService.updateSessionStatus(chatEmployee, started.session.id, 'closed');
    expect(closed.success).toBe(true);

    const prevList = await liveChatService.listStaffSessions(superAdmin, { status: 'closed' });
    expect(prevList.sessions.some((s) => s.id === started.session.id)).toBe(true);
  });

  it('enforces HTTP RBAC on /api/admin/chat/sessions and relays real-time WebSocket messages & typing dots', async () => {
    // 1. Verify REST 403 for unpermitted employee
    const forbiddenRes = await fetch(`${baseUrl}/api/admin/chat/sessions`, {
      headers: { Authorization: `Bearer ${otherEmployeeAccessToken}` },
    });
    expect(forbiddenRes.status).toBe(403);

    // 2. Start registered session via HTTP API
    const sessionRes = await fetch(`${baseUrl}/api/chat/session?new=1`, {
      headers: { Authorization: `Bearer ${buyerAccessToken}` },
    });
    const sessionJson = await sessionRes.json();
    expect(sessionRes.status).toBe(200);
    expect(sessionJson.success).toBe(true);
    const sessionId = sessionJson.session.id as string;
    createdSessionIds.push(sessionId);

    // 3. Connect Customer WS & Staff WS
    const custToken = signChatWsToken({ actorKind: 'customer', userId: buyerUser.id });
    const staffToken = signChatWsToken({ actorKind: 'staff', userId: chatEmployee.id });

    const custWs = new WebSocket(`${wsBaseUrl}?wsToken=${encodeURIComponent(custToken)}`);
    const staffWs = new WebSocket(`${wsBaseUrl}?wsToken=${encodeURIComponent(staffToken)}`);

    await Promise.all([
      waitForWsEvent(custWs, (d) => d.type === 'connected'),
      waitForWsEvent(staffWs, (d) => d.type === 'connected'),
    ]);

    custWs.send(JSON.stringify({ type: 'subscribe', sessionId }));
    await waitForWsEvent(custWs, (d) => d.type === 'subscribed' && d.sessionId === sessionId);

    // 4. Customer emits typing_start -> Staff receives typing indicator
    const staffTypingStartPromise = waitForWsEvent(
      staffWs,
      (d) => d.type === 'typing' && d.sessionId === sessionId && d.isTyping === true && d.senderKind === 'customer'
    );
    custWs.send(JSON.stringify({ type: 'typing_start', sessionId, actorName: buyerUser.name }));
    const typingStartEv = await staffTypingStartPromise;
    expect(typingStartEv.isTyping).toBe(true);

    // 5. Customer sends message via REST -> Staff receives real-time message + typing cleared
    const staffMsgPromise = waitForWsEvent(
      staffWs,
      (d) => d.type === 'new_message' && d.sessionId === sessionId && d.message?.content === 'Real-time WS check'
    );
    const postCust = await fetch(`${baseUrl}/api/chat/session/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerAccessToken}` },
      body: JSON.stringify({ sessionId, content: 'Real-time WS check' }),
    });
    expect(postCust.status).toBe(201);
    await staffMsgPromise;

    // 6. Staff emits typing_start -> Customer receives typing indicator
    const custTypingPromise = waitForWsEvent(
      custWs,
      (d) => d.type === 'typing' && d.sessionId === sessionId && d.isTyping === true && d.senderKind === 'staff'
    );
    staffWs.send(JSON.stringify({ type: 'typing_start', sessionId, actorName: chatEmployee.name }));
    const custTypingEv = await custTypingPromise;
    expect(custTypingEv.actorName).toBe(chatEmployee.name);

    custWs.close();
    staffWs.close();
  });

  it('posts inline FAQ question & answer into chat and enforces strict 2-minute edit window with real-time WS sync', async () => {
    // Create an active FAQ to select inline
    const faqRes = await liveChatService.createFaq({
      question: `Inline FAQ check ${unique}?`,
      answer: 'Delivery takes 24-48 hours inside Dhaka.',
      is_active: true,
    });
    expect(faqRes.success).toBe(true);
    if (!faqRes.success) return;
    createdFaqIds.push(faqRes.faq.id);

    // Start registered customer session & connect both WS clients
    const sessionRes = await fetch(`${baseUrl}/api/chat/session?new=1`, {
      headers: { Authorization: `Bearer ${buyerAccessToken}` },
    });
    const sessionJson = await sessionRes.json();
    expect(sessionRes.status).toBe(200);
    const sessionId = sessionJson.session.id as string;
    createdSessionIds.push(sessionId);

    const custToken = signChatWsToken({ actorKind: 'customer', userId: buyerUser.id });
    const staffToken = signChatWsToken({ actorKind: 'staff', userId: chatEmployee.id });
    const custWs = new WebSocket(`${wsBaseUrl}?wsToken=${encodeURIComponent(custToken)}`);
    const staffWs = new WebSocket(`${wsBaseUrl}?wsToken=${encodeURIComponent(staffToken)}`);

    await Promise.all([
      waitForWsEvent(custWs, (d) => d.type === 'connected'),
      waitForWsEvent(staffWs, (d) => d.type === 'connected'),
    ]);

    custWs.send(JSON.stringify({ type: 'subscribe', sessionId }));
    await waitForWsEvent(custWs, (d) => d.type === 'subscribed' && d.sessionId === sessionId);

    // 1. Click inline FAQ -> posts customer question + automated assistant answer
    const faqPost = await fetch(`${baseUrl}/api/chat/session/faq`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerAccessToken}` },
      body: JSON.stringify({ sessionId, faqId: faqRes.faq.id }),
    });
    const faqPostJson = await faqPost.json();
    expect(faqPost.status).toBe(201);
    expect(faqPostJson.messages).toHaveLength(2);
    expect(faqPostJson.messages[0].sender_type).toBe('customer');
    expect(faqPostJson.messages[0].content).toBe(faqRes.faq.question);
    expect(faqPostJson.messages[1].sender_type).toBe('staff');
    expect(faqPostJson.messages[1].sender_id).toBeNull();
    expect(faqPostJson.messages[1].content).toBe(faqRes.faq.answer);

    // 2. Customer sends message and edits it within 2 minutes -> WS relays message_edited to staff
    const sendCust = await fetch(`${baseUrl}/api/chat/session/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerAccessToken}` },
      body: JSON.stringify({ sessionId, content: 'Initial typo mesage' }),
    });
    const sendCustJson = await sendCust.json();
    expect(sendCust.status).toBe(201);
    const custMsgId = sendCustJson.message.id as string;

    const staffEditPromise = waitForWsEvent(
      staffWs,
      (d) =>
        d.type === 'message_edited' &&
        d.sessionId === sessionId &&
        d.message?.id === custMsgId &&
        d.message?.content === 'Corrected customer message'
    );
    const editCust = await fetch(`${baseUrl}/api/chat/session/messages/${custMsgId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerAccessToken}` },
      body: JSON.stringify({ sessionId, content: 'Corrected customer message' }),
    });
    const editCustJson = await editCust.json();
    expect(editCust.status).toBe(200);
    expect(editCustJson.message.edited_at).toBeTruthy();
    expect(editCustJson.session.last_message_preview).toBe('Corrected customer message');
    await staffEditPromise;

    // 3. Staff sends reply, edits own reply within 2 minutes -> WS relays message_edited to customer
    const sendStaff = await fetch(`${baseUrl}/api/admin/chat/sessions/${sessionId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chatEmployeeAccessToken}` },
      body: JSON.stringify({ content: 'Draft staff reply' }),
    });
    const sendStaffJson = await sendStaff.json();
    expect(sendStaff.status).toBe(201);
    const staffMsgId = sendStaffJson.message.id as string;

    // Another admin (superAdmin) cannot edit chatEmployee's own reply
    const otherStaffEdit = await fetch(
      `${baseUrl}/api/admin/chat/sessions/${sessionId}/messages/${staffMsgId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminAccessToken}` },
        body: JSON.stringify({ content: 'Tampered reply' }),
      }
    );
    expect(otherStaffEdit.status).toBe(403);

    const custEditPromise = waitForWsEvent(
      custWs,
      (d) =>
        d.type === 'message_edited' &&
        d.sessionId === sessionId &&
        d.message?.id === staffMsgId &&
        d.message?.content === 'Updated staff reply'
    );
    const editStaff = await fetch(
      `${baseUrl}/api/admin/chat/sessions/${sessionId}/messages/${staffMsgId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chatEmployeeAccessToken}` },
        body: JSON.stringify({ content: 'Updated staff reply' }),
      }
    );
    const editStaffJson = await editStaff.json();
    expect(editStaff.status).toBe(200);
    expect(editStaffJson.message.edited_at).toBeTruthy();
    await custEditPromise;

    // 4. Guest message edit works within 2 minutes
    const guestStarted = await liveChatService.startGuestSession({
      name: 'Guest Editor',
      phone: '01811223344',
      email: 'guest_edit@example.com',
      problem: 'Initial guest inquiry',
    });
    expect(guestStarted.success).toBe(true);
    if (!guestStarted.success) return;
    createdSessionIds.push(guestStarted.session.id);

    const guestEdit = await fetch(
      `${baseUrl}/api/chat/session/messages/${guestStarted.messages[0].id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: guestStarted.session.id,
          guestToken: guestStarted.guestToken,
          content: 'Updated guest inquiry',
        }),
      }
    );
    expect(guestEdit.status).toBe(200);

    // 5. After 2 minutes (125 seconds), both Customer and Staff edits are strictly rejected (403)
    const expiredIso = new Date(Date.now() - 125_000).toISOString();
    await database.prepare('UPDATE chat_messages SET created_at = ? WHERE id IN (?, ?)').run(
      expiredIso,
      custMsgId,
      staffMsgId
    );

    const expiredCustEdit = await fetch(`${baseUrl}/api/chat/session/messages/${custMsgId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerAccessToken}` },
      body: JSON.stringify({ sessionId, content: 'Too late customer edit' }),
    });
    expect(expiredCustEdit.status).toBe(403);

    const expiredStaffEdit = await fetch(
      `${baseUrl}/api/admin/chat/sessions/${sessionId}/messages/${staffMsgId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chatEmployeeAccessToken}` },
        body: JSON.stringify({ content: 'Too late staff edit' }),
      }
    );
    expect(expiredStaffEdit.status).toBe(403);

    custWs.close();
    staffWs.close();
  });
});
