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
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Textarea } from '../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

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
      <div className="bg-card rounded-3xl border border-destructive/30 p-10 text-center max-w-xl mx-auto shadow-xs">
        <AlertCircle className="w-10 h-10 text-destructive mx-auto mb-3" />
        <h3 className="text-base font-extrabold text-foreground">Access Restricted</h3>
        <p className="text-xs text-muted-foreground mt-1">{listError}</p>
      </div>
    );
  }

  const activeTypingCustomer = selectedSession
    ? customerTypingBySession[selectedSession.id]
    : undefined;

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-card rounded-2xl p-4 sm:p-5 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <MessagesSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-foreground tracking-tight font-display">
              Live Chat Support Console
            </h1>
            <p className="text-xs text-muted-foreground">
              Reply to active customer conversations, inspect user accounts, and assign chats to team members.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-muted p-1 rounded-xl self-start sm:self-auto">
          <Button
            type="button"
            onClick={() => {
              setStatusTab('active');
              setSelectedSessionId(null);
            }}
            variant={statusTab === 'active' ? 'default' : 'ghost'} size="sm"
          >
            Active Chats ({activeCount})
          </Button>
          <Button
            type="button"
            onClick={() => {
              setStatusTab('closed');
              setSelectedSessionId(null);
            }}
            variant={statusTab === 'closed' ? 'default' : 'ghost'} size="sm"
          >
            Previous Chats ({previousCount})
          </Button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[600px]">
        {/* Left: Conversation Queue */}
        <div className="lg:col-span-4 bg-card rounded-2xl border border-border shadow-xs flex flex-col overflow-hidden h-[620px]">
          <div className="p-3 border-b border-border">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, phone..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {loadingList ? (
              <div className="p-10 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <span className="text-xs font-medium">Loading conversations...</span>
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-10 text-center text-xs text-muted-foreground">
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
                      isSelected ? 'bg-primary/10 border-l-4 border-primary' : 'hover:bg-muted'
                    }`}
                  >
                    {s.user_avatar ? (
                      <img
                        src={s.user_avatar}
                        alt={displayName}
                        className="w-10 h-10 rounded-full object-cover border border-border shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-primary/15 text-primary font-extrabold text-xs flex items-center justify-center shrink-0">
                        {displayName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-foreground truncate">
                          {displayName}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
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
                              ? 'bg-primary/8 text-primary border border-primary/30'
                              : 'bg-warning/8 text-warning border border-warning/30'
                          }`}
                        >
                          {s.customer_type === 'registered'
                            ? s.customer_code || s.user_role || 'Member'
                            : 'Guest'}
                        </span>
                        {s.assigned_employee_name && (
                          <span className="text-[10px] text-muted-foreground truncate">
                            • {s.assigned_employee_name}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-[11px] text-muted-foreground truncate">
                          {typingHere ? (
                            <span className="text-primary font-semibold">Typing...</span>
                          ) : (
                            s.last_message_preview || s.guest_problem || 'No messages yet'
                          )}
                        </p>
                        {s.unread_staff_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-black shrink-0">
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
        <div className="lg:col-span-8 bg-card rounded-2xl border border-border shadow-xs flex flex-col overflow-hidden h-[620px]">
          {!selectedSession ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <MessagesSquare className="w-12 h-12 text-muted-foreground mb-3" />
              <p className="text-sm font-bold text-muted-foreground">Select a conversation to view & reply</p>
              <p className="text-xs text-muted-foreground mt-1">
                Real-time messages, customer details, and team assignment appear here.
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="p-4 border-b border-border bg-muted flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                          className="w-11 h-11 rounded-full object-cover ring-2 ring-ring/30 group-hover:ring-ring transition-all shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-primary text-primary-foreground font-extrabold text-sm flex items-center justify-center ring-2 ring-ring/20 group-hover:ring-ring shrink-0">
                          {userProfile.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-foreground group-hover:text-primary underline decoration-dotted underline-offset-2 truncate">
                            {userProfile.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/8 text-primary border border-primary/30">
                            View Profile
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {userProfile.customer_id || userProfile.shop_id || userProfile.role} •{' '}
                          {userProfile.email}
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-warning/14 text-warning font-extrabold text-sm flex items-center justify-center shrink-0">
                        {(selectedSession.guest_name || 'G').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-extrabold text-foreground truncate">
                            {selectedSession.guest_name || 'Guest Visitor'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-warning/8 text-warning border border-warning/30">
                            Guest Pre-Chat
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {selectedSession.guest_phone} • {selectedSession.guest_email}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Controls: Assign Chat & Resolve/Reopen */}
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      onClick={() => setAssignModalOpen(true)}
                      variant="outline" size="sm"
                    >
                      <UserCheck data-icon="inline-start" />
                      <span>
                        {selectedSession.assigned_employee_name ? 'Reassign Chat' : 'Assign Chat'}
                      </span>
                    </Button>

                    {selectedSession.status === 'active' ? (
                      <Button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleToggleStatus('closed')}
                        variant="outline" size="sm"
                      >
                        <CheckCircle2 data-icon="inline-start" />
                        <span>Resolve</span>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleToggleStatus('active')}
                        variant="outline" size="sm"
                      >
                        <RotateCcw data-icon="inline-start" />
                        <span>Reopen</span>
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Guest Pre-Chat Details Card & Assignment Banner */}
              {(selectedSession.customer_type === 'guest' || selectedSession.assigned_employee_name) && (
                <div className="px-4 py-2.5 bg-card border-b border-border space-y-2 text-[11px]">
                  {selectedSession.customer_type === 'guest' && (
                    <div
                      className="rounded-xl bg-warning/5 border border-warning/30 p-3 space-y-2"
                      data-testid="admin-guest-prechat-card"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-warning">
                          Guest Pre-Chat Details
                        </span>
                        {selectedSession.assigned_employee_name && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/8 text-primary font-bold border border-primary/30">
                            <UserCheck className="w-3 h-3" />
                            <span>
                              Assigned to {selectedSession.assigned_employee_name} (
                              {selectedSession.assigned_employee_designation || 'Staff'})
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="flex items-start gap-1.5 text-foreground">
                          <UserIcon className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold text-muted-foreground">Name</span>
                            <span className="font-bold text-foreground break-words">
                              {selectedSession.guest_name || 'Guest Visitor'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-1.5 text-foreground">
                          <Phone className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold text-muted-foreground">
                              Phone Number
                            </span>
                            <span className="font-bold text-foreground break-words">
                              {selectedSession.guest_phone || 'Not provided'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-start gap-1.5 text-foreground">
                          <Mail className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="block text-[10px] font-bold text-muted-foreground">Email</span>
                            <span className="font-bold text-foreground break-all">
                              {selectedSession.guest_email || 'Not provided'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="pt-1.5 border-t border-warning/30 flex items-start gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold text-muted-foreground">
                            Problem / Inquiry
                          </span>
                          <p className="text-xs font-medium text-foreground whitespace-pre-wrap break-words leading-relaxed">
                            {selectedSession.guest_problem || 'Not provided'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedSession.customer_type !== 'guest' && selectedSession.assigned_employee_name && (
                    <div className="flex justify-end">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/8 text-primary font-bold border border-primary/30">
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
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted">
                {loadingThread ? (
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                    No messages yet in this conversation.
                  </div>
                ) : (
                  messages.map((msg) => {
                    if (msg.sender_type === 'system') {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <span className="px-3 py-1 rounded-full bg-accent text-muted-foreground text-[10px] font-semibold">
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
                        <span className="text-[10px] font-bold text-muted-foreground mb-0.5 px-1">
                          {msg.sender_name}
                          {isStaff && msg.sender_designation ? ` (${msg.sender_designation})` : ''}
                        </span>

                        {isEditing ? (
                          <div className="w-full max-w-[78%] rounded-2xl bg-card border-2 border-primary p-2.5 shadow-sm space-y-2">
                            <Textarea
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
                              className="resize-none"
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                onClick={cancelEditingMessage}
                                disabled={savingEdit}
                                variant="outline" size="xs"
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                onClick={() => handleSaveEditedMessage(msg.id)}
                                disabled={savingEdit || !editingText.trim()}
                                size="xs"
                              >
                                <Check data-icon="inline-start" />
                                <span>{savingEdit ? 'Saving...' : 'Save'}</span>
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`max-w-[78%] rounded-2xl p-3 text-xs leading-relaxed shadow-2xs whitespace-pre-wrap break-words ${
                              isStaff
                                ? 'bg-primary text-primary-foreground rounded-br-xs font-medium'
                                : 'bg-card text-foreground border border-border rounded-bl-xs font-medium'
                            }`}
                          >
                            {msg.content}
                          </div>
                        )}

                        <div className="flex items-center gap-2 mt-1 px-1">
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(msg.created_at).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {msg.edited_at ? ' • Edited' : ''}
                          </span>

                          {canEdit && isOwnStaffReply && !isEditing && (
                            <Button
                              type="button"
                              onClick={() => startEditingMessage(msg)}
                              title="Edit reply (available within 2 minutes)"
                              variant="ghost" size="sm"
                            >
                              <Pencil data-icon="inline-start" />
                              <span>Edit</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {activeTypingCustomer && (
                  <div className="flex flex-col items-start">
                    <span className="text-[10px] font-semibold text-muted-foreground mb-1 px-1">
                      {activeTypingCustomer} is typing...
                    </span>
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-card rounded-2xl rounded-bl-xs border border-border shadow-2xs">
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:0.18s]" />
                      <span className="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:0.36s]" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Staff Reply Input */}
              <div className="p-3 bg-card border-t border-border">
                {canReply ? (
                  <form onSubmit={handleSendReply} className="flex items-center gap-2">
                    <Input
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
                      className="flex-1"
                    />
                    <Button
                      type="submit"
                      disabled={!replyText.trim() || sendingReply}
                      size="lg"
                    >
                      <Send data-icon="inline-start" />
                      <span>{sendingReply ? 'Sending...' : 'Reply'}</span>
                    </Button>
                  </form>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-xl bg-muted border border-border text-xs font-semibold text-muted-foreground text-center">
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
        <Dialog open onOpenChange={(open) => !open && setAssignModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <DialogTitle className="text-sm font-extrabold text-foreground">Assign / Transfer Chat</DialogTitle>
                <p className="text-[11px] text-muted-foreground">
                  Select an authorized team member with Live Chat access.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <div className="p-4 max-h-80 overflow-y-auto space-y-2">
              {staffList.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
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
                          ? 'bg-primary/10 border-primary'
                          : 'bg-muted border-border hover:bg-muted'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{member.name}</p>
                        <p className="text-[11px] font-semibold text-primary truncate">
                          {member.designation}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate">{member.email}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          member.admin_type === 'employee'
                            ? 'bg-primary/8 text-primary border border-primary/30'
                            : 'bg-foreground text-background'
                        }`}
                      >
                        {member.admin_type === 'employee' ? 'Employee' : 'Super Admin'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 bg-muted border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!selectedStaffId || assigning}
                onClick={handleAssignChat}
              >
                {assigning ? 'Assigning...' : 'Confirm Assignment'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Logged-in User Profile Details Modal */}
      {profileModalOpen && userProfile && (
        <Dialog open onOpenChange={(open) => !open && setProfileModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-5 bg-brand-accent text-brand-foreground flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                {userProfile.avatar ? (
                  <img
                    src={userProfile.avatar}
                    alt={userProfile.name}
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-card/50 bg-card shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-card text-primary font-black text-base flex items-center justify-center shrink-0">
                    {userProfile.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <DialogTitle className="text-base font-extrabold truncate">{userProfile.name}</DialogTitle>
                  <p className="text-xs text-brand-foreground/90 capitalize">
                    {userProfile.role} Account{' '}
                    {userProfile.customer_id || userProfile.shop_id
                      ? `• ${userProfile.customer_id || userProfile.shop_id}`
                      : ''}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-muted border border-border space-y-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                    <Mail className="w-3 h-3" /> Email Address
                  </span>
                  <p className="font-bold text-foreground break-all">{userProfile.email}</p>
                </div>

                <div className="p-3 rounded-xl bg-muted border border-border space-y-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                    <Phone className="w-3 h-3" /> Phone Number
                  </span>
                  <p className="font-bold text-foreground">
                    {userProfile.phone || 'Not provided'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-muted border border-border space-y-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                    <ShoppingBag className="w-3 h-3" /> Orders & Spend
                  </span>
                  <p className="font-bold text-foreground">
                    {userProfile.order_count} orders • ৳{userProfile.total_spent.toLocaleString()}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-muted border border-border space-y-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                    <Award className="w-3 h-3" /> Account Tier & Status
                  </span>
                  <p className="font-bold text-foreground">
                    {userProfile.level_label || 'Standard Member'} •{' '}
                    {userProfile.is_verified ? 'Verified' : 'Unverified'}
                  </p>
                </div>
              </div>

              {userProfile.role === 'seller' && (
                <div className="p-3 rounded-xl bg-primary/6 border border-primary/30 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Store className="w-4 h-4 text-primary" />
                    <div>
                      <p className="font-bold text-foreground">
                        {userProfile.store_name || userProfile.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {userProfile.business_type || 'Merchant'} • KYC:{' '}
                        {userProfile.seller_status || 'pending'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {userProfile.address && (
                <div className="p-3 rounded-xl bg-muted border border-border space-y-1">
                  <span className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> Saved Address
                  </span>
                  <p className="font-medium text-foreground">{userProfile.address}</p>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Joined {new Date(userProfile.created_at).toLocaleDateString()}
                </span>
                <span className="flex items-center gap-1 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-primary" />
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
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
