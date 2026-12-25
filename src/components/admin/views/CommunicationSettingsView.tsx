import React, { useState, useEffect, useCallback } from 'react';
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
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3" />
        {s === 'delivered' ? 'Delivered' : s === 'sent' ? 'Sent' : 'Connected'}
      </span>
    );
  }
  if (s === 'sandbox') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
        <FlaskConical className="w-3 h-3" />
        Sandbox Mode
      </span>
    );
  }
  if (s === 'waiting' || s === 'unconfirmed') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
        {s === 'waiting' ? 'Waiting for report' : 'No report'}
      </span>
    );
  }
  if (s === 'error' || s === 'failed' || s === 'permanent_failure' || s === 'undelivered') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
        <AlertCircle className="w-3 h-3" />
        {s === 'undelivered' ? 'Not delivered' : s === 'permanent_failure' ? 'Permanent Failure' : s === 'failed' ? 'Failed' : 'Error'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
      Disconnected
    </span>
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

  const loadSettings = useCallback(async () => {
    if (!canViewSettings) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await adminApi.getCommunicationSettings();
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
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#008080] mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Platform &amp; System Settings</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Communication Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage centralized SMS OTP gateways, transactional Email delivery, and encrypted dispatch audit logs.
          </p>
        </div>
      </div>

      {!canEdit && activeTab !== 'logs' && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>Read-only access: You can inspect gateway configuration status, but saving or running connection tests requires edit permission.</span>
        </div>
      )}

      {/* TAB 1: SMS GATEWAY SETTINGS */}
      {activeTab === 'sms' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSms}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">SMS Gateway Configuration</h2>
                <p className="text-xs text-slate-500">
                  Used for Customer/Seller Registration OTP and Forgot Password OTP verification.
                </p>
              </div>
              <StatusBadge status={settings?.sms_connection_status} />
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading SMS Gateway settings...</div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-800">Enable SMS Gateway</div>
                      <div className="text-[11px] text-slate-500">Allow live OTP &amp; SMS dispatch</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={smsEnabled}
                      disabled={!canEdit}
                      onChange={(e) => setSmsEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#008080]"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-800">Sandbox Test Mode</div>
                      <div className="text-[11px] text-slate-600">Test OTP flows locally without carrier billing</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={smsSandboxMode}
                      disabled={!canEdit}
                      onChange={(e) => setSmsSandboxMode(e.target.checked)}
                      className="w-4 h-4 accent-[#008080]"
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-800">Order Status SMS</div>
                    <div className="text-[11px] text-slate-500">
                      Text customers when an order is confirmed, shipped, delivered or cancelled. Each SMS uses credit.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={smsOrderUpdates}
                    disabled={!canEdit}
                    onChange={(e) => setSmsOrderUpdates(e.target.checked)}
                    className="w-4 h-4 accent-[#008080]"
                  />
                </label>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">SMS Provider</label>
                  <select
                    value={smsProvider}
                    disabled={!canEdit}
                    onChange={(e) => setSmsProvider(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#008080]"
                  >
                    {SMS_PROVIDERS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {SMS_PROVIDERS.find((p) => p.value === smsProvider)?.hint}
                  </p>
                </div>

                {smsProvider === 'mimsms' && (
                  <>
                    <div>
                      <label htmlFor="mimsms-username" className="block text-xs font-bold text-slate-700 mb-1.5">
                        MiMSMS Username
                      </label>
                      <input
                        id="mimsms-username"
                        type="text"
                        autoComplete="off"
                        value={smsUsername}
                        disabled={!canEdit}
                        onChange={(e) => setSmsUsername(e.target.value)}
                        placeholder="The email you use to sign in to MiMSMS"
                        className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                      />
                    </div>
                    <div className="p-3.5 rounded-xl border border-teal-200 bg-teal-50 text-[11px] text-slate-700">
                      <div className="font-bold text-slate-800 mb-1">Before you send, in your MiMSMS panel:</div>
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      API URL {smsProvider === 'custom_http' ? '(Required)' : '(Optional Override)'}
                    </label>
                    <input
                      type="url"
                      value={smsApiUrl}
                      disabled={!canEdit}
                      onChange={(e) => setSmsApiUrl(e.target.value)}
                      placeholder="https://smsplus.sslwireless.com/api/v3/send-sms"
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Sender ID / Masking</label>
                    <input
                      type="text"
                      value={smsSenderId}
                      disabled={!canEdit}
                      onChange={(e) => setSmsSenderId(e.target.value)}
                      placeholder="ARMarketBD"
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        {smsProvider === 'twilio' ? 'Account SID (API Key)' : 'API Key / Token'}
                      </label>
                      {settings?.has_sms_api_key && canEdit && (
                        <button
                          type="button"
                          onClick={() => handleClearSmsKey('clear_sms_api_key')}
                          className="text-[11px] text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Clear
                        </button>
                      )}
                    </div>
                    <input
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
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        {smsProvider === 'twilio' ? 'Auth Token (Secret)' : 'API Secret (Optional)'}
                      </label>
                      {settings?.has_sms_api_secret && canEdit && (
                        <button
                          type="button"
                          onClick={() => handleClearSmsKey('clear_sms_api_secret')}
                          className="text-[11px] text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Clear
                        </button>
                      )}
                    </div>
                    <input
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
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                </div>

                {canEdit && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={smsSaving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-xs disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{smsSaving ? 'Saving...' : 'Save SMS Settings'}</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </form>

          {/* SMS Test Connection Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xs h-fit">
            <h3 className="text-sm font-extrabold text-slate-900">Test SMS Connection</h3>
            <p className="text-xs text-slate-500">
              Saves no fake status — performs a real test dispatch through your saved SMS configuration or Sandbox Test Mode.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Test Mobile Number</label>
              <input
                type="tel"
                value={smsTestPhone}
                disabled={!canEdit}
                onChange={(e) => setSmsTestPhone(e.target.value)}
                placeholder="01711000000"
                className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
              />
            </div>

            {canEdit && (
              <button
                type="button"
                disabled={smsTesting}
                onClick={handleTestSms}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{smsTesting ? 'Testing Gateway...' : 'Test SMS Connection'}</span>
              </button>
            )}

            {smsTestBanner && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  smsTestBanner.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {smsTestBanner.text}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
              <div className="flex justify-between">
                <span>Current Status:</span>
                <span className="font-bold text-slate-700">{settings?.sms_connection_status || 'disconnected'}</span>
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
                <div className="p-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-100 mt-1">
                  <strong>Last Error:</strong> {settings.sms_last_error}
                </div>
              )}
            </div>

            {settings?.sms_provider === 'mimsms' && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
                <div className="flex justify-between">
                  <span>SMS Balance:</span>
                  <span className="font-bold text-slate-700 tabular-nums">{settings.sms_balance ?? 'Not checked'}</span>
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
                  <button
                    type="button"
                    disabled={smsBalanceLoading}
                    onClick={handleRefreshBalance}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${smsBalanceLoading ? 'animate-spin' : ''}`} />
                    <span>Refresh Balance</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EMAIL GATEWAY SETTINGS */}
      {activeTab === 'email' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveEmail}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Email Gateway Configuration</h2>
                <p className="text-xs text-slate-500">
                  Delivers Order Status emails and Seller Verification / Account Status emails asynchronously.
                </p>
              </div>
              <StatusBadge status={settings?.email_connection_status} />
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500">Loading Email Gateway settings...</div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-800">Enable Email Gateway</div>
                      <div className="text-[11px] text-slate-500">Allow transactional email dispatch</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={emailEnabled}
                      disabled={!canEdit}
                      onChange={(e) => setEmailEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#008080]"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-800">Sandbox Mode</div>
                      <div className="text-[11px] text-slate-600">Capture emails locally for safe QA testing</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={emailSandboxMode}
                      disabled={!canEdit}
                      onChange={(e) => setEmailSandboxMode(e.target.checked)}
                      className="w-4 h-4 accent-[#008080]"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Provider</label>
                  <select
                    value={emailProvider}
                    disabled={!canEdit}
                    onChange={(e) => setEmailProvider(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-[#008080]"
                  >
                    {EMAIL_PROVIDERS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {EMAIL_PROVIDERS.find((p) => p.value === emailProvider)?.hint}
                  </p>
                </div>

                {emailProvider === 'custom_smtp' ? (
                  <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">SMTP Host</label>
                        <input
                          type="text"
                          value={emailSmtpHost}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpHost(e.target.value)}
                          placeholder="smtp.hostinger.com"
                          className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">SMTP Port</label>
                        <input
                          type="number"
                          value={emailSmtpPort}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpPort(Number(e.target.value || 587))}
                          className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-[#008080]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">SMTP Username</label>
                        <input
                          type="text"
                          value={emailSmtpUser}
                          disabled={!canEdit}
                          onChange={(e) => setEmailSmtpUser(e.target.value)}
                          placeholder="noreply@armarketbd.com"
                          className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700">SMTP Password</label>
                          {settings?.has_email_smtp_pass && canEdit && (
                            <button
                              type="button"
                              onClick={() => handleClearEmailSecret('clear_email_smtp_pass')}
                              className="text-[11px] text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Clear
                            </button>
                          )}
                        </div>
                        <input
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
                          className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={emailSmtpSecure}
                        disabled={!canEdit}
                        onChange={(e) => setEmailSmtpSecure(e.target.checked)}
                        className="w-4 h-4 accent-[#008080]"
                      />
                      <span>Use Direct SSL/TLS (typically Port 465)</span>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-bold text-slate-700">Provider API Key</label>
                          {settings?.has_email_api_key && canEdit && (
                            <button
                              type="button"
                              onClick={() => handleClearEmailSecret('clear_email_api_key')}
                              className="text-[11px] text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Clear
                            </button>
                          )}
                        </div>
                        <input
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
                          className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                        />
                      </div>

                      {emailProvider === 'mailgun' ? (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">Mailgun Domain</label>
                          <input
                            type="text"
                            value={emailDomain}
                            disabled={!canEdit}
                            onChange={(e) => setEmailDomain(e.target.value)}
                            placeholder="mg.armarketbd.com"
                            className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            API URL (Optional Override)
                          </label>
                          <input
                            type="url"
                            value={emailApiUrl}
                            disabled={!canEdit}
                            onChange={(e) => setEmailApiUrl(e.target.value)}
                            placeholder="Leave blank for default provider endpoint"
                            className="w-full px-3.5 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Sender Email Address</label>
                    <input
                      type="email"
                      value={emailSenderAddress}
                      disabled={!canEdit}
                      onChange={(e) => setEmailSenderAddress(e.target.value)}
                      placeholder="noreply@armarketbd.com"
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Sender Display Name</label>
                    <input
                      type="text"
                      value={emailSenderName}
                      disabled={!canEdit}
                      onChange={(e) => setEmailSenderName(e.target.value)}
                      placeholder="AR Market BD"
                      className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                </div>

                {canEdit && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={emailSaving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-xs disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{emailSaving ? 'Saving...' : 'Save Email Settings'}</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </form>

          {/* Email Test Connection Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xs h-fit">
            <h3 className="text-sm font-extrabold text-slate-900">Test Email Connection</h3>
            <p className="text-xs text-slate-500">
              Verifies SMTP handshake / API credentials and optionally sends a real test email.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Recipient Test Email</label>
              <input
                type="email"
                value={emailTestRecipient}
                disabled={!canEdit}
                onChange={(e) => setEmailTestRecipient(e.target.value)}
                placeholder="admin@armarket.com"
                className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
              />
            </div>

            {canEdit && (
              <button
                type="button"
                disabled={emailTesting}
                onClick={handleTestEmail}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{emailTesting ? 'Testing Gateway...' : 'Test Email Connection'}</span>
              </button>
            )}

            {emailTestBanner && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  emailTestBanner.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {emailTestBanner.text}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
              <div className="flex justify-between">
                <span>Current Status:</span>
                <span className="font-bold text-slate-700">{settings?.email_connection_status || 'disconnected'}</span>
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
                <div className="p-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-100 mt-1">
                  <strong>Last Error:</strong> {settings.email_last_error}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMMUNICATION LOGS & QUEUE */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          {/* Queue KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Sent Emails/SMS</div>
              <div className="text-xl font-extrabold text-emerald-700 tabular-nums mt-1">{queueStats.sent}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Pending Queue</div>
              <div className="text-xl font-extrabold text-[#008080] tabular-nums mt-1">{queueStats.pending}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Retry Scheduled</div>
              <div className="text-xl font-extrabold text-amber-700 tabular-nums mt-1">{queueStats.failed}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-slate-500 uppercase">Perm. Failed</div>
                <div className="text-xl font-extrabold text-rose-700 tabular-nums mt-1">
                  {queueStats.permanent_failure}
                </div>
              </div>
              {canEdit && (queueStats.pending > 0 || queueStats.failed > 0) && (
                <button
                  type="button"
                  disabled={flushingQueue}
                  onClick={handleFlushQueue}
                  className="px-2.5 py-1.5 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold cursor-pointer"
                >
                  {flushingQueue ? 'Running...' : 'Flush Now'}
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search masked recipient, provider, or error..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>

              <select
                value={logChannel}
                onChange={(e) => setLogChannel(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">All Channels</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
              </select>

              <select
                value={logCategory}
                onChange={(e) => setLogCategory(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">All Categories</option>
                <option value="otp_registration">Registration OTP</option>
                <option value="otp_password_reset">Password Reset OTP</option>
                <option value="order_status">Order Status</option>
                <option value="order_placed">Order Placed</option>
                <option value="order_payment">Order Payment</option>
                <option value="seller_status">Seller Status</option>
                <option value="connection_test">Connection Test</option>
              </select>

              <select
                value={logStatus}
                onChange={(e) => setLogStatus(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="sent">Sent</option>
                <option value="waiting">Waiting for report</option>
                <option value="delivered">Delivered</option>
                <option value="undelivered">Not delivered</option>
                <option value="unconfirmed">No report</option>
                <option value="sandbox">Sandbox</option>
                <option value="failed">Failed</option>
                <option value="permanent_failure">Permanent Failure</option>
              </select>

              <button
                type="button"
                onClick={loadLogs}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="text-[11px] text-slate-500 font-medium">
              Showing {logs.length} of {logsTotal} audit entries. PII is masked and OTP codes/secrets are never recorded.
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3 border-b border-slate-200">Timestamp</th>
                    <th className="px-4 py-3 border-b border-slate-200">Channel</th>
                    <th className="px-4 py-3 border-b border-slate-200">Category</th>
                    <th className="px-4 py-3 border-b border-slate-200">Provider</th>
                    <th className="px-4 py-3 border-b border-slate-200">Recipient</th>
                    <th className="px-4 py-3 border-b border-slate-200">Status</th>
                    <th className="px-4 py-3 border-b border-slate-200">Retries</th>
                    <th className="px-4 py-3 border-b border-slate-200">Error / Diagnostic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                        {logsLoading ? 'Loading communication logs...' : 'No communication log entries match your filters.'}
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 font-bold uppercase text-slate-700">{log.channel}</td>
                        <td className="px-4 py-2.5 text-slate-700">{log.category}</td>
                        <td className="px-4 py-2.5 text-slate-600">{log.provider}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-700">{log.recipient_masked}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={log.status} />
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-600">{log.retry_count}</td>
                        <td className="px-4 py-2.5 text-rose-600 max-w-xs truncate" title={log.error_message || ''}>
                          {log.error_message || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
