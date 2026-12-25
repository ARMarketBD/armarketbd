import React, { useState, useEffect } from 'react';
import {
  MessagesSquare,
  Save,
  RotateCcw,
  Upload,
  Plus,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Loader2,
  HelpCircle,
  Palette,
  X,
  Bot,
} from 'lucide-react';
import sobaiAvatarImg from '../../../assets/images/sobai_ai_robot_avatar_1790625723414.jpg';
import {
  liveChatApi,
  ChatSettings,
  ChatFaq,
  DEFAULT_CHAT_SETTINGS,
} from '../../../services/liveChatApi';
import { uploadOptimizedImage, isSupportedImageFile } from '../../../services/imageUploadService';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Textarea } from '../../ui/textarea';
import { Checkbox } from '../../ui/checkbox';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface ChatSettingsViewProps {
  onShowToast: (msg: string) => void;
}

export const ChatSettingsView: React.FC<ChatSettingsViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'chat-settings', 'create');
  const canEdit = hasModuleActionPermission(user, 'chat-settings', 'edit');
  const canDelete = hasModuleActionPermission(user, 'chat-settings', 'delete');
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [assistantName, setAssistantName] = useState(DEFAULT_CHAT_SETTINGS.assistant_name);
  const [subtitle, setSubtitle] = useState(DEFAULT_CHAT_SETTINGS.subtitle);
  const [welcomeMessage, setWelcomeMessage] = useState(DEFAULT_CHAT_SETTINGS.welcome_message);
  const [themeColor, setThemeColor] = useState(DEFAULT_CHAT_SETTINGS.theme_color);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  const [faqs, setFaqs] = useState<ChatFaq[]>([]);
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<ChatFaq | null>(null);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqOrder, setFaqOrder] = useState(1);
  const [faqActive, setFaqActive] = useState(true);
  const [savingFaq, setSavingFaq] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await liveChatApi.getAdminChatSettings();
      if (res.success && res.settings) {
        applySettingsState(res.settings);
      }
      if (res.success && Array.isArray(res.faqs)) {
        setFaqs(res.faqs);
      }
    } catch {
      onShowToast('Failed to load Chat Settings.');
    } finally {
      setLoading(false);
    }
  };

  const applySettingsState = (s: ChatSettings) => {
    setAssistantName(s.assistant_name || 'Sobai AI');
    setSubtitle(s.subtitle || '');
    setWelcomeMessage(s.welcome_message || '');
    setThemeColor(s.theme_color || '#008080');
    setLogoUrl(s.logo_url || null);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      onShowToast('Please choose a valid PNG, JPG, WebP, AVIF, or SVG image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onShowToast('Logo file size must be under 10MB.');
      return;
    }
    setUploadingLogo(true);
    try {
      const uploaded = await uploadOptimizedImage(file, 'general');
      setLogoUrl(uploaded.url);
      onShowToast('Logo uploaded. Click Save Chat Settings to publish it.');
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await liveChatApi.saveAdminChatSettings({
        assistant_name: assistantName.trim(),
        subtitle: subtitle.trim(),
        welcome_message: welcomeMessage.trim(),
        theme_color: themeColor.trim(),
        logo_url: logoUrl,
      });
      if (res.success && res.settings) {
        applySettingsState(res.settings);
        onShowToast('Chat Settings saved and applied to Live Chat.');
      } else {
        onShowToast(res.error || 'Failed to save Chat Settings.');
      }
    } catch {
      onShowToast('Error saving Chat Settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const openAddFaq = () => {
    setEditingFaq(null);
    setFaqQuestion('');
    setFaqAnswer('');
    setFaqOrder(faqs.length + 1);
    setFaqActive(true);
    setFaqModalOpen(true);
  };

  const openEditFaq = (faq: ChatFaq) => {
    setEditingFaq(faq);
    setFaqQuestion(faq.question);
    setFaqAnswer(faq.answer);
    setFaqOrder(faq.sort_order);
    setFaqActive(faq.is_active);
    setFaqModalOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFaq(true);
    try {
      if (editingFaq) {
        const res = await liveChatApi.updateFaq(editingFaq.id, {
          question: faqQuestion.trim(),
          answer: faqAnswer.trim(),
          sort_order: Number(faqOrder),
          is_active: faqActive,
        });
        if (res.success && res.faq) {
          setFaqs((prev) =>
            prev
              .map((f) => (f.id === res.faq!.id ? res.faq! : f))
              .sort((a, b) => a.sort_order - b.sort_order)
          );
          setFaqModalOpen(false);
          onShowToast('FAQ updated successfully.');
        } else {
          onShowToast(res.error || 'Failed to update FAQ.');
        }
      } else {
        const res = await liveChatApi.createFaq({
          question: faqQuestion.trim(),
          answer: faqAnswer.trim(),
          sort_order: Number(faqOrder),
          is_active: faqActive,
        });
        if (res.success && res.faq) {
          setFaqs((prev) => [...prev, res.faq!].sort((a, b) => a.sort_order - b.sort_order));
          setFaqModalOpen(false);
          onShowToast('New FAQ added successfully.');
        } else {
          onShowToast(res.error || 'Failed to add FAQ.');
        }
      }
    } catch {
      onShowToast('Failed to save FAQ item.');
    } finally {
      setSavingFaq(false);
    }
  };

  const handleToggleFaqActive = async (faq: ChatFaq) => {
    const res = await liveChatApi.updateFaq(faq.id, { is_active: !faq.is_active });
    if (res.success && res.faq) {
      setFaqs((prev) => prev.map((f) => (f.id === res.faq!.id ? res.faq! : f)));
      onShowToast(`FAQ "${faq.question.slice(0, 28)}..." ${res.faq.is_active ? 'enabled' : 'hidden'}.`);
    }
  };

  const handleDeleteFaq = async (faq: ChatFaq) => {
    const res = await liveChatApi.deleteFaq(faq.id);
    if (res.success) {
      setFaqs((prev) => prev.filter((f) => f.id !== faq.id));
      onShowToast('FAQ deleted.');
    } else {
      onShowToast(res.error || 'Failed to delete FAQ.');
    }
  };

  if (loading) {
    return (
      <div className="bg-card rounded-3xl border border-border p-12 flex flex-col items-center justify-center gap-3 shadow-xs">
        <Loader2 className="w-7 h-7 text-primary animate-spin" />
        <p className="text-xs font-bold text-muted-foreground">Loading Chat Settings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-card rounded-2xl p-5 sm:p-6 border border-border shadow-xs flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <MessagesSquare className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-foreground font-display">
            Live Chat Settings & FAQ Manager
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Customize Live Chat name, colour theme, logo, welcome prompt, and manage customer FAQs.
          </p>
        </div>
      </div>

      {/* Appearance & Identity + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-7 bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2">
              <Palette className="w-4 h-4 text-primary" />
              <span>Chat Branding & Appearance</span>
            </h2>
            {canEdit && (
              <Button
                type="button"
                onClick={() => setThemeColor('#008080')}
                variant="link" size="sm"
              >
                <RotateCcw data-icon="inline-start" />
                Reset Colour (#008080)
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="font-bold text-foreground">Chat Name</span>
              <Input
                type="text"
                required
                disabled={!canEdit}
                value={assistantName}
                onChange={(e) => setAssistantName(e.target.value)}
                placeholder="e.g., Sobai AI"
              />
            </label>

            <label className="space-y-1.5">
              <span className="font-bold text-foreground">Subtitle</span>
              <Input
                type="text"
                disabled={!canEdit}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Your Smart Shopping Assistant"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <span className="font-bold text-foreground block">Theme Colour</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  disabled={!canEdit}
                  value={/^#[0-9a-fA-F]{6}$/.test(themeColor) ? themeColor : '#008080'}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="w-11 h-10 rounded-xl border border-border p-0.5 cursor-pointer bg-card disabled:opacity-65"
                />
                <Input
                  type="text"
                  disabled={!canEdit}
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  placeholder="#008080"
                  className="flex-1 font-mono uppercase"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-foreground block">Chat Logo</span>
              <div className="flex items-center gap-2">
                <img
                  src={logoUrl || sobaiAvatarImg}
                  alt="Chat Logo"
                  className="w-10 h-10 rounded-xl object-cover border border-border shrink-0"
                />
                {canEdit && (
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-primary/60 bg-primary/4 hover:bg-primary/8 text-primary font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                )}
                {canEdit && logoUrl && (
                  <Button
                    type="button"
                    onClick={() => setLogoUrl(null)}
                    variant="outline" size="icon" aria-label="Reset to default avatar"
                    title="Reset to default avatar"
                  >
                    <RotateCcw />
                  </Button>
                )}
              </div>
            </div>
          </div>

          <label className="block space-y-1.5 text-xs">
            <span className="font-bold text-foreground">Welcome Message</span>
            <Textarea
              rows={3}
              required
              disabled={!canEdit}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              className="resize-none"
            />
          </label>

          {canEdit && (
            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                disabled={savingSettings}
                size="lg"
              >
                <Save data-icon="inline-start" />
                <span>{savingSettings ? 'Saving...' : 'Save Chat Settings'}</span>
              </Button>
            </div>
          )}
        </form>

        {/* Live Preview Panel */}
        <div className="lg:col-span-5 bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold text-foreground">Live Chat Widget Preview</h2>
            <div className="rounded-2xl border border-border overflow-hidden shadow-md bg-muted">
              <div
                className="p-4 text-white flex items-center gap-3"
                style={{
                  background: `linear-gradient(135deg, ${
                    /^#[0-9a-fA-F]{6}$/.test(themeColor) ? themeColor : '#008080'
                  } 0%, #0f172a 140%)`,
                }}
              >
                <img
                  src={logoUrl || sobaiAvatarImg}
                  alt="Preview Avatar"
                  className="w-10 h-10 rounded-xl object-cover ring-2 ring-card/40 bg-card"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-extrabold truncate">
                      {assistantName || 'Sobai AI'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-white/20">
                      Online
                    </span>
                  </div>
                  <p className="text-[11px] text-white/85 truncate">
                    {subtitle || 'Your Smart Shopping Assistant'}
                  </p>
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="max-w-[88%] rounded-2xl rounded-bl-xs bg-card border border-border p-3 text-xs text-foreground shadow-2xs">
                  {welcomeMessage || DEFAULT_CHAT_SETTINGS.welcome_message}
                </div>
                <div className="flex justify-end">
                  <div
                    className="max-w-[80%] rounded-2xl rounded-br-xs p-2.5 text-xs text-white font-semibold"
                    style={{
                      backgroundColor: /^#[0-9a-fA-F]{6}$/.test(themeColor)
                        ? themeColor
                        : '#008080',
                    }}
                  >
                    Hi, I need help with my order!
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-primary/6 border border-primary/30 flex items-center gap-2.5 text-[11px] text-foreground">
            <Bot
              className="w-4 h-4 shrink-0"
              style={{
                color: /^#[0-9a-fA-F]{6}$/.test(themeColor) ? themeColor : '#008080',
              }}
            />
            <span>
              Changes reflect immediately on the storefront hero card &quot;Chat Now&quot; widget.
            </span>
          </div>
        </div>
      </div>

      {/* FAQ Management Section */}
      <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-primary" />
            <div>
              <h2 className="text-sm font-extrabold text-foreground">
                Customer FAQs ({faqs.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Manage questions & answers shown in the customer Live Chat FAQ tab.
              </p>
            </div>
          </div>

          {canCreate && (
            <Button
              type="button"
              onClick={openAddFaq}
              className="self-start sm:self-auto"
            >
              <Plus data-icon="inline-start" />
              <span>Add FAQ</span>
            </Button>
          )}
        </div>

        {faqs.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No FAQs configured yet. Click &quot;Add FAQ&quot; to publish helpful answers for customers.
          </div>
        ) : (
          <div className="space-y-2.5">
            {faqs.map((faq) => (
              <div
                key={faq.id}
                className={`p-4 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                  faq.is_active
                    ? 'bg-muted border-border'
                    : 'bg-muted border-border opacity-70'
                }`}
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-card border border-border text-[10px] font-bold text-muted-foreground">
                      #{faq.sort_order}
                    </span>
                    <h3 className="text-xs sm:text-sm font-bold text-foreground">{faq.question}</h3>
                    {!faq.is_active && (
                      <span className="px-2 py-0.5 rounded-full bg-accent text-muted-foreground text-[10px] font-bold">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{faq.answer}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canEdit && (
                    <Button
                      type="button"
                      onClick={() => handleToggleFaqActive(faq)}
                      variant="outline" size="icon"
                      title={faq.is_active ? 'Hide FAQ' : 'Publish FAQ'}
                    >
                      {faq.is_active ? <Eye /> : <EyeOff />}
                    </Button>
                  )}
                  {canEdit && (
                    <Button
                      type="button"
                      onClick={() => openEditFaq(faq)}
                      variant="outline" size="icon" aria-label="Edit FAQ"
                      title="Edit FAQ"
                    >
                      <Edit2 />
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      type="button"
                      onClick={() => handleDeleteFaq(faq)}
                      variant="outline" size="icon" aria-label="Delete FAQ"
                      title="Delete FAQ"
                    >
                      <Trash2 />
                    </Button>
                  )}
                  {!canEdit && !canDelete && (
                    <span className="text-[11px] font-semibold text-muted-foreground">View Only</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit FAQ Modal */}
      {faqModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setFaqModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <form onSubmit={handleSaveFaq}>
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <DialogTitle className="text-sm font-extrabold text-foreground">
                {editingFaq ? 'Edit FAQ Item' : 'Add New FAQ Item'}
              </DialogTitle>
              <Button
                type="button"
                onClick={() => setFaqModalOpen(false)}
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <label className="block space-y-1.5">
                <span className="font-bold text-foreground">Question</span>
                <Input
                  type="text"
                  required
                  value={faqQuestion}
                  onChange={(e) => setFaqQuestion(e.target.value)}
                  placeholder="e.g., How long does delivery take?"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-bold text-foreground">Answer</span>
                <Textarea
                  rows={4}
                  required
                  value={faqAnswer}
                  onChange={(e) => setFaqAnswer(e.target.value)}
                  placeholder="Enter a clear, helpful answer..."
                  className="resize-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-bold text-foreground">Display Order</span>
                  <Input
                    type="number"
                    min={0}
                    value={faqOrder}
                    onChange={(e) => setFaqOrder(Number(e.target.value))}
                  />
                </label>

                <label className="flex items-center gap-2 pt-6 cursor-pointer">
                  <Checkbox
                    checked={faqActive}
                    onCheckedChange={(checked) => setFaqActive(checked === true)}
                  />
                  <span className="font-bold text-foreground">Published / Active</span>
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-muted border-t border-border flex justify-end gap-2">
              <Button
                type="button"
                onClick={() => setFaqModalOpen(false)}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingFaq}
              >
                {savingFaq ? 'Saving...' : editingFaq ? 'Update FAQ' : 'Save FAQ'}
              </Button>
            </div>
          </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
