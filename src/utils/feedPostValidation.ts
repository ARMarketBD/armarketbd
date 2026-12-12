export const PHONE_RESTRICTION_ERROR =
  'Mobile/phone numbers are not allowed in Market Feed posts, polls, or comments.';

export const EXTERNAL_LINK_RESTRICTION_ERROR =
  'External 3rd-party links are not allowed. Only links from this website are permitted.';

export const POST_RESTRICTION_ERROR =
  'Posts and comments cannot contain mobile numbers or external 3rd-party links.';

export interface FeedLinkValidationContext {
  allowedHosts?: string[];
  origin?: string;
  host?: string;
}

const SHORTENER_OR_SOCIAL_HOSTS = new Set([
  'wa.me',
  't.me',
  'bit.ly',
  'tinyurl.com',
  'goo.gl',
  'youtu.be',
  'youtube.com',
  'www.youtube.com',
  'fb.me',
  'fb.com',
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'instagram.com',
  'www.instagram.com',
  'tiktok.com',
  'www.tiktok.com',
  'whatsapp.com',
  'www.whatsapp.com',
  'api.whatsapp.com',
  'x.com',
  'twitter.com',
  'linkedin.com',
  'telegram.me',
  'rb.gy',
  'shorturl.at',
]);

function normalizeDigitsAndInvisibleChars(input: string): string {
  return String(input || '')
    // Strip zero-width spaces / joiners often used to disguise numbers or links
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // Normalize Bengali digits (০-৯)
    .replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.charCodeAt(0) - 0x09e6))
    // Normalize Arabic-Indic digits (٠-٩)
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

function normalizeHostname(rawHost: string): string {
  const cleaned = String(rawHost || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
  return cleaned.startsWith('www.') ? cleaned.slice(4) : cleaned;
}

export function resolveRuntimeAllowedHosts(
  context?: FeedLinkValidationContext
): Set<string> {
  const allowed = new Set<string>();

  const addCandidate = (value?: string | null) => {
    if (!value) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    try {
      if (/^https?:\/\//i.test(trimmed)) {
        const parsed = new URL(trimmed);
        const norm = normalizeHostname(parsed.hostname);
        if (norm) allowed.add(norm);
        return;
      }
      const norm = normalizeHostname(trimmed.split('/')[0]);
      if (norm && !norm.includes(' ')) {
        allowed.add(norm);
      }
    } catch {
      // Ignore invalid host candidate
    }
  };

  if (context?.allowedHosts) {
    for (const h of context.allowedHosts) addCandidate(h);
  }
  if (context?.origin) addCandidate(context.origin);
  if (context?.host) addCandidate(context.host);

  if (typeof window !== 'undefined' && window.location) {
    addCandidate(window.location.hostname);
    addCandidate(window.location.host);
    addCandidate(window.location.origin);
  }

  return allowed;
}

function isAllowedOwnWebsiteHost(
  candidateHost: string,
  allowedHosts: Set<string>
): boolean {
  const norm = normalizeHostname(candidateHost);
  if (!norm || allowedHosts.size === 0) return false;
  return allowedHosts.has(norm);
}

/**
 * Detects external 3rd-party URLs, web links, messaging shortlinks, and external domain patterns
 * while dynamically allowing links belonging to the current runtime website origin/host or relative paths (/...)
 * and avoiding false positives on decimal prices like 129.99 or 5.0.
 */
export function containsExternalLink(
  text: string,
  context?: FeedLinkValidationContext
): boolean {
  if (!text) return false;
  const normalizedText = String(text).replace(/[\u200B-\u200D\uFEFF]/g, '');
  const allowedHosts = resolveRuntimeAllowedHosts(context);

  // 1. Always block dangerous/non-HTTP schemes (javascript:, data:, vbscript:, ftp:, mailto:, tel:)
  if (/(?:javascript|data|vbscript|ftp|mailto|tel):/i.test(normalizedText)) {
    return true;
  }

  // 2. Check explicit protocol URLs (http://, https://, //domain.tld) & collapse spaced protocols like "https:// example.com"
  const spacedProto = /https?:\/\/\s+[a-z0-9]/i;
  if (spacedProto.test(normalizedText)) {
    return true;
  }

  const fullUrlRegex = /(?:https?:\/\/|(?<![a-z0-9:])\/\/)([^\s/$.?#]+[^\s]*)/gi;
  let match: RegExpExecArray | null;
  while ((match = fullUrlRegex.exec(normalizedText)) !== null) {
    const rawCandidate = match[0].startsWith('//') ? `https:${match[0]}` : match[0];
    try {
      const parsed = new URL(rawCandidate);
      if (!isAllowedOwnWebsiteHost(parsed.hostname, allowedHosts)) {
        return true;
      }
    } catch {
      return true;
    }
  }

  // 3. Check www. links
  const wwwRegex = /\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?/gi;
  while ((match = wwwRegex.exec(normalizedText)) !== null) {
    const hostPart = match[0].split('/')[0];
    if (!isAllowedOwnWebsiteHost(hostPart, allowedHosts)) {
      return true;
    }
  }

  // 4. Check known social / messaging / URL shortener links (e.g. wa.me/..., bit.ly/..., fb.com/...)
  const shortenerOrSocialRegex =
    /\b(?:wa\.me|t\.me|bit\.ly|tinyurl\.com|goo\.gl|youtu\.be|youtube\.com|fb\.me|fb\.com|instagram\.com|facebook\.com|tiktok\.com|whatsapp\.com|telegram\.me|rb\.gy|shorturl\.at|x\.com|twitter\.com)(?:\/[^\s]*)?/gi;
  while ((match = shortenerOrSocialRegex.exec(normalizedText)) !== null) {
    const hostPart = match[0].split('/')[0];
    if (SHORTENER_OR_SOCIAL_HOSTS.has(hostPart.toLowerCase()) && !isAllowedOwnWebsiteHost(hostPart, allowedHosts)) {
      return true;
    }
  }

  // 5. Check spaced domain obfuscations like "example . com" or "mysite . net"
  const spacedDomainRegex =
    /(?<![\d.@/a-z0-9-])\b[a-z0-9][a-z0-9-]{1,61}(?:\s+\.\s*|\s*\.\s+)(?:com|net|org|info|biz|io|co|me|xyz|bd|app|dev|shop|store|online|site|tk|pk|in|uk|us|ly|gg|tv|cc|ai|club|pro|vip)\b/gi;
  while ((match = spacedDomainRegex.exec(normalizedText)) !== null) {
    const compact = match[0].replace(/\s+/g, '');
    if (!isAllowedOwnWebsiteHost(compact, allowedHosts)) {
      return true;
    }
  }

  // 6. Check bare domains (e.g. shop.com, mybrand.bd, other.store/item) while ignoring price decimals (129.99)
  const bareDomainRegex =
    /(?<![\da-zA-Z.@/-])\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|info|biz|io|co|me|xyz|bd|app|dev|shop|store|online|site|tk|pk|in|uk|us|ly|gg|tv|cc|ai|club|pro|vip)(?:\.[a-z]{2,3})?(?:\/[^\s]*)?\b/gi;
  while ((match = bareDomainRegex.exec(normalizedText)) !== null) {
    const hostPart = match[0].split('/')[0];
    if (!isAllowedOwnWebsiteHost(hostPart, allowedHosts)) {
      return true;
    }
  }

  return false;
}

/**
 * Detects Bangladeshi mobile numbers, landline numbers, and international phone numbers
 * (including spaced, hyphenated, dotted, underscored, parenthesized, and Bengali/Arabic digit variations),
 * while ignoring standard currency figures (e.g. ৳10,000) and small unit quantities (e.g. 500 units).
 */
export function containsPhoneNumber(text: string): boolean {
  if (!text) return false;
  const normalized = normalizeDigitsAndInvisibleChars(text);

  // 1. Explicit Bangladesh mobile pattern (+8801X..., 8801X..., 01X...) even with spaces/dashes/dots/underscores
  const bdMobilePattern = /(?<!\d)(?:\+?88[\s._-]*)?0?1[3-9](?:[\s._-]*\d){8}(?!\d)/;
  if (bdMobilePattern.test(normalized)) {
    return true;
  }

  // 2. General phone number candidates (8 to 15 digits, optional leading +, separated by space/dash/dot/parens/underscore)
  const phoneCandidateRegex =
    /(?<![\da-zA-Z_৳$€£,#])(?:\+\d{1,4}[\s._-]*)?(?:\(?\d{2,5}\)?[\s._-]*){2,5}\d{2,5}(?![\da-zA-Z_,])/g;

  let match: RegExpExecArray | null;
  while ((match = phoneCandidateRegex.exec(normalized)) !== null) {
    const rawMatch = match[0];
    if (rawMatch.includes(',')) continue;
    const digitsOnly = rawMatch.replace(/\D/g, '');
    if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      return true;
    }
  }

  // 3. Fallback for 8+ consecutive digits without separators (e.g. 1711223344 or 01712345678), excluding ID/hash tokens
  const solidDigitRunRegex = /(?<![\da-zA-Z_৳$€£.,#])\d{8,15}(?![\da-zA-Z_.,])/g;
  if (solidDigitRunRegex.test(normalized)) {
    return true;
  }

  return false;
}

export function validateFeedPostText(
  text: string,
  context?: FeedLinkValidationContext
): {
  valid: boolean;
  reason?: 'phone' | 'link';
  error?: string;
} {
  if (containsExternalLink(text, context)) {
    return {
      valid: false,
      reason: 'link',
      error: EXTERNAL_LINK_RESTRICTION_ERROR,
    };
  }
  if (containsPhoneNumber(text)) {
    return {
      valid: false,
      reason: 'phone',
      error: PHONE_RESTRICTION_ERROR,
    };
  }
  return { valid: true };
}

import { resolvePollDates, type PollDurationPresetKey } from './feedContentClassifier';

export interface RawFeedPollInput {
  question?: string;
  options?: Array<string | { id?: string; text?: string }>;
  durationPreset?: PollDurationPresetKey | string;
  customEndDate?: string;
  durationLabel?: string;
  startsAt?: string;
  endsAt?: string;
}

export function validateFeedPollInput(
  poll: RawFeedPollInput | null | undefined,
  context?: FeedLinkValidationContext
): {
  valid: boolean;
  reason?: 'phone' | 'link' | 'poll';
  error?: string;
  question: string;
  options: Array<{ id: string; text: string }>;
  durationLabel?: string;
  startsAt?: string;
  endsAt?: string;
} {
  if (!poll || typeof poll !== 'object') {
    return {
      valid: false,
      reason: 'poll',
      error: 'Poll data is invalid.',
      question: '',
      options: [],
    };
  }

  const question = String(poll.question || '').trim();
  if (!question) {
    return {
      valid: false,
      reason: 'poll',
      error: 'Please enter a poll question.',
      question: '',
      options: [],
    };
  }
  if (question.length > 280) {
    return {
      valid: false,
      reason: 'poll',
      error: 'Poll question must be 280 characters or fewer.',
      question,
      options: [],
    };
  }

  const qCheck = validateFeedPostText(question, context);
  if (!qCheck.valid) {
    return {
      valid: false,
      reason: qCheck.reason,
      error: qCheck.error,
      question,
      options: [],
    };
  }

  const rawOptions = Array.isArray(poll.options) ? poll.options : [];
  const cleanedOptions: Array<{ id: string; text: string }> = [];
  const seenTexts = new Set<string>();

  for (let i = 0; i < rawOptions.length; i++) {
    const item = rawOptions[i];
    const optText =
      typeof item === 'string'
        ? item.trim()
        : String(item?.text || '').trim();
    if (!optText) continue;

    if (optText.length > 120) {
      return {
        valid: false,
        reason: 'poll',
        error: 'Each poll option must be 120 characters or fewer.',
        question,
        options: [],
      };
    }

    const optCheck = validateFeedPostText(optText, context);
    if (!optCheck.valid) {
      return {
        valid: false,
        reason: optCheck.reason,
        error: optCheck.error,
        question,
        options: [],
      };
    }

    const lower = optText.toLowerCase();
    if (seenTexts.has(lower)) {
      return {
        valid: false,
        reason: 'poll',
        error: 'Poll options must be unique.',
        question,
        options: [],
      };
    }
    seenTexts.add(lower);

    const optId =
      typeof item === 'object' && item?.id
        ? String(item.id).trim().slice(0, 64)
        : `opt_${cleanedOptions.length + 1}`;
    cleanedOptions.push({ id: optId || `opt_${cleanedOptions.length + 1}`, text: optText });
  }

  if (cleanedOptions.length < 2) {
    return {
      valid: false,
      reason: 'poll',
      error: 'Please provide at least 2 distinct poll options.',
      question,
      options: [],
    };
  }
  if (cleanedOptions.length > 6) {
    return {
      valid: false,
      reason: 'poll',
      error: 'A poll can have at most 6 options.',
      question,
      options: [],
    };
  }

  // If explicit pre-resolved startsAt + endsAt exist (e.g. editing an existing poll), keep them unless overridden
  let durationLabel = poll.durationLabel;
  let startsAt = poll.startsAt;
  let endsAt = poll.endsAt;

  if (poll.durationPreset || poll.customEndDate || !endsAt) {
    const timing = resolvePollDates({
      preset: poll.durationPreset || (poll.customEndDate ? 'custom' : '3d'),
      customEndDate: poll.customEndDate,
      startsAt: poll.startsAt,
    });
    if (!timing.valid) {
      return {
        valid: false,
        reason: 'poll',
        error: timing.error || 'Poll duration is invalid.',
        question,
        options: [],
      };
    }
    durationLabel = timing.durationLabel;
    startsAt = timing.startsAt;
    endsAt = timing.endsAt;
  }

  return {
    valid: true,
    question,
    options: cleanedOptions,
    durationLabel,
    startsAt,
    endsAt,
  };
}

export function isSafeFeedImageSrc(src: string): boolean {
  const trimmed = String(src || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/')) return true;
  if (/^data:image\/(?!svg\+xml\b)[a-z0-9.+-]+;base64,/i.test(trimmed)) return true;
  return false;
}
