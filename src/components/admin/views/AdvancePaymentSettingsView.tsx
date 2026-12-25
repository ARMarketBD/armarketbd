import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Save,
  ShieldCheck,
  Percent,
  ToggleLeft,
  ToggleRight,
  Smartphone,
  Building,
  Info,
  Zap,
} from 'lucide-react';
import { adminApi, AdvancePaymentSettings } from '../../../services/adminApi';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Textarea } from '../../ui/textarea';

interface AdvancePaymentSettingsViewProps {
  onShowToast: (msg: string) => void;
}

export const AdvancePaymentSettingsView: React.FC<AdvancePaymentSettingsViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'advance-payment-settings', 'edit');
  // Settings State
  const [minAdvancePercent, setMinAdvancePercent] = useState<number>(20);
  const [allowFullPayment, setAllowFullPayment] = useState<boolean>(true);

  // Accounts Info State
  const [bkashNumber, setBkashNumber] = useState('01711-234567');
  const [bkashAccountType, setBkashAccountType] = useState<'Merchant' | 'Personal' | 'Agent'>('Merchant');
  const [nagadNumber, setNagadNumber] = useState('01811-987654');
  const [nagadAccountType, setNagadAccountType] = useState<'Merchant' | 'Personal' | 'Agent'>('Personal');
  const [rocketNumber, setRocketNumber] = useState('01911-554433-8');
  const [rocketAccountType, setRocketAccountType] = useState<'Merchant' | 'Personal' | 'Agent'>('Personal');

  const [bankName, setBankName] = useState('City Bank PLC');
  const [bankAccountName, setBankAccountName] = useState('AR MARKET BD LTD');
  const [bankAccountNumber, setBankAccountNumber] = useState('1102983746001');
  const [bankBranch, setBankBranch] = useState('Gulshan Branch, Dhaka');
  const [bankRoutingNumber, setBankRoutingNumber] = useState('225271890');

  const [instructionsBn, setInstructionsBn] = useState(
    'Complete payment to the designated account number above and enter your sender phone number and TrxID below to confirm your order.'
  );
  const [instructionsEn, setInstructionsEn] = useState(
    'Complete payment to the designated account number above and enter your sender phone number and TrxID below to confirm your order.'
  );

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load Settings from API
  const loadSettings = async () => {
    try {
      setLoading(true);
      const res = await adminApi.getAdvancePaymentSettings();
      if (res.success && res.settings) {
        const s = res.settings;
        if (typeof s.minAdvancePercent === 'number') setMinAdvancePercent(s.minAdvancePercent);
        if (typeof s.allowFullPayment === 'boolean') setAllowFullPayment(s.allowFullPayment);
        if (s.accountsInfo) {
          const acc = s.accountsInfo;
          if (acc.bkashNumber) setBkashNumber(acc.bkashNumber);
          if (acc.bkashAccountType) setBkashAccountType(acc.bkashAccountType as any);
          if (acc.nagadNumber) setNagadNumber(acc.nagadNumber);
          if (acc.nagadAccountType) setNagadAccountType(acc.nagadAccountType as any);
          if (acc.rocketNumber) setRocketNumber(acc.rocketNumber);
          if (acc.rocketAccountType) setRocketAccountType(acc.rocketAccountType as any);
          if (acc.bankName) setBankName(acc.bankName);
          if (acc.bankAccountName) setBankAccountName(acc.bankAccountName);
          if (acc.bankAccountNumber) setBankAccountNumber(acc.bankAccountNumber);
          if (acc.bankBranch) setBankBranch(acc.bankBranch);
          if (acc.bankRoutingNumber) setBankRoutingNumber(acc.bankRoutingNumber);
          if (acc.instructionsBn) setInstructionsBn(acc.instructionsBn);
          if (acc.instructionsEn) setInstructionsEn(acc.instructionsEn);
        }
      }
    } catch {
      // Fallback to initial defaults
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload: AdvancePaymentSettings = {
        minAdvancePercent: Math.min(100, Math.max(1, Number(minAdvancePercent) || 20)),
        allowFullPayment,
        accountsInfo: {
          bkashNumber: bkashNumber.trim(),
          bkashAccountType,
          nagadNumber: nagadNumber.trim(),
          nagadAccountType,
          rocketNumber: rocketNumber.trim(),
          rocketAccountType,
          bankName: bankName.trim(),
          bankAccountName: bankAccountName.trim(),
          bankAccountNumber: bankAccountNumber.trim(),
          bankBranch: bankBranch.trim(),
          bankRoutingNumber: bankRoutingNumber.trim(),
          instructionsBn: instructionsBn.trim(),
          instructionsEn: instructionsEn.trim(),
        },
        updatedAt: new Date().toISOString(),
      };

      const res = await adminApi.saveAdvancePaymentSettings(payload);
      if (res.success) {
        onShowToast('✅ Advance Payment Settings saved successfully!');
      } else {
        onShowToast(res.error || 'Failed to save settings.');
      }
    } catch {
      onShowToast('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary bg-primary/8 px-2 py-0.5 rounded">
              Platform & Financial Settings
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-success bg-success/8 px-2 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span>
              Escrow Protection Active
            </span>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-primary" />
            Advance Payment Settings
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Configure minimum advance percentage (%), allow full payment option, and manage receiver account details for customer checkout escrow deposits.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={saving}
              size="lg"
            >
              <Save data-icon="inline-start" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </Button>
          </div>
        )}
      </div>

      {/* 2. Settings Form */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6 disabled:opacity-80">
        {/* Top 2 Control Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* CONTROL FIELD 1: Minimum Advance Percentage (%) */}
          <div className="bg-card rounded-2xl p-6 border border-border shadow-xs space-y-4">
            <div className="pb-3 border-b border-border flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Percent className="w-4 h-4 text-primary" />
                  Minimum Advance Percentage (%)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Set mandatory minimum percentage deposit calculated dynamically on Grand Total.
                </p>
              </div>
              <span className="text-xs font-mono font-black text-primary bg-primary/8 px-2.5 py-1 rounded-lg border border-primary/30">
                {minAdvancePercent}% Deposit
              </span>
            </div>

            {/* Number Input & Slider */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={minAdvancePercent}
                    onChange={(e) => setMinAdvancePercent(Number(e.target.value) || 20)}
                    className="pr-10"
                    placeholder="e.g. 20"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-muted-foreground font-bold text-xs">
                    %
                  </div>
                </div>

                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={minAdvancePercent}
                  onChange={(e) => setMinAdvancePercent(Number(e.target.value))}
                  className="flex-1 accent-primary cursor-pointer"
                />
              </div>

              {/* Preset Percentage Badges */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[11px] font-bold text-muted-foreground mr-1">Quick Presets:</span>
                {[10, 15, 20, 25, 30, 40, 50, 100].map((val) => (
                  <Button
                    key={val}
                    type="button"
                    onClick={() => setMinAdvancePercent(val)}
                    variant={minAdvancePercent === val ? 'default' : 'secondary'} size="sm"
                  >
                    {val}%
                  </Button>
                ))}
              </div>

              {/* Calculation Preview Example */}
              <div className="p-3 bg-primary/5 rounded-xl border border-primary/30 text-[11px] space-y-1 text-foreground">
                <div className="flex items-center gap-1.5 text-primary font-bold">
                  <Info className="w-3.5 h-3.5" />
                  <span>Dynamic Calculation Preview (Example for ৳10,000 Order Grand Total)</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span>Payable Now ({minAdvancePercent}% Advance Deposit):</span>
                  <strong className="text-primary font-mono">
                    ৳{Math.round((10000 * minAdvancePercent) / 100).toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Remaining Due on Delivery (Pay at Doorstep):</span>
                  <strong className="text-foreground font-mono">
                    ৳{Math.max(0, 10000 - Math.round((10000 * minAdvancePercent) / 100)).toLocaleString()}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* CONTROL FIELD 2: Allow 100% Full Payment Toggle */}
          <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col justify-between">
            <div>
              <div className="pb-3 border-b border-border flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Zap className="w-4 h-4 text-warning fill-current" />
                    Allow 100% Full Payment Toggle
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Enable or disable the customer option to pay the 100% Grand Total upfront during checkout.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => setAllowFullPayment(!allowFullPayment)}
                  variant="ghost" size="icon"
                >
                  {allowFullPayment ? (
                    <ToggleRight />
                  ) : (
                    <ToggleLeft />
                  )}
                </Button>
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted">
                  <span className="text-xs font-bold text-foreground">100% Full Payment Option</span>
                  <span
                    className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                      allowFullPayment
                        ? 'bg-success/14 text-success border border-success/30'
                        : 'bg-destructive/14 text-destructive border border-destructive/30'
                    }`}
                  >
                    {allowFullPayment ? 'ENABLED' : 'DISABLED'}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  {allowFullPayment ? (
                    <span>
                      ✅ <strong>Active:</strong> Customers receive two options at checkout: <strong>Pay {minAdvancePercent}% Advance</strong> or <strong>100% Full Payment</strong> (allowing buyers to pay the full amount upfront with zero due on delivery).
                    </span>
                  ) : (
                    <span>
                      ⚠️ <strong>Disabled:</strong> Customers can only place orders with the mandatory <strong>{minAdvancePercent}% Advance Deposit</strong>, with the remaining balance collected upon delivery.
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-border flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" />
              <span>Advance payment ensures verified order intent and protects logistics fulfillment.</span>
            </div>
          </div>
        </div>

        {/* CONTROL FIELD 3: Advance Payment Accounts Info (Mobile Banking & Traditional Bank) */}
        <div className="bg-card rounded-2xl p-6 border border-border shadow-xs space-y-6">
          <div className="pb-3 border-b border-border flex items-start justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-primary" />
                Advance Payment Accounts Information
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Input your bKash, Nagad, Rocket, and Bank accounts displayed to customers on the checkout page.
              </p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-foreground">
              Displayed in Checkout
            </span>
          </div>

          {/* Mobile Financial Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* bKash Account */}
            <div className="p-4 rounded-xl border-2 border-destructive/30 bg-destructive/4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-destructive">bKash Account Info</span>
                <span className="text-[10px] font-bold bg-destructive/14 text-destructive px-2 py-0.5 rounded">
                  bKash Direct
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">bKash Number</label>
                  <Input
                    type="text"
                    value={bkashNumber}
                    onChange={(e) => setBkashNumber(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">Account Type</label>
                  <NativeSelect
                    value={bkashAccountType}
                    onChange={(e) => setBkashAccountType(e.target.value as any)}
                    className="w-full"
                  >
                    <NativeSelectOption value="Merchant">Merchant (Payment)</NativeSelectOption>
                    <NativeSelectOption value="Personal">Personal (Send Money)</NativeSelectOption>
                    <NativeSelectOption value="Agent">Agent (Cash In)</NativeSelectOption>
                  </NativeSelect>
                </div>
              </div>
            </div>

            {/* Nagad Account */}
            <div className="p-4 rounded-xl border-2 border-warning/30 bg-warning/4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-warning">Nagad Account Info</span>
                <span className="text-[10px] font-bold bg-warning/14 text-warning px-2 py-0.5 rounded">
                  Nagad Gateway
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">Nagad Number</label>
                  <Input
                    type="text"
                    value={nagadNumber}
                    onChange={(e) => setNagadNumber(e.target.value)}
                    placeholder="018XXXXXXXX"
                    className="font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">Account Type</label>
                  <NativeSelect
                    value={nagadAccountType}
                    onChange={(e) => setNagadAccountType(e.target.value as any)}
                    className="w-full"
                  >
                    <NativeSelectOption value="Merchant">Merchant (Payment)</NativeSelectOption>
                    <NativeSelectOption value="Personal">Personal (Send Money)</NativeSelectOption>
                    <NativeSelectOption value="Agent">Agent (Cash In)</NativeSelectOption>
                  </NativeSelect>
                </div>
              </div>
            </div>

            {/* Rocket Account */}
            <div className="p-4 rounded-xl border-2 border-info/30 bg-info/4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-info">Rocket Account Info</span>
                <span className="text-[10px] font-bold bg-info/14 text-info px-2 py-0.5 rounded">
                  DBBL Rocket
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">Rocket Number</label>
                  <Input
                    type="text"
                    value={rocketNumber}
                    onChange={(e) => setRocketNumber(e.target.value)}
                    placeholder="019XXXXXXXX-X"
                    className="font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-foreground mb-1">Account Type</label>
                  <NativeSelect
                    value={rocketAccountType}
                    onChange={(e) => setRocketAccountType(e.target.value as any)}
                    className="w-full"
                  >
                    <NativeSelectOption value="Merchant">Merchant (Payment)</NativeSelectOption>
                    <NativeSelectOption value="Personal">Personal (Send Money)</NativeSelectOption>
                    <NativeSelectOption value="Agent">Agent (Cash In)</NativeSelectOption>
                  </NativeSelect>
                </div>
              </div>
            </div>
          </div>

          {/* Traditional Bank Account Details */}
          <div className="p-4 rounded-xl border border-border bg-muted space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-border">
              <Building className="w-4 h-4 text-primary" />
              <span className="font-extrabold text-xs text-foreground">
                Direct Bank Wire / Online Deposit Account
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-foreground mb-1">Bank Name</label>
                <Input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. City Bank PLC"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-foreground mb-1">Account Holder Name</label>
                <Input
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="e.g. AR MARKET BD LTD"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-foreground mb-1">Account Number</label>
                <Input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="e.g. 1102983746001"
                  className="font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-foreground mb-1">Branch Name</label>
                <Input
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="e.g. Gulshan Branch, Dhaka"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-foreground mb-1">Routing Number</label>
                <Input
                  type="text"
                  value={bankRoutingNumber}
                  onChange={(e) => setBankRoutingNumber(e.target.value)}
                  placeholder="e.g. 225271890"
                  className="font-mono"
                />
              </div>
            </div>
          </div>

          {/* Payment Instructions Fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-foreground mb-1">
                Customer Payment Instructions (Displayed in Checkout)
              </label>
              <Textarea
                rows={3}
                value={instructionsEn}
                onChange={(e) => {
                  setInstructionsEn(e.target.value);
                  setInstructionsBn(e.target.value);
                }}
                placeholder="Complete payment to the designated account number above and enter your sender phone number and TrxID below to confirm your order."
              />
            </div>
          </div>

          {/* Submit Bar */}
          {canEdit && (
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={saving}
                size="lg"
              >
                <Save data-icon="inline-start" />
                <span>{saving ? 'Saving...' : 'Save Advance Payment Settings'}</span>
              </Button>
            </div>
          )}
        </div>
        </fieldset>
      </form>
    </div>
  );
};
