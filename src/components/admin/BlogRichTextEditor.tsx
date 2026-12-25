import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  Pilcrow,
  List,
  ListOrdered,
  Link2,
  ImagePlus,
  Loader2,
  Unlink,
  Check,
  X,
} from 'lucide-react';
import { isSupportedImageFile, uploadOptimizedImage } from '../../services/imageUploadService';

interface BlogRichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onError?: (message: string) => void;
}

export const BlogRichTextEditor: React.FC<BlogRichTextEditorProps> = ({
  value,
  onChange,
  onError,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const isInternalChangeRef = useRef(false);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkText, setLinkText] = useState('');
  const [activeFormats, setActiveFormats] = useState<{
    bold: boolean;
    italic: boolean;
    ul: boolean;
    ol: boolean;
    block: string;
  }>({
    bold: false,
    italic: false,
    ul: false,
    ol: false,
    block: 'p',
  });

  // Sync incoming value when loading an existing blog or resetting
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (isInternalChangeRef.current) {
      isInternalChangeRef.current = false;
      return;
    }
    if (el.innerHTML !== (value || '')) {
      el.innerHTML = value || '';
    }
  }, [value]);

  const refreshActiveFormats = () => {
    try {
      const blockValue = String(document.queryCommandValue('formatBlock') || 'p')
        .toLowerCase()
        .replace(/[<>]/g, '');
      setActiveFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
        block: blockValue || 'p',
      });
    } catch {
      // Ignored in unsupported DOM environments
    }
  };

  useEffect(() => {
    const onSelectionChange = () => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0) return;
      if (el.contains(sel.anchorNode)) {
        refreshActiveFormats();
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const saveCurrentRange = () => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (el && sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      if (el.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
        return;
      }
    }
    savedRangeRef.current = null;
  };

  const restoreRange = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  const emitHtml = () => {
    const el = editorRef.current;
    if (!el) return;
    isInternalChangeRef.current = true;
    onChange(el.innerHTML);
    refreshActiveFormats();
  };

  const runExec = (command: string, commandVal?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, commandVal);
    emitHtml();
  };

  const handleOpenLinkPopover = () => {
    saveCurrentRange();
    const sel = window.getSelection();
    const selectedStr = sel ? sel.toString().trim() : '';
    setLinkText(selectedStr);
    setLinkUrl('https://');
    setLinkPopoverOpen(true);
  };

  const handleApplyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = linkUrl.trim();
    if (!trimmedUrl || (!/^https?:\/\//i.test(trimmedUrl) && !trimmedUrl.startsWith('/') && !trimmedUrl.startsWith('mailto:'))) {
      onError?.('Please enter a valid URL starting with https://, http://, or /');
      return;
    }

    restoreRange();
    const sel = window.getSelection();
    const hasSelection = sel && sel.toString().trim().length > 0;

    if (hasSelection) {
      document.execCommand('createLink', false, trimmedUrl);
    } else {
      const label = (linkText.trim() || trimmedUrl)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const safeHref = trimmedUrl.replace(/"/g, '&quot;');
      const targetAttr = /^https?:\/\//i.test(trimmedUrl)
        ? ' target="_blank" rel="noopener noreferrer"'
        : '';
      document.execCommand(
        'insertHTML',
        false,
        `<a href="${safeHref}"${targetAttr}>${label}</a> `
      );
    }

    setLinkPopoverOpen(false);
    setLinkText('');
    emitHtml();
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isSupportedImageFile(file, false)) {
      onError?.('Please upload a supported image file (JPG, JPEG, PNG, WebP, or AVIF).');
      return;
    }

    setUploadingImage(true);
    try {
      const result = await uploadOptimizedImage(file, 'blog');
      restoreRange();
      const safeAlt = (file.name.replace(/\.[^.]+$/, '') || 'Blog article image').replace(/"/g, '&quot;');
      const safeUrl = result.url.replace(/"/g, '&quot;');
      document.execCommand(
        'insertHTML',
        false,
        `<p><img src="${safeUrl}" alt="${safeAlt}" /></p><p><br /></p>`
      );
      emitHtml();
    } catch (err: any) {
      onError?.(err?.message || 'Failed to upload image into blog content.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const text = e.clipboardData.getData('text/plain');
    const html = e.clipboardData.getData('text/html');
    if (html) {
      e.preventDefault();
      // Strip scripts/styles from pasted rich text while keeping semantic structure
      const cleaned = html
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/\s+(?:style|class|on[a-z]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
      document.execCommand('insertHTML', false, cleaned || text);
      emitHtml();
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/15 transition-all">
      {/* Interactive Visual WYSIWYG Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-muted border-b border-border">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('formatBlock', 'H2');
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeFormats.block === 'h2'
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Heading 2"
        >
          <Heading2 className="w-3.5 h-3.5" />
          <span>H2</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('formatBlock', 'H3');
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            activeFormats.block === 'h3'
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Heading 3"
        >
          <Heading3 className="w-3.5 h-3.5" />
          <span>H3</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('formatBlock', 'P');
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeFormats.block === 'p' || activeFormats.block === 'div'
              ? 'bg-primary/15 text-primary'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Paragraph"
        >
          <Pilcrow className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Paragraph</span>
        </button>

        <div className="w-px h-5 bg-accent mx-1" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('bold');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            activeFormats.bold
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Bold"
          aria-label="Bold"
        >
          <Bold className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('italic');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            activeFormats.italic
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Italic"
          aria-label="Italic"
        >
          <Italic className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-accent mx-1" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('insertUnorderedList');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            activeFormats.ul
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Bullet List"
          aria-label="Bullet List"
        >
          <List className="w-4 h-4" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('insertOrderedList');
          }}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            activeFormats.ol
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Numbered List"
          aria-label="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-accent mx-1" />

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            handleOpenLinkPopover();
          }}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            linkPopoverOpen
              ? 'bg-primary text-primary-foreground'
              : 'text-foreground hover:bg-card hover:text-primary'
          }`}
          title="Insert Link"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Link</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runExec('unlink');
          }}
          className="p-1.5 rounded-lg text-muted-foreground hover:bg-card hover:text-destructive transition-colors cursor-pointer"
          title="Remove Link"
          aria-label="Remove Link"
        >
          <Unlink className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveCurrentRange();
            fileInputRef.current?.click();
          }}
          disabled={uploadingImage}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-foreground hover:bg-card hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
          title="Upload Image into Content"
        >
          {uploadingImage ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
          ) : (
            <ImagePlus className="w-3.5 h-3.5 text-primary" />
          )}
          <span>{uploadingImage ? 'Uploading...' : 'Image'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
          onChange={handleImagePick}
          className="hidden"
        />
      </div>

      {/* Inline Link Insertion Bar */}
      {linkPopoverOpen && (
        <form
          onSubmit={handleApplyLink}
          className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-primary/6 border-b border-primary/20"
        >
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://example.com or /shop"
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-card border border-border rounded-lg focus:outline-none focus:border-primary"
            autoFocus
          />
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Anchor text (optional)"
            className="w-48 px-3 py-1.5 text-xs bg-card border border-border rounded-lg focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply</span>
          </button>
          <button
            type="button"
            onClick={() => setLinkPopoverOpen(false)}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-card hover:text-foreground cursor-pointer"
            aria-label="Cancel link"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Editable Content Canvas */}
      <div className="relative">
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitHtml}
          onKeyUp={() => {
            saveCurrentRange();
            refreshActiveFormats();
          }}
          onMouseUp={() => {
            saveCurrentRange();
            refreshActiveFormats();
          }}
          onBlur={saveCurrentRange}
          onPaste={handlePaste}
          data-placeholder="Write your blog article here using headings, paragraphs, lists, links, and images..."
          className="min-h-[340px] max-h-[600px] overflow-y-auto px-5 py-4 text-sm leading-7 text-foreground focus:outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground empty:before:pointer-events-none [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-6 [&_h2]:mb-2.5 [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-foreground [&_h3]:mt-5 [&_h3]:mb-2 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-3 [&_li]:my-1 [&_a]:text-primary [&_a]:underline [&_a]:font-semibold [&_img]:w-full [&_img]:max-w-2xl [&_img]:rounded-xl [&_img]:my-4 [&_img]:border [&_img]:border-border"
        />
      </div>
    </div>
  );
};
