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
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';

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
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary bg-primary/8 px-2 py-0.5 rounded">
              Marketplace & E-commerce
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-success bg-success/8 px-2.5 py-0.5 rounded-full border border-success/30">
              <span className="w-2 h-2 rounded-full bg-success animate-ping"></span>
              Updates automatically
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <Radio className="w-5 h-5 text-primary" />
            Confirmation Calls
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Call customers to confirm new orders, then record the answer.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            type="button"
            onClick={() => fetchLiveMonitor(false)}
            variant="secondary"
            title="Refresh Live Call Monitor"
          >
            <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
            <span>Sync Live</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Metric Statistics Cards (5 Cards Grid) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Active Calls */}
        <div className="bg-card rounded-2xl p-4 border border-info/30 shadow-xs relative overflow-hidden bg-gradient-to-br from-card to-info/5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-info">
              Call Now
            </span>
            <div className="p-2 rounded-xl bg-info/14 text-info">
              <PhoneOutgoing className="w-4 h-4 animate-bounce" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground font-mono">
              {stats.activeCount}
            </span>
            {stats.activeCount > 0 && (
              <span className="text-[10px] font-extrabold text-info bg-info/14 px-1.5 py-0.2 rounded-full animate-pulse">
                First in line
              </span>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Oldest orders</p>
        </div>

        {/* Card 2: In Call Queue */}
        <div className="bg-card rounded-2xl p-4 border border-warning/30 shadow-xs relative overflow-hidden bg-gradient-to-br from-card to-warning/5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-warning">
              Call Queue
            </span>
            <div className="p-2 rounded-xl bg-warning/14 text-warning">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground font-mono">
              {stats.queuedCount}
            </span>
            <span className="text-[10px] font-bold text-warning bg-warning/14 px-1.5 py-0.2 rounded-full">
              In Waiting Line
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Waiting for a call</p>
        </div>

        {/* Card 3: Failed / Dropped */}
        <div className="bg-card rounded-2xl p-4 border border-destructive/30 shadow-xs relative overflow-hidden bg-gradient-to-br from-card to-destructive/5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-destructive">
              Failed / Busy
            </span>
            <div className="p-2 rounded-xl bg-destructive/14 text-destructive">
              <PhoneMissed className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground font-mono">
              {stats.failedCount}
            </span>
            {stats.failedCount > 0 && (
              <span className="text-[10px] font-bold text-destructive bg-destructive/14 px-1.5 py-0.2 rounded-full">
                Attention
              </span>
            )}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Call again or review</p>
        </div>

        {/* Card 4: Confirmed Calls */}
        <div className="bg-card rounded-2xl p-4 border border-success/30 shadow-xs relative overflow-hidden bg-gradient-to-br from-card to-success/5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-success">
              Confirmed
            </span>
            <div className="p-2 rounded-xl bg-success/14 text-success">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground font-mono">
              {stats.confirmedCount}
            </span>
            <span className="text-[10px] font-bold text-success bg-success/14 px-1.5 py-0.2 rounded-full">
              Orders
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">By phone or by staff</p>
        </div>

        {/* Card 5: PBX Line Trunk Capacity */}
        <div className="bg-card rounded-2xl p-4 border border-primary/30 shadow-xs relative overflow-hidden bg-gradient-to-br from-card to-primary/5 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Call Now Places
            </span>
            <div className="p-2 rounded-xl bg-primary/14 text-primary">
              <Server className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-foreground font-mono">
              {stats.activeCount}/{stats.totalChannels}
            </span>
            <span className="text-[10px] font-bold text-primary bg-primary/14 px-1.5 py-0.2 rounded-full">
              {stats.availableChannels} Free
            </span>
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Orders shown to staff at once</p>
        </div>
      </div>

      {/* 3. Filter Navigation Tabs & Real-Time Search Bar */}
      <div className="bg-card rounded-2xl p-4 border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {[
            { key: 'all', label: 'All Sessions', count: activeCalls.length + queuedCalls.length + failedCalls.length },
            { key: 'active', label: 'Call Now', count: activeCalls.length, color: 'text-info' },
            { key: 'queue', label: 'Call Queue', count: queuedCalls.length, color: 'text-warning' },
            { key: 'failed', label: 'Failed / Dropped', count: failedCalls.length, color: 'text-destructive' },
            { key: 'confirmed', label: 'Confirmed', count: confirmedCalls.length, color: 'text-success' },
            { key: 'history', label: 'Call History', count: null },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as TabType)}
                variant={isActive ? 'default' : 'ghost'}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                <span
                  className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-accent text-muted-foreground'
                  }`}
                >
                  {tab.count}
                </span>
                )}
              </Button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order ID, Phone or Name..."
            className="pl-9"
          />
          {searchQuery && (
            <Button
              type="button"
              onClick={() => setSearchQuery('')}
              variant="ghost" size="sm" className="absolute right-2.5 top-2"
            >
              ✕
            </Button>
          )}
        </div>
      </div>

      {/* 4. MAIN PANELS ACCORDING TO USER REQUIREMENTS */}

      {activeTab === 'history' && <CallHistory search={searchQuery} />}

      {/* SECTION A: ACTIVE CALLS PANEL (Always highlighted when present) */}
      {(activeTab === 'all' || activeTab === 'active') && (
        <div className="bg-card rounded-2xl border border-info/30 shadow-xs overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-info/10 to-primary/10 border-b border-info/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-info animate-ping"></span>
              <h3 className="text-sm font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-info" />
                Call These Customers Now ({filteredActive.length})
              </h3>
            </div>
            <span className="text-[11px] font-bold text-info bg-info/14 px-2 py-0.5 rounded-md font-mono">
              {canCall ? 'Calling provider ready' : 'Call from your own phone'}
            </span>
          </div>

          <div className="p-4">
            {filteredActive.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <PhoneCall className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-xs font-semibold">No customers to call right now.</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  New orders appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredActive.map((call) => (
                  <div
                    key={call.orderId}
                    className="p-4 rounded-2xl border-2 border-info/30 bg-info/4 hover:border-info/30 transition-all shadow-xs space-y-3"
                  >
                    {/* Top Row: Order ID, Trunk & Live Duration */}
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-sm text-foreground">
                            {call.orderId}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground font-medium">
                          {call.customerName}
                        </span>
                      </div>

                      {/* Live Timer Running */}
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-info text-info-foreground font-mono text-xs font-bold shadow-2xs">
                        <Activity className={`w-3.5 h-3.5 ${call.callStatus ? 'animate-spin' : ''}`} />
                        <span>{call.callStatus ? formatDuration(call.startedAt) : 'Not called yet'}</span>
                      </div>
                    </div>

                    {/* Middle Row: Phone & Amount */}
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-info/20">
                      <div>
                        <span className="text-[10px] text-muted-foreground block uppercase font-bold">
                          Phone Number
                        </span>
                        <span className="font-mono font-bold text-foreground">
                          {call.phone}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-muted-foreground block uppercase font-bold">
                          Order Amount
                        </span>
                        <span className="font-sans font-black text-primary">
                          ৳{call.amount.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Status note */}
                    <div className="p-2 rounded-xl bg-card border border-info/20 text-[11px] text-info flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-medium">
                        <Radio className="w-3.5 h-3.5 text-info animate-pulse" />
                        {call.callStatus ? 'Call in progress. Waiting for the customer to press a key.' : 'Call the customer, then record the answer.'}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-muted-foreground">
                        Calls made: {call.attempts}
                      </span>
                    </div>

                    {/* ACTION BUTTONS (CONFIRMED, CANCELLED, NO ANSWER, RETRY CALL) */}
                    {canEdit && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                        <Button
                          type="button"
                          onClick={() => handleManualConfirm(call.orderId)}
                          disabled={actionLoadingId === call.orderId}
                          title="Manually Confirm this order immediately"
                        >
                          <Check data-icon="inline-start" />
                          <span>Confirmed</span>
                        </Button>

                        <Button
                          type="button"
                          onClick={() => handleManualCancel(call.orderId)}
                          disabled={actionLoadingId === call.orderId}
                          variant="destructive"
                          title="Manually Cancel this order"
                        >
                          <X data-icon="inline-start" />
                          <span>Cancelled</span>
                        </Button>

                        <Button
                          type="button"
                          onClick={() => handleManualUnanswered(call.orderId)}
                          disabled={actionLoadingId === call.orderId}
                          title="Mark Customer Unanswered / Busy (moves to Failed Calls and frees slot)"
                        >
                          <PhoneMissed data-icon="inline-start" />
                          <span>No Answer</span>
                        </Button>

                        {canCall && (
                          <Button
                            type="button"
                            onClick={() => handleCallCustomer(call.orderId)}
                            disabled={actionLoadingId === call.orderId || Boolean(call.callStatus)}
                          >
                            <PhoneCall data-icon="inline-start" />
                            <span>Call</span>
                          </Button>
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
        <div className="bg-card rounded-2xl border border-warning/30 shadow-xs overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-warning/10 to-warning/10 border-b border-warning/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-warning"></span>
              <h3 className="text-sm font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-warning" />
                Call Queue ({filteredQueue.length} Waiting in Line)
              </h3>
            </div>
            <span className="text-[11px] font-bold text-warning bg-warning/14 px-2 py-0.5 rounded-md font-mono">
              Oldest order first
            </span>
          </div>

          <div className="p-4">
            {filteredQueue.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <Clock className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-xs font-semibold">Queue is currently clear.</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  New orders wait here in the order they were placed.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Queue #</TableHead>
                      <TableHead>Order ID & Total</TableHead>
                      <TableHead>Customer Phone</TableHead>
                      <TableHead>Enqueued At</TableHead>
                      <TableHead className="text-right">Manual Action Controls</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedQueue.map((item) => (
                      <TableRow key={item.orderId}>
                        <TableCell className="whitespace-normal">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-warning/14 text-warning font-mono font-black text-xs border border-warning/30">
                            #{item.queuePosition}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono font-bold whitespace-normal">
                          <div className="text-foreground">{item.orderId}</div>
                          <div className="text-primary font-sans font-extrabold text-[11px]">
                            ৳{item.amount.toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <div className="font-semibold text-foreground">{item.customerName}</div>
                          <div className="font-mono text-muted-foreground text-[11px]">{item.phone}</div>
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono whitespace-normal">
                          {new Date(item.enqueuedAt).toLocaleTimeString()}
                        </TableCell>
                        <TableCell className="text-right whitespace-normal">
                          {canEdit ? (
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <Button
                                type="button"
                                onClick={() => handleManualConfirm(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                size="sm"
                                title="Confirm order immediately"
                              >
                                Confirmed
                              </Button>
                              <Button
                                type="button"
                                onClick={() => handleManualCancel(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                variant="destructive" size="sm"
                                title="Cancel order"
                              >
                                Cancelled
                              </Button>
                              {canCall && (
                                <Button
                                  type="button"
                                  onClick={() => handleCallCustomer(item.orderId)}
                                  disabled={actionLoadingId === item.orderId}
                                  size="sm"
                                >
                                  Call
                                </Button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-muted-foreground">View Only</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
        <div className="bg-card rounded-2xl border border-destructive/30 shadow-xs overflow-hidden">
          <div className="p-4 bg-gradient-to-r from-destructive/10 to-destructive/10 border-b border-destructive/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-destructive"></span>
              <h3 className="text-sm font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
                <PhoneMissed className="w-4 h-4 text-destructive" />
                Failed Calls & Unanswered ({filteredFailed.length})
              </h3>
            </div>
            <span className="text-[11px] font-bold text-destructive bg-destructive/14 px-2 py-0.5 rounded-md font-mono">
              Needs another call
            </span>
          </div>

          <div className="p-4">
            {filteredFailed.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-success" />
                <p className="text-xs font-semibold text-muted-foreground">No failed calls.</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Unanswered calls appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Customer Phone</TableHead>
                      <TableHead>Failure Reason / State</TableHead>
                      <TableHead>Attempts & Timer</TableHead>
                      <TableHead className="text-right">Manual Action Controls</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedFailed.map((item) => (
                      <TableRow key={item.orderId}>
                        <TableCell className="font-mono font-bold whitespace-normal">
                          <div className="text-foreground">{item.orderId}</div>
                          <div className="text-primary font-sans font-extrabold text-[11px]">
                            ৳{item.amount.toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <div className="font-semibold text-foreground">{item.customerName}</div>
                          <div className="font-mono text-muted-foreground text-[11px]">{item.phone}</div>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              item.ivr_status === 'manual_review_needed'
                                ? 'bg-warning/14 text-warning border border-warning/30 font-black animate-pulse'
                                : 'bg-destructive/14 text-destructive border border-destructive/30'
                            }`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {item.ivr_status.replace(/_/g, ' ').toUpperCase()}
                          </span>
                          {item.notes && (
                            <p className="text-[10px] text-muted-foreground mt-0.5 max-w-xs truncate">
                              {item.notes}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="font-mono whitespace-normal">
                          <div className="text-foreground font-bold">
                            Calls made: {item.attempts}
                          </div>
                          {item.nextRetryAt && (
                            <div className="text-warning text-[10px] font-bold">
                              Next: {new Date(item.nextRetryAt).toLocaleTimeString()}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-normal">
                          {canEdit ? (
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <Button
                                type="button"
                                onClick={() => handleManualConfirm(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                size="sm"
                                title="Manually confirm order"
                              >
                                Confirmed
                              </Button>
                              <Button
                                type="button"
                                onClick={() => handleManualCancel(item.orderId)}
                                disabled={actionLoadingId === item.orderId}
                                variant="destructive" size="sm"
                                title="Cancel order"
                              >
                                Cancelled
                              </Button>
                              <Button
                                type="button"
                                onClick={() => (canCall ? handleCallCustomer(item.orderId) : handleManualRetry(item.orderId))}
                                disabled={actionLoadingId === item.orderId}
                                size="sm"
                              >
                                <RotateCcw data-icon="inline-start" />
                                <span>{canCall ? 'Call again' : 'Back to list'}</span>
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-muted-foreground">View Only</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
        <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
          <div className="p-4 bg-muted border-b border-border flex items-center justify-between">
            <h3 className="text-sm font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-success" />
              Confirmed Orders Log ({filteredConfirmed.length})
            </h3>
            <span className="text-[11px] font-bold text-success bg-success/8 px-2 py-0.5 rounded-md font-mono">
              Confirmed by phone or by staff
            </span>
          </div>

          <div className="p-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Customer & Phone</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Verification Details</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedConfirmed.map((item) => (
                  <TableRow key={item.orderId}>
                    <TableCell className="font-mono font-bold text-foreground whitespace-normal">
                      {item.orderId}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <div className="font-semibold text-foreground">{item.customerName}</div>
                      <div className="font-mono text-muted-foreground text-[11px]">{item.phone}</div>
                    </TableCell>
                    <TableCell className="font-mono font-bold text-primary whitespace-normal">
                      ৳{item.amount.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-normal">
                      {item.notes || '—'}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-success/8 text-success border border-success/30">
                        <CheckCircle2 className="w-3 h-3" />
                        CONFIRMED
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
