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
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Checkbox } from '../ui/checkbox';
import { Card } from '../ui/card';
import { Badge } from '../ui/badge';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../ui/empty';
import { Label } from '../ui/label';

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
    badgeClass: 'bg-destructive/8 text-destructive border-destructive/30',
    iconBg: 'bg-destructive text-destructive-foreground',
  },
  {
    id: 'Nagad',
    label: 'Nagad',
    sublabel: 'Digital Financial',
    badgeClass: 'bg-warning/8 text-warning border-warning/30',
    iconBg: 'bg-warning text-warning-foreground',
  },
  {
    id: 'Rocket',
    label: 'Rocket',
    sublabel: 'DBBL Mobile',
    badgeClass: 'bg-info/8 text-info border-info/30',
    iconBg: 'bg-info text-info-foreground',
  },
  {
    id: 'Bank Account',
    label: 'Bank Account',
    sublabel: 'Direct Wire / BEFTN',
    badgeClass: 'bg-primary/8 text-primary border-primary/30',
    iconBg: 'bg-primary text-primary-foreground',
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
      <Card className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-visible">
        <div>
          <h2 className="text-xl font-bold text-foreground font-display flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <span>Payment Methods</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Configure and manage your preferred payout accounts (bKash, Nagad, Rocket, or Bank Account) for store withdrawals.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/8 border border-primary/30 text-xs font-bold text-primary self-start sm:self-auto">
          <ShieldCheck className="w-4 h-4 text-primary" />
          <span>Encrypted Payout Storage</span>
        </div>
      </Card>

      {/* Main Split Grid: Add/Edit Form (Left) & Saved Accounts (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Add / Update Payout Account Form */}
        <Card className="block xl:col-span-7 p-5 sm:p-6 space-y-5 gap-0 overflow-visible">
          <div className="flex items-center justify-between border-b border-border pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                {editingId ? (
                  <>
                    <Edit2 className="w-4 h-4 text-primary" />
                    <span>Edit {selectedProvider} Payout Account</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 text-primary" />
                    <span>Add New Payout Account</span>
                  </>
                )}
              </h3>
              <p className="text-2xs text-muted-foreground mt-0.5">
                Select a payment channel below and enter accurate account credentials.
              </p>
            </div>
            {editingId && (
              <Button
                type="button"
                onClick={() => resetForm()}
                variant="secondary" size="sm"
              >
                <X data-icon="inline-start" />
                <span>Cancel Edit</span>
              </Button>
            )}
          </div>

          {/* 4 Provider Selection Cards */}
          <div>
            <label className="block text-xs font-bold text-foreground mb-2">
              Select Payout Channel <span className="text-destructive">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PROVIDERS.map((prov) => {
                const isSelected = selectedProvider === prov.id;
                return (
                  <Button variant="plain" size="plain"
                    key={prov.id}
                    type="button"
                    onClick={() => setSelectedProvider(prov.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer relative ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-2 ring-ring/20 shadow-xs'
                        : 'border-border bg-card hover:border-border hover:bg-muted'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${prov.iconBg}`}
                      >
                        {prov.id === 'Bank Account' ? (
                          <Landmark className="w-3.5 h-3.5" />
                        ) : (
                          prov.label.charAt(0)
                        )}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                    </div>
                    <p className="text-xs font-bold text-foreground leading-tight">{prov.label}</p>
                    <p className="text-2xs text-muted-foreground mt-0.5 leading-tight">{prov.sublabel}</p>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Form Fields */}
          <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-border">
            {selectedProvider === 'Bank Account' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <Label htmlFor="seller-payment-methods-bank-name" className="block text-xs font-bold text-foreground mb-1.5">
                    Bank Name <span className="text-destructive">*</span>
                  </Label>
                  <Input id="seller-payment-methods-bank-name"
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g., Dutch-Bangla Bank PLC / BRAC Bank / City Bank"
                  />
                </div>

                <div>
                  <Label htmlFor="seller-payment-methods-account-holder-name" className="block text-xs font-bold text-foreground mb-1.5">
                    Account Holder Name <span className="text-destructive">*</span>
                  </Label>
                  <Input id="seller-payment-methods-account-holder-name"
                    type="text"
                    required
                    value={bankHolderName}
                    onChange={(e) => setBankHolderName(e.target.value)}
                    placeholder="Full legal name on bank account"
                  />
                </div>

                <div>
                  <Label htmlFor="seller-payment-methods-account-number" className="block text-xs font-bold text-foreground mb-1.5">
                    Account Number <span className="text-destructive">*</span>
                  </Label>
                  <Input id="seller-payment-methods-account-number"
                    type="text"
                    required
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    placeholder="e.g., 1234567890123"
                    className="font-mono"
                  />
                </div>

                <div>
                  <Label htmlFor="seller-payment-methods-branch-name" className="block text-xs font-bold text-foreground mb-1.5">
                    Branch Name <span className="text-destructive">*</span>
                  </Label>
                  <Input id="seller-payment-methods-branch-name"
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g., Gulshan-1 Branch, Dhaka"
                  />
                </div>

                <div>
                  <Label htmlFor="seller-payment-methods-routing-swift-code" className="block text-xs font-bold text-foreground mb-1.5">
                    Routing / SWIFT Code <span className="text-destructive">*</span>
                  </Label>
                  <Input id="seller-payment-methods-routing-swift-code"
                    type="text"
                    required
                    value={routingCode}
                    onChange={(e) => setRoutingCode(e.target.value)}
                    placeholder="e.g., 090261729 or DBBLBDDH"
                    className="font-mono"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Account Type Pills */}
                <div>
                  <label className="block text-xs font-bold text-foreground mb-1.5">
                    {selectedProvider} Account Type <span className="text-destructive">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(['Personal', 'Agent', 'Merchant'] as MfsAccountType[]).map((typeOption) => {
                      const active = accountType === typeOption;
                      return (
                        <Button
                          key={typeOption}
                          type="button"
                          onClick={() => setAccountType(typeOption)}
                          variant={active ? 'default' : 'outline'}
                        >
                          {typeOption}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="seller-payment-methods-account-number-2" className="block text-xs font-bold text-foreground mb-1.5">
                      {selectedProvider} Account Number <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Smartphone className="w-4 h-4 text-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input id="seller-payment-methods-account-number-2"
                        type="tel"
                        required
                        value={mfsNumber}
                        onChange={(e) => setMfsNumber(e.target.value)}
                        placeholder={selectedProvider === 'Rocket' ? '017XXXXXXXXX (11-12 digits)' : '017XXXXXXXX'}
                        className="pl-10 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="seller-payment-methods-account-holder-name-optional" className="block text-xs font-bold text-foreground mb-1.5">
                      Account Holder Name <span className="text-muted-foreground font-normal">(Optional)</span>
                    </Label>
                    <Input id="seller-payment-methods-account-holder-name-optional"
                      type="text"
                      value={mfsHolderName}
                      onChange={(e) => setMfsHolderName(e.target.value)}
                      placeholder="Registered owner name"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Primary Toggle */}
            <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <Checkbox
                checked={isDefault}
                onCheckedChange={(checked) => setIsDefault(checked === true)}
              />
              <span className="text-xs font-semibold text-foreground">
                Set as primary payout account for automatic & manual withdrawal requests
              </span>
            </label>

            {/* Submit Button */}
            <div className="pt-3 border-t border-border flex items-center justify-end gap-3">
              <Button
                type="submit"
                disabled={isSaving}
                size="lg"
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
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Configured Payout Accounts List */}
        <Card className="block xl:col-span-5 p-5 sm:p-6 space-y-4 gap-0 overflow-visible">
          <div className="flex items-center justify-between border-b border-border pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-foreground">Saved Payout Accounts</h3>
              <p className="text-2xs text-muted-foreground mt-0.5">
                Accounts available for Earnings & Withdraw disbursements.
              </p>
            </div>
            <Badge variant="soft" >
              {paymentMethods.length} Saved
            </Badge>
          </div>

          {isLoading ? (
            <div className="py-10 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 text-primary animate-spin" />
              <span>Loading configured payout accounts...</span>
            </div>
          ) : paymentMethods.length === 0 ? (
            <Empty className="rounded-2xl border border-dashed border-border">
<EmptyHeader>
<EmptyMedia variant="icon">
<CreditCard />
</EmptyMedia>
<EmptyTitle>No Payout Account Configured</EmptyTitle>
<EmptyDescription>
                Add your bKash, Nagad, Rocket, or Bank Account details using the form to receive store earnings seamlessly.
              </EmptyDescription>
</EmptyHeader>
</Empty>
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
                        ? 'border-primary bg-primary/4 shadow-2xs'
                        : 'border-border bg-muted hover:bg-card'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${provMeta.iconBg}`}
                        >
                          {isBank ? <Landmark className="w-4 h-4" /> : provMeta.label.charAt(0)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-foreground">{provMeta.label}</span>
                            {!isBank && pm.account_type && (
                              <span
                                className={`text-2xs font-bold px-2 py-0.5 rounded-full border ${provMeta.badgeClass}`}
                              >
                                {pm.account_type}
                              </span>
                            )}
                            {pm.is_default && (
                              <Badge >
                                <Star className="w-2.5 h-2.5 fill-current" />
                                Primary
                              </Badge>
                            )}
                          </div>

                          {isBank ? (
                            <div className="text-2xs text-muted-foreground space-y-0.5">
                              <p className="font-bold text-foreground">{pm.bank_name}</p>
                              <p className="font-mono font-bold text-foreground">A/C: {displayNumber}</p>
                              <p>
                                Holder: <span className="font-semibold text-foreground">{pm.account_holder_name}</span>
                              </p>
                              <p className="text-muted-foreground">
                                Branch: {pm.branch_name} · Routing/SWIFT: <span className="font-mono">{pm.routing_code}</span>
                              </p>
                            </div>
                          ) : (
                            <div className="text-2xs text-muted-foreground space-y-0.5">
                              <p className="font-mono font-bold text-sm text-foreground">{displayNumber}</p>
                              {pm.account_holder_name && (
                                <p>
                                  Holder: <span className="font-semibold text-foreground">{pm.account_holder_name}</span>
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-end gap-2 flex-wrap">
                      {!pm.is_default && (
                        <Button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSetDefault(pm.id)}
                          variant="outline" size="xs"
                        >
                          Set Primary
                        </Button>
                      )}
                      <Button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleEditClick(pm)}
                        variant="outline" size="xs"
                      >
                        <Edit2 data-icon="inline-start" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(pm.id)}
                        variant="destructive" size="xs"
                      >
                        <Trash2 data-icon="inline-start" />
                        <span>Remove</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
