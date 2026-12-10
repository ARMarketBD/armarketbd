import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { db, User } from '../app/Repositories/db';
import { tokenService } from '../app/Services/tokenService';
import { getCookieOptions } from '../config/app';
import { authenticate, requireRole } from '../app/Http/Middleware/security';
import { liveChatService, getEligibleChatStaff } from '../app/Services/liveChatService';
import {
  chatWebSocketHub,
  hasChatSettingsPermission,
  hasLiveChatPermission,
  signChatWsToken,
} from '../app/Services/chatWebSocketHub';

export const chatRouter = Router();
export const adminChatRouter = Router();

const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many chat requests. Please wait a moment before trying again.',
  },
});

function resolveOptionalUser(req: Request): User | undefined {
  let token = req.cookies?.access_token;
  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }
  if (!token) {
    const customToken = req.headers['x-access-token'] as string;
    if (customToken) token = customToken;
  }

  if (token) {
    const payload = tokenService.verifyAccessToken(token);
    if (payload?.userId) {
      const user = db.findUserById(payload.userId);
      if (user && !user.is_banned) return user;
    }
  }

  const refreshToken = req.cookies?.refresh_token;
  if (refreshToken) {
    const refreshPayload = tokenService.verifyRefreshToken(refreshToken);
    if (refreshPayload?.userId) {
      const user = db.findUserById(refreshPayload.userId);
      if (user && !user.is_banned) return user;
    }
  }

  const userIdHeader = (req.headers['x-user-id'] || req.headers['x-customer-id']) as string;
  if (userIdHeader && typeof userIdHeader === 'string') {
    const user =
      db.findUserById(userIdHeader) ||
      db
        .getAllUsers()
        .find(
          (u) =>
            u.customer_id === userIdHeader ||
            u.email.toLowerCase() === userIdHeader.toLowerCase()
        );
    if (user && !user.is_banned) return user;
  }

  return undefined;
}

function resolveGuestCreds(req: Request): { sessionId: string; guestToken: string } {
  const sessionId =
    String(
      req.body?.sessionId ||
        req.query?.sessionId ||
        req.headers['x-guest-session-id'] ||
        req.cookies?.guest_chat_session_id ||
        ''
    ).trim();
  const guestToken =
    String(
      req.body?.guestToken ||
        req.query?.guestToken ||
        req.headers['x-guest-chat-token'] ||
        req.cookies?.guest_chat_token ||
        ''
    ).trim();
  return { sessionId, guestToken };
}

// ============================================================================
// PUBLIC / CUSTOMER / GUEST ROUTES (/api/chat/*)
// ============================================================================

/**
 * GET /api/chat/config
 * Public chat widget branding (Name, Colour, Logo) & active FAQs
 */
chatRouter.get('/config', (_req: Request, res: Response) => {
  try {
    const config = liveChatService.getPublicConfig();
    res.json({ success: true, ...config });
  } catch (err) {
    console.error('Error fetching public chat config:', err);
    res.status(500).json({ success: false, error: 'Failed to load chat configuration.' });
  }
});

/**
 * GET /api/chat/ws-token
 * Issues a short-lived signed WebSocket auth token matching the caller's verified identity
 */
chatRouter.get('/ws-token', (req: Request, res: Response) => {
  try {
    const modeParam = String(req.query?.mode || '').trim();
    const user = resolveOptionalUser(req);

    if (user) {
      if (modeParam === 'staff' && hasLiveChatPermission(user)) {
        const wsToken = signChatWsToken({ actorKind: 'staff', userId: user.id });
        res.json({ success: true, actorKind: 'staff', wsToken });
        return;
      }
      const wsToken = signChatWsToken({ actorKind: 'customer', userId: user.id });
      res.json({ success: true, actorKind: 'customer', wsToken });
      return;
    }

    const { sessionId, guestToken } = resolveGuestCreds(req);
    if (sessionId && guestToken) {
      const guestSession = liveChatService.getGuestSession(sessionId, guestToken);
      if (guestSession) {
        const wsToken = signChatWsToken({
          actorKind: 'guest',
          guestSessionId: guestSession.session.id,
        });
        res.json({ success: true, actorKind: 'guest', wsToken });
        return;
      }
    }

    res.json({ success: true, actorKind: 'anonymous', wsToken: null });
  } catch (err) {
    console.error('Error issuing chat ws-token:', err);
    res.status(500).json({ success: false, error: 'Failed to issue WebSocket token.' });
  }
});

/**
 * POST /api/chat/guest/start
 * Pre-Chat form submission for logged-out visitors
 */
chatRouter.post('/guest/start', chatRateLimiter, (req: Request, res: Response) => {
  try {
    const { name, phone, email, problem } = req.body || {};
    const result = liveChatService.startGuestSession({ name, phone, email, problem });
    if (!result.success) {
      res.status(400).json({ success: false, error: result.error });
      return;
    }

    const cookieOpts = getCookieOptions(req, true);
    res.cookie('guest_chat_session_id', result.session.id, cookieOpts);
    res.cookie('guest_chat_token', result.guestToken, cookieOpts);

    const wsToken = signChatWsToken({
      actorKind: 'guest',
      guestSessionId: result.session.id,
    });

    res.status(201).json({
      success: true,
      session: result.session,
      messages: result.messages,
      guestToken: result.guestToken,
      wsToken,
    });
  } catch (err) {
    console.error('Error starting guest live chat:', err);
    res.status(500).json({ success: false, error: 'Failed to start live chat.' });
  }
});

/**
 * GET /api/chat/session
 * Returns active/latest session for registered users, or verified guest session, or guest_required
 */
chatRouter.get('/session', (req: Request, res: Response) => {
  try {
    const user = resolveOptionalUser(req);
    const forceNew = req.query?.new === '1';

    if (user) {
      const data = liveChatService.getOrStartRegisteredSession(user, { forceNew });
      const history = liveChatService.getCustomerSessionsHistory(user.id);
      const wsToken = signChatWsToken({ actorKind: 'customer', userId: user.id });
      res.json({
        success: true,
        mode: 'registered',
        session: data.session,
        messages: data.messages,
        history,
        wsToken,
      });
      return;
    }

    if (!forceNew) {
      const { sessionId, guestToken } = resolveGuestCreds(req);
      if (sessionId && guestToken) {
        const guestData = liveChatService.getGuestSession(sessionId, guestToken);
        if (guestData) {
          const wsToken = signChatWsToken({
            actorKind: 'guest',
            guestSessionId: guestData.session.id,
          });
          res.json({
            success: true,
            mode: 'guest',
            session: guestData.session,
            messages: guestData.messages,
            wsToken,
          });
          return;
        }
      }
    }

    res.json({
      success: true,
      mode: 'guest_required',
      session: null,
      messages: [],
      wsToken: null,
    });
  } catch (err) {
    console.error('Error loading chat session:', err);
    res.status(500).json({ success: false, error: 'Failed to load chat session.' });
  }
});

/**
 * POST /api/chat/session/messages
 * Customer or guest sends a real-time chat message
 */
chatRouter.post('/session/messages', chatRateLimiter, (req: Request, res: Response) => {
  try {
    const user = resolveOptionalUser(req);
    const { sessionId: guestSessionId, guestToken } = resolveGuestCreds(req);
    const targetSessionId = String(req.body?.sessionId || guestSessionId || '').trim();
    const content = String(req.body?.content || '');

    if (!targetSessionId) {
      res.status(400).json({ success: false, error: 'Session ID is required.' });
      return;
    }

    const result = liveChatService.sendCustomerMessage({
      sessionId: targetSessionId,
      content,
      user,
      guestToken: guestToken || undefined,
    });

    if (!result.success) {
      res.status(result.status).json({ success: false, error: result.error });
      return;
    }

    res.status(201).json({
      success: true,
      session: result.session,
      message: result.message,
    });
  } catch (err) {
    console.error('Error sending customer chat message:', err);
    res.status(500).json({ success: false, error: 'Failed to send message.' });
  }
});

/**
 * POST /api/chat/session/faq
 * Customer or guest clicks an inline FAQ question to post question + answer into the chat
 */
chatRouter.post('/session/faq', chatRateLimiter, (req: Request, res: Response) => {
  try {
    const user = resolveOptionalUser(req);
    const { sessionId: guestSessionId, guestToken } = resolveGuestCreds(req);
    const targetSessionId = String(req.body?.sessionId || guestSessionId || '').trim();
    const faqId = String(req.body?.faqId || '').trim();

    if (!targetSessionId || !faqId) {
      res.status(400).json({ success: false, error: 'Session ID and FAQ ID are required.' });
      return;
    }

    const result = liveChatService.selectFaqInSession({
      sessionId: targetSessionId,
      faqId,
      user,
      guestToken: guestToken || undefined,
    });

    if (!result.success) {
      res.status(result.status).json({ success: false, error: result.error });
      return;
    }

    res.status(201).json({
      success: true,
      session: result.session,
      messages: result.messages,
    });
  } catch (err) {
    console.error('Error selecting inline chat FAQ:', err);
    res.status(500).json({ success: false, error: 'Failed to post FAQ answer.' });
  }
});

/**
 * PATCH /api/chat/session/messages/:messageId
 * Customer or guest edits their own message within 2 minutes of sending
 */
chatRouter.patch('/session/messages/:messageId', chatRateLimiter, (req: Request, res: Response) => {
  try {
    const user = resolveOptionalUser(req);
    const { sessionId: guestSessionId, guestToken } = resolveGuestCreds(req);
    const targetSessionId = String(req.body?.sessionId || guestSessionId || '').trim();
    const messageId = String(req.params.messageId || '').trim();
    const content = String(req.body?.content || '');

    if (!targetSessionId || !messageId) {
      res.status(400).json({ success: false, error: 'Session ID and message ID are required.' });
      return;
    }

    const result = liveChatService.editCustomerMessage({
      sessionId: targetSessionId,
      messageId,
      content,
      user,
      guestToken: guestToken || undefined,
    });

    if (!result.success) {
      res.status(result.status).json({ success: false, error: result.error });
      return;
    }

    res.json({
      success: true,
      session: result.session,
      message: result.message,
    });
  } catch (err) {
    console.error('Error editing customer chat message:', err);
    res.status(500).json({ success: false, error: 'Failed to edit message.' });
  }
});

/**
 * POST /api/chat/session/read
 * Marks customer unread count as read
 */
chatRouter.post('/session/read', (req: Request, res: Response) => {
  try {
    const user = resolveOptionalUser(req);
    const { sessionId: guestSessionId, guestToken } = resolveGuestCreds(req);
    const targetSessionId = String(req.body?.sessionId || guestSessionId || '').trim();
    if (!targetSessionId) {
      res.status(400).json({ success: false, error: 'Session ID is required.' });
      return;
    }
    const ok = liveChatService.markCustomerRead({
      sessionId: targetSessionId,
      user,
      guestToken: guestToken || undefined,
    });
    if (!ok) {
      res.status(403).json({ success: false, error: 'Forbidden.' });
      return;
    }
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to mark chat read.' });
  }
});

/**
 * POST /api/chat/typing
 * REST fallback for customer typing indicators
 */
chatRouter.post('/typing', chatRateLimiter, (req: Request, res: Response) => {
  try {
    const user = resolveOptionalUser(req);
    const { sessionId: guestSessionId, guestToken } = resolveGuestCreds(req);
    const targetSessionId = String(req.body?.sessionId || guestSessionId || '').trim();
    const isTyping = Boolean(req.body?.isTyping);

    if (!targetSessionId) {
      res.status(400).json({ success: false, error: 'Session ID is required.' });
      return;
    }

    if (user) {
      const history = liveChatService.getCustomerSessionsHistory(user.id);
      if (!history.some((s) => s.id === targetSessionId)) {
        res.status(403).json({ success: false, error: 'Forbidden.' });
        return;
      }
      chatWebSocketHub.emitTyping({
        sessionId: targetSessionId,
        isTyping,
        senderKind: 'customer',
        actorName: user.name,
        actorId: user.id,
      });
      res.json({ success: true });
      return;
    }

    const guestData = liveChatService.getGuestSession(targetSessionId, guestToken);
    if (!guestData) {
      res.status(403).json({ success: false, error: 'Forbidden.' });
      return;
    }

    chatWebSocketHub.emitTyping({
      sessionId: targetSessionId,
      isTyping,
      senderKind: 'customer',
      actorName: guestData.session.guest_name || 'Guest',
    });
    res.json({ success: true });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to emit typing event.' });
  }
});

// ============================================================================
// ADMIN & EMPLOYEE LIVE CHAT CONSOLE ROUTES (/api/admin/chat/*)
// ============================================================================

adminChatRouter.use(authenticate, requireRole('admin'));

function requireLiveChatAccess(req: Request, res: Response): User | null {
  if (!req.user || !hasLiveChatPermission(req.user)) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: You do not have Live Chat permission.',
    });
    return null;
  }
  return req.user;
}

function requireChatSettingsAccess(req: Request, res: Response): User | null {
  if (!req.user || !hasChatSettingsPermission(req.user)) {
    res.status(403).json({
      success: false,
      error: 'Forbidden: You do not have Chat Settings permission.',
    });
    return null;
  }
  return req.user;
}

/**
 * GET /api/admin/chat/sessions
 */
adminChatRouter.get('/sessions', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const rawStatus = String(req.query?.status || 'all').toLowerCase();
  const status: 'active' | 'closed' | 'all' =
    rawStatus === 'active' ? 'active' : rawStatus === 'closed' || rawStatus === 'previous' ? 'closed' : 'all';
  const search = String(req.query?.q || '');

  const data = liveChatService.listStaffSessions(actor, { status, search });
  res.json({ success: true, ...data });
});

/**
 * GET /api/admin/chat/sessions/:id
 */
adminChatRouter.get('/sessions/:id', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const result = liveChatService.getSessionDetailForStaff(actor, req.params.id);
  if (!result.success) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    session: result.session,
    messages: result.messages,
    userProfile: result.userProfile,
  });
});

/**
 * POST /api/admin/chat/sessions/:id/messages
 */
adminChatRouter.post('/sessions/:id/messages', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const content = String(req.body?.content || '');
  const result = liveChatService.sendStaffMessage(actor, req.params.id, content);
  if (!result.success) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.status(201).json({
    success: true,
    session: result.session,
    message: result.message,
  });
});

/**
 * PATCH /api/admin/chat/sessions/:id/messages/:messageId
 * Admin or authorized employee edits their own reply within 2 minutes of sending
 */
adminChatRouter.patch('/sessions/:id/messages/:messageId', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const content = String(req.body?.content || '');
  const result = liveChatService.editStaffMessage(
    actor,
    req.params.id,
    req.params.messageId,
    content
  );
  if (!result.success) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    session: result.session,
    message: result.message,
  });
});

/**
 * POST /api/admin/chat/sessions/:id/assign
 */
adminChatRouter.post('/sessions/:id/assign', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const employeeId = String(req.body?.employeeId || '').trim();
  if (!employeeId) {
    res.status(400).json({ success: false, error: 'Please select an employee to assign this chat.' });
    return;
  }

  const result = liveChatService.assignChatToEmployee(actor, req.params.id, employeeId);
  if (!result.success) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    session: result.session,
    message: result.message,
  });
});

/**
 * PATCH /api/admin/chat/sessions/:id/status
 */
adminChatRouter.patch('/sessions/:id/status', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const status = req.body?.status === 'closed' ? 'closed' : req.body?.status === 'active' ? 'active' : null;
  if (!status) {
    res.status(400).json({ success: false, error: 'Status must be "active" or "closed".' });
    return;
  }

  const result = liveChatService.updateSessionStatus(actor, req.params.id, status);
  if (!result.success) {
    res.status(result.status).json({ success: false, error: result.error });
    return;
  }

  res.json({
    success: true,
    session: result.session,
    message: result.message,
  });
});

/**
 * GET /api/admin/chat/staff
 * Returns Super Admins and Employees with Live Chat access, including Name & Designation
 */
adminChatRouter.get('/staff', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const staff = getEligibleChatStaff();
  res.json({ success: true, staff });
});

/**
 * POST /api/admin/chat/typing
 * REST fallback for staff typing indicators
 */
adminChatRouter.post('/typing', (req: Request, res: Response) => {
  const actor = requireLiveChatAccess(req, res);
  if (!actor) return;

  const sessionId = String(req.body?.sessionId || '').trim();
  const isTyping = Boolean(req.body?.isTyping);
  if (!sessionId) {
    res.status(400).json({ success: false, error: 'Session ID is required.' });
    return;
  }

  const detail = liveChatService.getSessionDetailForStaff(actor, sessionId);
  if (!detail.success) {
    res.status(detail.status).json({ success: false, error: detail.error });
    return;
  }

  chatWebSocketHub.emitTyping({
    sessionId,
    isTyping,
    senderKind: 'staff',
    actorName: actor.name,
    actorId: actor.id,
  });
  res.json({ success: true });
});

// ============================================================================
// ADMIN CHAT SETTINGS & FAQ MANAGEMENT (/api/admin/chat/settings, /faqs)
// ============================================================================

adminChatRouter.get('/settings', (req: Request, res: Response) => {
  if (!req.user || (!hasChatSettingsPermission(req.user) && !hasLiveChatPermission(req.user))) {
    res.status(403).json({ success: false, error: 'Forbidden.' });
    return;
  }
  const settings = liveChatService.getSettings();
  const faqs = liveChatService.listFaqs({ activeOnly: false });
  res.json({ success: true, settings, faqs });
});

adminChatRouter.put('/settings', (req: Request, res: Response) => {
  const actor = requireChatSettingsAccess(req, res);
  if (!actor) return;

  const result = liveChatService.updateSettings(req.body || {});
  if (!result.success) {
    res.status(400).json({ success: false, error: result.error });
    return;
  }

  res.json({ success: true, settings: result.settings });
});

adminChatRouter.get('/faqs', (req: Request, res: Response) => {
  if (!req.user || (!hasChatSettingsPermission(req.user) && !hasLiveChatPermission(req.user))) {
    res.status(403).json({ success: false, error: 'Forbidden.' });
    return;
  }
  const faqs = liveChatService.listFaqs({ activeOnly: false });
  res.json({ success: true, faqs });
});

adminChatRouter.post('/faqs', (req: Request, res: Response) => {
  const actor = requireChatSettingsAccess(req, res);
  if (!actor) return;

  const result = liveChatService.createFaq(req.body || {});
  if (!result.success) {
    res.status(400).json({ success: false, error: result.error });
    return;
  }

  res.status(201).json({ success: true, faq: result.faq });
});

adminChatRouter.put('/faqs/:id', (req: Request, res: Response) => {
  const actor = requireChatSettingsAccess(req, res);
  if (!actor) return;

  const result = liveChatService.updateFaq(req.params.id, req.body || {});
  if (!result.success) {
    res.status(result.error === 'FAQ item not found.' ? 404 : 400).json({
      success: false,
      error: result.error,
    });
    return;
  }

  res.json({ success: true, faq: result.faq });
});

adminChatRouter.delete('/faqs/:id', (req: Request, res: Response) => {
  const actor = requireChatSettingsAccess(req, res);
  if (!actor) return;

  const result = liveChatService.deleteFaq(req.params.id);
  if (!result.success) {
    res.status(404).json({ success: false, error: result.error });
    return;
  }

  res.json({ success: true });
});
