import React, { useEffect, useState } from 'react';
import {
  X,
  Wallet,
  CreditCard,
  Landmark,
  Smartphone,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { secureFetch } from '../../services/authApi';
import { SellerPayoutMethod } from './SellerPaymentMethodsView';

export interface SellerWithdrawalRecord {
  id: string;
  request_code?: string;
  seller_id: string;
  seller_name?: string;
  shop_id?: string;
  amount: number;
  status: 'pending' | 'ready' | 'approved' | 'completed' | 'paid' | 'rejected' | string;
  payment_method_id: string;
  payment_provider: string;
  account_type?: string;
  account_number: string;
  account_holder_name?: string;
  bank_name?: string;
  branch_name?: string;
  routing_code?: string;
  note?: string;
  admin_note?: string;
  paid_at?: string;
  processed_at?: string;
  created_at: string;
  updated_at?: string;
}

interface SellerWithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAmount: number;
  netRevenue: number;
  withdrawnAmount: number;
  escrowLockedAmount?: number;
  escrowOrdersCount?: number;
  paymentMethods: SellerPayoutMethod[];
  userId?: string;
  onNavigateToPaymentMethods: () => void;
  onSuccess: (payload: {
    withdrawal: SellerWithdrawalRecord;
    withdrawals: SellerWithdrawalRecord[];
    currentAmount: number;
    netRevenue: number;
    withdrawnAmount: number;
    escrowLockedAmount?: number;
    escrowOrdersCount?: number;
    pendingAmount?: number;
    pendingCount?: number;
    paidAmount?: number;
    paidCount?: number;
  }) => void;
  onShowToast: (msg: string) => void;
}

export const SellerWithdrawalModal: React.FC<SellerWithdrawalModalProps> = ({
  isOpen,
  onClose,
  currentAmount,
  escrowLockedAmount = 0,
  escrowOrdersCount = 0,
  paymentMethods,
  userId,
  onNavigateToPaymentMethods,
  onSuccess,
  onShowToast,
}) => {
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Sync default payment method and reset inputs whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setNoteInput('');
    if (paymentMethods.length > 0) {
      const preferred =
        paymentMethods.find((m) => m.is_default) || paymentMethods[0];
      setSelectedMethodId(preferred.id);
    } else {
      setSelectedMethodId('');
    }
    setAmountInput(currentAmount > 0 ? String(Math.floor(currentAmount)) : '');
  }, [isOpen, paymentMethods, currentAmount]);

  if (!isOpen) return null;

  const parsedAmount = Number(amountInput);
  const hasMethods = paymentMethods.length > 0;
  const hasBalance = currentAmount > 0;

  const getProviderStyles = (providerRaw?: string) => {
    const p = (providerRaw || '').toLowerCase();
    if (p.includes('bkash')) {
      return {
        badge: 'bg-pink-50 text-pink-700 border-pink-200',
        iconBg: 'bg-pink-600 text-white',
        isBank: false,
      };
    }
    if (p.includes('nagad')) {
      return {
        badge: 'bg-orange-50 text-orange-700 border-orange-200',
        iconBg: 'bg-orange-500 text-white',
        isBank: false,
      };
    }
    if (p.includes('rocket')) {
      return {
        badge: 'bg-purple-50 text-purple-700 border-purple-200',
        iconBg: 'bg-purple-700 text-white',
        isBank: false,
      };
    }
    return {
      badge: 'bg-teal-50 text-[#008080] border-teal-200',
      iconBg: 'bg-[#008080] text-white',
      isBank: true,
    };
  };

  const handleQuickAmount = (fraction: number) => {
    if (currentAmount <= 0) return;
    const val =
      fraction === 1
        ? Math.floor(currentAmount * 100) / 100
        : Math.max(1, Math.floor(currentAmount * fraction));
    setAmountInput(String(val));
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!hasMethods) {
      setErrorMsg('Please add a payment method first.');
      return;
    }

    if (!selectedMethodId) {
      setErrorMsg('Please select a saved payout account.');
      return;
    }

    if (!hasBalance) {
      setErrorMsg('You have no available balance to withdraw right now.');
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please enter a valid withdrawal amount greater than ৳0.');
      return;
    }

    if (parsedAmount > currentAmount) {
      setErrorMsg(
        `Amount cannot exceed your available balance of ৳${currentAmount.toLocaleString('en-BD')}.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await secureFetch('/api/seller/withdrawals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(userId ? { 'x-user-id': userId } : {}),
        },
        body: JSON.stringify({
          amount: parsedAmount,
          paymentMethodId: selectedMethodId,
          note: noteInput.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const message = data.error || 'Failed to submit withdrawal request.';
        setErrorMsg(message);
        onShowToast(message);
        return;
      }

      onShowToast(
        data.message ||
          `Withdrawal request of ৳${parsedAmount.toLocaleString('en-BD')} submitted!`
      );
      onSuccess({
        withdrawal: data.withdrawal,
        withdrawals: Array.isArray(data.withdrawals) ? data.withdrawals : [],
        currentAmount: Number(data.currentAmount ?? Math.max(0, currentAmount - parsedAmount)),
        netRevenue: Number(data.netRevenue ?? 0),
        withdrawnAmount: Number(data.withdrawnAmount ?? parsedAmount),
        escrowLockedAmount: data.escrowLockedAmount !== undefined ? Number(data.escrowLockedAmount) : undefined,
        escrowOrdersCount: data.escrowOrdersCount !== undefined ? Number(data.escrowOrdersCount) : undefined,
        pendingAmount: data.pendingAmount !== undefined ? Number(data.pendingAmount) : undefined,
        pendingCount: data.pendingCount !== undefined ? Number(data.pendingCount) : undefined,
        paidAmount: data.paidAmount !== undefined ? Number(data.paidAmount) : undefined,
        paidCount: data.paidCount !== undefined ? Number(data.paidCount) : undefined,
      });
      onClose();
    } catch {
      setErrorMsg('Network error submitting withdrawal request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden my-auto animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#008080] to-teal-700 px-6 py-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold font-display leading-tight">
                Withdrawal Request
              </h3>
              <p className="text-[11px] text-teal-100 mt-0.5">
                Transfer available earnings to your saved payout account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close withdrawal modal"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Available Balance Banner */}
          <div className="p-4 rounded-2xl bg-teal-50/80 border border-teal-200/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">
                  Available Balance
                </span>
                <p className="text-2xl font-extrabold text-[#008080] font-mono tabular-nums mt-0.5">
                  ৳ {currentAmount.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="text-right">
                {currentAmount > 0 ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-white text-[#008080] border border-teal-200 shadow-2xs">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Payout
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    Escrow Locked
                  </span>
                )}
              </div>
            </div>
            {escrowLockedAmount > 0 && (
              <div className="pt-2 border-t border-teal-200/60 flex items-center justify-between text-[11px] text-amber-800">
                <span className="flex items-center gap-1.5 font-medium">
                  <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                  <span>{escrowOrdersCount} pre-delivery order(s) held until Delivered</span>
                </span>
                <span className="font-mono font-bold tabular-nums">
                  ৳ {escrowLockedAmount.toLocaleString('en-BD')}
                </span>
              </div>
            )}
          </div>

          {/* Saved Payment Methods Selection */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#008080]" />
                <span>Select Payout Method</span>
              </label>
              {hasMethods && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToPaymentMethods();
                  }}
                  className="text-[11px] font-bold text-[#008080] hover:underline cursor-pointer"
                >
                  + Manage Methods
                </button>
              )}
            </div>

            {!hasMethods ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-amber-900">
                      Please add a payment method first
                    </p>
                    <p className="text-[11px] text-amber-800/90 mt-0.5 leading-relaxed">
                      No payout account is configured yet. Add your bKash, Nagad, Rocket, or Bank Account in Payment Methods to receive withdrawals.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToPaymentMethods();
                  }}
                  className="w-full py-2.5 px-4 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Go to Payment Methods</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {paymentMethods.map((pm) => {
                  const provider = pm.provider || pm.type || 'bKash';
                  const number = pm.account_number || pm.number || '';
                  const styles = getProviderStyles(provider);
                  const isSelected = selectedMethodId === pm.id;

                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setSelectedMethodId(pm.id);
                        setErrorMsg('');
                      }}
                      className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/70 border-[#008080] ring-2 ring-[#008080]/15'
                          : 'bg-white border-slate-200 hover:border-teal-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${styles.iconBg}`}
                        >
                          {styles.isBank ? (
                            <Landmark className="w-4 h-4" />
                          ) : (
                            <Smartphone className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">
                              {provider}
                            </span>
                            {pm.account_type && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${styles.badge}`}
                              >
                                {pm.account_type}
                              </span>
                            )}
                            {pm.is_default && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-[#008080]">
                                Primary
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono font-bold text-slate-700 mt-0.5 truncate">
                            {number}
                            {pm.bank_name ? ` · ${pm.bank_name}` : ''}
                          </p>
                          {pm.account_holder_name && (
                            <p className="text-[10px] text-slate-500 truncate">
                              {pm.account_holder_name}
                              {pm.branch_name ? ` (${pm.branch_name})` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-[#008080] bg-[#008080] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Withdrawal Amount Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="seller-withdraw-amount"
                className="text-xs font-bold text-slate-800"
              >
                Withdrawal Amount (BDT)
              </label>
              {hasBalance && (
                <div className="flex items-center gap-1.5">
                  {[
                    { label: '25%', frac: 0.25 },
                    { label: '50%', frac: 0.5 },
                    { label: 'Max', frac: 1 },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleQuickAmount(chip.frac)}
                      className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-[#008080] text-[10px] font-bold text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-extrabold text-[#008080]">
                ৳
              </span>
              <input
                id="seller-withdraw-amount"
                type="number"
                min="1"
                step="any"
                max={currentAmount > 0 ? currentAmount : undefined}
                disabled={!hasMethods || !hasBalance || isSubmitting}
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={hasBalance ? `Up to ${currentAmount}` : '0'}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-[#008080] focus:bg-white rounded-xl text-sm font-mono font-bold text-slate-900 outline-none transition-all disabled:opacity-60"
              />
            </div>

            {!hasBalance && (
              <p className="text-[11px] text-slate-500">
                Available withdrawable balance is currently ৳0. Completed/confirmed orders will increase your withdrawable balance.
              </p>
            )}
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <label
              htmlFor="seller-withdraw-note"
              className="text-xs font-bold text-slate-700"
            >
              Note <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <input
              id="seller-withdraw-note"
              type="text"
              maxLength={200}
              disabled={!hasMethods || !hasBalance || isSubmitting}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="e.g., Monthly settlement payout"
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 focus:border-[#008080] focus:bg-white rounded-xl text-xs text-slate-800 outline-none transition-all disabled:opacity-60"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs font-semibold text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Actions */}
          <div className="pt-1 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                !hasMethods ||
                !hasBalance ||
                isSubmitting ||
                !Number.isFinite(parsedAmount) ||
                parsedAmount <= 0 ||
                parsedAmount > currentAmount
              }
              className="flex-1 py-2.5 px-4 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting Request...</span>
                </>
              ) : (
                <>
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Submit Withdrawal Request</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
