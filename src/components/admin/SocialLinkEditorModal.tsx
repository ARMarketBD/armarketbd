import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, X } from 'lucide-react';
import {
  FooterSocialLinkItem,
  SOCIAL_PLATFORM_PRESETS,
  SocialPlatform,
  validateSocialLinkClientUrl,
} from '../../services/brandingService';
import { SocialPlatformIcon } from '../SocialPlatformIcon';
import { Button } from '../ui/button';
import { NativeSelect, NativeSelectOption } from '../ui/native-select';
import { Input } from '../ui/input';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { Spinner } from '../ui/spinner';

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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={(e) => e.preventDefault()}
        className="block sm:max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/8 text-primary border border-primary/30 flex items-center justify-center shrink-0">
              <SocialPlatformIcon platform={platform} className="w-4.5 h-4.5" />
            </div>
            <div>
              <DialogTitle id="social-link-modal-title" className="text-base font-bold text-foreground font-display">
                {mode === 'edit' ? 'Edit Social Media Link' : 'Add Social Media Link'}
              </DialogTitle>
              <p className="text-2xs text-muted-foreground">
                Configure platform icon, label, and external profile URL for the storefront footer.
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close social link modal"
            variant="ghost" size="icon-sm" className="rounded-full"
          >
            <X />
          </Button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-destructive/8 border border-destructive/30 text-destructive rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-destructive" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="modal-social-platform"
                className="block text-xs font-semibold text-foreground"
              >
                Platform
              </label>
              <NativeSelect
                id="modal-social-platform"
                value={platform}
                onChange={(e) => handlePlatformChange(e.target.value as SocialPlatform)}
                className="w-full"
              >
                {SOCIAL_PLATFORM_PRESETS.map((preset) => (
                  <NativeSelectOption key={preset.platform} value={preset.platform}>
                    {preset.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="modal-social-label"
                className="block text-xs font-semibold text-foreground"
              >
                Display Label
              </label>
              <Input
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
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="modal-social-url"
              className="block text-xs font-semibold text-foreground"
            >
              Profile / Channel URL
            </label>
            <Input
              id="modal-social-url"
              type="url"
              value={url}
              onChange={(e) => {
                setErrorMsg(null);
                setUrl(e.target.value);
              }}
              placeholder={selectedPreset.placeholderUrl}
              className="font-mono"
            />
            <p className="text-2xs text-muted-foreground">
              Must start with <code className="font-mono text-foreground">https://</code> or{' '}
              <code className="font-mono text-foreground">http://</code>. Opens safely in a new tab.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <Button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-pressed={visible}
              variant="outline"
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
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                onClick={onClose}
                disabled={saving}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving}
              >
                {saving && <Spinner className="w-3.5 h-3.5" />}
                <span>{mode === 'edit' ? 'Update Social Link' : 'Add Social Link'}</span>
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
