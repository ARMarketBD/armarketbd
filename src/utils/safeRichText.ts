export const MAX_RICH_CONTENT_LENGTH = 20000;

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
  'div',
  'span',
]);

const VOID_TAGS = new Set(['br']);

const STRIP_WITH_CONTENT_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
  'textarea',
  'title',
  'form',
  'input',
  'button',
  'select',
  'meta',
  'link',
];

export function sanitizeSafeLinkHref(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/[\u0000-\u001F\u007F<>]/.test(trimmed)) return null;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;

  if (trimmed.startsWith('#')) {
    return /^#[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(trimmed) ? trimmed : null;
  }

  if (trimmed.startsWith('/')) {
    return /^\/[^\s]{0,299}$/.test(trimmed) ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSocialLinkUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/[\u0000-\u001F\u007F<>\s]/.test(trimmed)) return null;
  if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildSafeTelHref(rawPhone: unknown): string | null {
  if (typeof rawPhone !== 'string') return null;
  const firstSegment = rawPhone.split(/[\/,|]/)[0]?.trim() || '';
  if (!firstSegment || /[<>]/.test(firstSegment)) return null;
  const normalized = firstSegment.replace(/[^\d+]/g, '');
  const cleanPlus = normalized.startsWith('+')
    ? `+${normalized.slice(1).replace(/\+/g, '')}`
    : normalized.replace(/\+/g, '');
  const digitCount = cleanPlus.replace(/\D/g, '').length;
  if (digitCount < 5 || digitCount > 18) return null;
  return `tel:${cleanPlus}`;
}

export function buildSafeMailtoHref(rawEmail: unknown): string | null {
  if (typeof rawEmail !== 'string') return null;
  const trimmed = rawEmail.trim();
  if (!trimmed || /[<>\\]/.test(trimmed)) return null;
  const match = trimmed.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  if (!match) return null;
  return `mailto:${match[0]}`;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function extractHrefAttribute(rawAttrs: string): string | null {
  if (!rawAttrs) return null;
  const quotedMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (quotedMatch) {
    const rawHref = decodeBasicHtmlEntities((quotedMatch[1] ?? quotedMatch[2] ?? '').trim());
    return sanitizeSafeLinkHref(rawHref);
  }
  const unquotedMatch = rawAttrs.match(/\bhref\s*=\s*([^\s"'=<>`]+)/i);
  if (unquotedMatch) {
    const rawHref = decodeBasicHtmlEntities((unquotedMatch[1] ?? '').trim());
    return sanitizeSafeLinkHref(rawHref);
  }
  return null;
}

export function sanitizeRichHtml(input: unknown): string {
  if (typeof input !== 'string') return '';

  // Remove ASCII control characters except tab, LF, CR
  let cleaned = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!cleaned) return '';

  // Strip HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');

  // Strip dangerous tags along with their entire inner content
  for (const tag of STRIP_WITH_CONTENT_TAGS) {
    const pairedRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const singleRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    // Loop once more to catch nested cases cleanly
    cleaned = cleaned.replace(pairedRegex, '').replace(pairedRegex, '').replace(singleRegex, '');
  }

  // Process remaining tags via allowlist and escape stray angle brackets
  const out: string[] = [];
  const tagRegex = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const escapeStrayBrackets = (text: string): string =>
    text.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  while ((match = tagRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      out.push(escapeStrayBrackets(cleaned.slice(lastIndex, match.index)));
    }
    lastIndex = match.index + match[0].length;

    const isClosing = match[1] === '/';
    const tagName = match[2].toLowerCase();
    const rawAttrs = match[3] || '';

    if (!ALLOWED_TAGS.has(tagName)) {
      continue;
    }

    if (VOID_TAGS.has(tagName)) {
      if (!isClosing) {
        out.push('<br />');
      }
      continue;
    }

    if (isClosing) {
      out.push(`</${tagName}>`);
      continue;
    }

    if (tagName === 'a') {
      const safeHref = extractHrefAttribute(rawAttrs);
      if (safeHref) {
        const isExternal = /^https?:\/\//i.test(safeHref);
        out.push(
          isExternal
            ? `<a href="${escapeHtmlAttr(safeHref)}" target="_blank" rel="noopener noreferrer">`
            : `<a href="${escapeHtmlAttr(safeHref)}">`
        );
      } else {
        out.push('<span>');
      }
      continue;
    }

    out.push(`<${tagName}>`);
  }

  if (lastIndex < cleaned.length) {
    out.push(escapeStrayBrackets(cleaned.slice(lastIndex)));
  }

  const result = out.join('').trim();
  if (result.length > MAX_RICH_CONTENT_LENGTH) {
    return result.slice(0, MAX_RICH_CONTENT_LENGTH);
  }
  return result;
}

export function stripHtmlToPlainText(html: string): string {
  return decodeBasicHtmlEntities(
    sanitizeRichHtml(html)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote)>/gi, ' ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export type SafeRichNode =
  | { type: 'text'; text: string }
  | { type: 'element'; tag: string; href?: string; children: SafeRichNode[] };

export function parseSanitizedHtmlToNodes(rawInput: string): SafeRichNode[] {
  const sanitized = sanitizeRichHtml(rawInput);
  if (!sanitized) return [];

  // If plain text without any HTML tags, split paragraphs on blank lines and preserve line breaks
  if (!/<[a-z][\s\S]*?>/i.test(sanitized)) {
    const paragraphs = sanitized.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
    return paragraphs.map((para) => {
      const lines = para.split(/\n/);
      const children: SafeRichNode[] = [];
      lines.forEach((line, idx) => {
        if (idx > 0) children.push({ type: 'element', tag: 'br', children: [] });
        children.push({ type: 'text', text: decodeBasicHtmlEntities(line) });
      });
      return { type: 'element', tag: 'p', children };
    });
  }

  const root: { tag: string; children: SafeRichNode[] } = { tag: 'root', children: [] };
  const stack: Array<{ tag: string; href?: string; children: SafeRichNode[] }> = [root];
  const tokenRegex = /<(\/?)([a-z0-9]+)\b([^>]*)>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(sanitized)) !== null) {
    if (match.index > lastIndex) {
      const textChunk = decodeBasicHtmlEntities(sanitized.slice(lastIndex, match.index));
      if (textChunk) {
        stack[stack.length - 1].children.push({ type: 'text', text: textChunk });
      }
    }
    lastIndex = match.index + match[0].length;

    const isClosing = match[1] === '/';
    const tag = match[2].toLowerCase();
    const attrs = match[3] || '';

    if (!ALLOWED_TAGS.has(tag)) continue;

    if (VOID_TAGS.has(tag)) {
      if (!isClosing) {
        stack[stack.length - 1].children.push({ type: 'element', tag, children: [] });
      }
      continue;
    }

    if (isClosing) {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === tag) {
          while (stack.length > i) {
            const popped = stack.pop()!;
            stack[stack.length - 1].children.push({
              type: 'element',
              tag: popped.tag,
              ...(popped.href ? { href: popped.href } : {}),
              children: popped.children,
            });
          }
          break;
        }
      }
      continue;
    }

    const href = tag === 'a' ? extractHrefAttribute(attrs) ?? undefined : undefined;
    stack.push({ tag, ...(href ? { href } : {}), children: [] });
  }

  if (lastIndex < sanitized.length) {
    const tailText = decodeBasicHtmlEntities(sanitized.slice(lastIndex));
    if (tailText) {
      stack[stack.length - 1].children.push({ type: 'text', text: tailText });
    }
  }

  while (stack.length > 1) {
    const popped = stack.pop()!;
    stack[stack.length - 1].children.push({
      type: 'element',
      tag: popped.tag,
      ...(popped.href ? { href: popped.href } : {}),
      children: popped.children,
    });
  }

  return root.children;
}
