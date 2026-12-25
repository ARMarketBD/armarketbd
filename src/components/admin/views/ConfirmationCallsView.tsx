import React, { useState, useEffect, useRef } from 'react';
import {
  PhoneCall,
  PhoneOutgoing,
  PhoneForwarded,
  PhoneMissed,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Search,
  RefreshCw,
  Activity,
  Layers,
  Radio,
  Sliders,
  Zap,
  Play,
  Square,
  Sparkles,
  Server,
  User,
  ShoppingBag,
  Send,
  Check,
  X,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import {
  adminApi,
  LiveMonitorResponse,
  ActiveCallItem,
  QueuedCallItem,
  FailedCallItem,
  ConfirmedCallItem,
} from '../../../services/adminApi';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { CallHistory } from '../CallHistory';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface ConfirmationCallsViewProps {
  onShowToast: (msg: string) => void;
}

type TabType = 'all' | 'active' | 'queue' | 'failed' | 'confirmed' | 'history';

export const ConfirmationCallsView: React.FC<ConfirmationCallsViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'confirmation-calls', 'edit');
  const [data, setData] = useState<LiveMonitorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Live Timer ticker for running seconds on active calls
  const [ticker, setTicker] = useState(0);

  const fetchLiveMonitor = async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const res = await adminApi.getLiveIvrMonitor();
      if (res && res.stats) {
        setData(res);
      }
    } catch {
      // Ignored in background poll
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  // Real-time polling every 2.5 seconds + duration ticker
  useEffect(() => {
    fetchLiveMonitor(true);
    const pollInterval = setInterval(() => {
      fetchLiveMonitor(false);
    }, 2500);

    const timerInterval = setInterval(() => {
      setTicker((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(timerInterval);
    };
  }, []);

  // MANUAL ACTION 1: Confirmed
  const handleManualConfirm = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await adminApi.manualConfirmIvrOrder(orderId);
      if (res.success) {
        onShowToast(`✅ Order #${orderId} Manually Confirmed! Status updated to Confirmed.`);
        await fetchLiveMonitor(false);
      } else {
        onShowToast(res.error || 'Failed to confirm order');
      }
    } catch {
      onShowToast('Network error confirming order');
    } finally {
      setActionLoadingId(null);
    }
  };

  // MANUAL ACTION 2: Cancelled
  const handleManualCancel = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await adminApi.manualCancelIvrOrder(orderId, 'Manually Cancelled by Super Admin');
      if (res.success) {
        onShowToast(`❌ Order #${orderId} Manually Cancelled! Status updated to Cancelled.`);
        await fetchLiveMonitor(false);
      } else {
        onShowToast(res.error || 'Failed to cancel order');
      }
    } catch {
      onShowToast('Network error cancelling order');
    } finally {
      setActionLoadingId(null);
    }
  };

  // MANUAL ACTION 2b: Mark Unanswered / No Answer
  const handleManualUnanswered = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await adminApi.manualUnansweredIvrOrder(orderId, 'Customer did not answer call');
      if (res.success) {
        onShowToast(`⚠️ Order #${orderId} moved to Failed Calls & Unanswered! Slot freed for next queued call.`);
        await fetchLiveMonitor(false);
      } else {
        onShowToast(res.error || 'Failed to update order');
      }
    } catch {
      onShowToast('Network error updating order');
    } finally {
      setActionLoadingId(null);
    }
  };

  // MANUAL ACTION 3: Put a failed order back in the list
  const handleManualRetry = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await adminApi.manualRetryIvrOrder(orderId);
      onShowToast(res.success ? `Order ${orderId} is back in the list.` : res.error || 'Could not update the order.');
      if (res.success) await fetchLiveMonitor(false);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Places a real call through the calling provider
  const handleCallCustomer = async (orderId: string) => {
    setActionLoadingId(orderId);
    try {
      const res = await adminApi.callCustomer(orderId);
      onShowToast(res.success ? res.message || 'Calling the customer.' : res.error || 'The call could not be placed.');
      await fetchLiveMonitor(false);
    } finally {
      setActionLoadingId(null);
    }
  };
  const canCall = Boolean(data?.gateway?.configured);

  // Extract items
  const activeCalls = data?.activeCalls || [];
  const queuedCalls = data?.queuedCalls || [];
  const failedCalls = data?.failedCalls || [];
  const confirmedCalls = data?.confirmedCalls || [];
  const stats = data?.stats || {
    activeCount: 0,
    queuedCount: 0,
    failedCount: 0,
    confirmedCount: 0,
    totalChannels: 2,
    availableChannels: 2,
  };

  // Search filter
  const matchesSearch = (item: { orderId: string; phone?: string; customerName?: string }) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.orderId.toLowerCase().includes(q) ||
      (item.phone && item.phone.toLowerCase().includes(q)) ||
      (item.customerName && item.customerName.toLowerCase().includes(q))
    );
  };

  const filteredActive = activeCalls.filter(matchesSearch);
  const filteredQueue = queuedCalls.filter(matchesSearch);
  const filteredFailed = failedCalls.filter(matchesSearch);
  const filteredConfirmed = confirmedCalls.filter(matchesSearch);

  const queuePagination = usePagination({
    totalItems: filteredQueue.length,
    resetKey: [activeTab, searchQuery],
  });
  const paginatedQueue = queuePagination.paginateItems(filteredQueue);

  const failedPagination = usePagination({
    totalItems: filteredFailed.length,
    resetKey: [activeTab, searchQuery],
  });
  const paginatedFailed = failedPagination.paginateItems(filteredFailed);

  const confirmedPagination = usePagination({
    totalItems: filteredConfirmed.length,
    resetKey: [activeTab, searchQuery],
  });
  const paginatedConfirmed = confirmedPagination.paginateItems(filteredConfirmed);

  // Compute live duration formatted mm:ss
  const formatDuration = (startedAt: number) => {
    const elapsed = Math.max(1, Math.floor((Date.now() - startedAt) / 1000));
    const mins = Math.floor(elapsed / 60);
    const secs = elapsed % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Header Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#008080] bg-teal-50 px-2 py-0.5 rounded">
              Marketplace & E-commerce
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
              Updates automatically
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Radio className="w-5 h-5 text-[#008080]" />
            Confirmation Calls
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Call customers to confirm new orders, then record the answer.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => fetchLiveMonitor(false)}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Refresh Live Call Monitor"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Live</span>
          </button>
        </div>
      </div>

      {/* 2. Top Metric Statistics Cards (5 Cards Grid) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Active Calls */}
        <div className="bg-white rounded-2xl p-4 border border-blue-200/80 shadow-xs relative overflow-hidden bg-gradient-to-br from-white to-blue-50/30">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
              Call Now
            </span>
            <div className="p-2 rounded-xl bg-blue-100 text-blue-600">
              <PhoneOutgoing className="w-4 h-4 animate-bounce" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {stats.activeCount}
            </span>
            {stats.activeCount > 0 && (
              <span className="text-[10px] font-extrabold text-blue-700 bg-blue-100 px-1.5 py-0.2 rounded-full animate-pulse">
                First in line
              </span>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Oldest orders</p>
        </div>

        {/* Card 2: In Call Queue */}
        <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-xs relative overflow-hidden bg-gradient-to-br from-white to-amber-50/30">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Call Queue
            </span>
            <div className="p-2 rounded-xl bg-amber-100 text-amber-600">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {stats.queuedCount}
            </span>
            <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded-full">
              In Waiting Line
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Waiting for a call</p>
        </div>

        {/* Card 3: Failed / Dropped */}
        <div className="bg-white rounded-2xl p-4 border border-rose-200/80 shadow-xs relative overflow-hidden bg-gradient-to-br from-white to-rose-50/30">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Failed / Busy
            </span>
            <div className="p-2 rounded-xl bg-rose-100 text-rose-600">
              <PhoneMissed className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {stats.failedCount}
            </span>
            {stats.failedCount > 0 && (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.2 rounded-full">
                Attention
              </span>
            )}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Call again or review</p>
        </div>

        {/* Card 4: Confirmed Calls */}
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-xs relative overflow-hidden bg-gradient-to-br from-white to-emerald-50/30">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Confirmed
            </span>
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {stats.confirmedCount}
            </span>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded-full">
              Orders
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">By phone or by staff</p>
        </div>

        {/* Card 5: PBX Line Trunk Capacity */}
        <div className="bg-white rounded-2xl p-4 border border-teal-200/80 shadow-xs relative overflow-hidden bg-gradient-to-br from-white to-teal-50/30 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#008080]">
              Call Now Places
            </span>
            <div className="p-2 rounded-xl bg-teal-100 text-[#008080]">
              <Server className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 font-mono">
              {stats.activeCount}/{stats.totalChannels}
            </span>
            <span className="text-[10px] font-bold text-[#008080] bg-teal-100 px-1.5 py-0.2 rounded-full">
              {stats.availableChannels} Free
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Orders shown to staff at once</p>
        </div>
      </div>

      {/* 3. Filter Navigation Tabs & Real-Time Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {[
            { key: 'all', label: 'All Sessions', count: activeCalls.length + queuedCalls.length + failedCalls.length },
            { key: 'active', label: 'Call Now', count: activeCalls.length, color: 'text-blue-700' },
            { key: 'queue', label: 'Call Queue', count: queuedCalls.length, color: 'text-amber-700' },
            { key: 'failed', label: 'Failed / Dropped', count: failedCalls.length, color: 'text-rose-700' },
            { key: 'confirmed', label: 'Confirmed', count: confirmedCalls.length, color: 'text-emerald-700' },
            { key: 'history', label: 'Call History', count: null },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as TabType)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#008080] text-white shadow-sm shadow-teal-700/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                <span
                  className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order ID, Phone or Name..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/10 bg-slate-50/50 hover:bg-white transition-all font-medium placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 4. MAIN PANELS ACCORDING TO USER REQUIREMENTS */}

      {activeTab === 'history' && <CallHistory search={searchQuery} />}

      {/* SECTION A: ACTIVE CALLS PANEL (Always highlighted when present) */}
      {(activeTab === 'all' || activeTab === 'active') && (
        <div className="bg-white rounded-2xl border border-blue-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-blue-500/10 to-teal-500/10 border-b border-blue-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-ping"></span>
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-blue-600" />
                Call These Customers Now ({filteredActive.length})
              </h3>
            </div>
            <span className="text-[11px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md font-mono">
              {canCall ? 'Calling provider ready' : 'Call from your own phone'}
            </span>
          </div>

          <div className="p-4">
            {filteredActive.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <PhoneCall className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-xs font-semibold">No customers to call right now.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  New orders appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredActive.map((call) => (
                  <div
                    key={call.orderId}
                    className="p-4 rounded-2xl border-2 border-blue-200 bg-blue-50/20 hover:border-blue-400 transition-all shadow-xs space-y-3"
                  >
                    {/* Top Row: Order ID, Trunk & Live Duration */}
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-sm text-slate-900">
                            {call.orderId}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium">
                          {call.customerName}
                        </span>
                      </div>

                      {/* Live Timer Running */}
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-600 text-white font-mono text-xs font-bold shadow-2xs">
                        <Activity className={`w-3.5 h-3.5 ${call.callStatus ? 'animate-spin' : ''}`} />
                        <span>{call.callStatus ? formatDuration(call.startedAt) : 'Not called yet'}</span>
                      </div>
                    </div>

                    {/* Middle Row: Phone & Amount */}
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-blue-100/80">
                      <div>
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">
                          Phone Number
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {call.phone}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block uppercase font-bold">
                          Order Amount
                        </span>
                        <span className="font-sans font-black text-[#008080]">
                          ৳{call.amount.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Status note */}
                    <div className="p-2 rounded-xl bg-white border border-blue-100 text-[11px] text-blue-900 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Radio className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
                        {call.callStatus ? 'Call in progress. Waiting for the customer to press a key.' : 'Call the customer, then record the answer.'}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-slate-400">
                        Calls made: {call.attempts}
                      </span>
                    </div>

                    {/* ACTION BUTTONS (CONFIRMED, CANCELLED, NO ANSWER, RETRY CALL) */}
                    {canEdit && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleManualConfirm(call.orderId)}
                          disabled={actionLoadingId === call.orderId}
                          className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                          title="Manually Confirm this order immediately"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Confirmed</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleManualCancel(call.orderId)}
                          disabled={actionLoadingId === call.orderId}
                          className="py-2 px-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                          title="Manually Cancel this order"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span>Cancelled</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleManualUnanswered(call.orderId)}
                          disabled={actionLoadingId === call.orderId}
                          className="py-2 px-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                          title="Mark Customer Unanswered / Busy (moves to Failed Calls and frees slot)"
                        >
                          <PhoneMissed className="w-3.5 h-3.5 shrink-0" />
                          <span>No Answer</span>
                        </button>

                        {canCall && (
                          <button
                            type="button"
                            onClick={() => handleCallCustomer(call.orderId)}
                            disabled={actionLoadingId === call.orderId || Boolean(call.callStatus)}
                            className="py-2 px-2 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl text-[11px] flex items-center justify-center gap-1 shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                          >
                            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                            <span>Call</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION B: CALL QUEUE PANEL (In Queue waiting line) */}
      {(activeTab === 'all' || activeTab === 'queue') && (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border-b border-amber-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                Call Queue ({filteredQueue.length} Waiting in Line)
              </h3>
            </div>
            <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md font-mono">
              Oldest order first
            </span>
          </div>

          <div className="p-4">
            {filteredQueue.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <Clock className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-xs font-semibold">Queue is currently clear.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  New orders wait here in the order they were placed.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Queue #</th>
                      <th className="py-2.5 px-3">Order ID & Total</th>
                      <th className="py-2.5 px-3">Customer Phone</th>
                      <th className="py-2.5 px-3">Enqueued At</th>
                      <th className="py-2.5 px-3 text-right">Manual Action Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedQueue.map((item) => (
                      <tr key={item.orderId} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-amber-100 text-amber-900 font-mono font-black text-xs border border-amber-300">
                            #{item.queuePosition}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold">
                          <div className="text-slate-900">{item.orderId}</div>
                          <div className="text-[#008080] font-sans font-extrabold text-[11px]">
                            ৳{item.amount.toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{item.customerName}</div>
                          <div className="font-mono text-slate-500 text-[11px]">{item.phone}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                          {new Date(item.enqueuedAt).toLocaleTimeString()}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canEdit ? (
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleManualConfirm(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50"
                                title="Confirm order immediately"
                              >
                                Confirmed
                              </button>
                              <button
                                type="button"
                                onClick={() => handleManualCancel(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50"
                                title="Cancel order"
                              >
                                Cancelled
                              </button>
                              {canCall && (
                                <button
                                  type="button"
                                  onClick={() => handleCallCustomer(item.orderId)}
                                  disabled={actionLoadingId === item.orderId}
                                  className="px-2.5 py-1 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50"
                                >
                                  Call
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">View Only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <PaginationControl
            page={queuePagination.page}
            pageSize={queuePagination.pageSize}
            totalItems={queuePagination.totalItems}
            totalPages={queuePagination.totalPages}
            onPageChange={queuePagination.setPage}
            onPageSizeChange={queuePagination.setPageSize}
            itemLabel="queued calls"
            hideWhenEmpty
          />
        </div>
      )}

      {/* SECTION C: FAILED / UNANSWERED / BUSY CALLS PANEL */}
      {(activeTab === 'all' || activeTab === 'failed') && (
        <div className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-rose-500/10 to-red-500/10 border-b border-rose-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <PhoneMissed className="w-4 h-4 text-rose-600" />
                Failed Calls & Unanswered ({filteredFailed.length})
              </h3>
            </div>
            <span className="text-[11px] font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded-md font-mono">
              Needs another call
            </span>
          </div>

          <div className="p-4">
            {filteredFailed.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400" />
                <p className="text-xs font-semibold text-slate-600">No failed calls.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Unanswered calls appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Order ID</th>
                      <th className="py-2.5 px-3">Customer Phone</th>
                      <th className="py-2.5 px-3">Failure Reason / State</th>
                      <th className="py-2.5 px-3">Attempts & Timer</th>
                      <th className="py-2.5 px-3 text-right">Manual Action Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedFailed.map((item) => (
                      <tr key={item.orderId} className="hover:bg-rose-50/40 transition-colors">
                        <td className="py-3 px-3 font-mono font-bold">
                          <div className="text-slate-900">{item.orderId}</div>
                          <div className="text-[#008080] font-sans font-extrabold text-[11px]">
                            ৳{item.amount.toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{item.customerName}</div>
                          <div className="font-mono text-slate-500 text-[11px]">{item.phone}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              item.ivr_status === 'manual_review_needed'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 font-black animate-pulse'
                                : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {item.ivr_status.replace(/_/g, ' ').toUpperCase()}
                          </span>
                          {item.notes && (
                            <p className="text-[10px] text-slate-500 mt-0.5 max-w-xs truncate">
                              {item.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px]">
                          <div className="text-slate-700 font-bold">
                            Calls made: {item.attempts}
                          </div>
                          {item.nextRetryAt && (
                            <div className="text-amber-700 text-[10px] font-bold">
                              Next: {new Date(item.nextRetryAt).toLocaleTimeString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canEdit ? (
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleManualConfirm(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50"
                                title="Manually confirm order"
                              >
                                Confirmed
                              </button>
                              <button
                                type="button"
                                onClick={() => handleManualCancel(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50"
                                title="Cancel order"
                              >
                                Cancelled
                              </button>
                              <button
                                type="button"
                                onClick={() => (canCall ? handleCallCustomer(item.orderId) : handleManualRetry(item.orderId))}
                                disabled={actionLoadingId === item.orderId}
                                className="px-2.5 py-1 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50 flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>{canCall ? 'Call again' : 'Back to list'}</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">View Only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <PaginationControl
            page={failedPagination.page}
            pageSize={failedPagination.pageSize}
            totalItems={failedPagination.totalItems}
            totalPages={failedPagination.totalPages}
            onPageChange={failedPagination.setPage}
            onPageSizeChange={failedPagination.setPageSize}
            itemLabel="failed calls"
            hideWhenEmpty
          />
        </div>
      )}

      {/* SECTION D: RECENTLY CONFIRMED CALLS */}
      {(activeTab === 'all' || activeTab === 'confirmed') && filteredConfirmed.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Confirmed Orders Log ({filteredConfirmed.length})
            </h3>
            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-mono">
              Confirmed by phone or by staff
            </span>
          </div>

          <div className="p-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider">
                <tr>
                  <th className="py-2 px-3">Order ID</th>
                  <th className="py-2 px-3">Customer & Phone</th>
                  <th className="py-2 px-3">Amount</th>
                  <th className="py-2 px-3">Verification Details</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedConfirmed.map((item) => (
                  <tr key={item.orderId} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      {item.orderId}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{item.customerName}</div>
                      <div className="font-mono text-slate-400 text-[11px]">{item.phone}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#008080]">
                      ৳{item.amount.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                      {item.notes || '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        CONFIRMED
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControl
            page={confirmedPagination.page}
            pageSize={confirmedPagination.pageSize}
            totalItems={confirmedPagination.totalItems}
            totalPages={confirmedPagination.totalPages}
            onPageChange={confirmedPagination.setPage}
            onPageSizeChange={confirmedPagination.setPageSize}
            itemLabel="confirmed calls"
            hideWhenEmpty
          />
        </div>
      )}
    </div>
  );
};
