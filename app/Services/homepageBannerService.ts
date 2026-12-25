import crypto from 'crypto';
import { database } from '../../database/drizzle';

export const HOMEPAGE_BANNER_KINDS = ['main', 'side', 'category'] as const;
export type HomepageBannerKind = (typeof HOMEPAGE_BANNER_KINDS)[number];

export interface HomepageBanner {
  id: string;
  kind: HomepageBannerKind;
  badge: string;
  title: string;
  desktopTitle: string;
  subheading: string;
  description: string;
  imageUrl: string;
  ctaText: string;
  ctaLink: string;
  badgeColor: string;
  isActive: boolean;
  createdAt: string;
}

export class HomepageBannerError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

const TEXT_LIMITS = {
  badge: 60,
  title: 160,
  desktopTitle: 160,
  subheading: 160,
  description: 500,
  ctaText: 60,
} as const;

export function isHomepageBannerKind(value: unknown): value is HomepageBannerKind {
  return HOMEPAGE_BANNER_KINDS.includes(value as HomepageBannerKind);
}

function toBanner(row: any): HomepageBanner {
  return {
    id: row.id,
    kind: row.kind,
    badge: row.badge,
    title: row.title,
    desktopTitle: row.desktop_title,
    subheading: row.subheading,
    description: row.description,
    imageUrl: row.image_url,
    ctaText: row.cta_text,
    ctaLink: row.cta_link,
    badgeColor: row.badge_color,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function cleanImageUrl(value: unknown): string {
  const url = String(value ?? '').trim();
  if (!url) throw new HomepageBannerError('A banner image is required.');
  const isUpload = /^\/uploads\/[\w./%-]+$/.test(url) && !url.includes('..') && !/^\/uploads\/(kyc|private)\//.test(url);
  // `default:` names the images bundled with the storefront (see src/services/sliderService.ts).
  if (url.length > 1000 || !(isUpload || /^default:[a-z-]+$/.test(url) || isHttpsUrl(url))) {
    throw new HomepageBannerError('Use an uploaded image or an https:// image URL.');
  }
  return url;
}

function cleanLink(value: unknown): string {
  const link = String(value ?? '').trim();
  const isPage = /^\/(?![/\\])\S*$/.test(link) || /^[a-z0-9-]+$/i.test(link);
  if (link && (link.length > 500 || !(isPage || isHttpsUrl(link)))) {
    throw new HomepageBannerError('The button link must be a page such as /shop, or an https:// URL.');
  }
  return link;
}

/** Validates only the fields that were sent, so an update can change a single field. */
function toColumns(input: Record<string, unknown>): Record<string, string | number> {
  const columns: Record<string, string | number> = {};
  const names = { desktopTitle: 'desktop_title', ctaText: 'cta_text' } as Record<string, string>;
  for (const [field, limit] of Object.entries(TEXT_LIMITS)) {
    if (input[field] === undefined) continue;
    const text = String(input[field] ?? '').trim();
    if (text.length > limit) throw new HomepageBannerError(`${field} must be ${limit} characters or fewer.`);
    columns[names[field] || field] = text;
  }
  if (input.imageUrl !== undefined) columns.image_url = cleanImageUrl(input.imageUrl);
  if (input.ctaLink !== undefined) columns.cta_link = cleanLink(input.ctaLink);
  if (input.badgeColor !== undefined) {
    const color = String(input.badgeColor ?? '').trim();
    if (color && !/^#[0-9a-f]{6}$/i.test(color)) throw new HomepageBannerError('Badge color must look like #0f766e.');
    columns.badge_color = color;
  }
  if (input.isActive !== undefined) {
    if (typeof input.isActive !== 'boolean') throw new HomepageBannerError('isActive must be true or false.');
    columns.is_active = input.isActive ? 1 : 0;
  }
  return columns;
}

async function getBanner(id: string): Promise<HomepageBanner> {
  const row = await database.prepare('SELECT * FROM homepage_banners WHERE id = ?').get(id);
  if (!row) throw new HomepageBannerError('Banner not found.', 404);
  return toBanner(row);
}

export const homepageBannerService = {
  async list(options: { activeOnly?: boolean } = {}): Promise<Record<HomepageBannerKind, HomepageBanner[]>> {
    const rows = (await database
      .prepare(
        `SELECT * FROM homepage_banners ${options.activeOnly ? 'WHERE is_active = 1' : ''} ORDER BY created_at DESC, id ASC`
      )
      .all())
      .map(toBanner);
    return {
      main: rows.filter((b) => b.kind === 'main'),
      side: rows.filter((b) => b.kind === 'side'),
      category: rows.filter((b) => b.kind === 'category'),
    };
  },

  async create(kind: unknown, input: Record<string, unknown>): Promise<HomepageBanner> {
    if (!isHomepageBannerKind(kind)) throw new HomepageBannerError('Unknown banner type.');
    const now = new Date().toISOString();
    const columns: Record<string, string | number> = {
      ...toColumns({ ...input, imageUrl: input.imageUrl ?? '' }),
      id: `${kind}-${crypto.randomUUID()}`,
      kind,
      created_at: now,
      updated_at: now,
    };
    const names = Object.keys(columns);
    await database
      .prepare(`INSERT INTO homepage_banners (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
      .run(...Object.values(columns));
    return await getBanner(String(columns.id));
  },

  async update(id: string, input: Record<string, unknown>): Promise<HomepageBanner> {
    await getBanner(id);
    const columns = { ...toColumns(input), updated_at: new Date().toISOString() };
    await database
      .prepare(`UPDATE homepage_banners SET ${Object.keys(columns).map((name) => `${name} = ?`).join(', ')} WHERE id = ?`)
      .run(...Object.values(columns), id);
    return await getBanner(id);
  },

  async delete(id: string): Promise<HomepageBanner> {
    const banner = await getBanner(id);
    await database.prepare('DELETE FROM homepage_banners WHERE id = ?').run(id);
    return banner;
  },
};
