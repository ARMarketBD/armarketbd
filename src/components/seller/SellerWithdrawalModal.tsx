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
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';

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
        badge: 'bg-destructive/8 text-destructive border-destructive/30',
        iconBg: 'bg-destructive text-destructive-foreground',
        isBank: false,
      };
    }
    if (p.includes('nagad')) {
      return {
        badge: 'bg-warning/8 text-warning border-warning/30',
        iconBg: 'bg-warning text-warning-foreground',
        isBank: false,
      };
    }
    if (p.includes('rocket')) {
      return {
        badge: 'bg-info/8 text-info border-info/30',
        iconBg: 'bg-info text-info-foreground',
        isBank: false,
      };
    }
    return {
      badge: 'bg-primary/8 text-primary border-primary/30',
      iconBg: 'bg-primary text-primary-foreground',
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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-brand-accent to-brand-accent px-6 py-5 text-brand-foreground flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand-foreground/15 border border-brand-foreground/25 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-brand-foreground" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold font-display leading-tight">
                Withdrawal Request
              </DialogTitle>
              <p className="text-[11px] text-brand-foreground/90 mt-0.5">
                Transfer available earnings to your saved payout account
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={onClose}
            aria-label="Close withdrawal modal"
            variant="ghost" size="icon"
          >
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Available Balance Banner */}
          <div className="p-4 rounded-2xl bg-primary/6 border border-primary/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
                  Available Balance
                </span>
                <p className="text-2xl font-extrabold text-primary font-mono tabular-nums mt-0.5">
                  ৳ {currentAmount.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="text-right">
                {currentAmount > 0 ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-card text-primary border border-primary/30 shadow-2xs">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified Payout
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-warning/8 text-warning border border-warning/30 shadow-2xs">
                    <Lock className="w-3.5 h-3.5 text-warning" />
                    Escrow Locked
                  </span>
                )}
              </div>
            </div>
            {escrowLockedAmount > 0 && (
              <div className="pt-2 border-t border-primary/30 flex items-center justify-between text-[11px] text-warning">
                <span className="flex items-center gap-1.5 font-medium">
                  <Lock className="w-3 h-3 text-warning shrink-0" />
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
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-primary" />
                <span>Select Payout Method</span>
              </label>
              {hasMethods && (
                <Button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToPaymentMethods();
                  }}
                  variant="link" size="sm"
                >
                  + Manage Methods
                </Button>
              )}
            </div>

            {!hasMethods ? (
              <div className="p-4 rounded-2xl bg-warning/8 border border-warning/30 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-warning">
                      Please add a payment method first
                    </p>
                    <p className="text-[11px] text-warning/90 mt-0.5 leading-relaxed">
                      No payout account is configured yet. Add your bKash, Nagad, Rocket, or Bank Account in Payment Methods to receive withdrawals.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToPaymentMethods();
                  }}
                  size="lg" className="w-full"
                >
                  <span>Go to Payment Methods</span>
                  <ArrowRight data-icon="inline-end" />
                </Button>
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
                          ? 'bg-primary/6 border-primary ring-2 ring-ring/15'
                          : 'bg-card border-border hover:border-primary/30'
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
                            <span className="text-xs font-bold text-foreground">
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
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/14 text-primary">
                                Primary
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono font-bold text-foreground mt-0.5 truncate">
                            {number}
                            {pm.bank_name ? ` · ${pm.bank_name}` : ''}
                          </p>
                          {pm.account_holder_name && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              {pm.account_holder_name}
                              {pm.branch_name ? ` (${pm.branch_name})` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card'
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
                className="text-xs font-bold text-foreground"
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
                    <Button
                      key={chip.label}
                      type="button"
                      onClick={() => handleQuickAmount(chip.frac)}
                      variant="outline" size="xs"
                    >
                      {chip.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-extrabold text-primary">
                ৳
              </span>
              <Input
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
                className="pl-9 font-mono"
              />
            </div>

            {!hasBalance && (
              <p className="text-[11px] text-muted-foreground">
                Available withdrawable balance is currently ৳0. Completed/confirmed orders will increase your withdrawable balance.
              </p>
            )}
          </div>

          {/* Optional Note */}
          <div className="space-y-1.5">
            <label
              htmlFor="seller-withdraw-note"
              className="text-xs font-bold text-foreground"
            >
              Note <span className="text-muted-foreground font-normal">(Optional)</span>
            </label>
            <Input
              id="seller-withdraw-note"
              type="text"
              maxLength={200}
              disabled={!hasMethods || !hasBalance || isSubmitting}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="e.g., Monthly settlement payout"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-destructive/8 border border-destructive/30 flex items-center gap-2 text-xs font-semibold text-destructive">
              <AlertCircle className="w-4 h-4 shrink-0 text-destructive" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Actions */}
          <div className="pt-1 flex items-center gap-3">
            <Button
              type="button"
              onClick={onClose}
              variant="secondary" size="lg"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                !hasMethods ||
                !hasBalance ||
                isSubmitting ||
                !Number.isFinite(parsedAmount) ||
                parsedAmount <= 0 ||
                parsedAmount > currentAmount
              }
              size="lg" className="flex-1"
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
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
