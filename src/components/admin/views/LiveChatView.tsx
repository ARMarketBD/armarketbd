import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MessagesSquare,
  Search,
  Send,
  UserCheck,
  CheckCircle2,
  RotateCcw,
  User as UserIcon,
  Mail,
  Phone,
  MapPin,
  ShoppingBag,
  ShieldCheck,
  Store,
  X,
  Loader2,
  Clock,
  Award,
  AlertCircle,
  Pencil,
  Check,
  FileText,
} from 'lucide-react';
import {
  liveChatApi,
  ChatSession,
  ChatMessage,
  EligibleChatStaff,
  LiveChatUserDetails,
  buildChatWsUrl,
  ChatWsEvent,
  canEditChatMessage,
} from '../../../services/liveChatApi';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface LiveChatViewProps {
  onShowToast: (msg: string) => void;
  initialSessionId?: string | null;
  onUnreadCountChange?: (unread: number) => void;
}

export const LiveChatView: React.FC<LiveChatViewProps> = ({
  onShowToast,
  initialSessionId,
  onUnreadCountChange,
}) => {
  const { user } = useAuth();
  const canReply = hasModuleActionPermission(user, 'live-chat', 'reply');
  const canEdit = hasModuleActionPermission(user, 'live-chat', 'edit');
  const [statusTab, setStatusTab] = useState<'active' | 'closed'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeCount, setActiveCount] = useState(0);
  const [previousCount, setPreviousCount] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    initialSessionId || null
  );
  const [selectedSession, setSelectedSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [userProfile, setUserProfile] = useState<LiveChatUserDetails | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);

  const [staffList, setStaffList] = useState<EligibleChatStaff[]>([]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [customerTypingBySession, setCustomerTypingBySession] = useState<Record<string, string>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isLocalTypingRef = useRef(false);
  const selectedSessionIdRef = useRef<string | null>(selectedSessionId);

  useEffect(() => {
    selectedSessionIdRef.current = selectedSessionId;
  }, [selectedSessionId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!editingMessageId) return;
    const target = messages.find((m) => m.id === editingMessageId);
    if (!target || !canEditChatMessage(target.created_at, nowMs)) {
      setEditingMessageId(null);
      setEditingText('');
    }
  }, [editingMessageId, messages, nowMs]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  }, []);

  const loadSessions = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingList(true);
      try {
        const res = await liveChatApi.getAdminSessions({
          status: statusTab,
          q: searchQuery.trim() || undefined,
        });
        if (!res.success) {
          setListError(res.error || 'Unable to load Live Chat conversations.');
          return;
        }
        setListError(null);
        setSessions(res.sessions || []);
        setActiveCount(Number(res.activeCount || 0));
        setPreviousCount(Number(res.previousCount || 0));
        onUnreadCountChange?.(Number(res.totalUnread || 0));

        if (!selectedSessionIdRef.current && res.sessions && res.sessions.length > 0) {
          setSelectedSessionId(res.sessions[0].id);
        }
      } catch {
        setListError('Failed to fetch Live Chat conversations.');
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [statusTab, searchQuery, onUnreadCountChange]
  );

  const loadThread = useCallback(
    async (sessionId: string) => {
      setLoadingThread(true);
      try {
        const res = await liveChatApi.getAdminSessionDetail(sessionId);
        if (res.success && res.session) {
          setSelectedSession(res.session);
          setMessages(res.messages || []);
          setUserProfile(res.userProfile || null);
          setSelectedStaffId(res.session.assigned_employee_id || '');
          setSessions((prev) =>
            prev.map((s) => (s.id === sessionId ? { ...s, unread_staff_count: 0 } : s))
          );
          scrollToBottom();
        } else if (res.error) {
          onShowToast(res.error);
        }
      } catch {
        onShowToast('Failed to load chat conversation.');
      } finally {
        setLoadingThread(false);
      }
    },
    [onShowToast, scrollToBottom]
  );

  useEffect(() => {
    loadSessions(false);
  }, [loadSessions]);

  useEffect(() => {
    liveChatApi.getEligibleStaff().then((res) => {
      if (res.success && res.staff) {
        setStaffList(res.staff);
      }
    });
  }, []);

  useEffect(() => {
    if (initialSessionId) {
      setSelectedSessionId(initialSessionId);
      // Ensure tab matches if viewing an external notification
      liveChatApi.getAdminSessionDetail(initialSessionId).then((res) => {
        if (res.success && res.session) {
          setStatusTab(res.session.status === 'closed' ? 'closed' : 'active');
        }
      });
    }
  }, [initialSessionId]);

  useEffect(() => {
    setEditingMessageId(null);
    setEditingText('');
    if (selectedSessionId) {
      loadThread(selectedSessionId);
    } else {
      setSelectedSession(null);
      setMessages([]);
      setUserProfile(null);
    }
  }, [selectedSessionId, loadThread]);

  // Listen for notification click events targeting a specific session
  useEffect(() => {
    const onOpenSession = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.sessionId) {
        setSelectedSessionId(detail.sessionId);
      }
    };
    window.addEventListener('open-live-chat-session', onOpenSession);
    return () => window.removeEventListener('open-live-chat-session', onOpenSession);
  }, []);

  // Real-time WebSocket listener for staff console
  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = async () => {
      const wsToken = await liveChatApi.getWsToken('staff');
      if (cancelled || !wsToken) return;
      const ws = new WebSocket(buildChatWsUrl(wsToken));
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const data: ChatWsEvent = JSON.parse(String(event.data || '{}'));
          if (data.type === 'new_message' && data.sessionId && data.message) {
            if (data.sessionId === selectedSessionIdRef.current) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === data.message!.id)) return prev;
                return [...prev, data.message!];
              });
              if (data.session) setSelectedSession(data.session);
              if (data.message.sender_type === 'customer' || data.message.sender_type === 'guest') {
                setCustomerTypingBySession((prev) => {
                  const next = { ...prev };
                  delete next[data.sessionId!];
                  return next;
                });
              }
              scrollToBottom();
            }
            loadSessions(true);
          } else if (data.type === 'message_edited' && data.sessionId && data.message) {
            if (data.sessionId === selectedSessionIdRef.current) {
              setMessages((prev) =>
                prev.map((m) => (m.id === data.message!.id ? data.message! : m))
              );
              if (data.session) setSelectedSession(data.session);
            }
            loadSessions(true);
          } else if (data.type === 'session_updated' && data.session) {
            if (data.session.id === selectedSessionIdRef.current) {
              setSelectedSession(data.session);
            }
            loadSessions(true);
          } else if (
            data.type === 'typing' &&
            data.sessionId &&
            data.senderKind === 'customer'
          ) {
            setCustomerTypingBySession((prev) => {
              const next = { ...prev };
              if (data.isTyping) {
                next[data.sessionId!] = data.actorName || 'Customer';
              } else {
                delete next[data.sessionId!];
              }
              return next;
            });
            if (data.sessionId === selectedSessionIdRef.current && data.isTyping) {
              scrollToBottom();
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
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
    };
  }, [loadSessions, scrollToBottom]);

  // Emit staff typing indicator
  const emitStaffTyping = useCallback(
    (isTyping: boolean) => {
      if (!selectedSession?.id) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: isTyping ? 'typing_start' : 'typing_stop',
            sessionId: selectedSession.id,
            actorName: user?.name || 'Support Agent',
          })
        );
      } else {
        liveChatApi.sendStaffTyping(selectedSession.id, isTyping);
      }
    },
    [selectedSession?.id, user?.name]
  );

  const handleReplyChange = (val: string) => {
    setReplyText(val);
    if (!selectedSession?.id) return;

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }

    if (val.trim().length > 0) {
      if (!isLocalTypingRef.current) {
        isLocalTypingRef.current = true;
        emitStaffTyping(true);
      }
      typingTimerRef.current = window.setTimeout(() => {
        if (isLocalTypingRef.current) {
          isLocalTypingRef.current = false;
          emitStaffTyping(false);
        }
      }, 2000);
    } else if (isLocalTypingRef.current) {
      isLocalTypingRef.current = false;
      emitStaffTyping(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession?.id || sendingReply) return;
    const text = replyText.trim();
    if (!text) return;

    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    if (isLocalTypingRef.current) {
      isLocalTypingRef.current = false;
      emitStaffTyping(false);
    }

    setSendingReply(true);
    setReplyText('');
    try {
      const res = await liveChatApi.sendStaffMessage(selectedSession.id, text);
      if (!res.success || !res.message) {
        setReplyText(text);
        onShowToast(res.error || 'Failed to send reply.');
        return;
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message!.id)) return prev;
        return [...prev, res.message!];
      });
      if (res.session) setSelectedSession(res.session);
      loadSessions(true);
      scrollToBottom();
    } catch {
      setReplyText(text);
      onShowToast('Network error sending reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const startEditingMessage = (msg: ChatMessage) => {
    if (!canEditChatMessage(msg.created_at)) return;
    setEditingMessageId(msg.id);
    setEditingText(msg.content);
  };

  const cancelEditingMessage = () => {
    setEditingMessageId(null);
    setEditingText('');
  };

  const handleSaveEditedMessage = async (messageId: string) => {
    if (!selectedSession?.id || savingEdit) return;
    const trimmed = editingText.trim();
    if (!trimmed) {
      onShowToast('Message cannot be empty.');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await liveChatApi.editStaffMessage(selectedSession.id, messageId, trimmed);
      if (!res.success || !res.message) {
        onShowToast(res.error || 'Failed to edit message.');
        if (res.error?.toLowerCase().includes('2 minutes')) {
          setEditingMessageId(null);
          setEditingText('');
        }
        return;
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === res.message!.id ? res.message! : m))
      );
      if (res.session) setSelectedSession(res.session);
      setEditingMessageId(null);
      setEditingText('');
      loadSessions(true);
    } catch {
      onShowToast('Network error editing message.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAssignChat = async () => {
    if (!selectedSession?.id || !selectedStaffId) return;
    setAssigning(true);
    try {
      const res = await liveChatApi.assignChat(selectedSession.id, selectedStaffId);
      if (res.success && res.session) {
        setSelectedSession(res.session);
        if (res.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
          );
        }
        setAssignModalOpen(false);
        onShowToast(
          `Chat assigned to ${res.session.assigned_employee_name} (${res.session.assigned_employee_designation}).`
        );
        loadSessions(true);
      } else {
        onShowToast(res.error || 'Could not assign chat.');
      }
    } catch {
      onShowToast('Failed to assign conversation.');
    } finally {
      setAssigning(false);
    }
  };

  const handleToggleStatus = async (nextStatus: 'active' | 'closed') => {
    if (!selectedSession?.id) return;
    setUpdatingStatus(true);
    try {
      const res = await liveChatApi.updateSessionStatus(selectedSession.id, nextStatus);
      if (res.success && res.session) {
        setSelectedSession(res.session);
        if (res.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
          );
        }
        onShowToast(
          nextStatus === 'closed'
            ? 'Conversation marked as resolved (moved to Previous).'
            : 'Conversation reopened.'
        );
        loadSessions(true);
      } else {
        onShowToast(res.error || 'Failed to update status.');
      }
    } catch {
      onShowToast('Failed to update conversation status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (listError) {
    return (
      <div className="bg-white rounded-3xl border border-rose-200 p-10 text-center max-w-xl mx-auto shadow-xs">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <h3 className="text-base font-extrabold text-slate-900">Access Restricted</h3>
        <p className="text-xs text-slate-600 mt-1">{listError}</p>
      </div>
    );
  }

  const activeTypingCustomer = selectedSession
    ? customerTypingBySession[selectedSession.id]
    : undefined;

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center shrink-0">
            <MessagesSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight font-display">
              Live Chat Support Console
            </h1>
            <p className="text-xs text-slate-500">
              Reply to active customer conversations, inspect user accounts, and assign chats to team members.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setStatusTab('active');
              setSelectedSessionId(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              statusTab === 'active'
                ? 'bg-[#008080] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Active Chats ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusTab('closed');
              setSelectedSessionId(null);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              statusTab === 'closed'
                ? 'bg-[#008080] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Previous Chats ({previousCount})
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[600px]">
        {/* Left: Conversation Queue */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col overflow-hidden h-[620px]">
          <div className="p-3 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, phone..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loadingList ? (
              <div className="p-10 flex flex-col items-center justify-center gap-2 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#008080]" />
                <span className="text-xs font-medium">Loading conversations...</span>
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                No {statusTab === 'active' ? 'active' : 'previous'} live chats found.
              </div>
            ) : (
              sessions.map((s) => {
                const isSelected = s.id === selectedSessionId;
                const displayName = s.guest_name || s.guest_email || 'Customer';
                const typingHere = Boolean(customerTypingBySession[s.id]);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSessionId(s.id)}
                    className={`w-full p-3.5 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                      isSelected ? 'bg-[#008080]/10 border-l-4 border-[#008080]' : 'hover:bg-slate-50'
                    }`}
                  >
                    {s.user_avatar ? (
                      <img
                        src={s.user_avatar}
                        alt={displayName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#008080]/15 text-[#008080] font-extrabold text-xs flex items-center justify-center shrink-0">
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {displayName}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {s.last_message_at
                            ? new Date(s.last_message_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                            s.customer_type === 'registered'
                              ? 'bg-teal-50 text-[#008080] border border-teal-200/70'
                              : 'bg-amber-50 text-amber-700 border border-amber-200/70'
                          }`}
                        >
                          {s.customer_type === 'registered'
                            ? s.customer_code || s.user_role || 'Member'
                            : 'Guest'}
                        </span>
                        {s.assigned_employee_name && (
                          <span className="text-[10px] text-slate-500 truncate">
                            • {s.assigned_employee_name}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-[11px] text-slate-500 truncate">
                          {typingHere ? (
                            <span className="text-[#008080] font-semibold">Typing...</span>
                          ) : (
                            s.last_message_preview || s.guest_problem || 'No messages yet'
                          )}
                        </p>
                        {s.unread_staff_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#008080] text-white text-[10px] font-black shrink-0">
                            {s.unread_staff_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Conversation & Controls */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-xs flex flex-col overflow-hidden h-[620px]">
          {!selectedSession ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
              <MessagesSquare className="w-12 h-12 text-slate-300 mb-3" />
              <p className="text-sm font-bold text-slate-600">Select a conversation to view & reply</p>
              <p className="text-xs text-slate-400 mt-1">
                Real-time messages, customer details, and team assignment appear here.
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="p-4 border-b border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedSession.customer_type === 'registered' && userProfile ? (
                    <button
                      type="button"
                      onClick={() => setProfileModalOpen(true)}
                      title="Click to inspect full user details"
                      className="flex items-center gap-3 text-left group cursor-pointer min-w-0"
                    >
                      {userProfile.avatar ? (
                        <img
                          src={userProfile.avatar}
                          alt={userProfile.name}
                          className="w-11 h-11 rounded-full object-cover ring-2 ring-[#008080]/30 group-hover:ring-[#008080] transition-all shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-[#008080] text-white font-extrabold text-sm flex items-center justify-center ring-2 ring-[#008080]/20 group-hover:ring-[#008080] shrink-0">
                          {userProfile.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-slate-900 group-hover:text-[#008080] underline decoration-dotted underline-offset-2 truncate">
                            {userProfile.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-[#008080] border border-teal-200">
                            View Profile
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {userProfile.customer_id || userProfile.shop_id || userProfile.role} •{' '}
                          {userProfile.email}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-800 font-extrabold text-sm flex items-center justify-center shrink-0">
                        {(selectedSession.guest_name || 'G').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-slate-900 truncate">
                            {selectedSession.guest_name || 'Guest Visitor'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Guest Pre-Chat
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {selectedSession.guest_phone} • {selectedSession.guest_email}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Controls: Assign Chat & Resolve/Reopen */}
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setAssignModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-teal-50 border border-slate-200 hover:border-[#008080] text-xs font-bold text-slate-800 hover:text-[#008080] transition-colors cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-[#008080]" />
                      <span>
                        {selectedSession.assigned_employee_name ? 'Reassign Chat' : 'Assign Chat'}
                      </span>
                    </button>

                    {selectedSession.status === 'active' ? (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleToggleStatus('closed')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-700 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Resolve</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleToggleStatus('active')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-xs font-bold text-[#008080] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reopen</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Guest Pre-Chat Details Card & Assignment Banner */}
              {(selectedSession.customer_type === 'guest' || selectedSession.assigned_employee_name) && (
                <div className="px-4 py-2.5 bg-white border-b border-slate-200/80 space-y-2 text-[11px]">
                  {selectedSession.customer_type === 'guest' && (
                    <div
                      className="rounded-xl bg-amber-50/60 border border-amber-200/80 p-3 space-y-2"
                      data-testid="admin-guest-prechat-card"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                          Guest Pre-Chat Details
                        </span>
                        {selectedSession.assigned_employee_name && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-[#008080] font-bold border border-teal-200/70">
                            <UserCheck className="w-3 h-3" />
                            <span>
                              Assigned to {selectedSession.assigned_employee_name} (
                              {selectedSession.assigned_employee_designation || 'Staff'})
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="flex items-start gap-1.5 text-slate-700">
                          <UserIcon className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold text-slate-500">Name</span>
                            <span className="font-bold text-slate-900 break-words">
                              {selectedSession.guest_name || 'Guest Visitor'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-1.5 text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold text-slate-500">
                              Phone Number
                            </span>
                            <span className="font-bold text-slate-900 break-words">
                              {selectedSession.guest_phone || 'Not provided'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-1.5 text-slate-700">
                          <Mail className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold text-slate-500">Email</span>
                            <span className="font-bold text-slate-900 break-all">
                              {selectedSession.guest_email || 'Not provided'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="pt-1.5 border-t border-amber-200/60 flex items-start gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold text-slate-500">
                            Problem / Inquiry
                          </span>
                          <p className="text-xs font-medium text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                            {selectedSession.guest_problem || 'Not provided'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedSession.customer_type !== 'guest' && selectedSession.assigned_employee_name && (
                    <div className="flex justify-end">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 text-[#008080] font-bold border border-teal-200/70">
                        <UserCheck className="w-3 h-3" />
                        <span>
                          Assigned to {selectedSession.assigned_employee_name} (
                          {selectedSession.assigned_employee_designation || 'Staff'})
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Messages Thread */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/60">
                {loadingThread ? (
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#008080]" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    No messages yet in this conversation.
                  </div>
                ) : (
                  messages.map((msg) => {
                    if (msg.sender_type === 'system') {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <span className="px-3 py-1 rounded-full bg-slate-200/80 text-slate-600 text-[10px] font-semibold">
                            {msg.content}
                          </span>
                        </div>
                      );
                    }
                    const isStaff = msg.sender_type === 'staff';
                    const isOwnStaffReply =
                      isStaff &&
                      Boolean(user?.id) &&
                      msg.sender_id === user?.id &&
                      selectedSession.status === 'active' &&
                      canEditChatMessage(msg.created_at, nowMs);
                    const isEditing = editingMessageId === msg.id;

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isStaff ? 'items-end' : 'items-start'}`}
                      >
                        <span className="text-[10px] font-bold text-slate-500 mb-0.5 px-1">
                          {msg.sender_name}
                          {isStaff && msg.sender_designation ? ` (${msg.sender_designation})` : ''}
                        </span>

                        {isEditing ? (
                          <div className="w-full max-w-[78%] rounded-2xl bg-white border-2 border-[#008080] p-2.5 shadow-sm space-y-2">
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
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                              >
                                <Check className="w-3 h-3" />
                                <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`max-w-[78%] rounded-2xl p-3 text-xs leading-relaxed shadow-2xs whitespace-pre-wrap break-words ${
                              isStaff
                                ? 'bg-[#008080] text-white rounded-br-xs font-medium'
                                : 'bg-white text-slate-900 border border-slate-200 rounded-bl-xs font-medium'
                            }`}
                          >
                            {msg.content}
                          </div>
                        )}

                        <div className="flex items-center gap-2 mt-1 px-1">
                          <span className="text-[10px] text-slate-400">
                            {new Date(msg.created_at).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {msg.edited_at ? ' • Edited' : ''}
                          </span>

                          {canEdit && isOwnStaffReply && !isEditing && (
                            <button
                              type="button"
                              onClick={() => startEditingMessage(msg)}
                              title="Edit reply (available within 2 minutes)"
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-500 hover:text-[#008080] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {activeTypingCustomer && (
                  <div className="flex flex-col items-start">
                    <span className="text-[10px] font-semibold text-slate-500 mb-1 px-1">
                      {activeTypingCustomer} is typing...
                    </span>
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white rounded-2xl rounded-bl-xs border border-slate-200 shadow-2xs">
                      <span className="w-2 h-2 rounded-full bg-[#008080] animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-[#008080] animate-bounce [animation-delay:0.18s]" />
                      <span className="w-2 h-2 rounded-full bg-[#008080] animate-bounce [animation-delay:0.36s]" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Staff Reply Input */}
              <div className="p-3 bg-white border-t border-slate-200">
                {canReply ? (
                  <form onSubmit={handleSendReply} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => handleReplyChange(e.target.value)}
                      onBlur={() => {
                        if (isLocalTypingRef.current) {
                          isLocalTypingRef.current = false;
                          emitStaffTyping(false);
                        }
                      }}
                      placeholder={
                        selectedSession.status === 'closed'
                          ? 'Send a reply to reopen and respond...'
                          : 'Write a reply to the customer...'
                      }
                      className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-[#008080]"
                    />
                    <button
                      type="submit"
                      disabled={!replyText.trim() || sendingReply}
                      className="px-4 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:bg-slate-300 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingReply ? 'Sending...' : 'Reply'}</span>
                    </button>
                  </form>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-500 text-center">
                    View-only access: You do not have permission to send replies in Live Chat.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Assign Chat Modal */}
      {assignModalOpen && selectedSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Assign / Transfer Chat</h3>
                <p className="text-[11px] text-slate-500">
                  Select an authorized team member with Live Chat access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {staffList.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No staff members with Live Chat permission found.
                </p>
              ) : (
                staffList.map((member) => {
                  const isChosen = selectedStaffId === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedStaffId(member.id)}
                      className={`w-full p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                        isChosen
                          ? 'bg-[#008080]/10 border-[#008080]'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{member.name}</p>
                        <p className="text-[11px] font-semibold text-[#008080] truncate">
                          {member.designation}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">{member.email}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          member.admin_type === 'employee'
                            ? 'bg-teal-50 text-[#008080] border border-teal-200'
                            : 'bg-slate-900 text-white'
                        }`}
                      >
                        {member.admin_type === 'employee' ? 'Employee' : 'Super Admin'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!selectedStaffId || assigning}
                onClick={handleAssignChat}
                className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:bg-slate-300 text-white text-xs font-bold cursor-pointer"
              >
                {assigning ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logged-in User Profile Details Modal */}
      {profileModalOpen && userProfile && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-5 bg-[#008080] text-white flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                {userProfile.avatar ? (
                  <img
                    src={userProfile.avatar}
                    alt={userProfile.name}
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-white/50 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-white text-[#008080] font-black text-base flex items-center justify-center shrink-0">
                    {userProfile.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold truncate">{userProfile.name}</h3>
                  <p className="text-xs text-teal-100 capitalize">
                    {userProfile.role} Account{' '}
                    {userProfile.customer_id || userProfile.shop_id
                      ? `• ${userProfile.customer_id || userProfile.shop_id}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <Mail className="w-3 h-3" /> Email Address
                  </span>
                  <p className="font-bold text-slate-900 break-all">{userProfile.email}</p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <Phone className="w-3 h-3" /> Phone Number
                  </span>
                  <p className="font-bold text-slate-900">
                    {userProfile.phone || 'Not provided'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <ShoppingBag className="w-3 h-3" /> Orders & Spend
                  </span>
                  <p className="font-bold text-slate-900">
                    {userProfile.order_count} orders • ৳{userProfile.total_spent.toLocaleString()}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <Award className="w-3 h-3" /> Account Tier & Status
                  </span>
                  <p className="font-bold text-slate-900">
                    {userProfile.level_label || 'Standard Member'} •{' '}
                    {userProfile.is_verified ? 'Verified' : 'Unverified'}
                  </p>
                </div>
              </div>

              {userProfile.role === 'seller' && (
                <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200/70 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Store className="w-4 h-4 text-[#008080]" />
                    <div>
                      <p className="font-bold text-slate-900">
                        {userProfile.store_name || userProfile.name}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {userProfile.business_type || 'Merchant'} • KYC:{' '}
                        {userProfile.seller_status || 'pending'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {userProfile.address && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Saved Address
                  </span>
                  <p className="font-medium text-slate-700">{userProfile.address}</p>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Joined {new Date(userProfile.created_at).toLocaleDateString()}
                </span>
                <span className="flex items-center gap-1 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#008080]" />
                  {userProfile.is_banned
                    ? 'Banned'
                    : userProfile.is_suspended
                    ? 'Suspended'
                    : userProfile.is_locked
                    ? 'Locked'
                    : 'Active Standing'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
