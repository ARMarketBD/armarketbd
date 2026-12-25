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
import { Button } from '../../../ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../../ui/table';
import { Input } from '../../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../../ui/native-select';
import { Textarea } from '../../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../../ui/dialog';
import { Card } from '../../../ui/card';
import { Label } from '../../../ui/label';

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
          <h2 className="text-xl font-bold text-foreground tracking-tight">
            Automatic Deduction Settings
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Universal rules applied equally to all seller business types. Background scheduler scans every 15 minutes with duplicate protection.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(canEdit || canToggle) && (
            <Button
              type="button"
              onClick={handleRunQueueNow}
              disabled={processingQueue}
              variant="outline"
            >
              <Play data-icon="inline-start" />
              {processingQueue ? 'Scanning Queue...' : 'Process Due Schedules Now'}
            </Button>
          )}
          {canCreate && (
            <Button
              type="button"
              onClick={openCreateModal}
            >
              <Plus data-icon="inline-start" />
              New Deduction Rule
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border">
        <Button
          type="button"
          onClick={() => setActiveTab('rules')}
          variant={activeTab === 'rules' ? 'outline' : 'ghost'} size="lg"
        >
          Configured Rules ({settings.length})
        </Button>
        <Button
          type="button"
          onClick={() => setActiveTab('schedules')}
          variant={activeTab === 'schedules' ? 'outline' : 'ghost'} size="lg"
        >
          Scheduled Execution Queue ({schedules.filter((s) => s.status === 'pending').length} Pending)
        </Button>
      </div>

      {activeTab === 'rules' && (
        <Card className="block overflow-hidden gap-0 py-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Setting Name</TableHead>
                  <TableHead>Trigger Event</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead className="text-right">Fixed Amount</TableHead>
                  <TableHead>Deduction Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      Loading automatic deduction settings...
                    </TableCell>
                  </TableRow>
                ) : settings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      No automatic deduction rules configured yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  settings.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="whitespace-normal">
                        <p className="font-bold text-foreground">{rule.name}</p>
                      </TableCell>
                      <TableCell className="font-medium text-foreground whitespace-normal">Order Confirmed</TableCell>
                      <TableCell className="font-mono text-foreground whitespace-normal">
                        {rule.duration_value} {rule.duration_unit}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums font-bold text-foreground whitespace-normal">
                        {formatBDT(rule.amount)}
                      </TableCell>
                      <TableCell className="max-w-xs text-muted-foreground whitespace-normal">{rule.reason}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {rule.is_active ? (
                          <span className="inline-flex items-center gap-1 text-success font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Enabled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-muted-foreground font-semibold">
                            Disabled
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canToggle && (
                            <Button
                              type="button"
                              onClick={() => handleToggleRule(rule)}
                              title={rule.is_active ? 'Disable rule' : 'Enable rule'}
                              variant="outline" size="icon-sm"
                            >
                              <Power />
                            </Button>
                          )}
                          {canEdit && (
                            <>
                              <Button
                                type="button"
                                onClick={() => openEditModal(rule)}
                                title="Edit rule"
                                variant="outline" size="icon-sm" aria-label="Edit rule"
                              >
                                <Edit3 />
                              </Button>
                              <Button
                                type="button"
                                onClick={() => setDeleteTarget(rule)}
                                title="Delete rule"
                                variant="destructive" size="icon-sm" aria-label="Delete rule"
                              >
                                <Trash2 />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {activeTab === 'schedules' && (
        <Card className="block overflow-hidden gap-0 py-0">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Pending schedules automatically cancel if the related order reaches Shipped status (permanently exempt) or is cancelled/rejected before execution.
            </p>
            <Button
              type="button"
              onClick={loadData}
              variant="link" size="sm"
            >
              <RefreshCw data-icon="inline-start" /> Sync
            </Button>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order / Rule</TableHead>
                  <TableHead>Seller</TableHead>
                  <TableHead>Trigger Time</TableHead>
                  <TableHead>Scheduled For</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Hold Control</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground whitespace-normal">
                      No scheduled automatic deductions recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  schedules.map((sc) => (
                    <TableRow key={sc.id}>
                      <TableCell className="whitespace-normal">
                        <p className="font-mono font-bold text-foreground">#{sc.order_id}</p>
                        <p className="text-2xs text-muted-foreground">{sc.setting_name}</p>
                      </TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-normal">{sc.seller_name}</TableCell>
                      <TableCell className="text-muted-foreground whitespace-normal">
                        {new Date(sc.trigger_time).toLocaleString('en-GB')}
                      </TableCell>
                      <TableCell className="font-mono text-foreground whitespace-normal">
                        {new Date(sc.scheduled_execution_time).toLocaleString('en-GB')}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums font-bold text-foreground whitespace-normal">
                        {formatBDT(sc.amount)}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="capitalize font-semibold text-foreground">{sc.status}</span>
                        {sc.is_held && (
                          <span className="ml-1.5 text-2xs font-bold text-warning">(Held)</span>
                        )}
                        {sc.cancellation_reason && (
                          <p className="text-2xs text-muted-foreground">{sc.cancellation_reason}</p>
                        )}
                        {sc.last_error && (
                          <p className="text-2xs text-destructive">{sc.last_error}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-normal">
                        {sc.status === 'pending' && canEdit ? (
                          <Button
                            type="button"
                            onClick={() => handleToggleScheduleHold(sc)}
 aria-label={sc.is_held ? 'Resume' : 'Hold'}
                            variant="outline" size="xs"
                          >
                            {sc.is_held ? (
                              <>
                                <PlayCircle className="w-3.5 h-3.5 text-success" /> Release
                              </>
                            ) : (
                              <>
                                <PauseCircle className="w-3.5 h-3.5 text-warning" /> Hold
                              </>
                            )}
                          </Button>
                        ) : (
                          <span className="text-2xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Create / Edit Rule Modal */}
      {modalOpen && (
        <Dialog open onOpenChange={(open) => !open && setModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" />
                <DialogTitle className="text-sm font-bold text-foreground">
                  {editingRule ? 'Edit Automatic Deduction Rule' : 'Create Automatic Deduction Rule'}
                </DialogTitle>
              </div>
              <Button aria-label="Close"
                type="button"
                onClick={() => setModalOpen(false)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <form onSubmit={handleSaveRule} className="p-6 space-y-4 text-xs">
              <div>
                <Label htmlFor="automatic-deduction-settings-setting-name" className="block font-bold text-foreground mb-1">Setting Name *</Label>
                <Input id="automatic-deduction-settings-setting-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., 30-Day Order Confirmation Fee"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="automatic-deduction-settings-fixed-amount-bdt" className="block font-bold text-foreground mb-1">Fixed Amount (BDT) *</Label>
                  <Input id="automatic-deduction-settings-fixed-amount-bdt"
                    type="number"
                    min="1"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="200"
                    required
                    className="font-mono"
                  />
                </div>
                <div>
                  <Label htmlFor="automatic-deduction-settings-trigger-event" className="block font-bold text-foreground mb-1">Trigger Event</Label>
                  <Input id="automatic-deduction-settings-trigger-event"
                    type="text"
                    value="Order Confirmed"
                    readOnly
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="automatic-deduction-settings-time-duration" className="block font-bold text-foreground mb-1">Time Duration *</Label>
                  <Input id="automatic-deduction-settings-time-duration"
                    type="number"
                    min="1"
                    step="1"
                    value={durationValue}
                    onChange={(e) => setDurationValue(e.target.value)}
                    required
                    className="font-mono"
                  />
                </div>
                <div>
                  <Label htmlFor="automatic-deduction-settings-unit" className="block font-bold text-foreground mb-1">Unit *</Label>
                  <NativeSelect id="automatic-deduction-settings-unit"
                    value={durationUnit}
                    onChange={(e) => setDurationUnit(e.target.value as 'days' | 'weeks' | 'months')}
                    className="w-full"
                  >
                    <NativeSelectOption value="days">Days</NativeSelectOption>
                    <NativeSelectOption value="weeks">Weeks</NativeSelectOption>
                    <NativeSelectOption value="months">Months</NativeSelectOption>
                  </NativeSelect>
                </div>
              </div>

              <div>
                <label className="block font-bold text-foreground mb-1">Deduction Reason *</label>
                <Textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe why this automatic deduction applies..."
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Rule'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Dialog open onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="flex items-center gap-2.5 text-destructive">
              <AlertTriangle className="w-5 h-5" />
              <DialogTitle className="text-sm font-bold text-foreground">Remove Automatic Rule</DialogTitle>
            </div>
            <p className="text-xs text-muted-foreground">
              Are you sure you want to delete <span className="font-bold text-foreground">{deleteTarget.name}</span>? Rules that already have scheduled or executed deductions cannot be deleted and should be disabled instead.
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setDeleteTarget(null)}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirmDelete}
                variant="destructive"
              >
                Delete Rule
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
