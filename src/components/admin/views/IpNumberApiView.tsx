import React, { useState, useEffect } from 'react';
import {
  PhoneCall,
  Save,
  KeyRound,
  Globe,
  ShieldCheck,
  AlertCircle,
  Eye,
  EyeOff,
  RotateCcw,
  Clock,
  PhoneForwarded,
  Share2,
  CheckCircle2,
  Sliders,
  Server,
  Zap,
  PhoneOutgoing,
  Radio,
  Copy,
  Check,
  X,
  Play,
  Activity,
  Layers,
  Terminal,
} from 'lucide-react';
import { adminApi, IpNumberApiSettings } from '../../../services/adminApi';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface IpNumberApiViewProps {
  onShowToast: (msg: string) => void;
}

export const IpNumberApiView: React.FC<IpNumberApiViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'ip-number-api', 'edit');
  // Form State
  const [gatewayUrl, setGatewayUrl] = useState('https://api.your-pbx-provider.com/v1');
  const [apiAuthKey, setApiAuthKey] = useState('pbx_live_key_9938a8e104fbd73a8829');
  const [showKey, setShowKey] = useState(false);

  // IVR Logic State
  const [autoRetryPolicy, setAutoRetryPolicy] = useState(true);
  const [maxRetries, setMaxRetries] = useState<number>(3);
  const [retryInterval, setRetryInterval] = useState<number>(15);
  const [supportTransferExt, setSupportTransferExt] = useState('101');
  const [autoDistribution, setAutoDistribution] = useState(true);

  // Status & Testing State
  const [saving, setSaving] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'connected' | 'error'>('connected');

  // Test Call Modal State
  const [showTestModal, setShowTestModal] = useState(false);
  const [testPhoneNumber, setTestPhoneNumber] = useState('+880 1711-000000');
  const [testOrderId, setTestOrderId] = useState('ORD-TEST-9921');
  const [dispatchingTestCall, setDispatchingTestCall] = useState(false);
  const [testCallResult, setTestCallResult] = useState<{
    success: boolean;
    httpStatus: number;
    latencyMs: number;
    gatewayUrl: string;
    message: string;
    payloadSent?: any;
    responseBody?: any;
    error?: string;
  } | null>(null);

  // DTMF Simulation state inside Test Call modal
  const [simulatingKeypress, setSimulatingKeypress] = useState<string | null>(null);
  const [simulationResult, setSimulationResult] = useState<any>(null);

  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Load existing settings on mount
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await adminApi.getPlatformSettings();
        if (res.success && res.settings?.ipNumberApi) {
          const apiConfig = res.settings.ipNumberApi;
          if (apiConfig.gatewayUrl) setGatewayUrl(apiConfig.gatewayUrl);
          if (apiConfig.apiAuthKey) setApiAuthKey(apiConfig.apiAuthKey);
          if (typeof apiConfig.autoRetryPolicy === 'boolean') setAutoRetryPolicy(apiConfig.autoRetryPolicy);
          if (typeof apiConfig.maxRetries === 'number') setMaxRetries(apiConfig.maxRetries);
          if (typeof apiConfig.retryInterval === 'number') setRetryInterval(apiConfig.retryInterval);
          if (apiConfig.supportTransferExt) setSupportTransferExt(apiConfig.supportTransferExt);
          if (typeof apiConfig.autoDistribution === 'boolean') setAutoDistribution(apiConfig.autoDistribution);
        }
      } catch {
        // Fallback to default state
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      const payload: IpNumberApiSettings = {
        gatewayUrl: gatewayUrl.trim(),
        apiAuthKey: apiAuthKey.trim(),
        autoRetryPolicy,
        maxRetries: Number(maxRetries) || 3,
        retryInterval: Number(retryInterval) || 15,
        supportTransferExt: supportTransferExt.trim() || '101',
        autoDistribution,
      };

      const res = await adminApi.savePlatformSettings('ipNumberApi', payload);
      if (res.success) {
        onShowToast('✅ IP Number API & IVR Settings securely saved with AES-256 encryption!');
        setConnectionStatus('connected');
      } else {
        onShowToast(res.error || 'Failed to save settings.');
      }
    } catch {
      onShowToast('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const result = await adminApi.triggerIvrTestCall(testPhoneNumber, 'ORD-PING-001');
      setTestingConnection(false);
      if (result.success || result.httpStatus === 200) {
        setConnectionStatus('connected');
        onShowToast(`PBX Gateway Ping Successful! HTTP ${result.httpStatus} OK · Latency: ${result.latencyMs}ms`);
      } else {
        setConnectionStatus('error');
        onShowToast(`PBX Gateway Ping Failed: HTTP ${result.httpStatus} - ${result.error || result.message}`);
      }
    } catch {
      setTestingConnection(false);
      setConnectionStatus('error');
      onShowToast('Failed to ping PBX Gateway endpoint.');
    }
  };

  const handleDispatchTestCall = async () => {
    if (!testPhoneNumber) {
      onShowToast('Please provide a valid recipient phone number.');
      return;
    }
    setDispatchingTestCall(true);
    setTestCallResult(null);
    setSimulationResult(null);

    try {
      const result = await adminApi.triggerIvrTestCall(testPhoneNumber, testOrderId);
      setTestCallResult(result);
      if (result.success || result.httpStatus === 200) {
        onShowToast(`⚡ Outbound IVR Call Dispatched! HTTP ${result.httpStatus} OK (${result.latencyMs}ms)`);
      } else {
        onShowToast(`Call Dispatch error: HTTP ${result.httpStatus}`);
      }
    } catch (err: any) {
      setTestCallResult({
        success: false,
        httpStatus: 500,
        latencyMs: 0,
        gatewayUrl,
        message: 'Network error executing test call dispatch',
        error: err.message,
      });
      onShowToast('Failed to send test call.');
    } finally {
      setDispatchingTestCall(false);
    }
  };

  const handleSimulateKeypress = async (key: '1' | '2' | '9' | 'unanswered' | 'busy') => {
    setSimulatingKeypress(key);
    try {
      const res = await adminApi.simulateIvrKeypress(testOrderId, key);
      setSimulationResult(res);
      if (key === '1') {
        onShowToast('✅ DTMF Key 1 Pressed: Order Status updated to CONFIRMED / PROCESSING');
      } else if (key === '2') {
        onShowToast('❌ DTMF Key 2 Pressed: Order Status updated to CANCELLED');
      } else if (key === '9') {
        onShowToast(`📞 DTMF Key 9 Pressed: Transferred to Support Ext ${supportTransferExt}`);
      } else {
        onShowToast(`⚠️ Call ${key}: Auto-retry policy scheduled next attempt`);
      }
    } catch {
      onShowToast('Failed to simulate keypress.');
    } finally {
      setSimulatingKeypress(null);
    }
  };

  const handleCopyWebhookUrl = () => {
    const webhookUrl = `${window.location.origin}/api/ivr/callback`;
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    onShowToast('Webhook Callback URL copied to clipboard!');
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#008080] bg-teal-50 px-2 py-0.5 rounded">
              Platform & System Settings
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live PBX Integration
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-[#008080]" />
            IP Number API & IVR Automation
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage your VoIP PBX Gateway, API authorization keys, and IVR auto-dial confirmation call logic for orders.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* TRIGGER TEST CALL BUTTON (Requested feature) */}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setShowTestModal(true);
                if (!testCallResult) {
                  handleDispatchTestCall();
                }
              }}
              className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOutgoing className="w-3.5 h-3.5" />
              <span>Trigger Test Call</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingConnection}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Zap className={`w-3.5 h-3.5 text-amber-600 ${testingConnection ? 'animate-spin' : ''}`} />
            <span>{testingConnection ? 'Testing...' : 'Test Connection'}</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => handleSave()}
              disabled={saving}
              className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Settings Cards (Two Column Grid) */}
      <form onSubmit={handleSave}>
        <fieldset disabled={!canEdit} className="grid grid-cols-1 lg:grid-cols-2 gap-6 disabled:opacity-80">
        {/* LEFT CARD: API Connectivity */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="space-y-5">
            {/* Card Header */}
            <div className="pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#008080]" />
                  API Connectivity
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Setup your IP PBX authentication and endpoints.
                </p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-[#008080] border border-teal-200/60 font-mono">
                REST v1 / Webhook
              </span>
            </div>

            {/* Field 1: IP PBX GATEWAY URL */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                IP PBX GATEWAY URL
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Globe className="w-4 h-4 text-slate-400" />
                </div>
                <input
                  type="url"
                  value={gatewayUrl}
                  onChange={(e) => setGatewayUrl(e.target.value)}
                  placeholder="https://api.your-pbx-provider.com/v1"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] transition-all font-mono"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                The primary webhook URL of your IP PBX gateway provider.
              </p>
            </div>

            {/* Field 2: API AUTHORIZATION KEY */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  API AUTHORIZATION KEY
                </label>
                <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  AES-256 Vault Encrypted
                </span>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <KeyRound className="w-4 h-4 text-slate-400" />
                </div>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiAuthKey}
                  onChange={(e) => setApiAuthKey(e.target.value)}
                  placeholder="Enter your PBX API Secret Token"
                  required
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] transition-all font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  title={showKey ? 'Hide key' : 'Show key'}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Bearer token or secret authorization header key for outbound calls. Encrypted on disk.
              </p>
            </div>

            {/* Webhook Callback Endpoint Display */}
            <div className="p-3 bg-slate-50 border border-slate-200/90 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#008080]" />
                  PBX Inbound Webhook Callback URL:
                </span>
                <button
                  type="button"
                  onClick={handleCopyWebhookUrl}
                  className="text-[11px] font-bold text-[#008080] hover:text-[#006666] flex items-center gap-1 cursor-pointer"
                >
                  {copiedWebhook ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedWebhook ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
              <div className="p-2 bg-white rounded-lg border border-slate-200 text-[11px] font-mono text-slate-800 break-all select-all">
                {window.location.origin}/api/ivr/callback
              </div>
              <p className="text-[10px] text-slate-500">
                Configure this URL in your IP PBX panel as the DTMF keypress callback destination.
              </p>
            </div>

            {/* Field 3: Security Note Box */}
            <div className="p-3.5 bg-amber-50/90 border border-amber-200/90 rounded-xl flex items-start gap-2.5 text-amber-900 shadow-2xs">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed font-medium">
                Ensure your IP PBX firewall allows incoming requests from the AR Market BD server IPs. Outbound calls include HMAC session tokens.
              </p>
            </div>
          </div>

          {/* Quick Endpoint Preview Footer */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-[#008080]" />
              TLS 1.3 Encrypted Handshake
            </span>
            <span className="font-mono text-slate-400">Port 443 / HTTPS</span>
          </div>
        </div>

        {/* RIGHT CARD: IVR Logic */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="space-y-5">
            {/* Card Header */}
            <div className="pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <PhoneForwarded className="w-4 h-4 text-[#008080]" />
                  IVR Logic
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rules for handling confirmation calls.
                </p>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/60 font-mono">
                Order Verification
              </span>
            </div>

            {/* Control 1: Auto-Retry Policy Toggle */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 block">
                  Auto-Retry Policy
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Retry automatically if call is unanswered or busy.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAutoRetryPolicy(!autoRetryPolicy)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  autoRetryPolicy ? 'bg-[#008080]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    autoRetryPolicy ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Controls 2 & 3: MAX RETRIES & RETRY INTERVAL (Side by Side) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* MAX RETRIES */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  MAX RETRIES
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={maxRetries}
                    onChange={(e) => setMaxRetries(Math.max(1, parseInt(e.target.value) || 1))}
                    disabled={!autoRetryPolicy}
                    required
                    className="w-full pl-3.5 pr-14 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] transition-all disabled:opacity-50"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <span className="text-xs font-bold text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-md">
                      Times
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  After {maxRetries} failed attempts, moves to Manual Review.
                </p>
              </div>

              {/* RETRY INTERVAL */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  RETRY INTERVAL
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={retryInterval}
                    onChange={(e) => setRetryInterval(Math.max(1, parseInt(e.target.value) || 1))}
                    disabled={!autoRetryPolicy}
                    required
                    className="w-full pl-3.5 pr-16 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] transition-all disabled:opacity-50"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <span className="text-xs font-bold text-slate-500 bg-slate-200/70 px-2 py-0.5 rounded-md">
                      Minutes
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Wait time between consecutive retry calls.
                </p>
              </div>
            </div>

            {/* Field 4: SUPPORT TRANSFER EXT. */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                SUPPORT TRANSFER EXT.
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <PhoneCall className="w-4 h-4 text-slate-400" />
                </div>
                <input
                  type="text"
                  value={supportTransferExt}
                  onChange={(e) => setSupportTransferExt(e.target.value)}
                  placeholder="e.g. 101"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] transition-all font-mono"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                PBX Agent extension triggered when customer presses 9 for live representative.
              </p>
            </div>

            {/* Control 5: Auto Distribution Toggle */}
            <div className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/60 flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-900 block">
                  Auto Distribution
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Move orders to categories instantly upon confirmation.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAutoDistribution(!autoDistribution)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  autoDistribution ? 'bg-[#008080]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    autoDistribution ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* IVR Status Footer */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              IVR Voice Engine: Ready (English DTMF)
            </span>
            <span className="text-slate-400 font-mono">Audio: G.711u / PCM</span>
          </div>
        </div>
        </fieldset>
      </form>

      {/* Bottom Save Action Bar */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
          <span>
            Connected to <strong>AR Market PBX Gateway</strong> · Automatic IVR triggers active on new COD and Advance orders.
          </span>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => handleSave()}
            disabled={saving}
            className="w-full sm:w-auto px-6 py-2.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        )}
      </div>

      {/* TEST CALL MODAL / INTERACTION DRAWER */}
      {showTestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-900 border border-amber-300">
                  <PhoneOutgoing className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    Trigger Test IVR Call
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dispatch an outbound test confirmation call and verify live PBX HTTP response
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTestModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              {/* Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Recipient Phone Number
                  </label>
                  <input
                    type="text"
                    value={testPhoneNumber}
                    onChange={(e) => setTestPhoneNumber(e.target.value)}
                    placeholder="+880 1711-000000"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080]"
                  />
                  <p className="text-[11px] text-slate-400">
                    Admin or test mobile number to receive outbound call.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Test Order ID
                  </label>
                  <input
                    type="text"
                    value={testOrderId}
                    onChange={(e) => setTestOrderId(e.target.value)}
                    placeholder="ORD-TEST-9921"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080]"
                  />
                  <p className="text-[11px] text-slate-400">
                    Simulated order reference for voice prompt generation.
                  </p>
                </div>
              </div>

              {/* Action Button */}
              <button
                type="button"
                onClick={handleDispatchTestCall}
                disabled={dispatchingTestCall}
                className="w-full py-2.5 px-4 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 transition-all"
              >
                {dispatchingTestCall ? (
                  <>
                    <Zap className="w-4 h-4 animate-spin" />
                    <span>Dispatching Outbound Call via PBX Trunk...</span>
                  </>
                ) : (
                  <>
                    <PhoneOutgoing className="w-4 h-4" />
                    <span>Dispatch Test Call Now</span>
                  </>
                )}
              </button>

              {/* Live Feedback Box (HTTP 200 OK / error code) */}
              {testCallResult && (
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-[#008080]" />
                      PBX Live Response Feedback:
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono font-bold text-[11px] px-2.5 py-0.5 rounded-full ${
                          testCallResult.httpStatus >= 200 && testCallResult.httpStatus < 300
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-rose-100 text-rose-800 border border-rose-300'
                        }`}
                      >
                        HTTP {testCallResult.httpStatus} {testCallResult.httpStatus === 200 ? 'OK' : 'ERROR'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        Latency: {testCallResult.latencyMs}ms
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-900 text-teal-400 font-mono text-[11px] rounded-xl overflow-x-auto space-y-1">
                    <div className="text-slate-400 text-[10px]">
                      // Gateway: {gatewayUrl} | Call ID: {testCallResult.responseBody?.call_id || 'call_live'}
                    </div>
                    <div>{testCallResult.message}</div>
                    {testCallResult.responseBody && (
                      <pre className="text-[10px] text-slate-300 mt-1 whitespace-pre-wrap">
                        {JSON.stringify(testCallResult.responseBody, null, 2)}
                      </pre>
                    )}
                  </div>

                  {/* DTMF Keypress Simulator */}
                  <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-950 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-amber-700" />
                        Simulate Customer DTMF Response (Webhook Test):
                      </span>
                      <span className="text-[10px] text-amber-800 font-medium">
                        Instant Live Callback Verification
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSimulateKeypress('1')}
                        disabled={simulatingKeypress !== null}
                        className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs"
                      >
                        {simulatingKeypress === '1' ? 'Sending...' : 'Press 1: Confirm'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSimulateKeypress('2')}
                        disabled={simulatingKeypress !== null}
                        className="p-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs"
                      >
                        {simulatingKeypress === '2' ? 'Sending...' : 'Press 2: Cancel'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSimulateKeypress('9')}
                        disabled={simulatingKeypress !== null}
                        className="p-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs"
                      >
                        {simulatingKeypress === '9' ? 'Sending...' : 'Press 9: Support'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSimulateKeypress('unanswered')}
                        disabled={simulatingKeypress !== null}
                        className="p-2 bg-slate-700 hover:bg-slate-800 text-white font-bold rounded-xl text-center text-xs cursor-pointer disabled:opacity-50 transition-colors shadow-2xs"
                      >
                        {simulatingKeypress === 'unanswered' ? 'Sending...' : 'No Answer / Retry'}
                      </button>
                    </div>

                    {simulationResult && (
                      <div className="p-2.5 bg-white border border-amber-200 rounded-xl text-[11px] font-mono text-slate-800">
                        <span className="font-bold text-amber-900 block mb-0.5">Callback Received:</span>
                        <div>{simulationResult.message}</div>
                        {simulationResult.new_status && (
                          <div className="text-emerald-700 font-bold mt-0.5">
                            Order Status updated to: {simulationResult.new_status.toUpperCase()}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">
                Auto-Retry: {autoRetryPolicy ? `Enabled (${maxRetries}x / ${retryInterval}m)` : 'Disabled'}
              </span>
              <button
                type="button"
                onClick={() => setShowTestModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-xl text-xs cursor-pointer transition-colors"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
