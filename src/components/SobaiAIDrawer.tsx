import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Send,
  HelpCircle,
  MessageCircle,
  User,
  Phone,
  Mail,
  FileText,
  Loader2,
  RotateCcw,
  CheckCircle2,
  Pencil,
  Check,
  ChevronRight,
} from 'lucide-react';
import sobaiAvatarImg from '../assets/images/sobai_ai_robot_avatar_1790625723414.jpg';
import { useAuth } from '../context/AuthContext';
import {
  liveChatApi,
  ChatSettings,
  ChatFaq,
  ChatSession,
  ChatMessage,
  DEFAULT_CHAT_SETTINGS,
  CHAT_CONFIG_UPDATED_EVENT,
  buildChatWsUrl,
  ChatWsEvent,
  canEditChatMessage,
} from '../services/liveChatApi';

interface SobaiAIDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateShop?: (category?: string) => void;
}

export const SobaiAIDrawer: React.FC<SobaiAIDrawerProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [settings, setSettings] = useState<ChatSettings>(DEFAULT_CHAT_SETTINGS);
  const [faqs, setFaqs] = useState<ChatFaq[]>([]);

  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingSession, setLoadingSession] = useState(false);
  const [needsGuestForm, setNeedsGuestForm] = useState(false);

  // Guest Pre-Chat Form state
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestProblem, setGuestProblem] = useState('');
  const [guestError, setGuestError] = useState<string | null>(null);
  const [submittingGuest, setSubmittingGuest] = useState(false);

  // Composer, inline FAQ, 2-minute edit & real-time WebSocket state
  const [inputText, setInputText] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [selectingFaqId, setSelectingFaqId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [staffTypingName, setStaffTypingName] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isLocalTypingRef = useRef(false);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  }, []);

  // Keep a 1-second tick while open so 2-minute edit controls hide accurately upon expiry
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  // Close active edit box if the 2-minute window expires while editing
  useEffect(() => {
    if (!editingMessageId) return;
    const target = messages.find((m) => m.id === editingMessageId);
    if (!target || !canEditChatMessage(target.created_at, nowMs)) {
      setEditingMessageId(null);
      setEditingText('');
    }
  }, [editingMessageId, messages, nowMs]);

  // Load branding settings + FAQs when drawer opens and listen for live config updates
  useEffect(() => {
    let active = true;
    const loadConfig = async () => {
      const cfg = await liveChatApi.getPublicConfig(true);
      if (!active) return;
      setSettings(cfg.settings);
      setFaqs(cfg.faqs);
    };
    loadConfig();

    const handleConfigEvent = (ev: Event) => {
      const custom = ev as CustomEvent;
      if (custom.detail?.settings) setSettings(custom.detail.settings);
      if (Array.isArray(custom.detail?.faqs)) setFaqs(custom.detail.faqs);
    };
    window.addEventListener(CHAT_CONFIG_UPDATED_EVENT, handleConfigEvent);
    return () => {
      active = false;
      window.removeEventListener(CHAT_CONFIG_UPDATED_EVENT, handleConfigEvent);
    };
  }, [isOpen]);

  const loadChatSession = useCallback(
    async (forceNew = false) => {
      setLoadingSession(true);
      setSendError(null);
      setEditingMessageId(null);
      setEditingText('');
      try {
        const res = await liveChatApi.getOrStartSession(forceNew);
        if (res.success) {
          if (res.mode === 'guest_required') {
            setNeedsGuestForm(true);
            setSession(null);
            setMessages([]);
          } else {
            setNeedsGuestForm(false);
            setSession(res.session);
            setMessages(res.messages || []);
            if (res.session?.id) {
              liveChatApi.markCustomerRead(res.session.id);
            }
          }
        }
      } catch {
        setSendError('Unable to connect to live chat right now. Please try again.');
      } finally {
        setLoadingSession(false);
        scrollToBottom();
      }
    },
    [scrollToBottom]
  );

  useEffect(() => {
    if (!isOpen) return;
    loadChatSession(false);
  }, [isOpen, user?.id, loadChatSession]);

  // Real-time WebSocket connection while drawer is open and session exists
  useEffect(() => {
    if (!isOpen || !session?.id) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    const sessionId = session.id;

    const connect = async () => {
      const wsToken = await liveChatApi.getWsToken('customer');
      if (cancelled) return;
      const wsUrl = buildChatWsUrl(wsToken, !wsToken);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'subscribe', sessionId }));
      };

      ws.onmessage = (event) => {
        try {
          const data: ChatWsEvent = JSON.parse(String(event.data || '{}'));
          if (data.type === 'chat_config_updated' && data.config) {
            setSettings(data.config.settings);
            setFaqs(data.config.faqs);
          } else if (data.type === 'new_message' && data.sessionId === sessionId && data.message) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === data.message!.id)) return prev;
              return [...prev, data.message!];
            });
            if (data.session) setSession(data.session);
            if (data.message.sender_type === 'staff') {
              setStaffTypingName(null);
              liveChatApi.markCustomerRead(sessionId);
            }
            scrollToBottom();
          } else if (data.type === 'message_edited' && data.sessionId === sessionId && data.message) {
            setMessages((prev) =>
              prev.map((m) => (m.id === data.message!.id ? data.message! : m))
            );
            if (data.session) setSession(data.session);
          } else if (data.type === 'session_updated' && data.session?.id === sessionId) {
            setSession(data.session);
          } else if (
            data.type === 'typing' &&
            data.sessionId === sessionId &&
            data.senderKind === 'staff'
          ) {
            setStaffTypingName(data.isTyping ? data.actorName || settings.assistant_name : null);
            if (data.isTyping) scrollToBottom();
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
    };
  }, [isOpen, session?.id, settings.assistant_name, scrollToBottom]);

  // Typing indicator emission
  const emitTypingState = useCallback(
    (isTyping: boolean) => {
      if (!session?.id) return;
      const actorName = user?.name || session.guest_name || 'Visitor';
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: isTyping ? 'typing_start' : 'typing_stop',
            sessionId: session.id,
            actorName,
          })
        );
      } else {
        liveChatApi.sendCustomerTyping(session.id, isTyping);
      }
    },
    [session?.id, session?.guest_name, user?.name]
  );

  const handleComposerChange = (val: string) => {
    setInputText(val);
    if (!session?.id) return;

    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }

    if (val.trim().length > 0) {
      if (!isLocalTypingRef.current) {
        isLocalTypingRef.current = true;
        emitTypingState(true);
      }
      typingTimeoutRef.current = window.setTimeout(() => {
        if (isLocalTypingRef.current) {
          isLocalTypingRef.current = false;
          emitTypingState(false);
        }
      }, 2000);
    } else if (isLocalTypingRef.current) {
      isLocalTypingRef.current = false;
      emitTypingState(false);
    }
  };

  const handleGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuestError(null);
    setSubmittingGuest(true);
    try {
      const res = await liveChatApi.startGuestChat({
        name: guestName.trim(),
        phone: guestPhone.trim(),
        email: guestEmail.trim(),
        problem: guestProblem.trim(),
      });
      if (!res.success || !res.session) {
        setGuestError(res.error || 'Please check your information and try again.');
        return;
      }
      setNeedsGuestForm(false);
      setSession(res.session);
      setMessages(res.messages || []);
      setGuestName('');
      setGuestPhone('');
      setGuestEmail('');
      setGuestProblem('');
      scrollToBottom();
    } catch {
      setGuestError('Could not start chat. Please check your connection.');
    } finally {
      setSubmittingGuest(false);
    }
  };

  const handleSelectFaq = async (faq: ChatFaq) => {
    if (!session?.id || selectingFaqId || sendingMessage) return;
    setSelectingFaqId(faq.id);
    setSendError(null);
    try {
      const res = await liveChatApi.selectFaq(session.id, faq.id);
      if (!res.success || !res.messages) {
        setSendError(res.error || 'Could not load FAQ answer right now.');
        return;
      }
      setMessages((prev) => {
        const next = [...prev];
        for (const msg of res.messages!) {
          if (!next.some((m) => m.id === msg.id)) {
            next.push(msg);
          }
        }
        return next;
      });
      if (res.session) setSession(res.session);
      scrollToBottom();
    } catch {
      setSendError('Network error while loading FAQ answer.');
    } finally {
      setSelectingFaqId(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.id || sendingMessage) return;
    const text = inputText.trim();
    if (!text) return;

    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (isLocalTypingRef.current) {
      isLocalTypingRef.current = false;
      emitTypingState(false);
    }

    setSendingMessage(true);
    setSendError(null);
    setInputText('');

    try {
      const res = await liveChatApi.sendCustomerMessage(session.id, text);
      if (!res.success || !res.message) {
        setInputText(text);
        setSendError(res.error || 'Failed to send message.');
        return;
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message!.id)) return prev;
        return [...prev, res.message!];
      });
      if (res.session) setSession(res.session);
      scrollToBottom();
    } catch {
      setInputText(text);
      setSendError('Network error while sending message.');
    } finally {
      setSendingMessage(false);
    }
  };

  const startEditingMessage = (msg: ChatMessage) => {
    if (!canEditChatMessage(msg.created_at)) return;
    setEditingMessageId(msg.id);
    setEditingText(msg.content);
    setSendError(null);
  };

  const cancelEditingMessage = () => {
    setEditingMessageId(null);
    setEditingText('');
  };

  const handleSaveEditedMessage = async (msgId: string) => {
    if (!session?.id || savingEdit) return;
    const trimmed = editingText.trim();
    if (!trimmed) {
      setSendError('Message cannot be empty.');
      return;
    }

    setSavingEdit(true);
    setSendError(null);
    try {
      const res = await liveChatApi.editCustomerMessage(session.id, msgId, trimmed);
      if (!res.success || !res.message) {
        setSendError(res.error || 'Failed to update message.');
        if (res.error?.toLowerCase().includes('2 minutes')) {
          setEditingMessageId(null);
          setEditingText('');
        }
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === res.message!.id ? res.message! : m)));
      if (res.session) setSession(res.session);
      setEditingMessageId(null);
      setEditingText('');
    } catch {
      setSendError('Network error while updating message.');
    } finally {
      setSavingEdit(false);
    }
  };

  if (!isOpen) return null;

  const themeColor = settings.theme_color || '#008080';
  const avatarSrc = settings.logo_url || sobaiAvatarImg;

  // Show inline clickable FAQs only at the start of an active conversation before chat interaction begins
  const hasConversationStarted = (() => {
    if (!session) return false;
    if (session.customer_type === 'registered') {
      return messages.length > 0;
    }
    if (messages.length === 0) return false;
    if (
      messages.length === 1 &&
      messages[0].sender_type === 'guest' &&
      messages[0].created_at === session.created_at
    ) {
      return false;
    }
    return true;
  })();

  const showInlineFaqs = Boolean(
    session && session.status === 'active' && !hasConversationStarted && faqs.length > 0
  );

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div
          className="p-4 sm:p-5 text-white shadow-md shrink-0"
          style={{
            background: `linear-gradient(135deg, ${themeColor} 0%, #0f172a 140%)`,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <img
                  src={avatarSrc}
                  alt={settings.assistant_name}
                  className="w-11 h-11 rounded-2xl object-cover ring-2 ring-white/40 bg-white shadow-md"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = sobaiAvatarImg;
                  }}
                />
                <span
                  className={`w-3.5 h-3.5 border-2 border-white rounded-full absolute -bottom-0.5 -right-0.5 ${
                    wsConnected ? 'bg-emerald-400' : 'bg-emerald-300'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-extrabold text-sm sm:text-base text-white tracking-tight font-display truncate">
                    {settings.assistant_name}
                  </h3>
                  <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wide bg-white/20 text-white rounded-full border border-white/25 shrink-0">
                    Online
                  </span>
                </div>
                <p className="text-[11px] text-white/85 font-medium truncate">
                  {settings.subtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close live chat"
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loadingSession ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 bg-slate-50/70 p-6">
            <Loader2 className="w-7 h-7 animate-spin" style={{ color: themeColor }} />
            <p className="text-xs font-semibold text-slate-500">Connecting to Live Support...</p>
          </div>
        ) : needsGuestForm ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/70">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Tell us how we can help
                </h4>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Please fill in your details below so our support team can assist you right away.
                </p>
              </div>

              {guestError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {guestError}
                </div>
              )}

              <form onSubmit={handleGuestSubmit} className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    Full Name
                  </span>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#008080]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    Phone Number
                  </span>
                  <input
                    type="tel"
                    required
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="e.g., 01711-000000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#008080]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    Email Address
                  </span>
                  <input
                    type="email"
                    required
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#008080]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    Problem / Inquiry
                  </span>
                  <textarea
                    required
                    rows={3}
                    value={guestProblem}
                    onChange={(e) => setGuestProblem(e.target.value)}
                    placeholder="Describe your issue or question..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-[#008080] resize-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingGuest}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white shadow-md cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                  style={{ backgroundColor: themeColor }}
                >
                  {submittingGuest ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Starting Live Chat...</span>
                    </>
                  ) : (
                    <>
                      <MessageCircle className="w-4 h-4" />
                      <span>Start Live Chat</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <>
            {/* Chat Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/70">
              {/* Welcome banner bubble */}
              <div className="flex flex-col items-start">
                <div className="max-w-[88%] rounded-2xl rounded-bl-xs p-3.5 text-xs leading-relaxed bg-white text-slate-800 border border-slate-200/90 shadow-2xs font-medium">
                  {settings.welcome_message}
                </div>
              </div>

              {session?.assigned_employee_name && (
                <div className="flex justify-center">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-[10px] font-bold text-slate-700">
                    <CheckCircle2 className="w-3 h-3" style={{ color: themeColor }} />
                    <span>
                      Assigned to {session.assigned_employee_name}
                      {session.assigned_employee_designation
                        ? ` (${session.assigned_employee_designation})`
                        : ''}
                    </span>
                  </span>
                </div>
              )}

              {messages.map((msg) => {
                if (msg.sender_type === 'system') {
                  return (
                    <div key={msg.id} className="flex justify-center">
                      <span className="px-3 py-1 rounded-full bg-slate-200/70 text-slate-600 text-[10px] font-semibold text-center">
                        {msg.content}
                      </span>
                    </div>
                  );
                }

                const isMine = msg.sender_type === 'customer' || msg.sender_type === 'guest';
                const canEdit =
                  isMine &&
                  session?.status === 'active' &&
                  canEditChatMessage(msg.created_at, nowMs);
                const isEditing = editingMessageId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    {!isMine && (
                      <span className="text-[10px] font-bold text-slate-500 mb-0.5 px-1">
                        {msg.sender_name}
                        {msg.sender_designation ? ` • ${msg.sender_designation}` : ''}
                      </span>
                    )}

                    {isEditing ? (
                      <div className="w-full max-w-[88%] rounded-2xl bg-white border-2 border-[#008080] p-2.5 shadow-sm space-y-2">
                        <textarea
                          rows={2}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSaveEditedMessage(msg.id);
                            } else if (e.key === 'Escape') {
                              cancelEditingMessage();
                            }
                          }}
                          className="w-full px-2.5 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] resize-none"
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={cancelEditingMessage}
                            disabled={savingEdit}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditedMessage(msg.id)}
                            disabled={savingEdit || !editingText.trim()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
                            style={{ backgroundColor: themeColor }}
                          >
                            <Check className="w-3 h-3" />
                            <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed shadow-2xs whitespace-pre-wrap break-words ${
                          isMine
                            ? 'text-white rounded-br-xs font-semibold'
                            : 'bg-white text-slate-900 border border-slate-200/80 rounded-bl-xs font-medium'
                        }`}
                        style={isMine ? { backgroundColor: themeColor } : undefined}
                      >
                        {msg.content}
                      </div>
                    )}

                    <div className="flex items-center gap-2 mt-1 px-1">
                      <span className="text-[10px] text-slate-400">
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {msg.edited_at ? ' • Edited' : ''}
                      </span>

                      {canEdit && !isEditing && (
                        <button
                          type="button"
                          onClick={() => startEditingMessage(msg)}
                          title="Edit message (available within 2 minutes)"
                          className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-500 hover:text-[#008080] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Inline Clickable FAQs (shown only before conversation starts) */}
              {showInlineFaqs && (
                <div className="pt-1 space-y-2" data-testid="inline-chat-faqs">
                  <div className="flex items-center gap-1.5 px-1 text-[11px] font-extrabold text-slate-600">
                    <HelpCircle className="w-3.5 h-3.5" style={{ color: themeColor }} />
                    <span>Quick Questions — Tap a question to view its answer:</span>
                  </div>
                  <div className="space-y-1.5">
                    {faqs.map((faq) => {
                      const isSelecting = selectingFaqId === faq.id;
                      return (
                        <button
                          key={faq.id}
                          type="button"
                          disabled={Boolean(selectingFaqId)}
                          onClick={() => handleSelectFaq(faq)}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white hover:bg-teal-50/70 border border-slate-200 hover:border-[#008080] transition-all flex items-center justify-between gap-2 shadow-2xs cursor-pointer disabled:opacity-60 group"
                        >
                          <span className="text-xs font-semibold text-slate-800 group-hover:text-[#008080] leading-snug">
                            {faq.question}
                          </span>
                          {isSelecting ? (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin shrink-0"
                              style={{ color: themeColor }}
                            />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#008080] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Real-time WhatsApp-style Typing Indicator */}
              {staffTypingName && (
                <div className="flex flex-col items-start">
                  <span className="text-[10px] font-semibold text-slate-500 mb-1 px-1">
                    {staffTypingName} is typing...
                  </span>
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white rounded-2xl rounded-bl-xs border border-slate-200 shadow-2xs">
                    <span
                      className="w-2 h-2 rounded-full animate-bounce"
                      style={{ backgroundColor: themeColor }}
                    />
                    <span
                      className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.18s]"
                      style={{ backgroundColor: themeColor }}
                    />
                    <span
                      className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.36s]"
                      style={{ backgroundColor: themeColor }}
                    />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Footer / Composer */}
            <div className="p-3 bg-white border-t border-slate-200 shrink-0 space-y-2">
              {sendError && (
                <p className="text-[11px] font-semibold text-rose-600 px-1">{sendError}</p>
              )}

              {session?.status === 'closed' ? (
                <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-xs font-semibold text-slate-600">
                    This conversation has been marked resolved.
                  </span>
                  <button
                    type="button"
                    onClick={() => loadChatSession(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer shrink-0"
                    style={{ backgroundColor: themeColor }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Chat</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    onBlur={() => {
                      if (isLocalTypingRef.current) {
                        isLocalTypingRef.current = false;
                        emitTypingState(false);
                      }
                    }}
                    placeholder="Type your message..."
                    className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || sendingMessage}
                    aria-label="Send message"
                    className="w-10 h-10 rounded-xl disabled:bg-slate-300 text-white flex items-center justify-center transition-all cursor-pointer shadow-md disabled:cursor-not-allowed shrink-0"
                    style={
                      inputText.trim() && !sendingMessage ? { backgroundColor: themeColor } : undefined
                    }
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
