import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bold,
  Code2,
  Eye,
  EyeOff,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Pilcrow,
  Underline,
  WrapText,
  X,
} from 'lucide-react';
import {
  FooterLegalLinkItem,
  validateFooterLinkClientUrl,
} from '../../services/brandingService';
import { MAX_RICH_CONTENT_LENGTH, sanitizeRichHtml } from '../../utils/safeRichText';

interface FooterLinkEditorModalProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialLink: FooterLegalLinkItem | null;
  saving: boolean;
  onClose: () => void;
  onSave: (link: FooterLegalLinkItem) => Promise<void> | void;
}

function slugifyPagePath(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug ? `/${slug}` : '/page';
}

export const FooterLinkEditorModal: React.FC<FooterLinkEditorModalProps> = ({
  isOpen,
  mode,
  initialLink,
  saving,
  onClose,
  onSave,
}) => {
  const [pageName, setPageName] = useState('');
  const [pageUrl, setPageUrl] = useState('');
  const [urlTouched, setUrlTouched] = useState(false);
  const [visible, setVisible] = useState(true);
  const [contentHtml, setContentHtml] = useState('');
  const [sourceMode, setSourceMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSourceMode(false);
    if (mode === 'edit' && initialLink) {
      setPageName(initialLink.label || '');
      setPageUrl(initialLink.url || '');
      setUrlTouched(true);
      setVisible(initialLink.visible !== false);
      const cleanInitial = sanitizeRichHtml(initialLink.content || '');
      setContentHtml(cleanInitial);
      requestAnimationFrame(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = cleanInitial;
        }
      });
    } else {
      setPageName('');
      setPageUrl('');
      setUrlTouched(false);
      setVisible(true);
      setContentHtml('');
      requestAnimationFrame(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = '';
        }
      });
    }
  }, [isOpen, mode, initialLink]);

  useEffect(() => {
    if (!isOpen || sourceMode) return;
    if (editorRef.current && editorRef.current.innerHTML !== contentHtml) {
      editorRef.current.innerHTML = contentHtml;
    }
  }, [sourceMode, isOpen]);

  if (!isOpen) return null;

  const handlePageNameChange = (nextName: string) => {
    setErrorMsg(null);
    setPageName(nextName);
    if (mode === 'add' && !urlTouched) {
      setPageUrl(nextName.trim() ? slugifyPagePath(nextName) : '');
    }
  };

  const syncFromVisualEditor = () => {
    if (!editorRef.current) return;
    const cleaned = sanitizeRichHtml(editorRef.current.innerHTML);
    setContentHtml(cleaned);
  };

  const applyFormatCommand = (
    command: 'bold' | 'italic' | 'underline' | 'h2' | 'p' | 'ul' | 'ol' | 'br'
  ) => {
    setErrorMsg(null);
    if (sourceMode) {
      const snippetMap: Record<typeof command, string> = {
        bold: '<strong>Bold text</strong>',
        italic: '<em>Italic text</em>',
        underline: '<u>Underlined text</u>',
        h2: '<h2>Section Heading</h2>',
        p: '<p>Paragraph details...</p>',
        ul: '<ul><li>List item 1</li><li>List item 2</li></ul>',
        ol: '<ol><li>First item</li><li>Second item</li></ol>',
        br: '<br />',
      };
      setContentHtml((prev) => `${prev}${prev ? '\n' : ''}${snippetMap[command]}`);
      return;
    }

    const el = editorRef.current;
    if (!el) return;
    el.focus();

    let execSuccess = false;
    try {
      if (typeof document.execCommand === 'function') {
        switch (command) {
          case 'bold':
            execSuccess = document.execCommand('bold', false);
            break;
          case 'italic':
            execSuccess = document.execCommand('italic', false);
            break;
          case 'underline':
            execSuccess = document.execCommand('underline', false);
            break;
          case 'h2':
            execSuccess = document.execCommand('formatBlock', false, 'h2');
            break;
          case 'p':
            execSuccess = document.execCommand('formatBlock', false, 'p');
            break;
          case 'ul':
            execSuccess = document.execCommand('insertUnorderedList', false);
            break;
          case 'ol':
            execSuccess = document.execCommand('insertOrderedList', false);
            break;
          case 'br':
            execSuccess = document.execCommand('insertLineBreak', false);
            break;
        }
      }
    } catch {
      execSuccess = false;
    }

    if (!execSuccess) {
      const fallbackMap: Record<typeof command, string> = {
        bold: '<strong>Bold text</strong> ',
        italic: '<em>Italic text</em> ',
        underline: '<u>Underlined text</u> ',
        h2: '<h2>Section Heading</h2>',
        p: '<p>New paragraph</p>',
        ul: '<ul><li>List item</li></ul>',
        ol: '<ol><li>List item</li></ol>',
        br: '<br />',
      };
      el.innerHTML = `${el.innerHTML}${fallbackMap[command]}`;
    }

    syncFromVisualEditor();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = pageName.replace(/[<>]/g, '').trim();
    if (!cleanLabel) {
      setErrorMsg('Page Name is required.');
      return;
    }
    if (cleanLabel.length > 60) {
      setErrorMsg('Page Name must be 60 characters or fewer.');
      return;
    }

    const urlCheck = validateFooterLinkClientUrl(pageUrl);
    if (!urlCheck.valid || !urlCheck.normalized) {
      setErrorMsg(urlCheck.error || 'Please enter a valid Page URL.');
      return;
    }

    const rawHtml = sourceMode
      ? contentHtml
      : editorRef.current
      ? editorRef.current.innerHTML
      : contentHtml;
    const sanitizedContent = sanitizeRichHtml(rawHtml);
    if (sanitizedContent.length > MAX_RICH_CONTENT_LENGTH) {
      setErrorMsg(`Details content must be ${MAX_RICH_CONTENT_LENGTH} characters or fewer.`);
      return;
    }

    const nextLink: FooterLegalLinkItem = {
      id:
        mode === 'edit' && initialLink
          ? initialLink.id
          : `custom-${Date.now().toString(36)}`,
      ...(mode === 'edit' && initialLink?.key ? { key: initialLink.key } : {}),
      label: cleanLabel,
      url: urlCheck.normalized,
      visible,
      ...(sanitizedContent ? { content: sanitizedContent } : {}),
    };

    try {
      await onSave(nextLink);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save footer link.');
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="footer-link-modal-title"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3
              id="footer-link-modal-title"
              className="text-base font-bold text-slate-900 font-display"
            >
              {mode === 'edit'
                ? 'Edit Footer Link & Page Content'
                : 'Add Footer Legal / Information Link'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure the footer label, destination URL, and formatted page details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close footer link modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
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
            <div>
              <label
                htmlFor="modal-footer-page-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Page Name
              </label>
              <input
                id="modal-footer-page-name"
                type="text"
                maxLength={60}
                value={pageName}
                onChange={(e) => handlePageNameChange(e.target.value)}
                placeholder="e.g. Privacy Policy, Terms & Conditions"
                className="w-full px-3.5 py-2.5 text-xs text-slate-900 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
              />
            </div>

            <div>
              <label
                htmlFor="modal-footer-page-url"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Page URL
              </label>
              <input
                id="modal-footer-page-url"
                type="text"
                maxLength={500}
                value={pageUrl}
                onChange={(e) => {
                  setErrorMsg(null);
                  setUrlTouched(true);
                  setPageUrl(e.target.value);
                }}
                placeholder="/privacy-policy, /about, or https://..."
                className="w-full px-3.5 py-2.5 text-xs font-mono text-slate-800 bg-white rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>Quick routes:</span>
            {[
              { label: '/about', path: '/about' },
              { label: '/contact', path: '/contact' },
              { label: '/privacy-policy', path: '/privacy-policy' },
              { label: '/terms-and-conditions', path: '/terms-and-conditions' },
            ].map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  setUrlTouched(true);
                  setPageUrl(item.path);
                }}
                className="px-2 py-1 rounded-lg border border-slate-200 hover:border-[#008080] hover:text-[#008080] font-mono transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Details / Paragraph Editor */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="modal-footer-details-editor"
                className="block text-xs font-semibold text-slate-700"
              >
                Details / Paragraph Editor
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!sourceMode && editorRef.current) {
                    setContentHtml(sanitizeRichHtml(editorRef.current.innerHTML));
                  }
                  setSourceMode((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:text-[#008080] hover:border-[#008080] cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>{sourceMode ? 'Visual Editor' : 'HTML Source'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-300 overflow-hidden bg-white focus-within:border-[#008080] focus-within:ring-1 focus-within:ring-[#008080]">
              {/* Formatting Toolbar */}
              <div
                className="flex flex-wrap items-center gap-1 px-2.5 py-2 bg-slate-50 border-b border-slate-200"
                role="toolbar"
                aria-label="Details formatting toolbar"
              >
                <button
                  type="button"
                  onClick={() => applyFormatCommand('bold')}
                  aria-label="Bold"
                  title="Bold"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatCommand('italic')}
                  aria-label="Italic"
                  title="Italic"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatCommand('underline')}
                  aria-label="Underline"
                  title="Underline"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <Underline className="w-3.5 h-3.5" />
                </button>
                <span className="h-4 w-px bg-slate-200 mx-1" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => applyFormatCommand('h2')}
                  aria-label="Heading"
                  title="Section Heading"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <Heading2 className="w-3.5 h-3.5" />
                  <span>Heading</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatCommand('p')}
                  aria-label="Paragraph"
                  title="Paragraph"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <Pilcrow className="w-3.5 h-3.5" />
                  <span>Paragraph</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatCommand('ul')}
                  aria-label="Bullet List"
                  title="Bullet List"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatCommand('ol')}
                  aria-label="Numbered List"
                  title="Numbered List"
                  className="p-1.5 rounded-lg text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatCommand('br')}
                  aria-label="Line Break"
                  title="Insert Line Break"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-teal-50 hover:text-[#008080] transition-colors cursor-pointer"
                >
                  <WrapText className="w-3.5 h-3.5" />
                  <span>Break</span>
                </button>
              </div>

              {sourceMode ? (
                <textarea
                  id="modal-footer-details-editor"
                  rows={7}
                  value={contentHtml}
                  onChange={(e) => {
                    setErrorMsg(null);
                    setContentHtml(e.target.value);
                  }}
                  placeholder="<p>Write formatted page details here...</p>"
                  className="w-full p-3.5 text-xs font-mono text-slate-800 focus:outline-none min-h-[180px]"
                />
              ) : (
                <div
                  id="modal-footer-details-editor"
                  ref={editorRef}
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Details / Paragraph Editor"
                  data-testid="footer-details-editor"
                  contentEditable
                  suppressContentEditableWarning
                  onInput={syncFromVisualEditor}
                  className="min-h-[180px] max-h-[300px] overflow-y-auto p-3.5 text-xs sm:text-sm text-slate-800 leading-relaxed focus:outline-none [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:mb-2 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2"
                />
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              All formatting is sanitized automatically before saving. Internal routes (such as{' '}
              <code className="font-mono text-slate-700">/privacy-policy</code>) render this title and details when clicked from the footer.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setVisible((prev) => !prev)}
              aria-pressed={visible}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                visible
                  ? 'bg-teal-50 text-[#008080] border-teal-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{visible ? 'Visible in Storefront Footer' : 'Hidden from Footer'}</span>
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#008080] hover:bg-[#006666] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{mode === 'edit' ? 'Update Link & Page' : 'Add Link & Page'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
