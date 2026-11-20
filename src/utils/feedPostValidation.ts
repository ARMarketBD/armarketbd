export const POST_RESTRICTION_ERROR =
  'Posts cannot contain phone numbers or external links.';

const BENGALI_TO_ASCII_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function normalizeDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BENGALI_TO_ASCII_DIGITS[ch] ?? ch);
}

/**
 * Detects URLs, web links, messaging shortlinks, and domain patterns
 * while avoiding false positives on decimal prices like 129.99 or 5.0
 */
export function containsExternalLink(text: string): boolean {
  if (!text) return false;

  const protocolOrPrefixRegex =
    /(?:https?:\/\/|ftp:\/\/|mailto:|tel:|www\.|wa\.me\/|t\.me\/|bit\.ly\/|tinyurl\.com\/|goo\.gl\/|youtu\.be\/|fb\.me\/|fb\.com\/|instagram\.com\/|facebook\.com\/|tiktok\.com\/|whatsapp\.com\/)/i;
  if (protocolOrPrefixRegex.test(text)) {
    return true;
  }

  const domainRegex =
    /(?<![\d.])\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|info|biz|io|co|me|xyz|bd|app|dev|shop|store|online|site|tk|pk|in|uk|us|ly|gg|tv|cc|ai|club|pro|vip)(?:\.[a-z]{2,3})?(?:\/[^\s]*)?\b/i;
  if (domainRegex.test(text)) {
    return true;
  }

  return false;
}

/**
 * Detects Bangladeshi mobile numbers, landline numbers, and international phone numbers
 * (including spaced, hyphenated, dotted, parenthesized, and Bengali-digit variations),
 * while ignoring standard currency figures (e.g. ৳10,000) and small unit quantities (e.g. 500 units).
 */
export function containsPhoneNumber(text: string): boolean {
  if (!text) return false;
  const normalized = normalizeDigits(text);

  // 1. Explicit Bangladesh mobile pattern (+8801X..., 8801X..., 01X...) even with spaces/dashes/dots
  const bdMobilePattern = /(?<!\d)(?:\+?88[\s.-]*)?0?1[3-9](?:[\s.-]*\d){8}(?!\d)/;
  if (bdMobilePattern.test(normalized)) {
    return true;
  }

  // 2. General phone number candidates (8 to 15 digits, optional leading +, separated by space/dash/dot/parens)
  const phoneCandidateRegex =
    /(?<![\d৳$€£,])(?:\+\d{1,4}[\s.-]*)?(?:\(?\d{2,5}\)?[\s.-]*){2,5}\d{2,5}(?![\d,])/g;

  let match: RegExpExecArray | null;
  while ((match = phoneCandidateRegex.exec(normalized)) !== null) {
    const rawMatch = match[0];
    // Skip if preceded immediately by a currency symbol or containing comma thousands separators
    if (rawMatch.includes(',')) continue;
    const digitsOnly = rawMatch.replace(/\D/g, '');
    if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      return true;
    }
  }

  // 3. Fallback for 8+ consecutive digits without separators (e.g. 1711223344 or 9876543210)
  const solidDigitRunRegex = /(?<![\d৳$€£.,])\d{8,15}(?![\d.,])/g;
  if (solidDigitRunRegex.test(normalized)) {
    return true;
  }

  return false;
}

export function validateFeedPostText(text: string): {
  valid: boolean;
  reason?: 'phone' | 'link';
  error?: string;
} {
  if (containsExternalLink(text)) {
    return {
      valid: false,
      reason: 'link',
      error: POST_RESTRICTION_ERROR,
    };
  }
  if (containsPhoneNumber(text)) {
    return {
      valid: false,
      reason: 'phone',
      error: POST_RESTRICTION_ERROR,
    };
  }
  return { valid: true };
}

export function isSafeFeedImageSrc(src: string): boolean {
  const trimmed = String(src || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/uploads/')) return true;
  if (/^data:image\/(?!svg\+xml\b)[a-z0-9.+-]+;base64,/i.test(trimmed)) return true;
  return false;
}
