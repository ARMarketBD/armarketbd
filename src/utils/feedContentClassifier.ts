export type FeedContentType =
  | 'product_selling'
  | 'retail_product'
  | 'wholesale_product'
  | 'import_product'
  | 'general'
  | 'business'
  | 'question'
  | 'discussion'
  | 'tips_experience'
  | 'photo_video'
  | 'poll'
  | 'group_post';

export const FEED_CONTENT_TYPE_LABELS: Record<FeedContentType, string> = {
  product_selling: 'Product Selling',
  retail_product: 'Retail Product',
  wholesale_product: 'Wholesale Product',
  import_product: 'Import Product',
  general: 'General Post',
  business: 'Business Update',
  question: 'Question',
  discussion: 'Discussion',
  tips_experience: 'Tips & Experience',
  photo_video: 'Photo & Video',
  poll: 'Poll',
  group_post: 'Group Post',
};

export type PollDurationPresetKey = '1d' | '3d' | '7d' | 'custom';

export const POLL_DURATION_PRESETS: Array<{
  key: PollDurationPresetKey;
  label: string;
  durationMs?: number;
}> = [
  { key: '1d', label: '1 Day', durationMs: 24 * 60 * 60 * 1000 },
  { key: '3d', label: '3 Days', durationMs: 3 * 24 * 60 * 60 * 1000 },
  { key: '7d', label: '7 Days', durationMs: 7 * 24 * 60 * 60 * 1000 },
  { key: 'custom', label: 'Custom End Date' },
];

export interface ClassifyFeedInput {
  content?: string | null;
  title?: string | null;
  tag?: string | null;
  group?: string | null;
  group_id?: string | null;
  linked_product_id?: string | null;
  product_segment?: string | null;
  author_role?: string | null;
  author_business_type?: string | null;
  has_images?: boolean;
  has_video?: boolean;
  has_poll?: boolean;
}

/**
 * Deterministic auto-classifier across all 12 Market Feed content types
 * so the post composer remains minimal while supporting diversity & personalized ranking.
 */
export function classifyFeedContentType(input: ClassifyFeedInput): FeedContentType {
  if (input.has_poll) {
    return 'poll';
  }

  const groupClean = String(input.group || '').trim();
  if (
    Boolean(input.group_id) ||
    (groupClean.length > 0 && groupClean.toLowerCase() !== 'general discussion')
  ) {
    return 'group_post';
  }

  const text = `${String(input.title || '')} ${String(input.content || '')} ${String(input.tag || '')}`.toLowerCase();
  const segment = String(input.product_segment || '').toLowerCase();
  const biz = String(input.author_business_type || '').toLowerCase();

  // Segment-specific product & trade posts
  if (
    segment === 'import' ||
    /\b(import|imported|importer|customs|lc\b|l\/c|shipment|cargo|container|china\s+sourcing|air\s+freight|sea\s+freight|cbm)\b/.test(text)
  ) {
    return 'import_product';
  }

  if (
    segment === 'wholesale' ||
    /\b(wholesale|wholesaler|bulk|moq|carton|factory\s+price|b2b|dealer\s+price|stock\s+lot)\b/.test(text)
  ) {
    return 'wholesale_product';
  }

  if (
    segment === 'retail' ||
    Boolean(input.linked_product_id) ||
    (/\b(price|৳|bdt|taka|in\s+stock|order\s+now|cash\s+on\s+delivery|discount|offer|available\s+now)\b/.test(text) &&
      (biz.includes('retail') || input.author_role === 'seller'))
  ) {
    return biz.includes('retail') ? 'retail_product' : 'product_selling';
  }

  if (
    /\b(for\s+sale|selling|buy\s+now|available\s+stock|shop\s+now|product\s+launch|new\s+arrival)\b/.test(text)
  ) {
    return 'product_selling';
  }

  if (input.has_video || input.has_images) {
    return 'photo_video';
  }

  if (
    text.includes('?') ||
    /^(how|what|which|where|when|who|why|anyone|can\s+anyone|looking\s+for|recommend|need\s+help)\b/.test(text.trim()) ||
    /\b(question|help\s+me|suggestions|recommend)\b/.test(text)
  ) {
    return 'question';
  }

  if (
    /\b(tip|tips|guide|how\s+to|experience|lesson|lessons|checklist|best\s+practice|advice|review)\b/.test(text)
  ) {
    return 'tips_experience';
  }

  if (
    /\b(discuss|discussion|opinion|thoughts|debate|poll\s+follow|market\s+update|trend|trends)\b/.test(text)
  ) {
    return 'discussion';
  }

  if (
    input.author_role === 'seller' ||
    /\b(store|shop|merchant|business|supply|sourcing|courier|logistics|profit|margin|vendor)\b/.test(text)
  ) {
    return 'business';
  }

  return 'general';
}

export function resolvePollDates(params: {
  preset?: PollDurationPresetKey | string | null;
  customEndDate?: string | null;
  startsAt?: string | null;
}): {
  valid: boolean;
  error?: string;
  durationLabel: string;
  startsAt: string;
  endsAt: string;
} {
  const startsAtMs = params.startsAt ? new Date(params.startsAt).getTime() : Date.now();
  const safeStartMs = Number.isFinite(startsAtMs) ? startsAtMs : Date.now();
  const startsAt = new Date(safeStartMs).toISOString();

  const presetKey = String(params.preset || '3d').trim().toLowerCase();
  if (presetKey === 'custom' || (!['1d', '3d', '7d'].includes(presetKey) && params.customEndDate)) {
    const rawCustom = String(params.customEndDate || '').trim();
    if (!rawCustom) {
      return {
        valid: false,
        error: 'Please select a custom poll end date and time.',
        durationLabel: 'Custom',
        startsAt,
        endsAt: '',
      };
    }
    const endMs = new Date(rawCustom).getTime();
    if (!Number.isFinite(endMs)) {
      return {
        valid: false,
        error: 'The custom poll end date is invalid.',
        durationLabel: 'Custom',
        startsAt,
        endsAt: '',
      };
    }
    if (endMs <= safeStartMs + 5 * 60 * 1000) {
      return {
        valid: false,
        error: 'Poll end date must be at least 5 minutes in the future.',
        durationLabel: 'Custom',
        startsAt,
        endsAt: '',
      };
    }
    if (endMs > safeStartMs + 90 * 24 * 60 * 60 * 1000) {
      return {
        valid: false,
        error: 'Poll duration cannot exceed 90 days.',
        durationLabel: 'Custom',
        startsAt,
        endsAt: '',
      };
    }
    return {
      valid: true,
      durationLabel: 'Custom',
      startsAt,
      endsAt: new Date(endMs).toISOString(),
    };
  }

  const matched =
    POLL_DURATION_PRESETS.find((p) => p.key === presetKey) ||
    POLL_DURATION_PRESETS.find((p) => p.key === '3d')!;
  const durationMs = matched.durationMs || 3 * 24 * 60 * 60 * 1000;
  return {
    valid: true,
    durationLabel: matched.label,
    startsAt,
    endsAt: new Date(safeStartMs + durationMs).toISOString(),
  };
}

export function formatPollTimeRemaining(endsAt?: string | null, isClosed?: boolean): {
  closed: boolean;
  label: string;
} {
  if (isClosed) {
    return { closed: true, label: 'Final Results · Closed' };
  }
  if (!endsAt) {
    return { closed: false, label: 'Open Poll' };
  }
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(endMs)) {
    return { closed: false, label: 'Open Poll' };
  }
  const diffMs = endMs - Date.now();
  if (diffMs <= 0) {
    return { closed: true, label: 'Final Results · Closed' };
  }
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return { closed: false, label: `Ends in ${days}d ${hours}h` };
  }
  if (hours > 0) {
    return { closed: false, label: `Ends in ${hours}h ${mins}m` };
  }
  return { closed: false, label: `Ends in ${Math.max(1, mins)}m` };
}
