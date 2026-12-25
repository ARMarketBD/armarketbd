import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  MessageSquare,
  Mail,
  ScrollText,
  Save,
  Send,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Search,
  Lock,
  FlaskConical,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  adminApi,
  CommunicationLogItem,
  CommunicationQueueStats,
  CommunicationSettingsMasked,
} from '../../../services/adminApi';
import { hasModuleActionPermission, isFullAdminSubject } from '../../../utils/rbacCatalog';
import { Checkbox } from '../../ui/checkbox';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Input } from '../../ui/input';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Badge } from '../../ui/badge';
import { Card } from '../../ui/card';
import { Label } from '../../ui/label';

export type CommunicationTabMode = 'sms' | 'email' | 'logs';

interface CommunicationSettingsViewProps {
  mode?: CommunicationTabMode;
  onNavigateView?: (view: any) => void;
  onShowToast: (msg: string) => void;
}

const SMS_PROVIDERS = [
  { value: 'ssl_wireless', label: 'SSL Wireless', hint: 'Bangladesh enterprise SMS gateway (JSON token API).' },
  { value: 'bulksmsbd', label: 'BulkSMSBD', hint: 'BulkSMSBD API (api_key + senderid).' },
  { value: 'mimsms', label: 'MiMSMS', hint: 'MiMSMS API. Needs your username, API key and registered Sender ID.' },
  { value: 'twilio', label: 'Twilio', hint: 'Global SMS API (Account SID as API Key + Auth Token as Secret).' },
  { value: 'custom_http', label: 'Custom HTTP API', hint: 'Generic JSON POST SMS gateway endpoint.' },
] as const;

const EMAIL_PROVIDERS = [
  { value: 'custom_smtp', label: 'Custom SMTP', hint: 'Standard SMTP / TLS host via Nodemailer.' },
  { value: 'sendgrid', label: 'SendGrid API', hint: 'SendGrid v3 Mail Send API.' },
  { value: 'mailgun', label: 'Mailgun API', hint: 'Mailgun v3 Messages API (requires Domain + API Key).' },
  { value: 'resend', label: 'Resend API', hint: 'Resend Transactional Email API.' },
] as const;

function StatusBadge({ status }: { status?: string }) {
  const s = String(status || 'disconnected').toLowerCase();
  if (s === 'connected' || s === 'sent' || s === 'delivered') {
    return (
      <Badge variant="success" >
        <CheckCircle2 className="w-3 h-3" />
        {s === 'delivered' ? 'Delivered' : s === 'sent' ? 'Sent' : 'Connected'}
      </Badge>
    );
  }
  if (s === 'sandbox') {
    return (
      <Badge variant="warning" >
        <FlaskConical className="w-3 h-3" />
        Sandbox Mode
      </Badge>
    );
  }
  if (s === 'waiting' || s === 'unconfirmed') {
    return (
      <Badge variant="secondary" >
        {s === 'waiting' ? 'Waiting for report' : 'No report'}
      </Badge>
    );
  }
  if (s === 'error' || s === 'failed' || s === 'permanent_failure' || s === 'undelivered') {
    return (
      <Badge variant="destructive" >
        <AlertCircle className="w-3 h-3" />
        {s === 'undelivered' ? 'Not delivered' : s === 'permanent_failure' ? 'Permanent Failure' : s === 'failed' ? 'Failed' : 'Error'}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" >
      Disconnected
    </Badge>
  );
}

export const CommunicationSettingsView: React.FC<CommunicationSettingsViewProps> = ({
  mode = 'sms',
  onNavigateView,
  onShowToast,
}) => {
  const { user } = useAuth();
  const canEdit =
    isFullAdminSubject(user) || hasModuleActionPermission(user, 'communication-settings', 'edit');
  const canViewSettings =
    isFullAdminSubject(user) || hasModuleActionPermission(user, 'communication-settings', 'view');
  const canViewLogs =
    isFullAdminSubject(user) ||
    hasModuleActionPermission(user, 'communication-logs', 'view') ||
    canViewSettings;

  const [activeTab, setActiveTab] = useState<CommunicationTabMode>(mode);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<CommunicationSettingsMasked | null>(null);
  const [queueStats, setQueueStats] = useState<CommunicationQueueStats>({
    pending: 0,
    failed: 0,
    permanent_failure: 0,
    sent: 0,
  });

  // SMS Form State (write-only secrets stay blank unless changing)
  const [smsProvider, setSmsProvider] = useState<CommunicationSettingsMasked['sms_provider']>('ssl_wireless');
  const [smsUsername, setSmsUsername] = useState('');
  const [smsOrderUpdates, setSmsOrderUpdates] = useState(false);
  const [smsBalanceLoading, setSmsBalanceLoading] = useState(false);
  const [smsApiUrl, setSmsApiUrl] = useState('');
  const [smsApiKeyInput, setSmsApiKeyInput] = useState('');
  const [smsApiSecretInput, setSmsApiSecretInput] = useState('');
  const [smsSenderId, setSmsSenderId] = useState('');
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [smsSandboxMode, setSmsSandboxMode] = useState(false);
  const [smsTestPhone, setSmsTestPhone] = useState('01711000000');
  const [smsSaving, setSmsSaving] = useState(false);
  const [smsTesting, setSmsTesting] = useState(false);
  const [smsTestBanner, setSmsTestBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Email Form State (write-only secrets stay blank unless changing)
  const [emailProvider, setEmailProvider] = useState<'custom_smtp' | 'sendgrid' | 'mailgun' | 'resend'>('custom_smtp');
  const [emailSmtpHost, setEmailSmtpHost] = useState('');
  const [emailSmtpPort, setEmailSmtpPort] = useState(587);
  const [emailSmtpSecure, setEmailSmtpSecure] = useState(false);
  const [emailSmtpUser, setEmailSmtpUser] = useState('');
  const [emailSmtpPassInput, setEmailSmtpPassInput] = useState('');
  const [emailApiUrl, setEmailApiUrl] = useState('');
  const [emailApiKeyInput, setEmailApiKeyInput] = useState('');
  const [emailDomain, setEmailDomain] = useState('');
  const [emailSenderAddress, setEmailSenderAddress] = useState('');
  const [emailSenderName, setEmailSenderName] = useState('AR Market BD');
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailSandboxMode, setEmailSandboxMode] = useState(false);
  const [emailTestRecipient, setEmailTestRecipient] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailTesting, setEmailTesting] = useState(false);
  const [emailTestBanner, setEmailTestBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Logs State
  const [logs, setLogs] = useState<CommunicationLogItem[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logChannel, setLogChannel] = useState('all');
  const [logStatus, setLogStatus] = useState('all');
  const [logCategory, setLogCategory] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [flushingQueue, setFlushingQueue] = useState(false);

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

  const hydrateFromSettings = useCallback((s: CommunicationSettingsMasked) => {
    setSettings(s);
    setSmsProvider(s.sms_provider);
    setSmsApiUrl(s.sms_api_url || '');
    setSmsUsername(s.sms_username || '');
    setSmsOrderUpdates(Boolean(s.sms_order_updates_enabled));
    setSmsSenderId(s.sms_sender_id || '');
    setSmsEnabled(Boolean(s.sms_enabled));
    setSmsSandboxMode(Boolean(s.sms_sandbox_mode));
    setSmsApiKeyInput('');
    setSmsApiSecretInput('');

    setEmailProvider(s.email_provider);
    setEmailSmtpHost(s.email_smtp_host || '');
    setEmailSmtpPort(Number(s.email_smtp_port || 587));
    setEmailSmtpSecure(Boolean(s.email_smtp_secure));
    setEmailSmtpUser(s.email_smtp_user || '');
    setEmailApiUrl(s.email_api_url || '');
    setEmailDomain(s.email_domain || '');
    setEmailSenderAddress(s.email_sender_address || '');
    setEmailSenderName(s.email_sender_name || 'AR Market BD');
    setEmailEnabled(Boolean(s.email_enabled));
    setEmailSandboxMode(Boolean(s.email_sandbox_mode));
    setEmailSmtpPassInput('');
    setEmailApiKeyInput('');
  }, []);

  const latestLoad = useRef(0);
  const loadSettings = useCallback(async () => {
    if (!canViewSettings) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const load = ++latestLoad.current;
    const res = await adminApi.getCommunicationSettings();
    // A late answer to an older load must not undo what the admin has changed since.
    if (load !== latestLoad.current) return;
    if (res.success && res.settings) {
      hydrateFromSettings(res.settings);
    }
    if (res.queueStats) {
      setQueueStats(res.queueStats);
    }
    setLoading(false);
  }, [canViewSettings, hydrateFromSettings]);

  const loadLogs = useCallback(async () => {
    if (!canViewLogs) return;
    setLogsLoading(true);
    const res = await adminApi.getCommunicationLogs({
      channel: logChannel,
      status: logStatus,
      category: logCategory,
      search: logSearch,
      limit: 60,
    });
    if (res.success) {
      setLogs(res.logs || []);
      setLogsTotal(Number(res.total || 0));
      if (res.queueStats) setQueueStats(res.queueStats);
    }
    setLogsLoading(false);
  }, [canViewLogs, logChannel, logStatus, logCategory, logSearch]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (activeTab === 'logs') {
      loadLogs();
    }
  }, [activeTab, loadLogs]);

  const switchTab = (next: CommunicationTabMode) => {
    setActiveTab(next);
    if (onNavigateView) {
      onNavigateView(
        next === 'sms'
          ? 'communication-sms'
          : next === 'email'
          ? 'communication-email'
          : 'communication-logs'
      );
    }
  };

  /** Names the MiMSMS fields that are still empty, or returns an empty string. */
  const missingMimsmsFields = (values: { username: string; hasKey: boolean; senderId: string }) =>
    [!values.username && 'Username', !values.hasKey && 'API Key', !values.senderId && 'Sender ID'].filter(Boolean).join(', ');

  const handleSaveSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (smsProvider === 'mimsms' && smsEnabled) {
      const missing = missingMimsmsFields({
        username: smsUsername.trim(),
        hasKey: Boolean(smsApiKeyInput.trim() || settings?.has_sms_api_key),
        senderId: smsSenderId.trim(),
      });
      if (missing) {
        onShowToast(`Fill in these MiMSMS fields first: ${missing}.`);
        return;
      }
    }
    setSmsSaving(true);
    setSmsTestBanner(null);
    const payload: Record<string, any> = {
      sms_enabled: smsEnabled,
      sms_provider: smsProvider,
      sms_api_url: smsApiUrl.trim(),
      sms_username: smsUsername.trim(),
      sms_order_updates_enabled: smsOrderUpdates,
      sms_sender_id: smsSenderId.trim(),
      sms_sandbox_mode: smsSandboxMode,
    };
    if (smsApiKeyInput.trim()) payload.sms_api_key = smsApiKeyInput.trim();
    if (smsApiSecretInput.trim()) payload.sms_api_secret = smsApiSecretInput.trim();

    const res = await adminApi.saveSmsSettings(payload);
    setSmsSaving(false);
    if (res.success && res.settings) {
      hydrateFromSettings(res.settings);
      onShowToast('SMS Gateway settings saved successfully.');
    } else {
      onShowToast(res.error || 'Failed to save SMS Gateway settings.');
    }
  };

  const handleClearSmsKey = async (field: 'clear_sms_api_key' | 'clear_sms_api_secret') => {
    if (!canEdit) return;
    const res = await adminApi.saveSmsSettings({ [field]: true });
    if (res.success && res.settings) {
      hydrateFromSettings(res.settings);
      onShowToast('Stored SMS credential cleared.');
    }
  };

  const handleRefreshBalance = async () => {
    setSmsBalanceLoading(true);
    const res = await adminApi.refreshSmsBalance();
    setSmsBalanceLoading(false);
    if (res.settings) setSettings(res.settings);
    onShowToast(res.success ? 'SMS balance updated.' : res.error || 'Failed to check the SMS balance.');
  };

  const handleTestSms = async () => {
    if (!canEdit) return;
    // The test uses the saved settings, not unsaved changes in the form.
    if (settings?.sms_provider === 'mimsms' && !settings.sms_sandbox_mode) {
      const missing = missingMimsmsFields({
        username: settings.sms_username,
        hasKey: settings.has_sms_api_key,
        senderId: settings.sms_sender_id,
      });
      if (missing) {
        setSmsTestBanner({ ok: false, text: `Save these MiMSMS fields first: ${missing}.` });
        return;
      }
    }
    setSmsTesting(true);
    setSmsTestBanner(null);
    const res = await adminApi.testSmsConnection(smsTestPhone.trim());
    setSmsTesting(false);
    if (res.settings) {
      setSettings(res.settings);
    }
    if (res.success) {
      setSmsTestBanner({ ok: true, text: res.message || 'SMS connection verified.' });
      onShowToast(res.message || 'SMS connection verified.');
    } else {
      setSmsTestBanner({ ok: false, text: res.error || res.message || 'SMS connection test failed.' });
      onShowToast(res.error || 'SMS connection test failed.');
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setEmailSaving(true);
    setEmailTestBanner(null);
    const payload: Record<string, any> = {
      email_enabled: emailEnabled,
      email_provider: emailProvider,
      email_smtp_host: emailSmtpHost.trim(),
      email_smtp_port: Number(emailSmtpPort || 587),
      email_smtp_secure: emailSmtpSecure,
      email_smtp_user: emailSmtpUser.trim(),
      email_api_url: emailApiUrl.trim(),
      email_domain: emailDomain.trim(),
      email_sender_address: emailSenderAddress.trim(),
      email_sender_name: emailSenderName.trim() || 'AR Market BD',
      email_sandbox_mode: emailSandboxMode,
    };
    if (emailSmtpPassInput.trim()) payload.email_smtp_pass = emailSmtpPassInput.trim();
    if (emailApiKeyInput.trim()) payload.email_api_key = emailApiKeyInput.trim();

    const res = await adminApi.saveEmailSettings(payload);
    setEmailSaving(false);
    if (res.success && res.settings) {
      hydrateFromSettings(res.settings);
      onShowToast('Email Gateway settings saved successfully.');
    } else {
      onShowToast(res.error || 'Failed to save Email Gateway settings.');
    }
  };

  const handleClearEmailSecret = async (field: 'clear_email_smtp_pass' | 'clear_email_api_key') => {
    if (!canEdit) return;
    const res = await adminApi.saveEmailSettings({ [field]: true });
    if (res.success && res.settings) {
      hydrateFromSettings(res.settings);
      onShowToast('Stored Email credential cleared.');
    }
  };

  const handleTestEmail = async () => {
    if (!canEdit) return;
    setEmailTesting(true);
    setEmailTestBanner(null);
    const res = await adminApi.testEmailConnection(emailTestRecipient.trim());
    setEmailTesting(false);
    if (res.settings) {
      setSettings(res.settings);
    }
    if (res.success) {
      setEmailTestBanner({ ok: true, text: res.message || 'Email gateway verified.' });
      onShowToast(res.message || 'Email gateway verified.');
    } else {
      setEmailTestBanner({ ok: false, text: res.error || res.message || 'Email connection test failed.' });
      onShowToast(res.error || 'Email connection test failed.');
    }
  };

  const handleFlushQueue = async () => {
    if (!canEdit) return;
    setFlushingQueue(true);
    const res = await adminApi.flushNotificationQueue();
    setFlushingQueue(false);
    if (res.success) {
      if (res.queueStats) setQueueStats(res.queueStats);
      onShowToast(`Processed ${res.processed || 0} queued notification(s) (${res.sent || 0} sent, ${res.failed || 0} failed).`);
      loadLogs();
    } else {
      onShowToast(res.error || 'Failed to flush queue.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card className="block p-5 sm:p-6 gap-0 overflow-visible">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Platform &amp; System Settings</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">
            Communication Settings
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Manage centralized SMS OTP gateways, transactional Email delivery, and encrypted dispatch audit logs.
          </p>
        </div>
      </Card>

      {!canEdit && activeTab !== 'logs' && (
        <div className="bg-warning/8 border border-warning/30 text-warning rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Read-only access: You can inspect gateway configuration status, but saving or running connection tests requires edit permission.</span>
        </div>
      )}

      {/* TAB 1: SMS GATEWAY SETTINGS */}
      {activeTab === 'sms' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSms}
            className="lg:col-span-2 bg-card rounded-2xl border border-border p-6 space-y-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <h2 className="text-base font-bold text-foreground">SMS Gateway Configuration</h2>
                <p className="text-xs text-muted-foreground">
                  Used for Customer/Seller Registration OTP and Forgot Password OTP verification.
                </p>
              </div>
              <StatusBadge status={settings?.sms_connection_status} />
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">Loading SMS Gateway settings...</div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-muted cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-foreground">Enable SMS Gateway</div>
                      <div className="text-2xs text-muted-foreground">Allow live OTP &amp; SMS dispatch</div>
                    </div>
                    <Checkbox
                      checked={smsEnabled}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => setSmsEnabled(checked === true)}
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-warning/30 bg-warning/4 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-foreground">Sandbox Test Mode</div>
                      <div className="text-2xs text-muted-foreground">Test OTP flows locally without carrier billing</div>
                    </div>
                    <Checkbox
                      checked={smsSandboxMode}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => setSmsSandboxMode(checked === true)}
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-muted cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-foreground">Order Status SMS</div>
                    <div className="text-2xs text-muted-foreground">
                      Text customers when an order is confirmed, shipped, delivered or cancelled. Each SMS uses credit.
                    </div>
                  </div>
                  <Checkbox
                    checked={smsOrderUpdates}
                    disabled={!canEdit}
                    onCheckedChange={(checked) => setSmsOrderUpdates(checked === true)}
                  />
                </label>

                <div>
                  <Label htmlFor="communication-settings-sms-provider" className="block text-xs font-bold text-foreground mb-1.5">SMS Provider</Label>
                  <NativeSelect id="communication-settings-sms-provider"
                    value={smsProvider}
                    disabled={!canEdit}
                    onChange={(e) => setSmsProvider(e.target.value as any)}
                    className="w-full"
                  >
                    {SMS_PROVIDERS.map((p) => (
                      <NativeSelectOption key={p.value} value={p.value}>
                        {p.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <p className="text-2xs text-muted-foreground mt-1">
                    {SMS_PROVIDERS.find((p) => p.value === smsProvider)?.hint}
                  </p>
                </div>

                {smsProvider === 'mimsms' && (
                  <>
                    <div>
                      <label htmlFor="mimsms-username" className="block text-xs font-bold text-foreground mb-1.5">
                        MiMSMS Username
                      </label>
                      <Input
                        id="mimsms-username"
                        type="text"
                        autoComplete="off"
                        value={smsUsername}
                        disabled={!canEdit}
                        onChange={(e) => setSmsUsername(e.target.value)}
                        placeholder="The email you use to sign in to MiMSMS"
                      />
                    </div>
                    <div className="p-3.5 rounded-xl border border-primary/30 bg-primary/8 text-2xs text-foreground">
                      <div className="font-bold text-foreground mb-1">Before you send, in your MiMSMS panel:</div>
                      <ol className="list-decimal pl-4 space-y-0.5">
                        <li>Create and activate an API key.</li>
                        <li>Add this server&apos;s IP address and domain to the whitelist.</li>
                        <li>Register your Sender ID and wait for approval.</li>
                      </ol>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="communication-settings-api-url" className="block text-xs font-bold text-foreground mb-1.5">
                      API URL {smsProvider === 'custom_http' ? '(Required)' : '(Optional Override)'}
                    </Label>
                    <Input id="communication-settings-api-url"
                      type="url"
                      value={smsApiUrl}
                      disabled={!canEdit}
                      onChange={(e) => setSmsApiUrl(e.target.value)}
                      placeholder="https://smsplus.sslwireless.com/api/v3/send-sms"
                    />
                  </div>

                  <div>
                    <Label htmlFor="communication-settings-sender-id-masking" className="block text-xs font-bold text-foreground mb-1.5">Sender ID / Masking</Label>
                    <Input id="communication-settings-sender-id-masking"
                      type="text"
                      value={smsSenderId}
                      disabled={!canEdit}
                      onChange={(e) => setSmsSenderId(e.target.value)}
                      placeholder="ARMarketBD"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <Label htmlFor="communication-settings-field" className="text-xs font-bold text-foreground">
                        {smsProvider === 'twilio' ? 'Account SID (API Key)' : 'API Key / Token'}
                      </Label>
                      {settings?.has_sms_api_key && canEdit && (
                        <Button
                          type="button"
                          onClick={() => handleClearSmsKey('clear_sms_api_key')}
                          variant="destructive" size="sm"
                        >
                          <Trash2 data-icon="inline-start" /> Clear
                        </Button>
                      )}
                    </div>
                    <Input id="communication-settings-field"
                      type="password"
                      autoComplete="new-password"
                      value={smsApiKeyInput}
                      disabled={!canEdit}
                      onChange={(e) => setSmsApiKeyInput(e.target.value)}
                      placeholder={
                        settings?.has_sms_api_key
                          ? `Saved (${settings.sms_api_key_masked}) — type to replace`
                          : 'Enter API Key'
                      }
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <Label htmlFor="communication-settings-field-2" className="text-xs font-bold text-foreground">
                        {smsProvider === 'twilio' ? 'Auth Token (Secret)' : 'API Secret (Optional)'}
                      </Label>
                      {settings?.has_sms_api_secret && canEdit && (
                        <Button
                          type="button"
                          onClick={() => handleClearSmsKey('clear_sms_api_secret')}
                          variant="destructive" size="sm"
                        >
                          <Trash2 data-icon="inline-start" /> Clear
                        </Button>
                      )}
                    </div>
                    <Input id="communication-settings-field-2"
                      type="password"
                      autoComplete="new-password"
                      value={smsApiSecretInput}
                      disabled={!canEdit}
                      onChange={(e) => setSmsApiSecretInput(e.target.value)}
                      placeholder={
                        settings?.has_sms_api_secret
                          ? `Saved (${settings.sms_api_secret_masked}) — type to replace`
                          : 'Enter API Secret'
                      }
                    />
                  </div>
                </div>

                {canEdit && (
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      disabled={smsSaving}
                      size="lg"
                    >
                      <Save data-icon="inline-start" />
                      <span>{smsSaving ? 'Saving...' : 'Save SMS Settings'}</span>
                    </Button>
                  </div>
                )}
              </>
            )}
          </form>

          {/* SMS Test Connection Panel */}
          <Card className="block p-6 space-y-4 h-fit gap-0 overflow-visible">
            <h3 className="text-sm font-bold text-foreground">Test SMS Connection</h3>
            <p className="text-xs text-muted-foreground">
              Saves no fake status — performs a real test dispatch through your saved SMS configuration or Sandbox Test Mode.
            </p>

            <div>
              <Label htmlFor="communication-settings-test-mobile-number" className="block text-xs font-bold text-foreground mb-1.5">Test Mobile Number</Label>
              <Input id="communication-settings-test-mobile-number"
                type="tel"
                value={smsTestPhone}
                disabled={!canEdit}
                onChange={(e) => setSmsTestPhone(e.target.value)}
                placeholder="01711000000"
              />
            </div>

            {canEdit && (
              <Button
                type="button"
                disabled={smsTesting}
                onClick={handleTestSms}
                size="lg" className="w-full"
              >
                <Send data-icon="inline-start" />
                <span>{smsTesting ? 'Testing Gateway...' : 'Test SMS Connection'}</span>
              </Button>
            )}

            {smsTestBanner && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  smsTestBanner.ok
                    ? 'bg-success/8 border-success/30 text-success'
                    : 'bg-destructive/8 border-destructive/30 text-destructive'
                }`}
              >
                {smsTestBanner.text}
              </div>
            )}

            <div className="pt-3 border-t border-border space-y-1.5 text-2xs text-muted-foreground">
              <div className="flex justify-between">
                <span>Current Status:</span>
                <span className="font-bold text-foreground">{settings?.sms_connection_status || 'disconnected'}</span>
              </div>
              <div className="flex justify-between">
                <span>Last Tested:</span>
                <span className="tabular-nums">
                  {settings?.sms_last_tested_at
                    ? new Date(settings.sms_last_tested_at).toLocaleString()
                    : 'Never'}
                </span>
              </div>
              {settings?.sms_last_error && (
                <div className="p-2 rounded-lg bg-destructive/8 text-destructive border border-destructive/20 mt-1">
                  <strong>Last Error:</strong> {settings.sms_last_error}
                </div>
              )}
            </div>

            {settings?.sms_provider === 'mimsms' && (
              <div className="pt-3 border-t border-border space-y-1.5 text-2xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>SMS Balance:</span>
                  <span className="font-bold text-foreground tabular-nums">{settings.sms_balance ?? 'Not checked'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Credit Expires:</span>
                  <span className="tabular-nums">{settings.sms_balance_expires_at || 'Unknown'}</span>
                </div>
                {settings.sms_balance_checked_at && (
                  <div className="flex justify-between">
                    <span>Checked:</span>
                    <span className="tabular-nums">{new Date(settings.sms_balance_checked_at).toLocaleString()}</span>
                  </div>
                )}
                {canEdit && (
                  <Button
                    type="button"
                    disabled={smsBalanceLoading}
                    onClick={handleRefreshBalance}
                    variant="outline"
                  >
                    <RefreshCw data-icon="inline-start" className={cn(smsBalanceLoading ? 'animate-spin' : '')} />
                    <span>Refresh Balance</span>
                  </Button>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: EMAIL GATEWAY SETTINGS */}
      {activeTab === 'email' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveEmail}
            className="lg:col-span-2 bg-card rounded-2xl border border-border p-6 space-y-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <h2 className="text-base font-bold text-foreground">Email Gateway Configuration</h2>
                <p className="text-xs text-muted-foreground">
                  Delivers Order Status emails and Seller Verification / Account Status emails asynchronously.
                </p>
              </div>
              <StatusBadge status={settings?.email_connection_status} />
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">Loading Email Gateway settings...</div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-muted cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-foreground">Enable Email Gateway</div>
                      <div className="text-2xs text-muted-foreground">Allow transactional email dispatch</div>
                    </div>
                    <Checkbox
                      checked={emailEnabled}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => setEmailEnabled(checked === true)}
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-warning/30 bg-warning/4 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-foreground">Sandbox Mode</div>
                      <div className="text-2xs text-muted-foreground">Capture emails locally for safe QA testing</div>
                    </div>
                    <Checkbox
                      checked={emailSandboxMode}
                      disabled={!canEdit}
                      onCheckedChange={(checked) => setEmailSandboxMode(checked === true)}
                    />
                  </label>
                </div>

                <div>
                  <Label htmlFor="communication-settings-email-provider" className="block text-xs font-bold text-foreground mb-1.5">Email Provider</Label>
                  <NativeSelect id="communication-settings-email-provider"
                    value={emailProvider}
                    disabled={!canEdit}
                    onChange={(e) => setEmailProvider(e.target.value as any)}
                    className="w-full"
                  >
                    {EMAIL_PROVIDERS.map((p) => (
                      <NativeSelectOption key={p.value} value={p.value}>
                        {p.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <p className="text-2xs text-muted-foreground mt-1">
                    {EMAIL_PROVIDERS.find((p) => p.value === emailProvider)?.hint}
                  </p>
                </div>

                {emailProvider === 'custom_smtp' ? (
                  <div className="space-y-4 p-4 rounded-xl bg-muted border border-border">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <Label htmlFor="communication-settings-smtp-host" className="block text-xs font-bold text-foreground mb-1.5">SMTP Host</Label>
                        <Input id="communication-settings-smtp-host"
                          type="text"
                          value={emailSmtpHost}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpHost(e.target.value)}
                          placeholder="smtp.hostinger.com"
                        />
                      </div>
                      <div>
                        <Label htmlFor="communication-settings-smtp-port" className="block text-xs font-bold text-foreground mb-1.5">SMTP Port</Label>
                        <Input id="communication-settings-smtp-port"
                          type="number"
                          value={emailSmtpPort}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpPort(Number(e.target.value || 587))}
                          className="tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="communication-settings-smtp-username" className="block text-xs font-bold text-foreground mb-1.5">SMTP Username</Label>
                        <Input id="communication-settings-smtp-username"
                          type="text"
                          value={emailSmtpUser}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpUser(e.target.value)}
                          placeholder="noreply@armarketbd.com"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <Label htmlFor="communication-settings-smtp-password" className="text-xs font-bold text-foreground">SMTP Password</Label>
                          {settings?.has_email_smtp_pass && canEdit && (
                            <Button
                              type="button"
                              onClick={() => handleClearEmailSecret('clear_email_smtp_pass')}
                              variant="destructive" size="sm"
                            >
                              <Trash2 data-icon="inline-start" /> Clear
                            </Button>
                          )}
                        </div>
                        <Input id="communication-settings-smtp-password"
                          type="password"
                          autoComplete="new-password"
                          value={emailSmtpPassInput}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpPassInput(e.target.value)}
                          placeholder={
                            settings?.has_email_smtp_pass
                              ? `Saved (${settings.email_smtp_pass_masked}) — type to replace`
                              : 'Enter SMTP Password'
                          }
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                      <Checkbox
                        checked={emailSmtpSecure}
                        disabled={!canEdit}
                        onCheckedChange={(checked) => setEmailSmtpSecure(checked === true)}
                      />
                      <span>Use Direct SSL/TLS (typically Port 465)</span>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4 p-4 rounded-xl bg-muted border border-border">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <Label htmlFor="communication-settings-provider-api-key" className="text-xs font-bold text-foreground">Provider API Key</Label>
                          {settings?.has_email_api_key && canEdit && (
                            <Button
                              type="button"
                              onClick={() => handleClearEmailSecret('clear_email_api_key')}
                              variant="destructive" size="sm"
                            >
                              <Trash2 data-icon="inline-start" /> Clear
                            </Button>
                          )}
                        </div>
                        <Input id="communication-settings-provider-api-key"
                          type="password"
                          autoComplete="new-password"
                          value={emailApiKeyInput}
                          disabled={!canEdit}
                          onChange={(e) => setEmailApiKeyInput(e.target.value)}
                          placeholder={
                            settings?.has_email_api_key
                              ? `Saved (${settings.email_api_key_masked}) — type to replace`
                              : 'Enter API Key'
                          }
                        />
                      </div>

                      {emailProvider === 'mailgun' ? (
                        <div>
                          <Label htmlFor="communication-settings-mailgun-domain" className="block text-xs font-bold text-foreground mb-1.5">Mailgun Domain</Label>
                          <Input id="communication-settings-mailgun-domain"
                            type="text"
                            value={emailDomain}
                            disabled={!canEdit}
                            onChange={(e) => setEmailDomain(e.target.value)}
                            placeholder="mg.armarketbd.com"
                          />
                        </div>
                      ) : (
                        <div>
                          <Label htmlFor="communication-settings-api-url-optional-override" className="block text-xs font-bold text-foreground mb-1.5">
                            API URL (Optional Override)
                          </Label>
                          <Input id="communication-settings-api-url-optional-override"
                            type="url"
                            value={emailApiUrl}
                            disabled={!canEdit}
                            onChange={(e) => setEmailApiUrl(e.target.value)}
                            placeholder="Leave blank for default provider endpoint"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="communication-settings-sender-email-address" className="block text-xs font-bold text-foreground mb-1.5">Sender Email Address</Label>
                    <Input id="communication-settings-sender-email-address"
                      type="email"
                      value={emailSenderAddress}
                      disabled={!canEdit}
                      onChange={(e) => setEmailSenderAddress(e.target.value)}
                      placeholder="noreply@armarketbd.com"
                    />
                  </div>
                  <div>
                    <Label htmlFor="communication-settings-sender-display-name" className="block text-xs font-bold text-foreground mb-1.5">Sender Display Name</Label>
                    <Input id="communication-settings-sender-display-name"
                      type="text"
                      value={emailSenderName}
                      disabled={!canEdit}
                      onChange={(e) => setEmailSenderName(e.target.value)}
                      placeholder="AR Market BD"
                    />
                  </div>
                </div>

                {canEdit && (
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="submit"
                      disabled={emailSaving}
                      size="lg"
                    >
                      <Save data-icon="inline-start" />
                      <span>{emailSaving ? 'Saving...' : 'Save Email Settings'}</span>
                    </Button>
                  </div>
                )}
              </>
            )}
          </form>

          {/* Email Test Connection Panel */}
          <Card className="block p-6 space-y-4 h-fit gap-0 overflow-visible">
            <h3 className="text-sm font-bold text-foreground">Test Email Connection</h3>
            <p className="text-xs text-muted-foreground">
              Verifies SMTP handshake / API credentials and optionally sends a real test email.
            </p>

            <div>
              <Label htmlFor="communication-settings-recipient-test-email" className="block text-xs font-bold text-foreground mb-1.5">Recipient Test Email</Label>
              <Input id="communication-settings-recipient-test-email"
                type="email"
                value={emailTestRecipient}
                disabled={!canEdit}
                onChange={(e) => setEmailTestRecipient(e.target.value)}
                placeholder="admin@armarket.com"
              />
            </div>

            {canEdit && (
              <Button
                type="button"
                disabled={emailTesting}
                onClick={handleTestEmail}
                size="lg" className="w-full"
              >
                <Send data-icon="inline-start" />
                <span>{emailTesting ? 'Testing Gateway...' : 'Test Email Connection'}</span>
              </Button>
            )}

            {emailTestBanner && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  emailTestBanner.ok
                    ? 'bg-success/8 border-success/30 text-success'
                    : 'bg-destructive/8 border-destructive/30 text-destructive'
                }`}
              >
                {emailTestBanner.text}
              </div>
            )}

            <div className="pt-3 border-t border-border space-y-1.5 text-2xs text-muted-foreground">
              <div className="flex justify-between">
                <span>Current Status:</span>
                <span className="font-bold text-foreground">{settings?.email_connection_status || 'disconnected'}</span>
              </div>
              <div className="flex justify-between">
                <span>Last Tested:</span>
                <span className="tabular-nums">
                  {settings?.email_last_tested_at
                    ? new Date(settings.email_last_tested_at).toLocaleString()
                    : 'Never'}
                </span>
              </div>
              {settings?.email_last_error && (
                <div className="p-2 rounded-lg bg-destructive/8 text-destructive border border-destructive/20 mt-1">
                  <strong>Last Error:</strong> {settings.email_last_error}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: COMMUNICATION LOGS & QUEUE */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          {/* Queue KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card className="block p-4 gap-0 overflow-visible">
              <div className="text-2xs font-bold text-muted-foreground uppercase">Sent Emails/SMS</div>
              <div className="text-xl font-bold text-success tabular-nums mt-1">{queueStats.sent}</div>
            </Card>
            <Card className="block p-4 gap-0 overflow-visible">
              <div className="text-2xs font-bold text-muted-foreground uppercase">Pending Queue</div>
              <div className="text-xl font-bold text-primary tabular-nums mt-1">{queueStats.pending}</div>
            </Card>
            <Card className="block p-4 gap-0 overflow-visible">
              <div className="text-2xs font-bold text-muted-foreground uppercase">Retry Scheduled</div>
              <div className="text-xl font-bold text-warning tabular-nums mt-1">{queueStats.failed}</div>
            </Card>
            <Card className="p-4 flex items-center justify-between gap-2 flex-row overflow-visible">
              <div>
                <div className="text-2xs font-bold text-muted-foreground uppercase">Perm. Failed</div>
                <div className="text-xl font-bold text-destructive tabular-nums mt-1">
                  {queueStats.permanent_failure}
                </div>
              </div>
              {canEdit && (queueStats.pending > 0 || queueStats.failed > 0) && (
                <Button
                  type="button"
                  disabled={flushingQueue}
                  onClick={handleFlushQueue}
                  size="sm"
                >
                  {flushingQueue ? 'Running...' : 'Flush Now'}
                </Button>
              )}
            </Card>
          </div>

          <Card className="block p-5 space-y-4 gap-0 overflow-visible">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search masked recipient, provider, or error..."
                  className="pl-9"
                />
              </div>

              <NativeSelect aria-label="All Channels"
                value={logChannel}
                onChange={(e) => setLogChannel(e.target.value)}
              >
                <NativeSelectOption value="all">All Channels</NativeSelectOption>
                <NativeSelectOption value="sms">SMS</NativeSelectOption>
                <NativeSelectOption value="email">Email</NativeSelectOption>
              </NativeSelect>

              <NativeSelect aria-label="All Categories"
                value={logCategory}
                onChange={(e) => setLogCategory(e.target.value)}
              >
                <NativeSelectOption value="all">All Categories</NativeSelectOption>
                <NativeSelectOption value="otp_registration">Registration OTP</NativeSelectOption>
                <NativeSelectOption value="otp_password_reset">Password Reset OTP</NativeSelectOption>
                <NativeSelectOption value="order_status">Order Status</NativeSelectOption>
                <NativeSelectOption value="order_placed">Order Placed</NativeSelectOption>
                <NativeSelectOption value="order_payment">Order Payment</NativeSelectOption>
                <NativeSelectOption value="seller_status">Seller Status</NativeSelectOption>
                <NativeSelectOption value="connection_test">Connection Test</NativeSelectOption>
              </NativeSelect>

              <NativeSelect aria-label="All Statuses"
                value={logStatus}
                onChange={(e) => setLogStatus(e.target.value)}
              >
                <NativeSelectOption value="all">All Statuses</NativeSelectOption>
                <NativeSelectOption value="sent">Sent</NativeSelectOption>
                <NativeSelectOption value="waiting">Waiting for report</NativeSelectOption>
                <NativeSelectOption value="delivered">Delivered</NativeSelectOption>
                <NativeSelectOption value="undelivered">Not delivered</NativeSelectOption>
                <NativeSelectOption value="unconfirmed">No report</NativeSelectOption>
                <NativeSelectOption value="sandbox">Sandbox</NativeSelectOption>
                <NativeSelectOption value="failed">Failed</NativeSelectOption>
                <NativeSelectOption value="permanent_failure">Permanent Failure</NativeSelectOption>
              </NativeSelect>

              <Button
                type="button"
                onClick={loadLogs}
                variant="outline"
              >
                <RefreshCw data-icon="inline-start" className={cn(logsLoading ? 'animate-spin' : '')} />
                <span>Refresh</span>
              </Button>
            </div>

            <div className="text-2xs text-muted-foreground font-medium">
              Showing {logs.length} of {logsTotal} audit entries. PII is masked and OTP codes/secrets are never recorded.
            </div>

            <div className="overflow-x-auto border border-border rounded-xl">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Recipient</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Retries</TableHead>
                    <TableHead>Error / Diagnostic</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground whitespace-normal">
                        {logsLoading ? 'Loading communication logs...' : 'No communication log entries match your filters.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-muted-foreground tabular-nums whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString()}
                        </TableCell>
                        <TableCell className="font-bold uppercase text-foreground whitespace-normal">{log.channel}</TableCell>
                        <TableCell className="text-foreground whitespace-normal">{log.category}</TableCell>
                        <TableCell className="text-muted-foreground whitespace-normal">{log.provider}</TableCell>
                        <TableCell className="font-mono text-foreground whitespace-normal">{log.recipient_masked}</TableCell>
                        <TableCell className="whitespace-normal">
                          <StatusBadge status={log.status} />
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground whitespace-normal">{log.retry_count}</TableCell>
                        <TableCell className="text-destructive max-w-xs truncate" title={log.error_message || ''}>
                          {log.error_message || '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
