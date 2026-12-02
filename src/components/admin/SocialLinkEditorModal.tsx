import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, X } from 'lucide-react';
import {
  FooterSocialLinkItem,
  SOCIAL_PLATFORM_PRESETS,
  SocialPlatform,
  validateSocialLinkClientUrl,
} from '../../services/brandingService';
import { SocialPlatformIcon } from '../SocialPlatformIcon';

interface SocialLinkEditorModalProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialLink: FooterSocialLinkItem | null;
  presetPlatform?: SocialPlatform;
  saving: boolean;
  onClose: () => void;
  onSave: (link: FooterSocialLinkItem) => Promise<void> | void;
}

export const SocialLinkEditorModal: React.FC<SocialLinkEditorModalProps> = ({
  isOpen,
  mode,
  initialLink,
  presetPlatform = 'facebook',
  saving,
  onClose,
  onSave,
}) => {
  const [platform, setPlatform] = useState<SocialPlatform>(presetPlatform);
  const [label, setLabel] = useState('');
  const [labelTouched, setLabelTouched] = useState(false);
  const [url, setUrl] = useState('');
  const [visible, setVisible] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (mode === 'edit' && initialLink) {
      setPlatform(initialLink.platform || 'custom');
      setLabel(initialLink.label || '');
      setLabelTouched(true);
      setUrl(initialLink.url || '');
      setVisible(initialLink.visible !== false);
    } else {
      const preset =
        SOCIAL_PLATFORM_PRESETS.find((item) => item.platform === presetPlatform) ||
        SOCIAL_PLATFORM_PRESETS[0];
      setPlatform(preset.platform);
      setLabel(preset.label);
      setLabelTouched(false);
      setUrl('');
      setVisible(true);
    }
  }, [isOpen, mode, initialLink, presetPlatform]);

  if (!isOpen) return null;

  const selectedPreset =
    SOCIAL_PLATFORM_PRESETS.find((item) => item.platform === platform) || SOCIAL_PLATFORM_PRESETS[0];

  const handlePlatformChange = (nextPlatform: SocialPlatform) => {
    setErrorMsg(null);
    setPlatform(nextPlatform);
    if (!labelTouched || mode === 'add') {
      const nextPreset = SOCIAL_PLATFORM_PRESETS.find((item) => item.platform === nextPlatform);
      if (nextPreset && !labelTouched) {
        setLabel(nextPreset.label);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.replace(/[<>]/g, '').trim();
    if (!cleanLabel) {
      setErrorMsg('Display label is required.');
      return;
    }
    if (cleanLabel.length > 40) {
      setErrorMsg('Display label must be 40 characters or fewer.');
      return;
    }

    const urlCheck = validateSocialLinkClientUrl(url);
    if (!urlCheck.valid || !urlCheck.normalized) {
      setErrorMsg(urlCheck.error || 'Please enter a valid https:// social link URL.');
      return;
    }

    const nextId =
      mode === 'edit' && initialLink?.id
        ? initialLink.id
        : `social-${platform}-${Date.now().toString(36)}`;

    try {
      await onSave({
        id: nextId,
        platform,
        label: cleanLabel,
        url: urlCheck.normalized,
        visible,
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save social media link.');
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-link-modal-title"
    >
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#008080] border border-teal-200 flex items-center justify-center shrink-0">
              <SocialPlatformIcon platform={platform} className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 id="social-link-modal-title" className="text-base font-bold text-slate-900 font-display">
                {mode === 'edit' ? 'Edit Social Media Link' : 'Add Social Media Link'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Configure platform icon, label, and external profile URL for the storefront footer.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close social link modal"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="modal-social-platform"
                className="block text-xs font-semibold text-slate-700"
              >
                Platform
              </label>
              <select
                id="modal-social-platform"
                value={platform}
                onChange={(e) => handlePlatformChange(e.target.value as SocialPlatform)}
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
              >
                {SOCIAL_PLATFORM_PRESETS.map((preset) => (
                  <option key={preset.platform} value={preset.platform}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="modal-social-label"
                className="block text-xs font-semibold text-slate-700"
              >
                Display Label
              </label>
              <input
                id="modal-social-label"
                type="text"
                maxLength={40}
                value={label}
                onChange={(e) => {
                  setErrorMsg(null);
                  setLabelTouched(true);
                  setLabel(e.target.value);
                }}
                placeholder="e.g., Facebook"
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="modal-social-url"
              className="block text-xs font-semibold text-slate-700"
            >
              Profile / Channel URL
            </label>
            <input
              id="modal-social-url"
              type="url"
              value={url}
              onChange={(e) => {
                setErrorMsg(null);
                setUrl(e.target.value);
              }}
              placeholder={selectedPreset.placeholderUrl}
              className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
            />
            <p className="text-[11px] text-slate-500">
              Must start with <code className="font-mono text-slate-700">https://</code> or{' '}
              <code className="font-mono text-slate-700">http://</code>. Opens safely in a new tab.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-pressed={visible}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                visible
                  ? 'bg-teal-50 text-[#008080] border-teal-200 hover:bg-teal-100'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
              }`}
            >
              {visible ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Visible in Footer</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hidden in Footer</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#008080] hover:bg-[#006666] transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{mode === 'edit' ? 'Update Social Link' : 'Add Social Link'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
