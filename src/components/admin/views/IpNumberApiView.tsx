import React, { useEffect, useState } from 'react';
import { Copy, PhoneCall } from 'lucide-react';
import { adminApi, CallResult, IpNumberApiSettings } from '../../../services/adminApi';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';

const inputClass =
  'w-full px-3.5 py-2.5 text-xs border border-border rounded-xl bg-card focus:outline-none focus:border-primary disabled:opacity-60';
const labelClass = 'block text-xs font-bold text-foreground space-y-1.5';
const cardClass = 'bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-4';
const buttonClass =
  'px-4 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold disabled:opacity-60 cursor-pointer';

const EMPTY: IpNumberApiSettings = {
  gatewayUrl: '',
  apiAuthKey: '',
  autoRetryPolicy: true,
  maxRetries: 3,
  retryInterval: 15,
  supportTransferExt: '',
};

export const IpNumberApiView: React.FC<{ onShowToast: (msg: string) => void }> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'ip-number-api', 'edit');
  const [saved, setSaved] = useState<IpNumberApiSettings | null>(null);
  const [form, setForm] = useState<IpNumberApiSettings>(EMPTY);
  const [newKey, setNewKey] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [testResult, setTestResult] = useState<CallResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const webhookUrl = `${window.location.origin}/api/ivr/callback`;

  const show = (settings: IpNumberApiSettings) => {
    setSaved(settings);
    setForm({ ...EMPTY, ...settings });
    setNewKey('');
  };
  useEffect(() => {
    adminApi
      .getPlatformSettings()
      .then((res) => {
        if (res.success && res.settings?.ipNumberApi) show(res.settings.ipNumberApi);
        else setLoadError('The settings could not be loaded.');
      })
      .catch(() => setLoadError('The settings could not be loaded.'));
  }, []);
  const set = (changes: Partial<IpNumberApiSettings>) => setForm((prev) => ({ ...prev, ...changes }));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await adminApi.savePlatformSettings('ipNumberApi', {
        gatewayUrl: form.gatewayUrl.trim(),
        // An empty key keeps the saved one.
        apiAuthKey: newKey.trim(),
        autoRetryPolicy: form.autoRetryPolicy,
        maxRetries: Number(form.maxRetries) || 3,
        retryInterval: Number(form.retryInterval) || 15,
        supportTransferExt: form.supportTransferExt.trim(),
      });
      if (res.success && res.settings?.ipNumberApi) {
        show(res.settings.ipNumberApi);
        setTestResult(null);
        onShowToast('Calling settings saved.');
      } else {
        onShowToast(res.error || 'Failed to save settings.');
      }
    } catch {
      onShowToast('Could not reach the server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setTestResult(await adminApi.placeTestCall(testPhone.trim()));
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
          <PhoneCall className="w-5 h-5 text-primary" />
          IP Number API
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          {saved?.isConfigured
            ? 'Staff can call customers from Confirmation Calls.'
            : 'Not set up. Staff call customers from their own phone and record the answer.'}
        </p>
      </div>
      {loadError && <p className="text-xs font-semibold text-destructive">{loadError}</p>}

      <form onSubmit={handleSave}>
        <fieldset disabled={!canEdit || !saved} className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className={cardClass}>
            <h3 className="text-sm font-extrabold text-foreground">Calling provider</h3>
            <label className={labelClass}>
              <span>API address</span>
              <input
                type="url"
                value={form.gatewayUrl}
                onChange={(e) => set({ gatewayUrl: e.target.value })}
                placeholder="https://"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              <span>API key</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder={saved?.apiAuthKey ? `Saved (${saved.apiAuthKey}). Type to replace` : 'Not set'}
                className={inputClass}
              />
            </label>
            <div className="text-xs text-foreground space-y-1.5">
              <div className="font-bold">Webhook address for the provider</div>
              <div className="flex gap-2">
                <code className="flex-1 min-w-0 break-all px-3 py-2 rounded-lg bg-muted border border-border">{webhookUrl}</code>
                <Button
                  type="button"
                  aria-label="Copy webhook address"
                  onClick={() => {
                    void navigator.clipboard.writeText(webhookUrl);
                    onShowToast('Webhook address copied.');
                  }}
                  variant="outline" size="icon"
                >
                  <Copy />
                </Button>
              </div>
              {saved && !saved.isWebhookReady && (
                <p className="text-warning">
                  Call results cannot arrive yet. Set IVR_WEBHOOK_SECRET on the server (at least 32 characters) and give it to the provider.
                </p>
              )}
            </div>
          </div>

          <div className={cardClass}>
            <h3 className="text-sm font-extrabold text-foreground">Call rules</h3>
            <label className="flex items-center justify-between gap-4 text-xs font-bold text-foreground">
              <span>
                Call again when nobody answers
                <span className="block font-normal text-muted-foreground">Only for calls that staff started here.</span>
              </span>
              <Checkbox
                checked={form.autoRetryPolicy}
                onCheckedChange={(checked) => set({ autoRetryPolicy: checked === true })}
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className={labelClass}>
                <span>Most calls for one order</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.maxRetries}
                  onChange={(e) => set({ maxRetries: Number(e.target.value) })}
                  className={inputClass}
                />
              </label>
              <label className={labelClass}>
                <span>Minutes between calls</span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={form.retryInterval}
                  onChange={(e) => set({ retryInterval: Number(e.target.value) })}
                  className={inputClass}
                />
              </label>
            </div>
            <label className={labelClass}>
              <span>Support extension (when the customer presses 9)</span>
              <input
                value={form.supportTransferExt}
                onChange={(e) => set({ supportTransferExt: e.target.value })}
                placeholder="101"
                className={inputClass}
              />
            </label>
            {canEdit && (
              <button type="submit" disabled={busy} className={buttonClass}>
                Save settings
              </button>
            )}
          </div>
        </fieldset>
      </form>

      {canEdit && saved?.isConfigured && (
        <form onSubmit={handleTest} className={cardClass}>
          <div>
            <h3 className="text-sm font-extrabold text-foreground">Test call</h3>
            <p className="text-xs text-muted-foreground mt-1">This places a real call with the saved settings, and may cost money.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 sm:max-w-md">
            <input
              type="tel"
              required
              aria-label="Your phone number"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="Your phone number"
              className={inputClass}
            />
            <button type="submit" disabled={busy} className={`${buttonClass} whitespace-nowrap`}>
              {busy ? 'Calling...' : 'Call me'}
            </button>
          </div>
          {testResult && (
            <p
              role="status"
              className={`p-3 rounded-xl border text-xs font-semibold ${
                testResult.success ? 'bg-success/8 border-success/30 text-success' : 'bg-destructive/8 border-destructive/30 text-destructive'
              }`}
            >
              {testResult.success ? 'The provider accepted the call. Your phone should ring soon.' : testResult.error}
            </p>
          )}
        </form>
      )}
    </div>
  );
};
