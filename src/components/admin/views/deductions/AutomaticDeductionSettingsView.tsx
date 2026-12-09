import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Edit3,
  Power,
  Trash2,
  Clock,
  Play,
  PauseCircle,
  PlayCircle,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  deductionApi,
  AutomaticDeductionSettingDto,
  DeductionScheduleDto,
} from '../../../../services/deductionApi';
import { useAuth } from '../../../../context/AuthContext';
import { hasDeductionPermission } from '../../../../utils/rbacCatalog';

interface AutomaticDeductionSettingsViewProps {
  onShowToast: (msg: string) => void;
}

const formatBDT = (amount: number | undefined | null) =>
  `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const AutomaticDeductionSettingsView: React.FC<AutomaticDeductionSettingsViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canCreate = hasDeductionPermission(user, 'deduction:auto_settings:create');
  const canEdit = hasDeductionPermission(user, 'deduction:auto_settings:edit');
  const canToggle = hasDeductionPermission(user, 'deduction:auto_settings:toggle');

  const [activeTab, setActiveTab] = useState<'rules' | 'schedules'>('rules');
  const [settings, setSettings] = useState<AutomaticDeductionSettingDto[]>([]);
  const [schedules, setSchedules] = useState<DeductionScheduleDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingQueue, setProcessingQueue] = useState(false);

  // Rule Editor Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AutomaticDeductionSettingDto | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [durationValue, setDurationValue] = useState('30');
  const [durationUnit, setDurationUnit] = useState<'days' | 'weeks' | 'months'>('days');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AutomaticDeductionSettingDto | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deductionApi.getSettings();
      if (res.success) {
        setSettings(Array.isArray(res.settings) ? res.settings : []);
        setSchedules(Array.isArray(res.schedules) ? res.schedules : []);
      } else {
        onShowToast(res.error || 'Failed to load automatic deduction settings.');
      }
    } catch {
      onShowToast('Failed to load automatic deduction settings.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingRule(null);
    setName('');
    setAmount('');
    setDurationValue('30');
    setDurationUnit('days');
    setReason('');
    setModalOpen(true);
  };

  const openEditModal = (rule: AutomaticDeductionSettingDto) => {
    setEditingRule(rule);
    setName(rule.name);
    setAmount(String(rule.amount));
    setDurationValue(String(rule.duration_value));
    setDurationUnit(rule.duration_unit);
    setReason(rule.reason);
    setModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    const numericDuration = Number(durationValue);

    if (!name.trim()) {
      onShowToast('Setting Name is required.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onShowToast('Fixed Deduction Amount must be greater than ৳0.');
      return;
    }
    if (!Number.isInteger(numericDuration) || numericDuration < 1) {
      onShowToast('Time duration must be at least 1.');
      return;
    }
    if (!reason.trim()) {
      onShowToast('Deduction reason is mandatory.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        trigger_type: 'order_confirmed',
        duration_value: numericDuration,
        duration_unit: durationUnit,
        amount: numericAmount,
        reason: reason.trim(),
      };
      const res = editingRule
        ? await deductionApi.updateSetting(editingRule.id, payload)
        : await deductionApi.createSetting(payload);

      if (res.success) {
        onShowToast(editingRule ? 'Automatic deduction rule updated.' : 'Automatic deduction rule created.');
        setModalOpen(false);
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to save rule.');
      }
    } catch {
      onShowToast('Failed to save automatic deduction rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rule: AutomaticDeductionSettingDto) => {
    if (!canToggle) return;
    try {
      const res = await deductionApi.toggleSetting(rule.id, !rule.is_active);
      if (res.success) {
        onShowToast(`Rule "${rule.name}" ${!rule.is_active ? 'enabled' : 'disabled'}.`);
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to toggle rule.');
      }
    } catch {
      onShowToast('Failed to update rule status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await deductionApi.deleteSetting(deleteTarget.id);
      if (res.success) {
        onShowToast(`Rule "${deleteTarget.name}" removed.`);
        setDeleteTarget(null);
        await loadData();
      } else {
        onShowToast(res.error || 'Cannot delete rule.');
      }
    } catch {
      onShowToast('Failed to delete rule.');
    }
  };

  const handleToggleScheduleHold = async (sched: DeductionScheduleDto) => {
    if (!canEdit) return;
    try {
      const res = await deductionApi.toggleScheduleHold(
        sched.id,
        !sched.is_held,
        !sched.is_held ? 'Placed on administrative hold' : 'Hold released by admin'
      );
      if (res.success) {
        onShowToast(sched.is_held ? 'Schedule hold released.' : 'Schedule placed on hold.');
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to update schedule hold.');
      }
    } catch {
      onShowToast('Failed to update schedule hold.');
    }
  };

  const handleRunQueueNow = async () => {
    setProcessingQueue(true);
    try {
      const res = await deductionApi.processQueueNow();
      if (res.success) {
        onShowToast(
          `Queue check finished: ${res.executedCount || 0} executed, ${res.cancelledCount || 0} cancelled, ${res.skippedCount || 0} skipped.`
        );
        await loadData();
      } else {
        onShowToast(res.error || 'Failed to process scheduled queue.');
      }
    } catch {
      onShowToast('Failed to process scheduled queue.');
    } finally {
      setProcessingQueue(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Automatic Deduction Settings
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Universal rules applied equally to all seller business types. Background scheduler scans every 15 minutes with duplicate protection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(canEdit || canToggle) && (
            <button
              type="button"
              onClick={handleRunQueueNow}
              disabled={processingQueue}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#008080]" />
              {processingQueue ? 'Scanning Queue...' : 'Process Due Schedules Now'}
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              New Deduction Rule
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'rules'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Configured Rules ({settings.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('schedules')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'schedules'
              ? 'border-[#008080] text-[#008080]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Scheduled Execution Queue ({schedules.filter((s) => s.status === 'pending').length} Pending)
        </button>
      </div>

      {activeTab === 'rules' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Setting Name</th>
                  <th className="px-4 py-3 font-bold">Trigger Event</th>
                  <th className="px-4 py-3 font-bold">Duration</th>
                  <th className="px-4 py-3 font-bold text-right">Fixed Amount</th>
                  <th className="px-4 py-3 font-bold">Deduction Reason</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      Loading automatic deduction settings...
                    </td>
                  </tr>
                ) : settings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No automatic deduction rules configured yet.
                    </td>
                  </tr>
                ) : (
                  settings.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{rule.name}</p>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">Order Confirmed</td>
                      <td className="px-4 py-3 font-mono text-slate-800">
                        {rule.duration_value} {rule.duration_unit}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatBDT(rule.amount)}
                      </td>
                      <td className="px-4 py-3 max-w-xs text-slate-600">{rule.reason}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {rule.is_active ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Enabled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                            Disabled
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canToggle && (
                            <button
                              type="button"
                              onClick={() => handleToggleRule(rule)}
                              title={rule.is_active ? 'Disable rule' : 'Enable rule'}
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                rule.is_active
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(rule)}
                                title="Edit rule"
                                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rule)}
                                title="Delete rule"
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'schedules' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <p className="text-xs text-slate-600">
              Pending schedules automatically cancel if the related order reaches Shipped status (permanently exempt) or is cancelled/rejected before execution.
            </p>
            <button
              type="button"
              onClick={loadData}
              className="text-xs font-semibold text-[#008080] flex items-center gap-1 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">Order / Rule</th>
                  <th className="px-4 py-3 font-bold">Seller</th>
                  <th className="px-4 py-3 font-bold">Trigger Time</th>
                  <th className="px-4 py-3 font-bold">Scheduled For</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Hold Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No scheduled automatic deductions recorded yet.
                    </td>
                  </tr>
                ) : (
                  schedules.map((sc) => (
                    <tr key={sc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-mono font-bold text-slate-800">#{sc.order_id}</p>
                        <p className="text-[11px] text-slate-500">{sc.setting_name}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{sc.seller_name}</td>
                      <td className="px-4 py-3 text-[11px] text-slate-500">
                        {new Date(sc.trigger_time).toLocaleString('en-GB')}
                      </td>
                      <td className="px-4 py-3 text-[11px] font-mono text-slate-700">
                        {new Date(sc.scheduled_execution_time).toLocaleString('en-GB')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatBDT(sc.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="capitalize font-semibold text-slate-700">{sc.status}</span>
                        {sc.is_held && (
                          <span className="ml-1.5 text-[10px] font-bold text-amber-700">(Held)</span>
                        )}
                        {sc.cancellation_reason && (
                          <p className="text-[10px] text-slate-500">{sc.cancellation_reason}</p>
                        )}
                        {sc.last_error && (
                          <p className="text-[10px] text-rose-600">{sc.last_error}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {sc.status === 'pending' && canEdit ? (
                          <button
                            type="button"
                            onClick={() => handleToggleScheduleHold(sc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            {sc.is_held ? (
                              <>
                                <PlayCircle className="w-3.5 h-3.5 text-emerald-600" /> Release
                              </>
                            ) : (
                              <>
                                <PauseCircle className="w-3.5 h-3.5 text-amber-600" /> Hold
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Rule Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#008080]" />
                <h3 className="text-sm font-bold text-slate-900">
                  {editingRule ? 'Edit Automatic Deduction Rule' : 'Create Automatic Deduction Rule'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Setting Name *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., 30-Day Order Confirmation Fee"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fixed Amount (BDT) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="200"
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Trigger Event</label>
                  <input
                    type="text"
                    value="Order Confirmed"
                    readOnly
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Time Duration *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={durationValue}
                    onChange={(e) => setDurationValue(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono focus:outline-none focus:border-[#008080]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit *</label>
                  <select
                    value={durationUnit}
                    onChange={(e) => setDurationUnit(e.target.value as 'days' | 'weeks' | 'months')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
                  >
                    <option value="days">Days</option>
                    <option value="weeks">Weeks</option>
                    <option value="months">Months</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Deduction Reason *</label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe why this automatic deduction applies..."
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-bold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-sm font-bold text-slate-900">Remove Automatic Rule</h3>
            </div>
            <p className="text-xs text-slate-600">
              Are you sure you want to delete <span className="font-bold text-slate-900">{deleteTarget.name}</span>? Rules that already have scheduled or executed deductions cannot be deleted and should be disabled instead.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Delete Rule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
