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
import { Slider } from '../../ui/slider';
import { Card } from '../../ui/card';
import { Badge } from '../../ui/badge';
import { Label } from '../../ui/label';
import { Switch } from '../../ui/switch';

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
      <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-visible">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="soft" >
              Platform & Financial Settings
            </Badge>
            <Badge variant="success" >
              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span>
              Escrow Protection Active
            </Badge>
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
      </Card>

      {/* 2. Settings Form */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6 disabled:opacity-80">
        {/* Top 2 Control Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* CONTROL FIELD 1: Minimum Advance Percentage (%) */}
          <Card className="block p-6 space-y-4 gap-0 overflow-visible">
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
              <Badge variant="soft" className="font-mono">
                {minAdvancePercent}% Deposit
              </Badge>
            </div>

            {/* Number Input & Slider */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <Input aria-label="e.g. 20"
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

                <Slider
                  min={5}
                  max={100}
                  step={5}
                  value={[minAdvancePercent]}
                  onValueChange={([next]) => setMinAdvancePercent(next)}
                  aria-label="Minimum advance percent"
                  className="flex-1"
                />
              </div>

              {/* Preset Percentage Badges */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-2xs font-bold text-muted-foreground mr-1">Quick Presets:</span>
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
              <div className="p-3 bg-primary/5 rounded-xl border border-primary/30 text-2xs space-y-1 text-foreground">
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
          </Card>

          {/* CONTROL FIELD 2: Allow 100% Full Payment Toggle */}
          <Card className="p-6 flex flex-col justify-between gap-0 overflow-visible">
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
                <Switch checked={allowFullPayment} onCheckedChange={setAllowFullPayment} aria-label="Allow full payment" />
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted">
                  <span className="text-xs font-bold text-foreground">100% Full Payment Option</span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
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

            <div className="mt-4 pt-3 border-t border-border flex items-center gap-2 text-2xs text-muted-foreground">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" />
              <span>Advance payment ensures verified order intent and protects logistics fulfillment.</span>
            </div>
          </Card>
        </div>

        {/* CONTROL FIELD 3: Advance Payment Accounts Info (Mobile Banking & Traditional Bank) */}
        <Card className="block p-6 space-y-6 gap-0 overflow-visible">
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
            <Badge variant="secondary" >
              Displayed in Checkout
            </Badge>
          </div>

          {/* Mobile Financial Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* bKash Account */}
            <div className="p-4 rounded-xl border-2 border-destructive/30 bg-destructive/4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-destructive">bKash Account Info</span>
                <Badge variant="destructive" >
                  bKash Direct
                </Badge>
              </div>

              <div className="space-y-2">
                <div>
                  <Label htmlFor="advance-payment-settings-bkash-number" className="block text-2xs font-bold text-foreground mb-1">bKash Number</Label>
                  <Input id="advance-payment-settings-bkash-number"
                    type="text"
                    value={bkashNumber}
                    onChange={(e) => setBkashNumber(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="font-mono"
                  />
                </div>

                <div>
                  <Label htmlFor="advance-payment-settings-account-type" className="block text-2xs font-bold text-foreground mb-1">Account Type</Label>
                  <NativeSelect id="advance-payment-settings-account-type"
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
                <span className="font-bold text-xs text-warning">Nagad Account Info</span>
                <Badge variant="warning" >
                  Nagad Gateway
                </Badge>
              </div>

              <div className="space-y-2">
                <div>
                  <Label htmlFor="advance-payment-settings-nagad-number" className="block text-2xs font-bold text-foreground mb-1">Nagad Number</Label>
                  <Input id="advance-payment-settings-nagad-number"
                    type="text"
                    value={nagadNumber}
                    onChange={(e) => setNagadNumber(e.target.value)}
                    placeholder="018XXXXXXXX"
                    className="font-mono"
                  />
                </div>

                <div>
                  <Label htmlFor="advance-payment-settings-account-type-2" className="block text-2xs font-bold text-foreground mb-1">Account Type</Label>
                  <NativeSelect id="advance-payment-settings-account-type-2"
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
                <span className="font-bold text-xs text-info">Rocket Account Info</span>
                <Badge variant="info" >
                  DBBL Rocket
                </Badge>
              </div>

              <div className="space-y-2">
                <div>
                  <Label htmlFor="advance-payment-settings-rocket-number" className="block text-2xs font-bold text-foreground mb-1">Rocket Number</Label>
                  <Input id="advance-payment-settings-rocket-number"
                    type="text"
                    value={rocketNumber}
                    onChange={(e) => setRocketNumber(e.target.value)}
                    placeholder="019XXXXXXXX-X"
                    className="font-mono"
                  />
                </div>

                <div>
                  <Label htmlFor="advance-payment-settings-account-type-3" className="block text-2xs font-bold text-foreground mb-1">Account Type</Label>
                  <NativeSelect id="advance-payment-settings-account-type-3"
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
              <span className="font-bold text-xs text-foreground">
                Direct Bank Wire / Online Deposit Account
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="advance-payment-settings-bank-name" className="block text-2xs font-bold text-foreground mb-1">Bank Name</Label>
                <Input id="advance-payment-settings-bank-name"
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. City Bank PLC"
                />
              </div>

              <div>
                <Label htmlFor="advance-payment-settings-account-holder-name" className="block text-2xs font-bold text-foreground mb-1">Account Holder Name</Label>
                <Input id="advance-payment-settings-account-holder-name"
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="e.g. AR MARKET BD LTD"
                />
              </div>

              <div>
                <Label htmlFor="advance-payment-settings-account-number" className="block text-2xs font-bold text-foreground mb-1">Account Number</Label>
                <Input id="advance-payment-settings-account-number"
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="e.g. 1102983746001"
                  className="font-mono"
                />
              </div>

              <div>
                <Label htmlFor="advance-payment-settings-branch-name" className="block text-2xs font-bold text-foreground mb-1">Branch Name</Label>
                <Input id="advance-payment-settings-branch-name"
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="e.g. Gulshan Branch, Dhaka"
                />
              </div>

              <div>
                <Label htmlFor="advance-payment-settings-routing-number" className="block text-2xs font-bold text-foreground mb-1">Routing Number</Label>
                <Input id="advance-payment-settings-routing-number"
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
              <Label htmlFor="advance-payment-settings-customer-payment-instructions-displayed" className="block text-2xs font-bold text-foreground mb-1">
                Customer Payment Instructions (Displayed in Checkout)
              </Label>
              <Textarea id="advance-payment-settings-customer-payment-instructions-displayed"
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
        </Card>
        </fieldset>
      </form>
    </div>
  );
};
