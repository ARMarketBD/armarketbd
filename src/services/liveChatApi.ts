import { secureFetch } from './authApi';

export interface ChatSettings {
  id: string;
  assistant_name: string;
  subtitle: string;
  welcome_message: string;
  theme_color: string;
  logo_url: string | null;
  updated_at: string;
}

export interface ChatFaq {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatSession {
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

export function canEditChatMessage(createdAt: string, nowMs = Date.now()): boolean {
  const createdMs = Date.parse(createdAt);
  if (!Number.isFinite(createdMs)) return false;
  return nowMs - createdMs <= CHAT_MESSAGE_EDIT_WINDOW_MS;
}

export interface ChatMessage {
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

export interface EligibleChatStaff {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  admin_type: 'super_admin' | 'general_admin' | 'employee';
  designation: string;
}

export interface LiveChatUserDetails {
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

export interface ChatPublicConfig {
  settings: ChatSettings;
  faqs: ChatFaq[];
}

export const CHAT_CONFIG_UPDATED_EVENT = 'ar-live-chat-config-updated';

const GUEST_SESSION_STORAGE_KEY = 'ar_live_chat_guest_creds';

export function getSavedGuestCreds(): { sessionId: string; guestToken: string } | null {
  try {
    const raw = sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.sessionId && parsed?.guestToken) {
      return { sessionId: String(parsed.sessionId), guestToken: String(parsed.guestToken) };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveGuestCreds(sessionId: string, guestToken: string) {
  try {
    sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, JSON.stringify({ sessionId, guestToken }));
  } catch {
    // ignore
  }
}

export function clearSavedGuestCreds() {
  try {
    sessionStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function buildGuestHeaders(): Record<string, string> {
  const creds = getSavedGuestCreds();
  if (!creds) return {};
  return {
    'x-guest-session-id': creds.sessionId,
    'x-guest-chat-token': creds.guestToken,
  };
}

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  id: 'singleton',
  assistant_name: 'Sobai AI',
  subtitle: 'Your Smart Shopping Assistant',
  welcome_message:
    'Hi there! Welcome to AR Market BD Live Support. Browse FAQs or send a message to chat with our team.',
  theme_color: '#008080',
  logo_url: null,
  updated_at: '',
};

let cachedPublicConfig: ChatPublicConfig | null = null;

export function getCachedChatConfig(): ChatPublicConfig {
  return (
    cachedPublicConfig || {
      settings: DEFAULT_CHAT_SETTINGS,
      faqs: [],
    }
  );
}

export function broadcastLocalChatConfig(config: ChatPublicConfig) {
  cachedPublicConfig = config;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHAT_CONFIG_UPDATED_EVENT, { detail: config }));
  }
}

export const liveChatApi = {
  async getPublicConfig(force = false): Promise<ChatPublicConfig> {
    if (!force && cachedPublicConfig) {
      return cachedPublicConfig;
    }
    try {
      const res = await fetch('/api/chat/config', { credentials: 'include' });
      const data = await res.json();
      if (res.ok && data?.success) {
        const config: ChatPublicConfig = {
          settings: data.settings || DEFAULT_CHAT_SETTINGS,
          faqs: Array.isArray(data.faqs) ? data.faqs : [],
        };
        cachedPublicConfig = config;
        return config;
      }
    } catch {
      // Fallback gracefully
    }
    return getCachedChatConfig();
  },

  async getWsToken(mode: 'customer' | 'staff' = 'customer'): Promise<string | null> {
    try {
      const guestHeaders = mode === 'customer' ? buildGuestHeaders() : {};
      const creds = mode === 'customer' ? getSavedGuestCreds() : null;
      const params = new URLSearchParams({ mode });
      if (creds) {
        params.set('sessionId', creds.sessionId);
        params.set('guestToken', creds.guestToken);
      }
      const res = await secureFetch(`/api/chat/ws-token?${params.toString()}`, {
        headers: guestHeaders,
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data?.wsToken || null;
    } catch {
      return null;
    }
  },

  async startGuestChat(payload: {
    name: string;
    phone: string;
    email: string;
    problem: string;
  }): Promise<{
    success: boolean;
    session?: ChatSession;
    messages?: ChatMessage[];
    guestToken?: string;
    wsToken?: string;
    error?: string;
  }> {
    const res = await secureFetch('/api/chat/guest/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.success && data.session?.id && data.guestToken) {
      saveGuestCreds(data.session.id, data.guestToken);
    }
    return data;
  },

  async getOrStartSession(forceNew = false): Promise<{
    success: boolean;
    mode: 'registered' | 'guest' | 'guest_required';
    session: ChatSession | null;
    messages: ChatMessage[];
    history?: ChatSession[];
    wsToken?: string | null;
    error?: string;
  }> {
    if (forceNew) {
      clearSavedGuestCreds();
    }
    const creds = !forceNew ? getSavedGuestCreds() : null;
    const params = new URLSearchParams();
    if (forceNew) params.set('new', '1');
    if (creds) {
      params.set('sessionId', creds.sessionId);
      params.set('guestToken', creds.guestToken);
    }
    const qs = params.toString();
    const res = await secureFetch(`/api/chat/session${qs ? `?${qs}` : ''}`, {
      headers: !forceNew ? buildGuestHeaders() : {},
    });
    const data = await res.json();
    if (res.ok && data.success && data.mode === 'guest_required') {
      clearSavedGuestCreds();
    }
    return data;
  },

  async sendCustomerMessage(
    sessionId: string,
    content: string
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    message?: ChatMessage;
    error?: string;
  }> {
    const creds = getSavedGuestCreds();
    const res = await secureFetch('/api/chat/session/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildGuestHeaders(),
      },
      body: JSON.stringify({
        sessionId,
        content,
        guestToken: creds?.guestToken,
      }),
    });
    return res.json();
  },

  async selectFaq(
    sessionId: string,
    faqId: string
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    messages?: ChatMessage[];
    error?: string;
  }> {
    const creds = getSavedGuestCreds();
    const res = await secureFetch('/api/chat/session/faq', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildGuestHeaders(),
      },
      body: JSON.stringify({
        sessionId,
        faqId,
        guestToken: creds?.guestToken,
      }),
    });
    return res.json();
  },

  async editCustomerMessage(
    sessionId: string,
    messageId: string,
    content: string
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    message?: ChatMessage;
    error?: string;
  }> {
    const creds = getSavedGuestCreds();
    const res = await secureFetch(
      `/api/chat/session/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...buildGuestHeaders(),
        },
        body: JSON.stringify({
          sessionId,
          content,
          guestToken: creds?.guestToken,
        }),
      }
    );
    return res.json();
  },

  async markCustomerRead(sessionId: string): Promise<void> {
    const creds = getSavedGuestCreds();
    await secureFetch('/api/chat/session/read', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildGuestHeaders(),
      },
      body: JSON.stringify({
        sessionId,
        guestToken: creds?.guestToken,
      }),
    }).catch(() => {});
  },

  async sendCustomerTyping(sessionId: string, isTyping: boolean): Promise<void> {
    const creds = getSavedGuestCreds();
    await secureFetch('/api/chat/typing', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildGuestHeaders(),
      },
      body: JSON.stringify({
        sessionId,
        isTyping,
        guestToken: creds?.guestToken,
      }),
    }).catch(() => {});
  },

  // --------------------------------------------------------------------------
  // Admin & Employee Live Chat Endpoints
  // --------------------------------------------------------------------------
  async getAdminSessions(filters?: {
    status?: 'active' | 'closed' | 'all';
    q?: string;
  }): Promise<{
    success: boolean;
    sessions: ChatSession[];
    activeCount: number;
    previousCount: number;
    totalUnread: number;
    error?: string;
  }> {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.q) params.set('q', filters.q);
    const qs = params.toString();
    const res = await secureFetch(`/api/admin/chat/sessions${qs ? `?${qs}` : ''}`);
    return res.json();
  },

  async getAdminSessionDetail(sessionId: string): Promise<{
    success: boolean;
    session?: ChatSession;
    messages?: ChatMessage[];
    userProfile?: LiveChatUserDetails | null;
    error?: string;
  }> {
    const res = await secureFetch(`/api/admin/chat/sessions/${encodeURIComponent(sessionId)}`);
    return res.json();
  },

  async sendStaffMessage(
    sessionId: string,
    content: string
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    message?: ChatMessage;
    error?: string;
  }> {
    const res = await secureFetch(
      `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      }
    );
    return res.json();
  },

  async editStaffMessage(
    sessionId: string,
    messageId: string,
    content: string
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    message?: ChatMessage;
    error?: string;
  }> {
    const res = await secureFetch(
      `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      }
    );
    return res.json();
  },

  async assignChat(
    sessionId: string,
    employeeId: string
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    message?: ChatMessage;
    error?: string;
  }> {
    const res = await secureFetch(
      `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}/assign`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeId }),
      }
    );
    return res.json();
  },

  async updateSessionStatus(
    sessionId: string,
    status: 'active' | 'closed'
  ): Promise<{
    success: boolean;
    session?: ChatSession;
    message?: ChatMessage;
    error?: string;
  }> {
    const res = await secureFetch(
      `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }
    );
    return res.json();
  },

  async getEligibleStaff(): Promise<{
    success: boolean;
    staff: EligibleChatStaff[];
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/chat/staff');
    return res.json();
  },

  async sendStaffTyping(sessionId: string, isTyping: boolean): Promise<void> {
    await secureFetch('/api/admin/chat/typing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, isTyping }),
    }).catch(() => {});
  },

  // --------------------------------------------------------------------------
  // Admin Chat Settings & FAQ CRUD
  // --------------------------------------------------------------------------
  async getAdminChatSettings(): Promise<{
    success: boolean;
    settings?: ChatSettings;
    faqs?: ChatFaq[];
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/chat/settings');
    return res.json();
  },

  async saveAdminChatSettings(payload: {
    assistant_name: string;
    subtitle: string;
    welcome_message: string;
    theme_color: string;
    logo_url: string | null;
  }): Promise<{
    success: boolean;
    settings?: ChatSettings;
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/chat/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.success && data.settings) {
      const prev = getCachedChatConfig();
      broadcastLocalChatConfig({ settings: data.settings, faqs: prev.faqs });
    }
    return data;
  },

  async createFaq(payload: {
    question: string;
    answer: string;
    sort_order?: number;
    is_active?: boolean;
  }): Promise<{ success: boolean; faq?: ChatFaq; error?: string }> {
    const res = await secureFetch('/api/admin/chat/faqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async updateFaq(
    id: string,
    payload: { question?: string; answer?: string; sort_order?: number; is_active?: boolean }
  ): Promise<{ success: boolean; faq?: ChatFaq; error?: string }> {
    const res = await secureFetch(`/api/admin/chat/faqs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async deleteFaq(id: string): Promise<{ success: boolean; error?: string }> {
    const res = await secureFetch(`/api/admin/chat/faqs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return res.json();
  },
};

export interface ChatWsEvent {
  type:
    | 'connected'
    | 'subscribed'
    | 'new_message'
    | 'message_edited'
    | 'session_updated'
    | 'typing'
    | 'notification'
    | 'chat_config_updated'
    | 'pong'
    | 'error';
  sessionId?: string;
  message?: ChatMessage;
  session?: ChatSession;
  isTyping?: boolean;
  senderKind?: 'customer' | 'staff';
  actorName?: string;
  actorId?: string | null;
  notification?: any;
  config?: ChatPublicConfig;
  error?: string;
}

export function buildChatWsUrl(wsToken?: string | null, publicConfigOnly = false): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams();
  if (wsToken) {
    params.set('wsToken', wsToken);
  } else if (publicConfigOnly) {
    params.set('publicConfigOnly', '1');
  }
  const qs = params.toString();
  return `${protocol}//${window.location.host}/ws/chat${qs ? `?${qs}` : ''}`;
}
