import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Flag,
  RefreshCw,
  Search,
  Eye,
  Trash2,
  RotateCcw,
  AlertTriangle,
  ShieldAlert,
  Ban,
  PauseCircle,
  XCircle,
  CheckCircle2,
  ArrowUpRight,
  MessageSquare,
  FileText,
  Phone,
  Mail,
  User as UserIcon,
  Clock,
  X,
  MoreVertical,
  ShieldOff,
  Radio,
  Image as ImageIcon,
} from 'lucide-react';
import {
  FeedModerationAction,
  FeedReportCounts,
  FeedReportRecord,
  FeedReportStatus,
  FeedReportType,
  marketFeedReportApi,
} from '../../../services/marketFeedReportService';
import { useAuth } from '../../../context/AuthContext';
import { OptimizedImage } from '../../OptimizedImage';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface ManageMarketFeedViewProps {
  onShowToast: (msg: string) => void;
  onPendingCountChange?: (pendingCount: number) => void;
}

const DEFAULT_COUNTS: FeedReportCounts = {
  total: 0,
  postTotal: 0,
  commentTotal: 0,
  postPending: 0,
  commentPending: 0,
  escalated: 0,
  resolved: 0,
  dismissed: 0,
};

function recomputeCounts(list: FeedReportRecord[]): FeedReportCounts {
  return {
    total: list.length,
    postTotal: list.filter((r) => r.report_type === 'post').length,
    commentTotal: list.filter((r) => r.report_type === 'comment').length,
    postPending: list.filter((r) => r.report_type === 'post' && r.status === 'pending').length,
    commentPending: list.filter((r) => r.report_type === 'comment' && r.status === 'pending').length,
    escalated: list.filter((r) => r.status === 'escalated').length,
    resolved: list.filter((r) => r.status === 'resolved').length,
    dismissed: list.filter((r) => r.status === 'dismissed').length,
  };
}

interface PendingPromptState {
  report: FeedReportRecord;
  action: FeedModerationAction;
  title: string;
  description: string;
  confirmLabel: string;
  confirmTone: 'teal' | 'amber' | 'rose';
  inputLabel: string;
  inputPlaceholder: string;
  requireConfirmPhrase?: boolean;
}

interface FloatingMenuAnchor {
  reportId: string;
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export const ManageMarketFeedView: React.FC<ManageMarketFeedViewProps> = ({
  onShowToast,
  onPendingCountChange,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'manage-market-feed', 'edit');
  const canDelete = hasModuleActionPermission(user, 'manage-market-feed', 'delete');
  const [activeTab, setActiveTab] = useState<FeedReportType>('post');
  const [statusFilter, setStatusFilter] = useState<'all' | FeedReportStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [reports, setReports] = useState<FeedReportRecord[]>([]);
  const [counts, setCounts] = useState<FeedReportCounts>(DEFAULT_COUNTS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [openMenuReportId, setOpenMenuReportId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<FloatingMenuAnchor | null>(null);
  const [inspectedReport, setInspectedReport] = useState<FeedReportRecord | null>(null);
  const [promptState, setPromptState] = useState<PendingPromptState | null>(null);
  const [promptNote, setPromptNote] = useState('');

  const wasDisconnectedRef = useRef(false);
  const menuTriggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const floatingMenuRef = useRef<HTMLDivElement | null>(null);

  const computeMenuAnchor = useCallback(
    (reportId: string, triggerEl: HTMLElement): FloatingMenuAnchor => {
      const rect = triggerEl.getBoundingClientRect();
      const viewportW = typeof window !== 'undefined' ? window.innerWidth || 1024 : 1024;
      const viewportH = typeof window !== 'undefined' ? window.innerHeight || 768 : 768;
      const menuWidth = 240;
      const estimatedHeight = 396;
      const margin = 12;
      const gap = 6;

      const left = Math.max(
        margin,
        Math.min(rect.right - menuWidth, viewportW - menuWidth - margin)
      );
      const spaceBelow = viewportH - rect.bottom - gap - margin;
      const spaceAbove = rect.top - gap - margin;

      if (spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove) {
        return {
          reportId,
          left,
          top: Math.max(margin, rect.bottom + gap),
          maxHeight: Math.max(180, spaceBelow),
          placement: 'bottom',
        };
      }

      return {
        reportId,
        left,
        bottom: Math.max(margin, viewportH - rect.top + gap),
        maxHeight: Math.max(180, spaceAbove),
        placement: 'top',
      };
    },
    []
  );

  useEffect(() => {
    if (!openMenuReportId) {
      setMenuAnchor(null);
      return;
    }

    const syncPosition = () => {
      const triggerEl = menuTriggerRefs.current[openMenuReportId];
      if (!triggerEl) {
        setOpenMenuReportId(null);
        return;
      }
      setMenuAnchor(computeMenuAnchor(openMenuReportId, triggerEl));
    };

    const handleOutsideMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const triggerEl = menuTriggerRefs.current[openMenuReportId];
      if (floatingMenuRef.current?.contains(target)) return;
      if (triggerEl?.contains(target)) return;
      setOpenMenuReportId(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuReportId(null);
      }
    };

    syncPosition();
    window.addEventListener('resize', syncPosition);
    window.addEventListener('scroll', syncPosition, true);
    document.addEventListener('mousedown', handleOutsideMouseDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', syncPosition);
      window.removeEventListener('scroll', syncPosition, true);
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuReportId, computeMenuAnchor]);

  const loadReports = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await marketFeedReportApi.listAdminReports({
        report_type: 'all',
        status: 'all',
      });
      if (res.success) {
        setReports(res.reports);
        const nextCounts = res.counts || recomputeCounts(res.reports);
        setCounts(nextCounts);
        onPendingCountChange?.(nextCounts.postPending + nextCounts.commentPending);
      } else if (res.error) {
        onShowToast(res.error);
      }
    } finally {
      setIsLoading(false);
    }
  }, [onPendingCountChange, onShowToast]);

  useEffect(() => {
    loadReports(false);
  }, [loadReports]);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    const disconnect = marketFeedReportApi.connectReportStream({
      userId: user?.id,
      onConnected: () => {
        setSseConnected(true);
        if (wasDisconnectedRef.current) {
          wasDisconnectedRef.current = false;
          loadReports(true);
        }
      },
      onReportCreated: (incoming) => {
        setReports((prev) => {
          const exists = prev.some((r) => r.id === incoming.id);
          const next = exists
            ? prev.map((r) => (r.id === incoming.id ? incoming : r))
            : [incoming, ...prev];
          const nextCounts = recomputeCounts(next);
          setCounts(nextCounts);
          onPendingCountChange?.(nextCounts.postPending + nextCounts.commentPending);
          return next;
        });
        setHighlightedId(incoming.id);
        setTimeout(() => {
          setHighlightedId((curr) => (curr === incoming.id ? null : curr));
        }, 4000);
        onShowToast(
          `New ${incoming.report_type === 'comment' ? 'Comment' : 'Post'} report received from ${incoming.reporter_name}`
        );
      },
      onReportUpdated: (updated) => {
        setReports((prev) => {
          const exists = prev.some((r) => r.id === updated.id);
          const mapped = exists
            ? prev.map((r) => (r.id === updated.id ? updated : r))
            : [updated, ...prev];
          const next =
            updated.reported_user_id && updated.reported_user_state
              ? mapped.map((r) =>
                  r.id !== updated.id && r.reported_user_id === updated.reported_user_id
                    ? { ...r, reported_user_state: updated.reported_user_state }
                    : r
                )
              : mapped;
          const nextCounts = recomputeCounts(next);
          setCounts(nextCounts);
          onPendingCountChange?.(nextCounts.postPending + nextCounts.commentPending);
          return next;
        });
        setInspectedReport((curr) => {
          if (!curr) return null;
          if (curr.id === updated.id) return updated;
          if (updated.reported_user_id && updated.reported_user_state && curr.reported_user_id === updated.reported_user_id) {
            return { ...curr, reported_user_state: updated.reported_user_state };
          }
          return curr;
        });
      },
      onError: () => {
        setSseConnected(false);
        wasDisconnectedRef.current = true;
      },
    });

    return () => {
      disconnect();
    };
  }, [user?.id, loadReports, onPendingCountChange, onShowToast]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (r.report_type !== activeTab) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [
        r.id,
        r.reason,
        r.details,
        r.reporter_name,
        r.reporter_phone,
        r.reporter_email,
        r.reported_name,
        r.reported_phone,
        r.reported_email,
        r.content_title,
        r.content_snapshot,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [reports, activeTab, statusFilter, searchQuery]);

  const reportPagination = usePagination({
    totalItems: filteredReports.length,
    resetKey: [activeTab, statusFilter, searchQuery],
  });
  const paginatedReports = reportPagination.paginateItems(filteredReports);

  const runAction = async (
    report: FeedReportRecord,
    action: FeedModerationAction,
    options?: { note?: string; warningMessage?: string }
  ) => {
    setOpenMenuReportId(null);

    if (action === 'view_content') {
      setInspectedReport(report);
      return;
    }

    setActionBusyId(report.id);
    try {
      const res = await marketFeedReportApi.executeAction(report.id, action, options);
      if (res.success && res.report) {
        const updatedReport = res.report;
        setReports((prev) => {
          const next = prev.map((r) => {
            if (r.id === updatedReport.id) return updatedReport;
            if (
              updatedReport.reported_user_id &&
              updatedReport.reported_user_state &&
              r.reported_user_id === updatedReport.reported_user_id
            ) {
              return { ...r, reported_user_state: updatedReport.reported_user_state };
            }
            return r;
          });
          const nextCounts = recomputeCounts(next);
          setCounts(nextCounts);
          onPendingCountChange?.(nextCounts.postPending + nextCounts.commentPending);
          return next;
        });
        setInspectedReport((curr) => {
          if (!curr) return null;
          if (curr.id === updatedReport.id) return updatedReport;
          if (
            updatedReport.reported_user_id &&
            updatedReport.reported_user_state &&
            curr.reported_user_id === updatedReport.reported_user_id
          ) {
            return { ...curr, reported_user_state: updatedReport.reported_user_state };
          }
          return curr;
        });
        onShowToast(res.message || 'Moderation action completed.');
      } else {
        onShowToast(res.error || 'Failed to apply moderation action.');
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const triggerActionWithOptionalPrompt = (
    report: FeedReportRecord,
    action: FeedModerationAction
  ) => {
    setOpenMenuReportId(null);

    if (action === 'view_content') {
      setInspectedReport(report);
      return;
    }

    if (action === 'send_warning') {
      setPromptNote(
        `Your ${report.report_type} was flagged for "${report.reason}". Please adhere to AR Market BD Community Guidelines.`
      );
      setPromptState({
        report,
        action,
        title: 'Send Warning to Reported User',
        description: `Deliver an official policy warning notification to ${report.reported_name}.`,
        confirmLabel: 'Send Warning',
        confirmTone: 'amber',
        inputLabel: 'Warning Message',
        inputPlaceholder: 'Enter warning details...',
      });
      return;
    }

    if (action === 'restrict_user') {
      setPromptNote(`Repeated or confirmed violation: ${report.reason}`);
      setPromptState({
        report,
        action,
        title: 'Restrict User (Market Feed Only)',
        description: `${report.reported_name} will be blocked from creating Market Feed posts and comments. Shopping, checkout, and orders remain unaffected.`,
        confirmLabel: 'Restrict Feed Access',
        confirmTone: 'amber',
        inputLabel: 'Restriction Reason',
        inputPlaceholder: 'Reason shown to user...',
      });
      return;
    }

    if (action === 'suspend_user') {
      setPromptNote(`Market Feed access suspended: ${report.reason}`);
      setPromptState({
        report,
        action,
        title: 'Suspend User (Market Feed Only)',
        description: `Block ${report.reported_name} from creating new Market Feed posts and comments. Login, shopping, orders, and dashboard access remain unaffected.`,
        confirmLabel: 'Suspend User',
        confirmTone: 'amber',
        inputLabel: 'Suspension Reason',
        inputPlaceholder: 'Provide suspension reason...',
      });
      return;
    }

    if (action === 'ban_user') {
      setPromptNote(`Account banned due to ${report.reason}`);
      setPromptState({
        report,
        action,
        title: 'Ban User Account & Lock Dashboard',
        description: `This bans ${report.reported_name}, locks their entire dashboard and account activities, and displays a persistent Ban Popup until Admin unbans them.`,
        confirmLabel: 'Ban User',
        confirmTone: 'rose',
        inputLabel: 'Ban Reason',
        inputPlaceholder: 'Provide official ban reason...',
        requireConfirmPhrase: true,
      });
      return;
    }

    if (action === 'delete_permanently') {
      setPromptNote(`Permanently deleted due to ${report.reason}`);
      setPromptState({
        report,
        action,
        title: `Permanently Delete ${report.report_type === 'comment' ? 'Comment' : 'Post'}`,
        description:
          'This irreversibly deletes the reported content from the database and cannot be recovered by Restore Content.',
        confirmLabel: 'Delete Permanently',
        confirmTone: 'rose',
        inputLabel: 'Deletion Audit Note (Optional)',
        inputPlaceholder: 'Internal note for audit log...',
        requireConfirmPhrase: true,
      });
      return;
    }

    if (action === 'escalate_report') {
      setPromptNote('Requires Higher Admin review.');
      setPromptState({
        report,
        action,
        title: 'Escalate Report to Higher Admin',
        description: 'Flag this report for senior administrator review and record an escalation note.',
        confirmLabel: 'Escalate Report',
        confirmTone: 'amber',
        inputLabel: 'Escalation Note',
        inputPlaceholder: 'Explain why this report is escalated...',
      });
      return;
    }

    // Immediate execution for Remove Content, Suspend Content, Restore Content, Dismiss Report, Mark as Resolved
    runAction(report, action);
  };

  const handleConfirmPrompt = async () => {
    if (!promptState) return;
    const { report, action } = promptState;
    const trimmed = promptNote.trim();
    setPromptState(null);

    if (action === 'send_warning') {
      await runAction(report, action, { warningMessage: trimmed, note: trimmed });
    } else {
      await runAction(report, action, { note: trimmed });
    }
  };

  const formatTimestamp = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderStatusBadge = (status: FeedReportStatus) => {
    switch (status) {
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            Resolved
          </span>
        );
      case 'dismissed':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded bg-slate-100 text-slate-600 border border-slate-200">
            <XCircle className="w-3 h-3" />
            Dismissed
          </span>
        );
      case 'escalated':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded bg-purple-50 text-purple-700 border border-purple-200">
            <ArrowUpRight className="w-3 h-3" />
            Escalated
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="w-3 h-3" />
            Pending
          </span>
        );
    }
  };

  const renderContentStatusTag = (contentStatus: FeedReportRecord['content_status']) => {
    switch (contentStatus) {
      case 'removed':
        return (
          <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-50 text-rose-700 border border-rose-200">
            Content Removed
          </span>
        );
      case 'suspended':
        return (
          <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-50 text-amber-700 border border-amber-200">
            Content Suspended
          </span>
        );
      case 'deleted':
        return (
          <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-900 text-white">
            Deleted Permanently
          </span>
        );
      default:
        return (
          <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded bg-teal-50 text-[#008080] border border-teal-200">
            Content Visible
          </span>
        );
    }
  };

  const renderActionButtonsGrid = (report: FeedReportRecord, compact = false) => {
    const busy = actionBusyId === report.id;
    const isDeleted = report.content_status === 'deleted';
    const isHidden = report.content_status === 'removed' || report.content_status === 'suspended';

    return (
      <div className={compact ? 'space-y-2' : 'space-y-4'}>
        {( !compact || canEdit || canDelete ) && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Content Controls
            </p>
            <div className="flex flex-wrap gap-1.5">
              {!compact && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction(report, 'view_content')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Eye className="w-3.5 h-3.5 text-[#008080]" />
                  View Content
                </button>
              )}
              {canEdit && (
                <>
                  <button
                    type="button"
                    disabled={busy || isDeleted || report.content_status === 'removed'}
                    onClick={() => triggerActionWithOptionalPrompt(report, 'remove_content')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Content
                  </button>
                  <button
                    type="button"
                    disabled={busy || isDeleted || report.content_status === 'suspended'}
                    onClick={() => triggerActionWithOptionalPrompt(report, 'suspend_content')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer disabled:opacity-40"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    Suspend Content
                  </button>
                  <button
                    type="button"
                    disabled={busy || isDeleted || !isHidden}
                    onClick={() => triggerActionWithOptionalPrompt(report, 'restore_content')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Content
                  </button>
                </>
              )}
              {canDelete && (
                <button
                  type="button"
                  disabled={busy || isDeleted}
                  onClick={() => triggerActionWithOptionalPrompt(report, 'delete_permanently')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Permanently
                </button>
              )}
            </div>
          </div>
        )}

        {canEdit && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Reported User Controls
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerActionWithOptionalPrompt(report, 'send_warning')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer disabled:opacity-40"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Send Warning
              </button>
              <button
                type="button"
                disabled={busy || !report.reported_user_state?.exists || report.reported_user_state?.feed_restricted}
                onClick={() => triggerActionWithOptionalPrompt(report, 'restrict_user')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 cursor-pointer disabled:opacity-40"
                title="Block creating Market Feed posts and comments only"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Restrict User
              </button>
              {report.reported_user_state?.is_suspended && !report.reported_user_state?.is_banned ? (
                <button
                  type="button"
                  disabled={busy || !report.reported_user_state?.exists}
                  onClick={() => triggerActionWithOptionalPrompt(report, 'unsuspend_user')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Unsuspend User
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    busy ||
                    !report.reported_user_state?.exists ||
                    Boolean(report.reported_user_state?.is_suspended) ||
                    Boolean(report.reported_user_state?.is_banned)
                  }
                  onClick={() => triggerActionWithOptionalPrompt(report, 'suspend_user')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-40"
                  title="Block creating Market Feed posts and comments only"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Suspend User
                </button>
              )}
              {report.reported_user_state?.is_banned ? (
                <button
                  type="button"
                  disabled={busy || !report.reported_user_state?.exists}
                  onClick={() => triggerActionWithOptionalPrompt(report, 'unban_user')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-40"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Unban User
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || !report.reported_user_state?.exists || report.reported_user_state?.is_banned}
                  onClick={() => triggerActionWithOptionalPrompt(report, 'ban_user')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-slate-900 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-40"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Ban User
                </button>
              )}
            </div>
          </div>
        )}

        {canEdit && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Report Resolution
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={busy || report.status === 'dismissed'}
                onClick={() => triggerActionWithOptionalPrompt(report, 'dismiss_report')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer disabled:opacity-40"
              >
                <XCircle className="w-3.5 h-3.5" />
                Dismiss Report
              </button>
              <button
                type="button"
                disabled={busy || report.status === 'resolved'}
                onClick={() => triggerActionWithOptionalPrompt(report, 'mark_resolved')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#008080] hover:bg-[#006666] text-white cursor-pointer disabled:opacity-40"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark as Resolved
              </button>
              <button
                type="button"
                disabled={busy || report.status === 'escalated'}
                onClick={() => triggerActionWithOptionalPrompt(report, 'escalate_report')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 cursor-pointer disabled:opacity-40"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Escalate Report
              </button>
            </div>
          </div>
        )}

        {!canEdit && !canDelete && compact && (
          <p className="text-[11px] font-semibold text-slate-400">
            View-only access: Moderation enforcement actions require Edit or Delete permission.
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center border border-teal-100">
              <Flag className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 font-display tracking-tight">
                Manage Market Feed — Report Hub
              </h1>
              <p className="text-xs text-slate-500">
                Real-time Post &amp; Comment moderation queue with instant enforcement controls
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border ${
              sseConnected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{sseConnected ? 'Live Sync Active' : 'Sync Reconnecting'}</span>
          </div>

          <button
            type="button"
            onClick={() => loadReports(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Post Reports</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {counts.postTotal}
          </p>
          <p className="text-[11px] text-amber-700 font-semibold tabular-nums mt-0.5">
            {counts.postPending} pending
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Comment Reports</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {counts.commentTotal}
          </p>
          <p className="text-[11px] text-amber-700 font-semibold tabular-nums mt-0.5">
            {counts.commentPending} pending
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Escalated</p>
          <p className="text-2xl font-extrabold text-purple-700 tabular-nums mt-1">
            {counts.escalated}
          </p>
          <p className="text-[11px] text-slate-400 font-medium mt-0.5">Higher Admin queue</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Resolved</p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {counts.resolved}
          </p>
          <p className="text-[11px] text-slate-400 font-medium mt-0.5">Action completed</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Dismissed</p>
          <p className="text-2xl font-extrabold text-slate-700 tabular-nums mt-1">
            {counts.dismissed}
          </p>
          <p className="text-[11px] text-slate-400 font-medium mt-0.5">No violation found</p>
        </div>
      </div>

      {/* Main Report Hub Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs">
        {/* Two Separate Tabs: Post Report & Comment Report */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-200 bg-slate-50/70 rounded-t-2xl">
          <div className="flex items-center gap-2" role="tablist" aria-label="Report Type Tabs">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'post'}
              onClick={() => setActiveTab('post')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                activeTab === 'post'
                  ? 'bg-[#008080] text-white border-[#008080] shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#008080]/50'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Post Report</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums ${
                  activeTab === 'post' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {counts.postTotal}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'comment'}
              onClick={() => setActiveTab('comment')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                activeTab === 'comment'
                  ? 'bg-[#008080] text-white border-[#008080] shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#008080]/50'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Comment Report</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums ${
                  activeTab === 'comment' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {counts.commentTotal}
              </span>
            </button>
          </div>

          {/* Search & Status Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reporter, user, phone, email, reason..."
                className="w-64 pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | FeedReportStatus)}
              aria-label="Filter report status"
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="escalated">Escalated</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>
        </div>

        {/* Reports Table */}
        <div className="overflow-x-auto overflow-y-visible rounded-b-2xl">
          {isLoading && reports.length === 0 ? (
            <div className="py-16 text-center text-xs font-semibold text-slate-500">
              Loading {activeTab === 'post' ? 'Post Reports' : 'Comment Reports'}...
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="py-16 px-6 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                {activeTab === 'post' ? (
                  <FileText className="w-6 h-6" />
                ) : (
                  <MessageSquare className="w-6 h-6" />
                )}
              </div>
              <p className="text-sm font-bold text-slate-800">
                No {activeTab === 'post' ? 'Post Reports' : 'Comment Reports'} found
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When users report a {activeTab} in the Market Feed, it will appear here in real time with complete reporter and target details.
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4">Reporter Info</th>
                  <th className="py-3 px-4">Reported User Info</th>
                  <th className="py-3 px-4">Report Reason &amp; Content</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Submission Time</th>
                  <th className="py-3 px-4 text-right">Action Buttons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedReports.map((report) => {
                  const isHighlighted = highlightedId === report.id;
                  const isBusy = actionBusyId === report.id;
                  const isMenuOpen = openMenuReportId === report.id;
                  const uState = report.reported_user_state;

                  return (
                    <tr
                      key={report.id}
                      className={`align-top transition-colors ${
                        isHighlighted ? 'bg-teal-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Reporter Info */}
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <UserIcon className="w-3.5 h-3.5 text-[#008080] shrink-0" />
                            <span>{report.reporter_name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 tabular-nums">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{report.reporter_phone || 'Not provided'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 break-all">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{report.reporter_email || 'Not provided'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Reported User Info */}
                      <td className="py-3.5 px-4 min-w-[210px]">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <UserIcon className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>{report.reported_name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 tabular-nums">
                            <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{report.reported_phone || 'Not provided'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 break-all">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{report.reported_email || 'Not provided'}</span>
                          </div>
                          {uState && (uState.is_banned || uState.is_suspended || uState.feed_restricted || uState.warnings_count > 0) && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {uState.is_banned && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-900 text-white">
                                  Banned
                                </span>
                              )}
                              {!uState.is_banned && uState.is_suspended && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-800">
                                  Suspended
                                </span>
                              )}
                              {uState.feed_restricted && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-orange-100 text-orange-800">
                                  Feed Restricted
                                </span>
                              )}
                              {uState.warnings_count > 0 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800 tabular-nums">
                                  {uState.warnings_count} Warning{uState.warnings_count > 1 ? 's' : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Report Reason & Snippet */}
                      <td className="py-3.5 px-4 min-w-[230px] max-w-[300px]">
                        <p className="font-bold text-rose-700">{report.reason}</p>
                        {report.details && (
                          <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                            Note: {report.details}
                          </p>
                        )}
                        <div className="mt-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-700">
                          {report.content_title && (
                            <p className="font-bold text-slate-900 truncate mb-0.5">
                              {report.content_title}
                            </p>
                          )}
                          <p className="line-clamp-2">{report.content_snapshot}</p>
                          {report.content_media.length > 0 && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#008080]">
                              <ImageIcon className="w-3 h-3" />
                              <span>{report.content_media.length} media attached</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 min-w-[140px]">
                        <div className="space-y-1.5">
                          <div>{renderStatusBadge(report.status)}</div>
                          <div>{renderContentStatusTag(report.content_status)}</div>
                          {report.last_action && (
                            <p className="text-[10px] text-slate-500">
                              Last: <span className="font-semibold">{report.last_action}</span>
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Submission Time */}
                      <td className="py-3.5 px-4 min-w-[140px] tabular-nums text-[11px] text-slate-600">
                        <div className="font-semibold text-slate-800">
                          {formatTimestamp(report.created_at)}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">ID: {report.id}</div>
                      </td>

                      {/* Action Buttons (Only View Content & 3-dot Menu outside; all other actions stay inside 3-dot Menu) */}
                      <td className="py-3.5 px-4 min-w-[165px] text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 relative">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runAction(report, 'view_content')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#008080] hover:bg-[#006666] text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Content</span>
                          </button>

                          {(canEdit || canDelete) && (
                            <button
                              ref={(el) => {
                                menuTriggerRefs.current[report.id] = el;
                              }}
                              type="button"
                              aria-label="More moderation actions"
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isMenuOpen) {
                                  setOpenMenuReportId(null);
                                } else {
                                  setMenuAnchor(computeMenuAnchor(report.id, e.currentTarget));
                                  setOpenMenuReportId(report.id);
                                }
                              }}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isMenuOpen
                                  ? 'border-[#008080] bg-teal-50 text-[#008080]'
                                  : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                              }`}
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <PaginationControl
          page={reportPagination.page}
          pageSize={reportPagination.pageSize}
          totalItems={reportPagination.totalItems}
          totalPages={reportPagination.totalPages}
          onPageChange={reportPagination.setPage}
          onPageSizeChange={reportPagination.setPageSize}
          itemLabel="reports"
          loading={isLoading}
          hideWhenEmpty
          className="rounded-b-2xl"
        />
      </div>

      {/* Portaled Complete 12-action dropdown menu (always above table/scroll containers with upward-aware placement) */}
      {(() => {
        if (!openMenuReportId || !menuAnchor || typeof document === 'undefined') return null;
        const activeMenuReport = reports.find((r) => r.id === openMenuReportId);
        if (!activeMenuReport) return null;
        const activeUState = activeMenuReport.reported_user_state;

        return createPortal(
          <div
            ref={floatingMenuRef}
            role="menu"
            aria-label={`Moderation actions for report ${activeMenuReport.id}`}
            data-placement={menuAnchor.placement}
            style={{
              position: 'fixed',
              left: `${menuAnchor.left}px`,
              top: menuAnchor.top !== undefined ? `${menuAnchor.top}px` : undefined,
              bottom: menuAnchor.bottom !== undefined ? `${menuAnchor.bottom}px` : undefined,
              maxHeight: `${menuAnchor.maxHeight}px`,
            }}
            className="z-50 w-60 bg-white rounded-xl border border-slate-200 shadow-2xl py-1.5 text-left overflow-y-auto"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(activeMenuReport, 'view_content')}
              className="w-full px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#008080]" />
              View Content
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={
                    activeMenuReport.content_status === 'deleted' ||
                    activeMenuReport.content_status === 'removed'
                  }
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'remove_content')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Content
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={
                    activeMenuReport.content_status === 'deleted' ||
                    activeMenuReport.content_status === 'suspended'
                  }
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'suspend_content')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <PauseCircle className="w-3.5 h-3.5" />
                  Suspend Content
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={
                    activeMenuReport.content_status === 'deleted' ||
                    (activeMenuReport.content_status !== 'removed' &&
                      activeMenuReport.content_status !== 'suspended')
                  }
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'restore_content')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Content
                </button>
              </>
            )}
            {canDelete && (
              <button
                type="button"
                role="menuitem"
                disabled={activeMenuReport.content_status === 'deleted'}
                onClick={() =>
                  triggerActionWithOptionalPrompt(activeMenuReport, 'delete_permanently')
                }
                className="w-full px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer disabled:opacity-40 border-b border-slate-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Permanently
              </button>
            )}

            {canEdit && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'send_warning')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-50 flex items-center gap-2 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Send Warning
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!activeUState?.exists || Boolean(activeUState?.feed_restricted)}
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'restrict_user')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-orange-800 hover:bg-orange-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <ShieldOff className="w-3.5 h-3.5" />
                  Restrict User
                </button>
                {activeUState?.is_suspended && !activeUState?.is_banned ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!activeUState?.exists}
                    onClick={() =>
                      triggerActionWithOptionalPrompt(activeMenuReport, 'unsuspend_user')
                    }
                    className="w-full px-3 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Unsuspend User
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={
                      !activeUState?.exists ||
                      Boolean(activeUState?.is_suspended) ||
                      Boolean(activeUState?.is_banned)
                    }
                    onClick={() =>
                      triggerActionWithOptionalPrompt(activeMenuReport, 'suspend_user')
                    }
                    className="w-full px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Suspend User
                  </button>
                )}
                {activeUState?.is_banned ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!activeUState?.exists}
                    onClick={() =>
                      triggerActionWithOptionalPrompt(activeMenuReport, 'unban_user')
                    }
                    className="w-full px-3 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer disabled:opacity-40 border-b border-slate-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Unban User
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!activeUState?.exists || Boolean(activeUState?.is_banned)}
                    onClick={() => triggerActionWithOptionalPrompt(activeMenuReport, 'ban_user')}
                    className="w-full px-3 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-50 flex items-center gap-2 cursor-pointer disabled:opacity-40 border-b border-slate-100"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Ban User
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  disabled={activeMenuReport.status === 'dismissed'}
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'dismiss_report')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Dismiss Report
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={activeMenuReport.status === 'resolved'}
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'mark_resolved')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark as Resolved
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={activeMenuReport.status === 'escalated'}
                  onClick={() =>
                    triggerActionWithOptionalPrompt(activeMenuReport, 'escalate_report')
                  }
                  className="w-full px-3 py-1.5 text-[11px] font-semibold text-purple-700 hover:bg-purple-50 flex items-center gap-2 cursor-pointer disabled:opacity-40"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Escalate Report
                </button>
              </>
            )}
          </div>,
          document.body
        );
      })()}

      {/* View Content & Full Moderation Modal */}
      {inspectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setInspectedReport(null)}
          />
          <div className="relative z-10 w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 text-[11px] font-bold uppercase rounded bg-[#008080] text-white">
                    {inspectedReport.report_type === 'comment' ? 'Comment Report' : 'Post Report'}
                  </span>
                  {renderStatusBadge(inspectedReport.status)}
                  {renderContentStatusTag(inspectedReport.content_status)}
                </div>
                <h2 className="text-base font-extrabold text-slate-900 mt-1">
                  Report Inspection — {inspectedReport.reason}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedReport(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                aria-label="Close inspection modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Reporter vs Reported User Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Reporter Information
                  </p>
                  <p className="font-bold text-slate-900">{inspectedReport.reporter_name}</p>
                  <p className="text-slate-600 tabular-nums">
                    Mobile: {inspectedReport.reporter_phone || 'Not provided'}
                  </p>
                  <p className="text-slate-600">
                    Email: {inspectedReport.reporter_email || 'Not provided'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                    Reported User Information
                  </p>
                  <p className="font-bold text-slate-900">{inspectedReport.reported_name}</p>
                  <p className="text-slate-600 tabular-nums">
                    Mobile: {inspectedReport.reported_phone || 'Not provided'}
                  </p>
                  <p className="text-slate-600">
                    Email: {inspectedReport.reported_email || 'Not provided'}
                  </p>
                </div>
              </div>

              {/* Reported Content Body */}
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Reported {inspectedReport.report_type === 'comment' ? 'Comment' : 'Post'} Content
                  </p>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    Post ID: {inspectedReport.post_id}
                    {inspectedReport.comment_id ? ` · Comment ID: ${inspectedReport.comment_id}` : ''}
                  </span>
                </div>

                {inspectedReport.content_title && (
                  <h3 className="text-sm font-bold text-slate-900">
                    {inspectedReport.content_title}
                  </h3>
                )}

                <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                  {inspectedReport.content_snapshot}
                </p>

                {inspectedReport.details && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                    <strong>Reporter Note:</strong> {inspectedReport.details}
                  </div>
                )}

                {inspectedReport.escalation_note && (
                  <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-200 text-[11px] text-purple-900">
                    <strong>Escalation Note:</strong> {inspectedReport.escalation_note}
                  </div>
                )}

                {inspectedReport.content_media.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                    {inspectedReport.content_media.map((img, i) => (
                      <div
                        key={i}
                        className="h-32 rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                      >
                        <OptimizedImage
                          src={img}
                          alt={`Reported media ${i + 1}`}
                          sizes="200px"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* All 12 Moderation Actions */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                {renderActionButtonsGrid(inspectedReport, true)}
              </div>

              {/* Action Audit History */}
              {inspectedReport.action_history.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Moderation Audit Trail
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {inspectedReport.action_history.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px]"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{entry.label}</span>
                          <span className="text-slate-500"> by {entry.admin_name}</span>
                          {entry.note && (
                            <p className="text-slate-600 mt-0.5">{entry.note}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                          {formatTimestamp(entry.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Prompt / Confirmation Modal for Warning, Restrict, Suspend, Ban, Permanent Delete, Escalate */}
      {promptState && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setPromptState(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{promptState.title}</h3>
                <p className="text-xs text-slate-600 mt-1">{promptState.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setPromptState(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                {promptState.inputLabel}
              </label>
              <textarea
                rows={3}
                value={promptNote}
                onChange={(e) => setPromptNote(e.target.value)}
                placeholder={promptState.inputPlaceholder}
                className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPromptState(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPrompt}
                className={`px-4 py-2 text-xs font-bold text-white rounded-xl cursor-pointer ${
                  promptState.confirmTone === 'rose'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : promptState.confirmTone === 'amber'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#008080] hover:bg-[#006666]'
                }`}
              >
                {promptState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
