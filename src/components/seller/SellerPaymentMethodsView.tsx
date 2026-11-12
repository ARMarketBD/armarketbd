import React, { useState } from 'react';
import {
  CreditCard,
  Landmark,
  Smartphone,
  Plus,
  CheckCircle2,
  Edit2,
  Trash2,
  ShieldCheck,
  Star,
  X,
  RefreshCw,
} from 'lucide-react';
import { secureFetch } from '../../services/authApi';

export type PayoutProvider = 'bKash' | 'Nagad' | 'Rocket' | 'Bank Account';
export type MfsAccountType = 'Personal' | 'Agent' | 'Merchant';

export interface SellerPayoutMethod {
  id: string;
  provider?: PayoutProvider | string;
  type?: string;
  account_type?: MfsAccountType | string;
  account_number?: string;
  number?: string;
  account_holder_name?: string;
  bank_name?: string;
  branch_name?: string;
  routing_code?: string;
  is_default?: boolean;
  created_at?: string;
  updated_at?: string;
}

interface SellerPaymentMethodsViewProps {
  paymentMethods: SellerPayoutMethod[];
  isLoading: boolean;
  onMethodsChange: (updated: SellerPayoutMethod[]) => void;
  onShowToast: (msg: string) => void;
  userId?: string;
}

const PROVIDERS: Array<{
  id: PayoutProvider;
  label: string;
  sublabel: string;
  badgeClass: string;
  iconBg: string;
}> = [
  {
    id: 'bKash',
    label: 'bKash',
    sublabel: 'Mobile Wallet',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
    iconBg: 'bg-pink-600 text-white',
  },
  {
    id: 'Nagad',
    label: 'Nagad',
    sublabel: 'Digital Financial',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    iconBg: 'bg-orange-500 text-white',
  },
  {
    id: 'Rocket',
    label: 'Rocket',
    sublabel: 'DBBL Mobile',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    iconBg: 'bg-purple-700 text-white',
  },
  {
    id: 'Bank Account',
    label: 'Bank Account',
    sublabel: 'Direct Wire / BEFTN',
    badgeClass: 'bg-teal-50 text-[#008080] border-teal-200',
    iconBg: 'bg-[#008080] text-white',
  },
];

export const SellerPaymentMethodsView: React.FC<SellerPaymentMethodsViewProps> = ({
  paymentMethods,
  isLoading,
  onMethodsChange,
  onShowToast,
  userId,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<PayoutProvider>('bKash');
  const [editingId, setEditingId] = useState<string | null>(null);

  // MFS fields (bKash, Nagad, Rocket)
  const [accountType, setAccountType] = useState<MfsAccountType>('Personal');
  const [mfsNumber, setMfsNumber] = useState('');
  const [mfsHolderName, setMfsHolderName] = useState('');

  // Bank Account fields
  const [bankName, setBankName] = useState('');
  const [bankHolderName, setBankHolderName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [branchName, setBranchName] = useState('');
  const [routingCode, setRoutingCode] = useState('');

  const [isDefault, setIsDefault] = useState<boolean>(paymentMethods.length === 0);
  const [isSaving, setIsSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const resetForm = (nextProvider?: PayoutProvider) => {
    setEditingId(null);
    if (nextProvider) setSelectedProvider(nextProvider);
    setAccountType('Personal');
    setMfsNumber('');
    setMfsHolderName('');
    setBankName('');
    setBankHolderName('');
    setBankAccountNumber('');
    setBranchName('');
    setRoutingCode('');
    setIsDefault(paymentMethods.length === 0);
  };

  const handleEditClick = (method: SellerPayoutMethod) => {
    const provRaw = String(method.provider || method.type || 'bKash');
    const matchedProvider: PayoutProvider =
      PROVIDERS.find((p) => p.id.toLowerCase() === provRaw.toLowerCase())?.id || 'bKash';

    setEditingId(method.id);
    setSelectedProvider(matchedProvider);
    setIsDefault(Boolean(method.is_default));

    if (matchedProvider === 'Bank Account') {
      setBankName(method.bank_name || '');
      setBankHolderName(method.account_holder_name || '');
      setBankAccountNumber(method.account_number || method.number || '');
      setBranchName(method.branch_name || '');
      setRoutingCode(method.routing_code || '');
    } else {
      const typeRaw = String(method.account_type || 'Personal');
      const matchedType: MfsAccountType =
        (['Personal', 'Agent', 'Merchant'] as MfsAccountType[]).find(
          (t) => t.toLowerCase() === typeRaw.toLowerCase()
        ) || 'Personal';
      setAccountType(matchedType);
      setMfsNumber(method.account_number || method.number || '');
      setMfsHolderName(method.account_holder_name || '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    let payload: Record<string, any> = {
      provider: selectedProvider,
      is_default: isDefault,
    };

    if (selectedProvider === 'Bank Account') {
      if (bankName.trim().length < 2) {
        onShowToast('⚠️ Please enter a valid Bank Name.');
        return;
      }
      if (bankHolderName.trim().length < 2) {
        onShowToast('⚠️ Please enter the Account Holder Name.');
        return;
      }
      if (bankAccountNumber.trim().length < 6) {
        onShowToast('⚠️ Please enter a valid Bank Account Number.');
        return;
      }
      if (branchName.trim().length < 2) {
        onShowToast('⚠️ Please enter the Branch Name.');
        return;
      }
      if (routingCode.trim().length < 4) {
        onShowToast('⚠️ Please enter the Routing / SWIFT Code.');
        return;
      }

      payload = {
        ...payload,
        bank_name: bankName.trim(),
        account_holder_name: bankHolderName.trim(),
        account_number: bankAccountNumber.trim(),
        branch_name: branchName.trim(),
        routing_code: routingCode.trim(),
      };
    } else {
      const cleaned = mfsNumber.replace(/[\s-]/g, '');
      if (!/^01\d{9,10}$/.test(cleaned)) {
        onShowToast(
          `⚠️ Please enter a valid ${selectedProvider} number (e.g., 017XXXXXXXX${
            selectedProvider === 'Rocket' ? ' or 12-digit Rocket number' : ''
          }).`
        );
        return;
      }

      payload = {
        ...payload,
        account_type: accountType,
        account_number: cleaned,
        account_holder_name: mfsHolderName.trim(),
      };
    }

    setIsSaving(true);
    try {
      const headers: Record<string, string> = {};
      if (userId) headers['x-user-id'] = userId;

      const endpoint = editingId
        ? `/api/seller/payment-methods/${editingId}`
        : '/api/seller/payment-methods';
      const method = editingId ? 'PUT' : 'POST';

      const res = await secureFetch(endpoint, {
        method,
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        onMethodsChange(Array.isArray(data.paymentMethods) ? data.paymentMethods : paymentMethods);
        onShowToast(
          data.message ||
            (editingId
              ? `${selectedProvider} account updated successfully!`
              : `${selectedProvider} account saved successfully!`)
        );
        resetForm(selectedProvider);
      } else {
        onShowToast(`⚠️ ${data.error || 'Failed to save payment method.'}`);
      }
    } catch {
      onShowToast('⚠️ Network error while saving payment method.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    setActionId(id);
    try {
      const headers: Record<string, string> = {};
      if (userId) headers['x-user-id'] = userId;

      const res = await secureFetch(`/api/seller/payment-methods/${id}/default`, {
        method: 'PATCH',
        headers,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onMethodsChange(data.paymentMethods || paymentMethods);
        onShowToast('✅ Primary payout account updated.');
      } else {
        onShowToast(`⚠️ ${data.error || 'Failed to update default account.'}`);
      }
    } catch {
      onShowToast('⚠️ Network error updating default account.');
    } finally {
      setActionId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActionId(id);
    try {
      const headers: Record<string, string> = {};
      if (userId) headers['x-user-id'] = userId;

      const res = await secureFetch(`/api/seller/payment-methods/${id}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onMethodsChange(data.paymentMethods || paymentMethods.filter((m) => m.id !== id));
        if (editingId === id) resetForm();
        onShowToast('Payout account deleted.');
      } else {
        onShowToast(`⚠️ ${data.error || 'Failed to delete payment method.'}`);
      }
    } catch {
      onShowToast('⚠️ Network error deleting payment method.');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 font-display flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <span>Payment Methods</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure and manage your preferred payout accounts (bKash, Nagad, Rocket, or Bank Account) for store withdrawals.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200/80 text-xs font-bold text-[#008080] self-start sm:self-auto">
          <ShieldCheck className="w-4 h-4 text-[#008080]" />
          <span>Encrypted Payout Storage</span>
        </div>
      </div>

      {/* Main Split Grid: Add/Edit Form (Left) & Saved Accounts (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Add / Update Payout Account Form */}
        <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                {editingId ? (
                  <>
                    <Edit2 className="w-4 h-4 text-[#008080]" />
                    <span>Edit {selectedProvider} Payout Account</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 text-[#008080]" />
                    <span>Add New Payout Account</span>
                  </>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Select a payment channel below and enter accurate account credentials.
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>

          {/* 4 Provider Selection Cards */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">
              Select Payout Channel <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PROVIDERS.map((prov) => {
                const isSelected = selectedProvider === prov.id;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => setSelectedProvider(prov.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                      isSelected
                        ? 'border-[#008080] bg-[#008080]/5 ring-2 ring-[#008080]/20 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${prov.iconBg}`}
                      >
                        {prov.id === 'Bank Account' ? (
                          <Landmark className="w-3.5 h-3.5" />
                        ) : (
                          prov.label.charAt(0)
                        )}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#008080] shrink-0" />}
                    </div>
                    <p className="text-xs font-extrabold text-slate-900 leading-tight">{prov.label}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5 leading-tight">{prov.sublabel}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Form Fields */}
          <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-slate-100">
            {selectedProvider === 'Bank Account' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Bank Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g., Dutch-Bangla Bank PLC / BRAC Bank / City Bank"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Account Holder Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bankHolderName}
                    onChange={(e) => setBankHolderName(e.target.value)}
                    placeholder="Full legal name on bank account"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Account Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    placeholder="e.g., 1234567890123"
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Branch Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g., Gulshan-1 Branch, Dhaka"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Routing / SWIFT Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={routingCode}
                    onChange={(e) => setRoutingCode(e.target.value)}
                    placeholder="e.g., 090261729 or DBBLBDDH"
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Account Type Pills */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    {selectedProvider} Account Type <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(['Personal', 'Agent', 'Merchant'] as MfsAccountType[]).map((typeOption) => {
                      const active = accountType === typeOption;
                      return (
                        <button
                          key={typeOption}
                          type="button"
                          onClick={() => setAccountType(typeOption)}
                          className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#008080] text-white border-[#008080] shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {typeOption}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      {selectedProvider} Account Number <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Smartphone className="w-4 h-4 text-[#008080] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        required
                        value={mfsNumber}
                        onChange={(e) => setMfsNumber(e.target.value)}
                        placeholder={selectedProvider === 'Rocket' ? '017XXXXXXXXX (11-12 digits)' : '017XXXXXXXX'}
                        className="w-full pl-10 pr-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Account Holder Name <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={mfsHolderName}
                      onChange={(e) => setMfsHolderName(e.target.value)}
                      placeholder="Registered owner name"
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-white text-slate-900 font-semibold"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Primary Toggle */}
            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded accent-[#008080] cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-700">
                Set as primary payout account for automatic & manual withdrawal requests
              </span>
            </label>

            {/* Submit Button */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 bg-[#008080] hover:bg-[#006666] disabled:opacity-50 text-white text-xs font-extrabold rounded-xl shadow-md shadow-[#008080]/20 transition-all flex items-center gap-2 cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving Account...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingId ? 'Update Payment Method' : 'Save Payment Method'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Configured Payout Accounts List */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Saved Payout Accounts</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Accounts available for Earnings & Withdraw disbursements.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#008080]/10 text-[#008080]">
              {paymentMethods.length} Saved
            </span>
          </div>

          {isLoading ? (
            <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 text-[#008080] animate-spin" />
              <span>Loading configured payout accounts...</span>
            </div>
          ) : paymentMethods.length === 0 ? (
            <div className="py-10 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-[#008080]/10 text-[#008080] flex items-center justify-center mx-auto">
                <CreditCard className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-extrabold text-slate-800">No Payout Account Configured</h4>
              <p className="text-[11px] text-slate-500 max-w-xs mx-auto leading-relaxed">
                Add your bKash, Nagad, Rocket, or Bank Account details using the form to receive store earnings seamlessly.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {paymentMethods.map((pm) => {
                const prov = String(pm.provider || pm.type || 'bKash');
                const provMeta =
                  PROVIDERS.find((p) => p.id.toLowerCase() === prov.toLowerCase()) || PROVIDERS[0];
                const isBank = provMeta.id === 'Bank Account';
                const displayNumber = pm.account_number || pm.number || '';
                const isBusy = actionId === pm.id;

                return (
                  <div
                    key={pm.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      pm.is_default
                        ? 'border-[#008080] bg-teal-50/35 shadow-2xs'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${provMeta.iconBg}`}
                        >
                          {isBank ? <Landmark className="w-4 h-4" /> : provMeta.label.charAt(0)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900">{provMeta.label}</span>
                            {!isBank && pm.account_type && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${provMeta.badgeClass}`}
                              >
                                {pm.account_type}
                              </span>
                            )}
                            {pm.is_default && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#008080] text-white">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                Primary
                              </span>
                            )}
                          </div>

                          {isBank ? (
                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              <p className="font-bold text-slate-800">{pm.bank_name}</p>
                              <p className="font-mono font-bold text-slate-900">A/C: {displayNumber}</p>
                              <p>
                                Holder: <span className="font-semibold text-slate-800">{pm.account_holder_name}</span>
                              </p>
                              <p className="text-slate-500">
                                Branch: {pm.branch_name} · Routing/SWIFT: <span className="font-mono">{pm.routing_code}</span>
                              </p>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-600 space-y-0.5">
                              <p className="font-mono font-extrabold text-sm text-slate-900">{displayNumber}</p>
                              {pm.account_holder_name && (
                                <p>
                                  Holder: <span className="font-semibold text-slate-800">{pm.account_holder_name}</span>
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex items-center justify-end gap-2 flex-wrap">
                      {!pm.is_default && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSetDefault(pm.id)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 text-[#008080] border border-teal-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Set Primary
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleEditClick(pm)}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(pm.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
