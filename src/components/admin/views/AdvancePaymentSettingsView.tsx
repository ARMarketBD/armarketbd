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
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#008080] bg-teal-50 px-2 py-0.5 rounded">
              Platform & Financial Settings
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Escrow Protection Active
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#008080]" />
            Advance Payment Settings
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure minimum advance percentage (%), allow full payment option, and manage receiver account details for customer checkout escrow deposits.
          </p>
        </div>

        {canEdit && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={saving}
              className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Settings Form */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <fieldset disabled={!canEdit} className="space-y-6 disabled:opacity-80">
        {/* Top 2 Control Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* CONTROL FIELD 1: Minimum Advance Percentage (%) */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <div className="pb-3 border-b border-slate-100 flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Percent className="w-4 h-4 text-[#008080]" />
                  Minimum Advance Percentage (%)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Set mandatory minimum percentage deposit calculated dynamically on Grand Total.
                </p>
              </div>
              <span className="text-xs font-mono font-black text-[#008080] bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200">
                {minAdvancePercent}% Deposit
              </span>
            </div>

            {/* Number Input & Slider */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={minAdvancePercent}
                    onChange={(e) => setMinAdvancePercent(Number(e.target.value) || 20)}
                    className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-black text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080]"
                    placeholder="e.g. 20"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-xs">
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
                  className="flex-1 accent-[#008080] cursor-pointer"
                />
              </div>

              {/* Preset Percentage Badges */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[11px] font-bold text-slate-500 mr-1">Quick Presets:</span>
                {[10, 15, 20, 25, 30, 40, 50, 100].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMinAdvancePercent(val)}
                    className={`px-2.5 py-1 text-xs font-extrabold rounded-lg transition-all cursor-pointer ${
                      minAdvancePercent === val
                        ? 'bg-[#008080] text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {val}%
                  </button>
                ))}
              </div>

              {/* Calculation Preview Example */}
              <div className="p-3 bg-teal-50/60 rounded-xl border border-teal-200/80 text-[11px] space-y-1 text-slate-700">
                <div className="flex items-center gap-1.5 text-[#008080] font-bold">
                  <Info className="w-3.5 h-3.5" />
                  <span>Dynamic Calculation Preview (Example for ৳10,000 Order Grand Total)</span>
                </div>
                <div className="flex justify-between pt-1">
                  <span>Payable Now ({minAdvancePercent}% Advance Deposit):</span>
                  <strong className="text-[#008080] font-mono">
                    ৳{Math.round((10000 * minAdvancePercent) / 100).toLocaleString()}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Remaining Due on Delivery (Pay at Doorstep):</span>
                  <strong className="text-slate-800 font-mono">
                    ৳{Math.max(0, 10000 - Math.round((10000 * minAdvancePercent) / 100)).toLocaleString()}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* CONTROL FIELD 2: Allow 100% Full Payment Toggle */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
            <div>
              <div className="pb-3 border-b border-slate-100 flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-600 fill-current" />
                    Allow 100% Full Payment Toggle
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enable or disable the customer option to pay the 100% Grand Total upfront during checkout.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAllowFullPayment(!allowFullPayment)}
                  className="cursor-pointer text-[#008080] focus:outline-none"
                >
                  {allowFullPayment ? (
                    <ToggleRight className="w-9 h-9 text-[#008080]" />
                  ) : (
                    <ToggleLeft className="w-9 h-9 text-slate-400" />
                  )}
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <span className="text-xs font-bold text-slate-800">100% Full Payment Option</span>
                  <span
                    className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                      allowFullPayment
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-rose-100 text-rose-800 border border-rose-300'
                    }`}
                  >
                    {allowFullPayment ? 'ENABLED' : 'DISABLED'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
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

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Advance payment ensures verified order intent and protects logistics fulfillment.</span>
            </div>
          </div>
        </div>

        {/* CONTROL FIELD 3: Advance Payment Accounts Info (Mobile Banking & Traditional Bank) */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-6">
          <div className="pb-3 border-b border-slate-100 flex items-start justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#008080]" />
                Advance Payment Accounts Information
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Input your bKash, Nagad, Rocket, and Bank accounts displayed to customers on the checkout page.
              </p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              Displayed in Checkout
            </span>
          </div>

          {/* Mobile Financial Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* bKash Account */}
            <div className="p-4 rounded-xl border-2 border-pink-200 bg-pink-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-pink-700">bKash Account Info</span>
                <span className="text-[10px] font-bold bg-pink-100 text-pink-800 px-2 py-0.5 rounded">
                  bKash Direct
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">bKash Number</label>
                  <input
                    type="text"
                    value={bkashNumber}
                    onChange={(e) => setBkashNumber(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-pink-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-pink-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Account Type</label>
                  <select
                    value={bkashAccountType}
                    onChange={(e) => setBkashAccountType(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-pink-300 rounded-lg text-slate-900 focus:outline-none"
                  >
                    <option value="Merchant">Merchant (Payment)</option>
                    <option value="Personal">Personal (Send Money)</option>
                    <option value="Agent">Agent (Cash In)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Nagad Account */}
            <div className="p-4 rounded-xl border-2 border-orange-200 bg-orange-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-orange-700">Nagad Account Info</span>
                <span className="text-[10px] font-bold bg-orange-100 text-orange-800 px-2 py-0.5 rounded">
                  Nagad Gateway
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Nagad Number</label>
                  <input
                    type="text"
                    value={nagadNumber}
                    onChange={(e) => setNagadNumber(e.target.value)}
                    placeholder="018XXXXXXXX"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-orange-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Account Type</label>
                  <select
                    value={nagadAccountType}
                    onChange={(e) => setNagadAccountType(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-orange-300 rounded-lg text-slate-900 focus:outline-none"
                  >
                    <option value="Merchant">Merchant (Payment)</option>
                    <option value="Personal">Personal (Send Money)</option>
                    <option value="Agent">Agent (Cash In)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Rocket Account */}
            <div className="p-4 rounded-xl border-2 border-purple-200 bg-purple-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-purple-700">Rocket Account Info</span>
                <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded">
                  DBBL Rocket
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Rocket Number</label>
                  <input
                    type="text"
                    value={rocketNumber}
                    onChange={(e) => setRocketNumber(e.target.value)}
                    placeholder="019XXXXXXXX-X"
                    className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-purple-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Account Type</label>
                  <select
                    value={rocketAccountType}
                    onChange={(e) => setRocketAccountType(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-purple-300 rounded-lg text-slate-900 focus:outline-none"
                  >
                    <option value="Merchant">Merchant (Payment)</option>
                    <option value="Personal">Personal (Send Money)</option>
                    <option value="Agent">Agent (Cash In)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Traditional Bank Account Details */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
              <Building className="w-4 h-4 text-[#008080]" />
              <span className="font-extrabold text-xs text-slate-900">
                Direct Bank Wire / Online Deposit Account
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="e.g. City Bank PLC"
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Account Holder Name</label>
                <input
                  type="text"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="e.g. AR MARKET BD LTD"
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Account Number</label>
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="e.g. 1102983746001"
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Branch Name</label>
                <input
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  placeholder="e.g. Gulshan Branch, Dhaka"
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Routing Number</label>
                <input
                  type="text"
                  value={bankRoutingNumber}
                  onChange={(e) => setBankRoutingNumber(e.target.value)}
                  placeholder="e.g. 225271890"
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>
          </div>

          {/* Payment Instructions Fields */}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Customer Payment Instructions (Displayed in Checkout)
              </label>
              <textarea
                rows={3}
                value={instructionsEn}
                onChange={(e) => {
                  setInstructionsEn(e.target.value);
                  setInstructionsBn(e.target.value);
                }}
                className="w-full p-3 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:bg-white focus:outline-none focus:border-[#008080]"
                placeholder="Complete payment to the designated account number above and enter your sender phone number and TrxID below to confirm your order."
              />
            </div>
          </div>

          {/* Submit Bar */}
          {canEdit && (
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Advance Payment Settings'}</span>
              </button>
            </div>
          )}
        </div>
        </fieldset>
      </form>
    </div>
  );
};
