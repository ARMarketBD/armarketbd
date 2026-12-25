import { mapAsync } from '../Support/asyncCollections';
import crypto from 'crypto';
import { database } from '../../database/drizzle';
import { db, User } from '../Repositories/db';
import { getCustomerLevelProgress, getSellerLevelProgress } from './levelService';
import {
  chatWebSocketHub,
  hasLiveChatPermission,
  isSuperAdminUser,
  ChatWsActorKind,
} from './chatWebSocketHub';

export interface ChatSettingsDTO {
  id: string;
  assistant_name: string;
  subtitle: string;
  welcome_message: string;
  theme_color: string;
  logo_url: string | null;
  updated_at: string;
}

export interface ChatFaqDTO {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatSessionDTO {
  id: string;
  customer_type: 'guest' | 'registered';
  user_id: string | null;
  user_avatar: string | null;
  user_role: string | null;
  customer_code: string | null;
  guest_name: string | null;
  guest_phone: string | null;
  guest_email: string | null;
  guest_problem: string | null;
  status: 'active' | 'closed';
  assigned_employee_id: string | null;
  assigned_employee_name: string | null;
  assigned_employee_designation: string | null;
  assigned_at: string | null;
  unread_staff_count: number;
  unread_customer_count: number;
  last_message_preview: string | null;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
}

export const CHAT_MESSAGE_EDIT_WINDOW_MS = 2 * 60 * 1000;

export interface ChatMessageDTO {
  id: string;
  session_id: string;
  sender_type: 'guest' | 'customer' | 'staff' | 'system';
  sender_id: string | null;
  sender_name: string;
  sender_avatar: string | null;
  sender_designation: string | null;
  content: string;
  edited_at: string | null;
  created_at: string;
}

export interface EligibleChatStaffDTO {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  admin_type: 'super_admin' | 'general_admin' | 'employee';
  designation: string;
}

export interface LiveChatUserDetailsDTO {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string | null;
  role: 'buyer' | 'seller' | 'admin';
  customer_id?: string;
  shop_id?: string;
  store_name?: string;
  business_type?: string;
  seller_status?: string;
  address?: string;
  is_verified: boolean;
  is_locked: boolean;
  is_suspended: boolean;
  is_banned: boolean;
  order_count: number;
  total_spent: number;
  level_label?: string;
  level_tier?: string;
  created_at: string;
}

function stripTags(value: string): string {
  return String(value || '')
    .replace(/[<>]/g, '')
    .trim();
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
}

export function isValidHexColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(String(color || '').trim());
}

export function isSafeLogoUrl(url: string | null | undefined): boolean {
  if (url === null || url === undefined || url === '') return true;
  const trimmed = String(url).trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function mapSessionRow(row: any): Promise<ChatSessionDTO> {
  const linkedUser = row.user_id ? await db.findUserById(row.user_id) : undefined;
  return {
    id: row.id,
    customer_type: row.session_type === 'registered' ? 'registered' : 'guest',
    user_id: row.user_id || null,
    user_avatar: linkedUser?.avatar || row.customer_avatar || null,
    user_role: linkedUser?.role || null,
    customer_code: linkedUser?.customer_id || linkedUser?.shop_id || null,
    guest_name: row.customer_name || linkedUser?.name || null,
    guest_phone: row.customer_phone || linkedUser?.phone || null,
    guest_email: row.customer_email || linkedUser?.email || null,
    guest_problem: row.guest_problem || null,
    status: row.status === 'closed' ? 'closed' : 'active',
    assigned_employee_id: row.assigned_employee_id || null,
    assigned_employee_name: row.assigned_employee_name || null,
    assigned_employee_designation: row.assigned_employee_designation || null,
    assigned_at: row.assigned_at || null,
    unread_staff_count: Number(row.unread_staff_count || 0),
    unread_customer_count: Number(row.unread_customer_count || 0),
    last_message_preview: row.last_message_preview || null,
    last_message_at: row.last_message_at || row.created_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    closed_at: row.closed_at || null,
  };
}

function mapMessageRow(row: any): ChatMessageDTO {
  return {
    id: row.id,
    session_id: row.session_id,
    sender_type: row.sender_role,
    sender_id: row.sender_id || null,
    sender_name: row.sender_name,
    sender_avatar: row.sender_avatar || null,
    sender_designation: row.sender_designation || null,
    content: row.content,
    edited_at: row.edited_at || null,
    created_at: row.created_at,
  };
}

function mapFaqRow(row: any): ChatFaqDTO {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    sort_order: Number(row.sort_order || 0),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function getRawSessionRow(sessionId: string): Promise<any | undefined> {
  return await database.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(sessionId);
}

async function getMessagesForSession(sessionId: string): Promise<ChatMessageDTO[]> {
  const rows = await database
    .prepare('SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC, id ASC')
    .all(sessionId);
  return rows.map(mapMessageRow);
}

function getStaffDesignation(user: User): string {
  if (user.designation && user.designation.trim()) {
    return user.designation.trim();
  }
  if (!user.admin_type || user.admin_type === 'super_admin' || user.admin_type === 'general_admin') {
    return 'Super Administrator';
  }
  return 'Support Specialist';
}

export function getEligibleChatStaff(): EligibleChatStaffDTO[] {
  return db
    .getAllUsersSnapshot()
    .filter((u) => u.role === 'admin' && !u.is_banned && !u.is_suspended && hasLiveChatPermission(u))
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      avatar: u.avatar || null,
      admin_type: (u.admin_type || 'super_admin') as 'super_admin' | 'general_admin' | 'employee',
      designation: getStaffDesignation(u),
    }));
}

export function canStaffAccessSession(user: User, sessionRow: any): boolean {
  if (!user || !sessionRow) return false;
  if (!hasLiveChatPermission(user)) return false;
  if (isSuperAdminUser(user)) return true;
  return !sessionRow.assigned_employee_id || sessionRow.assigned_employee_id === user.id;
}

async function notifyAllEligibleChatStaff(title: string, message: string, sessionSummary: ChatSessionDTO) {
  const staff = getEligibleChatStaff();
  const targetIds = staff.map((s) => s.id);
  const created = await db.notifyChatStaff(targetIds, title, message, sessionSummary.id);
  chatWebSocketHub.pushStaffNotifications(created, sessionSummary);
}

async function notifySpecificStaff(userId: string, title: string, message: string, sessionSummary: ChatSessionDTO) {
  const created = await db.notifyChatStaff([userId], title, message, sessionSummary.id);
  chatWebSocketHub.pushStaffNotifications(created, sessionSummary);
}

// Register WebSocket validators so /ws/chat verifies guest tokens & room access safely
chatWebSocketHub.registerValidators({
  async verifyGuestSession(sessionId: string, tokenHash: string): Promise<boolean> {
    const row = await getRawSessionRow(sessionId);
    if (!row || row.session_type !== 'guest' || !row.guest_token_hash) return false;
    return row.guest_token_hash === tokenHash;
  },
  async canSubscribeSession(
    actor: { actorKind: ChatWsActorKind; userId?: string; isSuperAdmin?: boolean; guestSessionId?: string },
    sessionId: string
  ): Promise<boolean> {
    const row = await getRawSessionRow(sessionId);
    if (!row) return false;
    if (actor.actorKind === 'guest') {
      return Boolean(actor.guestSessionId && actor.guestSessionId === sessionId);
    }
    if (actor.actorKind === 'customer') {
      return Boolean(actor.userId && row.user_id === actor.userId);
    }
    if (actor.actorKind === 'staff' && actor.userId) {
      const staffUser = await db.findUserById(actor.userId);
      return Boolean(staffUser && canStaffAccessSession(staffUser, row));
    }
    return false;
  },
});

export const liveChatService = {
  // --------------------------------------------------------------------------
  // Settings & FAQs
  // --------------------------------------------------------------------------
  async getSettings(): Promise<ChatSettingsDTO> {
    const row = await database.prepare("SELECT * FROM chat_settings WHERE id = 'singleton'").get() as any;
    if (!row) {
      const now = new Date().toISOString();
      return {
        id: 'singleton',
        assistant_name: 'Sobai AI',
        subtitle: 'Your Smart Shopping Assistant',
        welcome_message:
          'Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.',
        theme_color: '#008080',
        logo_url: null,
        updated_at: now,
      };
    }
    return {
      id: row.id,
      assistant_name: row.assistant_name || 'Sobai AI',
      subtitle: row.subtitle || 'Your Smart Shopping Assistant',
      welcome_message:
        row.welcome_message ||
        'Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.',
      theme_color: isValidHexColor(row.theme_color) ? row.theme_color : '#008080',
      logo_url: row.logo_url || null,
      updated_at: row.updated_at || new Date().toISOString(),
    };
  },

  async listFaqs(options?: { activeOnly?: boolean }): Promise<ChatFaqDTO[]> {
    const rows = options?.activeOnly
      ? await database
          .prepare('SELECT * FROM chat_faqs WHERE is_active = 1 ORDER BY sort_order ASC, created_at ASC')
          .all()
      : await database.prepare('SELECT * FROM chat_faqs ORDER BY sort_order ASC, created_at ASC').all();
    return rows.map(mapFaqRow);
  },

  async getPublicConfig() {
    return {
      settings: await this.getSettings(),
      faqs: await this.listFaqs({ activeOnly: true }),
    };
  },

  async updateSettings(payload: {
    assistant_name?: string;
    subtitle?: string;
    welcome_message?: string;
    theme_color?: string;
    logo_url?: string | null;
  }): Promise<{ success: true; settings: ChatSettingsDTO } | { success: false; error: string }> {
    const current = await this.getSettings();

    const assistantName =
      payload.assistant_name !== undefined ? stripTags(payload.assistant_name) : current.assistant_name;
    if (assistantName.length < 2 || assistantName.length > 50) {
      return { success: false, error: 'Chat name must be between 2 and 50 characters.' };
    }

    const subtitle = payload.subtitle !== undefined ? stripTags(payload.subtitle) : current.subtitle;
    if (subtitle.length > 100) {
      return { success: false, error: 'Subtitle must be 100 characters or fewer.' };
    }

    const welcomeMessage =
      payload.welcome_message !== undefined ? stripTags(payload.welcome_message) : current.welcome_message;
    if (welcomeMessage.length < 2 || welcomeMessage.length > 500) {
      return { success: false, error: 'Welcome message must be between 2 and 500 characters.' };
    }

    const themeColor =
      payload.theme_color !== undefined ? String(payload.theme_color).trim() : current.theme_color;
    if (!isValidHexColor(themeColor)) {
      return { success: false, error: 'Theme colour must be a valid hex code (e.g., #008080).' };
    }

    const rawLogo = payload.logo_url === undefined ? current.logo_url : payload.logo_url ? String(payload.logo_url).trim() : null;
    if (!isSafeLogoUrl(rawLogo)) {
      return { success: false, error: 'Logo URL must be an uploaded asset path or http(s) URL.' };
    }

    const now = new Date().toISOString();
    await database
      .prepare(
        `INSERT INTO chat_settings (id, assistant_name, subtitle, welcome_message, theme_color, logo_url, updated_at)
         VALUES ('singleton', ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           assistant_name = excluded.assistant_name,
           subtitle = excluded.subtitle,
           welcome_message = excluded.welcome_message,
           theme_color = excluded.theme_color,
           logo_url = excluded.logo_url,
           updated_at = excluded.updated_at`
      )
      .run(assistantName, subtitle, welcomeMessage, themeColor, rawLogo, now);

    const updated = await this.getSettings();
    chatWebSocketHub.broadcastConfigUpdated(await this.getPublicConfig());
    return { success: true, settings: updated };
  },

  async createFaq(payload: {
    question: string;
    answer: string;
    sort_order?: number;
    is_active?: boolean;
  }): Promise<{ success: true; faq: ChatFaqDTO } | { success: false; error: string }> {
    return database.transaction(async () => {
      const question = stripTags(payload.question);
      const answer = stripTags(payload.answer);
      if (question.length < 3 || question.length > 240) {
        return { success: false, error: 'FAQ question must be between 3 and 240 characters.' };
      }
      if (answer.length < 3 || answer.length > 2000) {
        return { success: false, error: 'FAQ answer must be between 3 and 2000 characters.' };
      }

      const countRow = await database.prepare('SELECT COALESCE(MAX(sort_order), 0) AS maxOrder FROM chat_faqs').get() as any;
      const sortOrder =
        Number.isFinite(Number(payload.sort_order)) && Number(payload.sort_order) >= 0
          ? Math.floor(Number(payload.sort_order))
          : Number(countRow?.maxOrder || 0) + 1;
      const isActive = payload.is_active === undefined ? 1 : payload.is_active ? 1 : 0;
      const id = generateId('faq');
      const now = new Date().toISOString();

      await database
        .prepare(
          `INSERT INTO chat_faqs (id, question, answer, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, question, answer, sortOrder, isActive, now, now);

      const created = mapFaqRow(await database.prepare('SELECT * FROM chat_faqs WHERE id = ?').get(id));
      chatWebSocketHub.broadcastConfigUpdated(await this.getPublicConfig());
      return { success: true, faq: created };
    });
  },

  async updateFaq(
    faqId: string,
    payload: { question?: string; answer?: string; sort_order?: number; is_active?: boolean }
  ): Promise<{ success: true; faq: ChatFaqDTO } | { success: false; error: string }> {
    return database.transaction(async () => {
      const existing = await database.prepare('SELECT * FROM chat_faqs WHERE id = ?').get(faqId) as any;
      if (!existing) {
        return { success: false, error: 'FAQ item not found.' };
      }

      const question = payload.question !== undefined ? stripTags(payload.question) : existing.question;
      const answer = payload.answer !== undefined ? stripTags(payload.answer) : existing.answer;
      if (question.length < 3 || question.length > 240) {
        return { success: false, error: 'FAQ question must be between 3 and 240 characters.' };
      }
      if (answer.length < 3 || answer.length > 2000) {
        return { success: false, error: 'FAQ answer must be between 3 and 2000 characters.' };
      }

      const sortOrder =
        payload.sort_order !== undefined && Number.isFinite(Number(payload.sort_order))
          ? Math.floor(Number(payload.sort_order))
          : Number(existing.sort_order || 0);
      const isActive =
        payload.is_active !== undefined ? (payload.is_active ? 1 : 0) : Number(existing.is_active ? 1 : 0);
      const now = new Date().toISOString();

      await database
        .prepare(
          `UPDATE chat_faqs
         SET question = ?, answer = ?, sort_order = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
        )
        .run(question, answer, sortOrder, isActive, now, faqId);

      const updated = mapFaqRow(await database.prepare('SELECT * FROM chat_faqs WHERE id = ?').get(faqId));
      chatWebSocketHub.broadcastConfigUpdated(await this.getPublicConfig());
      return { success: true, faq: updated };
    });
  },

  async deleteFaq(faqId: string): Promise<{ success: true } | { success: false; error: string }> {
    return database.transaction(async () => {
      const existing = await database.prepare('SELECT id FROM chat_faqs WHERE id = ?').get(faqId);
      if (!existing) {
        return { success: false, error: 'FAQ item not found.' };
      }
      await database.prepare('DELETE FROM chat_faqs WHERE id = ?').run(faqId);
      chatWebSocketHub.broadcastConfigUpdated(await this.getPublicConfig());
      return { success: true };
    });
  },

  // --------------------------------------------------------------------------
  // Customer & Guest Session Lifecycle
  // --------------------------------------------------------------------------
  async startGuestSession(payload: {
    name: string;
    phone: string;
    email: string;
    problem: string;
  }):
    Promise<| { success: true; session: ChatSessionDTO; messages: ChatMessageDTO[]; guestToken: string }
    | { success: false; error: string }> {
    const name = stripTags(payload.name);
    const phone = stripTags(payload.phone);
    const email = stripTags(payload.email).toLowerCase();
    const problem = stripTags(payload.problem);

    if (name.length < 2 || name.length > 80) {
      return { success: false, error: 'Please enter your name (2–80 characters).' };
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 8 || phoneDigits.length > 16) {
      return { success: false, error: 'Please enter a valid phone number.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }
    if (problem.length < 3 || problem.length > 1000) {
      return { success: false, error: 'Please describe your issue or question.' };
    }

    const sessionId = generateId('chat');
    const messageId = generateId('cmsg');
    const guestToken = crypto.randomBytes(24).toString('hex');
    const guestTokenHash = hashToken(guestToken);
    const now = new Date().toISOString();
    const preview = problem.slice(0, 140);

    await database.transaction(async () => {
      await database
        .prepare(
          `INSERT INTO chat_sessions (
            id, session_type, user_id, guest_token_hash, customer_name, customer_phone, customer_email,
            customer_avatar, guest_problem, status, unread_staff_count, unread_customer_count,
            last_message_preview, last_message_at, created_at, updated_at
          ) VALUES (?, 'guest', NULL, ?, ?, ?, ?, NULL, ?, 'active', 1, 0, ?, ?, ?, ?)`
        )
        .run(sessionId, guestTokenHash, name, phone, email, problem, preview, now, now, now);

      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, 'guest', NULL, ?, NULL, NULL, ?, ?)`
        )
        .run(messageId, sessionId, name, problem, now);
    });

    const session = await mapSessionRow(await getRawSessionRow(sessionId));
    const messages = await getMessagesForSession(sessionId);

    await notifyAllEligibleChatStaff(
      'New Guest Live Chat Started',
      `${name} (${phone}) started a live chat: "${preview}"`,
      session
    );
    chatWebSocketHub.broadcastSessionUpdated(session);

    return { success: true, session, messages, guestToken };
  },

  async getGuestSession(sessionId: string, guestToken: string): Promise<{
    session: ChatSessionDTO;
    messages: ChatMessageDTO[];
  } | null> {
    if (!sessionId || !guestToken) return null;
    const row = await getRawSessionRow(sessionId);
    if (!row || row.session_type !== 'guest' || !row.guest_token_hash) return null;
    if (row.guest_token_hash !== hashToken(guestToken)) return null;
    return {
      session: await mapSessionRow(row),
      messages: await getMessagesForSession(sessionId),
    };
  },

  async getOrStartRegisteredSession(
    user: User,
    options?: { forceNew?: boolean }
  ): Promise<{
    session: ChatSessionDTO;
    messages: ChatMessageDTO[];
    isNew: boolean;
  }> {
    return database.transaction(async () => {
      if (!options?.forceNew) {
        const existingActive = await database
          .prepare(
            `SELECT * FROM chat_sessions
           WHERE user_id = ? AND status = 'active'
           ORDER BY updated_at DESC
           LIMIT 1`
          )
          .get(user.id) as any;

        if (existingActive) {
          return {
            session: await mapSessionRow(existingActive),
            messages: await getMessagesForSession(existingActive.id),
            isNew: false,
          };
        }
      }

      const sessionId = generateId('chat');
      const now = new Date().toISOString();
      const welcomeText = 'Started a new live support conversation.';

      await database
        .prepare(
          `INSERT INTO chat_sessions (
          id, session_type, user_id, guest_token_hash, customer_name, customer_phone, customer_email,
          customer_avatar, guest_problem, status, unread_staff_count, unread_customer_count,
          last_message_preview, last_message_at, created_at, updated_at
        ) VALUES (?, 'registered', ?, NULL, ?, ?, ?, ?, NULL, 'active', 1, 0, ?, ?, ?, ?)`
        )
        .run(
          sessionId,
          user.id,
          user.name,
          user.phone || '',
          user.email,
          user.avatar || null,
          welcomeText,
          now,
          now,
          now
        );

      const session = await mapSessionRow(await getRawSessionRow(sessionId));
      const messages = await getMessagesForSession(sessionId);

      await notifyAllEligibleChatStaff(
        'New Live Chat Opened',
        `${user.name} (${user.customer_id || user.shop_id || user.role}) opened a live chat conversation.`,
        session
      );
      chatWebSocketHub.broadcastSessionUpdated(session);

      return { session, messages, isNew: true };
    });
  },

  async getCustomerSessionsHistory(userId: string): Promise<ChatSessionDTO[]> {
    const rows = await database
      .prepare('SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20')
      .all(userId);
    return mapAsync(rows, mapSessionRow);
  },

  async sendCustomerMessage(params: {
    sessionId: string;
    content: string;
    user?: User;
    guestToken?: string;
  }):
    Promise<| { success: true; session: ChatSessionDTO; message: ChatMessageDTO }
    | { success: false; status: number; error: string }> {
    const cleanContent = stripTags(params.content);
    if (!cleanContent || cleanContent.length > 2000) {
      return { success: false, status: 400, error: 'Message must be between 1 and 2000 characters.' };
    }

    const row = await getRawSessionRow(params.sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (row.status === 'closed') {
      return { success: false, status: 400, error: 'This chat conversation is closed. Please start a new chat.' };
    }

    let senderRole: 'guest' | 'customer';
    let senderId: string | null = null;
    let senderName: string;
    let senderAvatar: string | null = null;

    if (params.user && row.user_id && row.user_id === params.user.id) {
      senderRole = 'customer';
      senderId = params.user.id;
      senderName = params.user.name;
      senderAvatar = params.user.avatar || null;
    } else if (
      row.session_type === 'guest' &&
      params.guestToken &&
      row.guest_token_hash === hashToken(params.guestToken)
    ) {
      senderRole = 'guest';
      senderName = row.customer_name || 'Guest Visitor';
    } else {
      return { success: false, status: 403, error: 'You do not have permission to post to this chat.' };
    }

    const msgId = generateId('cmsg');
    const now = new Date().toISOString();
    const preview = cleanContent.slice(0, 140);

    await database.transaction(async () => {
      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`
        )
        .run(msgId, row.id, senderRole, senderId, senderName, senderAvatar, cleanContent, now);

      await database
        .prepare(
          `UPDATE chat_sessions
           SET unread_staff_count = COALESCE(unread_staff_count, 0) + 1,
               last_message_preview = ?,
               last_message_at = ?,
               updated_at = ?
           WHERE id = ?`
        )
        .run(preview, now, now, row.id);
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(row.id));
    const message = mapMessageRow(await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId));

    chatWebSocketHub.clearTypingForSender(row.id, 'customer', senderName);
    chatWebSocketHub.broadcastNewMessage(row.id, message, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, message };
  },

  async selectFaqInSession(params: {
    sessionId: string;
    faqId: string;
    user?: User;
    guestToken?: string;
  }):
    Promise<| { success: true; session: ChatSessionDTO; messages: ChatMessageDTO[] }
    | { success: false; status: number; error: string }> {
    const row = await getRawSessionRow(params.sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (row.status === 'closed') {
      return { success: false, status: 400, error: 'This chat conversation is closed. Please start a new chat.' };
    }

    let senderRole: 'guest' | 'customer';
    let senderId: string | null = null;
    let senderName: string;
    let senderAvatar: string | null = null;

    if (params.user && row.user_id && row.user_id === params.user.id) {
      senderRole = 'customer';
      senderId = params.user.id;
      senderName = params.user.name;
      senderAvatar = params.user.avatar || null;
    } else if (
      row.session_type === 'guest' &&
      params.guestToken &&
      row.guest_token_hash === hashToken(params.guestToken)
    ) {
      senderRole = 'guest';
      senderName = row.customer_name || 'Guest Visitor';
    } else {
      return { success: false, status: 403, error: 'You do not have permission to post to this chat.' };
    }

    const faqRow = await database
      .prepare('SELECT * FROM chat_faqs WHERE id = ? AND is_active = 1')
      .get(params.faqId) as any;
    if (!faqRow) {
      return { success: false, status: 404, error: 'FAQ question not found or is inactive.' };
    }

    const settings = await this.getSettings();
    const questionMsgId = generateId('cmsg');
    const answerMsgId = generateId('cmsg');
    const nowMs = Date.now();
    const t1 = new Date(nowMs).toISOString();
    const t2 = new Date(nowMs + 1).toISOString();
    const preview = String(faqRow.answer || '').slice(0, 140);

    await database.transaction(async () => {
      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`
        )
        .run(questionMsgId, row.id, senderRole, senderId, senderName, senderAvatar, faqRow.question, t1);

      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, 'staff', NULL, ?, ?, 'FAQ Assistant', ?, ?)`
        )
        .run(
          answerMsgId,
          row.id,
          settings.assistant_name,
          settings.logo_url || null,
          faqRow.answer,
          t2
        );

      await database
        .prepare(
          `UPDATE chat_sessions
           SET unread_staff_count = COALESCE(unread_staff_count, 0) + 1,
               last_message_preview = ?,
               last_message_at = ?,
               updated_at = ?
           WHERE id = ?`
        )
        .run(preview, t2, t2, row.id);
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(row.id));
    const questionMsg = mapMessageRow(
      await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(questionMsgId)
    );
    const answerMsg = mapMessageRow(
      await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(answerMsgId)
    );

    chatWebSocketHub.clearTypingForSender(row.id, 'customer', senderName);
    chatWebSocketHub.broadcastNewMessage(row.id, questionMsg, updatedSession);
    chatWebSocketHub.broadcastNewMessage(row.id, answerMsg, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, messages: [questionMsg, answerMsg] };
  },

  async editCustomerMessage(params: {
    sessionId: string;
    messageId: string;
    content: string;
    user?: User;
    guestToken?: string;
  }):
    Promise<| { success: true; session: ChatSessionDTO; message: ChatMessageDTO }
    | { success: false; status: number; error: string }> {
    const cleanContent = stripTags(params.content);
    if (!cleanContent || cleanContent.length > 2000) {
      return { success: false, status: 400, error: 'Message must be between 1 and 2000 characters.' };
    }

    const row = await getRawSessionRow(params.sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (row.status === 'closed') {
      return { success: false, status: 400, error: 'Closed conversations cannot be edited.' };
    }

    const isRegisteredOwner = Boolean(params.user && row.user_id && row.user_id === params.user.id);
    const isGuestOwner = Boolean(
      row.session_type === 'guest' &&
        params.guestToken &&
        row.guest_token_hash === hashToken(params.guestToken)
    );

    if (!isRegisteredOwner && !isGuestOwner) {
      return { success: false, status: 403, error: 'You do not have permission to edit messages in this chat.' };
    }

    const msgRow = await database
      .prepare('SELECT * FROM chat_messages WHERE id = ? AND session_id = ?')
      .get(params.messageId, params.sessionId) as any;
    if (!msgRow) {
      return { success: false, status: 404, error: 'Message not found.' };
    }

    const canEditAuthor = isRegisteredOwner
      ? msgRow.sender_role === 'customer' && msgRow.sender_id === params.user!.id
      : msgRow.sender_role === 'guest';
    if (!canEditAuthor) {
      return { success: false, status: 403, error: 'You can only edit your own sent messages.' };
    }

    const createdMs = Date.parse(msgRow.created_at);
    if (!Number.isFinite(createdMs) || Date.now() - createdMs > CHAT_MESSAGE_EDIT_WINDOW_MS) {
      return {
        success: false,
        status: 403,
        error: 'Messages can only be edited within 2 minutes of sending.',
      };
    }

    const now = new Date().toISOString();
    await database.transaction(async () => {
      await database
        .prepare('UPDATE chat_messages SET content = ?, edited_at = ? WHERE id = ?')
        .run(cleanContent, now, msgRow.id);

      const latest = await database
        .prepare('SELECT id FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC, id DESC LIMIT 1')
        .get(row.id) as any;

      if (latest?.id === msgRow.id) {
        await database
          .prepare('UPDATE chat_sessions SET last_message_preview = ?, updated_at = ? WHERE id = ?')
          .run(cleanContent.slice(0, 140), now, row.id);
      } else {
        await database.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, row.id);
      }
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(row.id));
    const updatedMessage = mapMessageRow(
      await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgRow.id)
    );

    chatWebSocketHub.broadcastMessageEdited(row.id, updatedMessage, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, message: updatedMessage };
  },

  async markCustomerRead(params: { sessionId: string; user?: User; guestToken?: string }): Promise<boolean> {
    const row = await getRawSessionRow(params.sessionId);
    if (!row) return false;
    const allowedUser = params.user && row.user_id && row.user_id === params.user.id;
    const allowedGuest =
      row.session_type === 'guest' &&
      params.guestToken &&
      row.guest_token_hash === hashToken(params.guestToken);
    if (!allowedUser && !allowedGuest) return false;

    await database
      .prepare('UPDATE chat_sessions SET unread_customer_count = 0 WHERE id = ?')
      .run(params.sessionId);
    return true;
  },

  // --------------------------------------------------------------------------
  // Admin & Employee Live Chat Console
  // --------------------------------------------------------------------------
  async listStaffSessions(
    actor: User,
    filters?: { status?: 'active' | 'closed' | 'all'; search?: string }
  ): Promise<{
    sessions: ChatSessionDTO[];
    activeCount: number;
    previousCount: number;
    totalUnread: number;
  }> {
    const allRows = await database
      .prepare('SELECT * FROM chat_sessions ORDER BY COALESCE(last_message_at, created_at) DESC')
      .all() as any[];

    const accessible = await mapAsync(allRows.filter((r) => canStaffAccessSession(actor, r)), mapSessionRow);
    const activeCount = accessible.filter((s) => s.status === 'active').length;
    const previousCount = accessible.filter((s) => s.status === 'closed').length;
    const totalUnread = accessible
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => sum + Number(s.unread_staff_count || 0), 0);

    let filtered = accessible;
    if (filters?.status === 'active' || filters?.status === 'closed') {
      filtered = filtered.filter((s) => s.status === filters.status);
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      filtered = filtered.filter(
        (s) =>
          (s.guest_name && s.guest_name.toLowerCase().includes(q)) ||
          (s.guest_email && s.guest_email.toLowerCase().includes(q)) ||
          (s.guest_phone && s.guest_phone.toLowerCase().includes(q)) ||
          (s.customer_code && s.customer_code.toLowerCase().includes(q)) ||
          (s.last_message_preview && s.last_message_preview.toLowerCase().includes(q)) ||
          (s.assigned_employee_name && s.assigned_employee_name.toLowerCase().includes(q))
      );
    }

    return {
      sessions: filtered,
      activeCount,
      previousCount,
      totalUnread,
    };
  },

  async getSessionDetailForStaff(
    actor: User,
    sessionId: string
  ):
    Promise<| {
        success: true;
        session: ChatSessionDTO;
        messages: ChatMessageDTO[];
        userProfile: LiveChatUserDetailsDTO | null;
      }
    | { success: false; status: number; error: string }> {
    const row = await getRawSessionRow(sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (!canStaffAccessSession(actor, row)) {
      return { success: false, status: 403, error: 'Forbidden: You do not have access to this chat conversation.' };
    }

    await database.prepare('UPDATE chat_sessions SET unread_staff_count = 0 WHERE id = ?').run(sessionId);
    const session = await mapSessionRow(await getRawSessionRow(sessionId));
    const messages = await getMessagesForSession(sessionId);

    let userProfile: LiveChatUserDetailsDTO | null = null;
    if (row.user_id) {
      const u = await db.findUserById(row.user_id);
      if (u) {
        const userOrders = db
          .getAllOrders()
          .filter(
            (o: any) =>
              o.buyer_id === u.id ||
              (u.customer_id && o.buyer_customer_id === u.customer_id) ||
              (u.phone && o.buyer_phone === u.phone)
          );
        const totalSpent = userOrders
          .filter((o: any) => o.status !== 'cancelled' && o.status !== 'rejected')
          .reduce((sum: number, o: any) => sum + Number(o.grand_total ?? o.total_amount ?? 0), 0);

        let levelLabel: string | undefined;
        let levelTier: string | undefined;
        try {
          if (u.role === 'seller') {
            const prog = await getSellerLevelProgress(u.id) as any;
            levelLabel = prog?.currentLabel || prog?.levelLabel;
            levelTier = prog?.currentLevel || prog?.level;
          } else if (u.role === 'buyer') {
            const prog = await getCustomerLevelProgress(u.id) as any;
            levelLabel = prog?.currentLabel || prog?.levelLabel;
            levelTier = prog?.currentLevel || prog?.level;
          }
        } catch {
          // Level calculation optional
        }

        userProfile = {
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone || '',
          avatar: u.avatar || null,
          role: u.role,
          customer_id: u.customer_id || undefined,
          shop_id: u.shop_id || undefined,
          store_name: u.store_name || undefined,
          business_type: u.business_type || undefined,
          seller_status: u.seller_status || undefined,
          address: u.address || undefined,
          is_verified: Boolean(u.is_verified),
          is_locked: Boolean(u.is_locked),
          is_suspended: Boolean(u.is_suspended),
          is_banned: Boolean(u.is_banned),
          order_count: userOrders.length,
          total_spent: totalSpent,
          level_label: levelLabel,
          level_tier: levelTier,
          created_at: u.created_at,
        };
      }
    }

    return { success: true, session, messages, userProfile };
  },

  async sendStaffMessage(
    actor: User,
    sessionId: string,
    content: string
  ):
    Promise<| { success: true; session: ChatSessionDTO; message: ChatMessageDTO }
    | { success: false; status: number; error: string }> {
    const cleanContent = stripTags(content);
    if (!cleanContent || cleanContent.length > 2000) {
      return { success: false, status: 400, error: 'Reply message must be between 1 and 2000 characters.' };
    }

    const row = await getRawSessionRow(sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (!canStaffAccessSession(actor, row)) {
      return { success: false, status: 403, error: 'Forbidden: You do not have access to reply to this chat.' };
    }

    const designation = getStaffDesignation(actor);
    const msgId = generateId('cmsg');
    const now = new Date().toISOString();
    const preview = cleanContent.slice(0, 140);

    await database.transaction(async () => {
      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, 'staff', ?, ?, ?, ?, ?, ?)`
        )
        .run(msgId, sessionId, actor.id, actor.name, actor.avatar || null, designation, cleanContent, now);

      await database
        .prepare(
          `UPDATE chat_sessions
           SET status = 'active',
               closed_at = NULL,
               unread_staff_count = 0,
               unread_customer_count = COALESCE(unread_customer_count, 0) + 1,
               last_message_preview = ?,
               last_message_at = ?,
               updated_at = ?
           WHERE id = ?`
        )
        .run(preview, now, now, sessionId);
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(sessionId));
    const message = mapMessageRow(await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId));

    chatWebSocketHub.clearTypingForSender(sessionId, 'staff', actor.name);
    chatWebSocketHub.broadcastNewMessage(sessionId, message, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, message };
  },

  async editStaffMessage(
    actor: User,
    sessionId: string,
    messageId: string,
    content: string
  ):
    Promise<| { success: true; session: ChatSessionDTO; message: ChatMessageDTO }
    | { success: false; status: number; error: string }> {
    const cleanContent = stripTags(content);
    if (!cleanContent || cleanContent.length > 2000) {
      return { success: false, status: 400, error: 'Message must be between 1 and 2000 characters.' };
    }

    const row = await getRawSessionRow(sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (!canStaffAccessSession(actor, row)) {
      return { success: false, status: 403, error: 'Forbidden: You do not have access to this chat.' };
    }
    if (row.status === 'closed') {
      return { success: false, status: 400, error: 'Closed conversations cannot be edited.' };
    }

    const msgRow = await database
      .prepare('SELECT * FROM chat_messages WHERE id = ? AND session_id = ?')
      .get(messageId, sessionId) as any;
    if (!msgRow) {
      return { success: false, status: 404, error: 'Message not found.' };
    }
    if (msgRow.sender_role !== 'staff' || msgRow.sender_id !== actor.id) {
      return { success: false, status: 403, error: 'You can only edit your own sent replies.' };
    }

    const createdMs = Date.parse(msgRow.created_at);
    if (!Number.isFinite(createdMs) || Date.now() - createdMs > CHAT_MESSAGE_EDIT_WINDOW_MS) {
      return {
        success: false,
        status: 403,
        error: 'Messages can only be edited within 2 minutes of sending.',
      };
    }

    const now = new Date().toISOString();
    await database.transaction(async () => {
      await database
        .prepare('UPDATE chat_messages SET content = ?, edited_at = ? WHERE id = ?')
        .run(cleanContent, now, msgRow.id);

      const latest = await database
        .prepare('SELECT id FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC, id DESC LIMIT 1')
        .get(sessionId) as any;

      if (latest?.id === msgRow.id) {
        await database
          .prepare('UPDATE chat_sessions SET last_message_preview = ?, updated_at = ? WHERE id = ?')
          .run(cleanContent.slice(0, 140), now, sessionId);
      } else {
        await database.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, sessionId);
      }
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(sessionId));
    const updatedMessage = mapMessageRow(
      await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgRow.id)
    );

    chatWebSocketHub.broadcastMessageEdited(sessionId, updatedMessage, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, message: updatedMessage };
  },

  async assignChatToEmployee(
    actor: User,
    sessionId: string,
    employeeId: string
  ):
    Promise<| { success: true; session: ChatSessionDTO; message: ChatMessageDTO }
    | { success: false; status: number; error: string }> {
    const row = await getRawSessionRow(sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (!canStaffAccessSession(actor, row)) {
      return { success: false, status: 403, error: 'Forbidden: You cannot assign this chat.' };
    }

    const target = await db.findUserById(employeeId);
    if (!target || target.role !== 'admin' || !hasLiveChatPermission(target)) {
      return {
        success: false,
        status: 400,
        error: 'Selected team member does not have Live Chat access.',
      };
    }

    const targetDesignation = getStaffDesignation(target);
    const now = new Date().toISOString();
    const noticeText = `Chat assigned to ${target.name} (${targetDesignation}) by ${actor.name}.`;
    const msgId = generateId('cmsg');

    await database.transaction(async () => {
      await database
        .prepare(
          `UPDATE chat_sessions
           SET assigned_employee_id = ?,
               assigned_employee_name = ?,
               assigned_employee_designation = ?,
               assigned_at = ?,
               updated_at = ?
           WHERE id = ?`
        )
        .run(target.id, target.name, targetDesignation, now, now, sessionId);

      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, 'system', ?, 'System', NULL, NULL, ?, ?)`
        )
        .run(msgId, sessionId, actor.id, noticeText, now);
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(sessionId));
    const systemMsg = mapMessageRow(await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId));

    const customerLabel = updatedSession.guest_name || updatedSession.guest_email || 'Customer';
    if (target.id !== actor.id) {
      await notifySpecificStaff(
        target.id,
        'Live Chat Assigned to You',
        `${actor.name} assigned a conversation with ${customerLabel} to you.`,
        updatedSession
      );
    }

    chatWebSocketHub.broadcastNewMessage(sessionId, systemMsg, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, message: systemMsg };
  },

  async updateSessionStatus(
    actor: User,
    sessionId: string,
    status: 'active' | 'closed'
  ): Promise<{ success: true; session: ChatSessionDTO; message: ChatMessageDTO } | { success: false; status: number; error: string }> {
    const row = await getRawSessionRow(sessionId);
    if (!row) {
      return { success: false, status: 404, error: 'Chat session not found.' };
    }
    if (!canStaffAccessSession(actor, row)) {
      return { success: false, status: 403, error: 'Forbidden: You cannot update this chat.' };
    }

    const now = new Date().toISOString();
    const closedAt = status === 'closed' ? now : null;
    const noticeText =
      status === 'closed'
        ? `Conversation marked as resolved by ${actor.name}.`
        : `Conversation reopened by ${actor.name}.`;
    const msgId = generateId('cmsg');

    await database.transaction(async () => {
      await database
        .prepare(
          `UPDATE chat_sessions
           SET status = ?, closed_at = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(status, closedAt, now, sessionId);

      await database
        .prepare(
          `INSERT INTO chat_messages (
            id, session_id, sender_role, sender_id, sender_name, sender_avatar, sender_designation, content, created_at
          ) VALUES (?, ?, 'system', ?, 'System', NULL, NULL, ?, ?)`
        )
        .run(msgId, sessionId, actor.id, noticeText, now);
    });

    const updatedSession = await mapSessionRow(await getRawSessionRow(sessionId));
    const systemMsg = mapMessageRow(await database.prepare('SELECT * FROM chat_messages WHERE id = ?').get(msgId));

    chatWebSocketHub.broadcastNewMessage(sessionId, systemMsg, updatedSession);
    chatWebSocketHub.broadcastSessionUpdated(updatedSession);

    return { success: true, session: updatedSession, message: systemMsg };
  },
};
