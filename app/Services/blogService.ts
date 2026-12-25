import crypto from 'crypto';
import { database } from '../../database/drizzle';

export type BlogStatus = 'published' | 'unpublished';

export interface BlogCategoryRecord {
  id: string;
  name: string;
  slug: string;
  publishedCount?: number;
  created_at: string;
  updated_at: string;
}

export interface BlogRecord {
  id: string;
  title: string;
  slug: string;
  short_description: string;
  content_html: string;
  featured_image: string;
  category_id: string | null;
  category_name: string;
  author_name: string;
  status: BlogStatus;
  seo_title: string;
  meta_description: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateBlogInput {
  title: string;
  slug?: string;
  short_description: string;
  content_html: string;
  featured_image?: string;
  category_id?: string;
  category_name?: string;
  author_name: string;
  status?: BlogStatus;
  seo_title?: string;
  meta_description?: string;
}

export interface UpdateBlogInput {
  title?: string;
  slug?: string;
  short_description?: string;
  content_html?: string;
  featured_image?: string;
  category_id?: string;
  category_name?: string;
  author_name?: string;
  status?: BlogStatus;
  seo_title?: string;
  meta_description?: string;
}

const DEFAULT_BLOG_CATEGORIES = [
  'Marketplace Guides',
  'Business Insights',
  'Seller Tips',
  'Platform Updates',
];

export async function ensureBlogSchema(): Promise<void> {
  const row = await database.prepare('SELECT COUNT(*) as cnt FROM blog_categories').get() as { cnt: number } | undefined;
  if (!row || Number(row.cnt) === 0) {
    const now = new Date().toISOString();
    const insertStmt = database.prepare(
      'INSERT OR IGNORE INTO blog_categories (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    for (const name of DEFAULT_BLOG_CATEGORIES) {
      const slug = slugifyText(name);
      await insertStmt.run(`bcat_${slug.replace(/-/g, '_')}`, name, slug, now, now);
    }
  }
}

export function slugifyText(input: string, fallbackPrefix = 'post'): string {
  const cleaned = String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (cleaned.length > 0) {
    return cleaned.slice(0, 110).replace(/-+$/g, '');
  }
  return `${fallbackPrefix}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isSafeMediaOrLinkUrl(url: string, allowRelative = true): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase().replace(/[\u0000-\u0020]+/g, '');
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:application/')
  ) {
    return false;
  }
  if (allowRelative && (trimmed.startsWith('/') || trimmed.startsWith('#'))) {
    return !trimmed.startsWith('//');
  }
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Sanitizes WYSIWYG HTML before storing and serving, eliminating active script/XSS payloads
 * while preserving clean editorial formatting (headings, paragraphs, bold, italic, lists, links, images).
 */
export function sanitizeBlogHtml(rawHtml: string): string {
  let html = String(rawHtml || '').trim();
  if (!html) return '';

  // Remove dangerous element blocks completely
  const strippedBlockTags = [
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'applet',
    'form',
    'noscript',
    'svg',
    'math',
  ];
  for (const tag of strippedBlockTags) {
    const blockRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi');
    html = html.replace(blockRegex, '');
    const selfClosingRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    html = html.replace(selfClosingRegex, '');
  }

  // Remove void dangerous tags
  html = html.replace(/<\/?(meta|link|base|input|button|textarea|select|option)\b[^>]*>/gi, '');

  // Strip inline event handlers (onload=, onclick=, onerror=, etc.) and dangerous attributes
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  html = html.replace(/\s+(?:srcdoc|formaction|xmlns)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Sanitize href attributes on anchors
  html = html.replace(/<a\b([^>]*)>/gi, (_match, attrs: string) => {
    const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const rawHref = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim() : '';
    const safeHref = isSafeMediaOrLinkUrl(rawHref, true) ? rawHref : '#';
    const isExternal = /^https?:\/\//i.test(safeHref);
    const targetAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    const escapedHref = safeHref.replace(/"/g, '&quot;');
    return `<a href="${escapedHref}"${targetAttr}>`;
  });

  // Sanitize src/alt attributes on images
  html = html.replace(/<img\b([^>]*)>/gi, (_match, attrs: string) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const rawSrc = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim() : '';
    if (!isSafeMediaOrLinkUrl(rawSrc, true)) {
      return '';
    }
    const altMatch = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const safeAlt = (altMatch ? (altMatch[1] ?? altMatch[2] ?? '') : 'Blog article image')
      .replace(/"/g, '&quot;')
      .slice(0, 200);
    const escapedSrc = rawSrc.replace(/"/g, '&quot;');
    return `<img src="${escapedSrc}" alt="${safeAlt}" loading="lazy" decoding="async" />`;
  });

  return html.trim();
}

export function stripHtmlToText(html: string): string {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function ensureUniqueBlogSlug(desiredSlug: string, excludeBlogId?: string): Promise<string> {
  await ensureBlogSchema();
  const baseSlug = slugifyText(desiredSlug, 'blog-post');
  let candidate = baseSlug;
  let counter = 2;

  while (true) {
    const existing = excludeBlogId
      ? (await database
          .prepare('SELECT id FROM blogs WHERE lower(slug) = lower(?) AND id != ? LIMIT 1')
          .get(candidate, excludeBlogId) as { id: string } | undefined)
      : (await database
          .prepare('SELECT id FROM blogs WHERE lower(slug) = lower(?) LIMIT 1')
          .get(candidate) as { id: string } | undefined);

    if (!existing) {
      return candidate;
    }
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

function mapBlogRow(row: any): BlogRecord {
  return {
    id: String(row.id),
    title: String(row.title || ''),
    slug: String(row.slug || ''),
    short_description: String(row.short_description || ''),
    content_html: String(row.content_html || ''),
    featured_image: String(row.featured_image || ''),
    category_id: row.category_id ? String(row.category_id) : null,
    category_name: String(row.category_name || 'Marketplace Guides'),
    author_name: String(row.author_name || 'AR Market Editorial'),
    status: row.status === 'published' ? 'published' : 'unpublished',
    seo_title: String(row.seo_title || ''),
    meta_description: String(row.meta_description || ''),
    published_at: row.published_at ? String(row.published_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export const blogService = {
  async listCategories(onlyWithPublished = false): Promise<BlogCategoryRecord[]> {
    await ensureBlogSchema();
    if (onlyWithPublished) {
      const rows = await database
        .prepare(
          `SELECT c.*, COUNT(b.id) AS publishedCount
           FROM blog_categories c
           LEFT JOIN blogs b ON b.category_id = c.id AND b.status = 'published'
           GROUP BY c.id
           HAVING COUNT(b.id) > 0
           ORDER BY LOWER(c.name) ASC`
        )
        .all() as any[];
      return rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        slug: String(r.slug),
        publishedCount: Number(r.publishedCount || 0),
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
      }));
    }

    const rows = await database
      .prepare(
        `SELECT c.*, COUNT(CASE WHEN b.status = 'published' THEN 1 END) AS publishedCount
         FROM blog_categories c
         LEFT JOIN blogs b ON b.category_id = c.id
         GROUP BY c.id
         ORDER BY LOWER(c.name) ASC`
      )
      .all() as any[];

    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      publishedCount: Number(r.publishedCount || 0),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));
  },

  async createCategory(rawName: string): Promise<{ category: BlogCategoryRecord; created: boolean }> {
    return database.transaction(async () => {
      await ensureBlogSchema();
      const name = String(rawName || '').trim().replace(/\s+/g, ' ');
      if (!name || name.length < 2) {
        throw new Error('Category name must be at least 2 characters long.');
      }
      if (name.length > 60) {
        throw new Error('Category name cannot exceed 60 characters.');
      }

      const slug = slugifyText(name, 'category');
      const existing = await database
        .prepare('SELECT * FROM blog_categories WHERE lower(name) = lower(?) OR lower(slug) = lower(?) LIMIT 1')
        .get(name, slug) as any;

      if (existing) {
        return {
          category: {
            id: String(existing.id),
            name: String(existing.name),
            slug: String(existing.slug),
            created_at: String(existing.created_at),
            updated_at: String(existing.updated_at),
          },
          created: false,
        };
      }

      const now = new Date().toISOString();
      const id = `bcat_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      await database
        .prepare('INSERT INTO blog_categories (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(id, name, slug, now, now);

      return {
        category: {
          id,
          name,
          slug,
          publishedCount: 0,
          created_at: now,
          updated_at: now,
        },
        created: true,
      };
    });
  },

  async resolveCategory(categoryId?: string, categoryName?: string): Promise<{ id: string; name: string }> {
    await ensureBlogSchema();
    if (categoryId && categoryId.trim()) {
      const byId = await database
        .prepare('SELECT id, name FROM blog_categories WHERE id = ? LIMIT 1')
        .get(categoryId.trim()) as { id: string; name: string } | undefined;
      if (byId) return byId;
    }

    if (categoryName && categoryName.trim()) {
      const { category } = await this.createCategory(categoryName);
      return { id: category.id, name: category.name };
    }

    const first = await database
      .prepare('SELECT id, name FROM blog_categories ORDER BY created_at ASC LIMIT 1')
      .get() as { id: string; name: string } | undefined;
    if (first) return first;

    const { category } = await this.createCategory('Marketplace Guides');
    return { id: category.id, name: category.name };
  },

  async listAdminBlogs(filters?: { status?: string; search?: string }): Promise<BlogRecord[]> {
    await ensureBlogSchema();
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters?.status === 'published' || filters?.status === 'unpublished') {
      conditions.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push('(lower(title) LIKE ? OR lower(category_name) LIKE ? OR lower(author_name) LIKE ? OR lower(slug) LIKE ?)');
      params.push(q, q, q, q);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await database
      .prepare(
        `SELECT * FROM blogs ${whereClause}
         ORDER BY COALESCE(updated_at, created_at) DESC, id DESC`
      )
      .all(...params);

    return rows.map(mapBlogRow);
  },

  async getAdminBlogById(id: string): Promise<BlogRecord | null> {
    await ensureBlogSchema();
    const row = await database.prepare('SELECT * FROM blogs WHERE id = ? LIMIT 1').get(id);
    return row ? mapBlogRow(row) : null;
  },

  async createBlog(input: CreateBlogInput): Promise<BlogRecord> {
    await ensureBlogSchema();
    const title = String(input.title || '').trim();
    const shortDescription = String(input.short_description || '').trim();
    const authorName = String(input.author_name || '').trim();
    const contentHtml = sanitizeBlogHtml(input.content_html || '');

    if (!title || title.length < 3) {
      throw new Error('Blog Title is required (minimum 3 characters).');
    }
    if (!shortDescription) {
      throw new Error('Short Description is required.');
    }
    if (!stripHtmlToText(contentHtml) && !/<img\b/i.test(contentHtml)) {
      throw new Error('Blog Content cannot be empty.');
    }
    if (!authorName) {
      throw new Error('Author Name is required.');
    }

    const resolvedCat = await this.resolveCategory(input.category_id, input.category_name);
    const status: BlogStatus = input.status === 'published' ? 'published' : 'unpublished';
    const uniqueSlug = await ensureUniqueBlogSlug(
      input.slug && input.slug.trim() ? input.slug.trim() : title
    );

    const featuredImage =
      input.featured_image && isSafeMediaOrLinkUrl(input.featured_image, true)
        ? String(input.featured_image).trim()
        : '';

    const seoTitle = String(input.seo_title || '').trim().slice(0, 160);
    const metaDescription = String(input.meta_description || '').trim().slice(0, 320);

    const now = new Date().toISOString();
    const publishedAt = status === 'published' ? now : null;
    const id = `blog_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    await database
      .prepare(
        `INSERT INTO blogs (
          id, title, slug, short_description, content_html, featured_image,
          category_id, category_name, author_name, status,
          seo_title, meta_description, published_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        title,
        uniqueSlug,
        shortDescription,
        contentHtml,
        featuredImage,
        resolvedCat.id,
        resolvedCat.name,
        authorName,
        status,
        seoTitle,
        metaDescription,
        publishedAt,
        now,
        now
      );

    return (await this.getAdminBlogById(id))!;
  },

  async updateBlog(id: string, input: UpdateBlogInput): Promise<BlogRecord> {
    await ensureBlogSchema();
    const existing = await this.getAdminBlogById(id);
    if (!existing) {
      throw new Error('Blog post not found.');
    }

    const title = input.title !== undefined ? String(input.title).trim() : existing.title;
    const shortDescription =
      input.short_description !== undefined
        ? String(input.short_description).trim()
        : existing.short_description;
    const authorName =
      input.author_name !== undefined ? String(input.author_name).trim() : existing.author_name;
    const contentHtml =
      input.content_html !== undefined ? sanitizeBlogHtml(input.content_html) : existing.content_html;

    if (!title || title.length < 3) {
      throw new Error('Blog Title is required (minimum 3 characters).');
    }
    if (!shortDescription) {
      throw new Error('Short Description is required.');
    }
    if (!stripHtmlToText(contentHtml) && !/<img\b/i.test(contentHtml)) {
      throw new Error('Blog Content cannot be empty.');
    }
    if (!authorName) {
      throw new Error('Author Name is required.');
    }

    const resolvedCat =
      input.category_id !== undefined || input.category_name !== undefined
        ? await this.resolveCategory(input.category_id, input.category_name)
        : { id: existing.category_id || '', name: existing.category_name };

    const nextStatus: BlogStatus =
      input.status !== undefined
        ? input.status === 'published'
          ? 'published'
          : 'unpublished'
        : existing.status;

    const desiredSlug =
      input.slug !== undefined && input.slug.trim() ? input.slug.trim() : existing.slug || title;
    const uniqueSlug = await ensureUniqueBlogSlug(desiredSlug, id);

    let featuredImage = existing.featured_image;
    if (input.featured_image !== undefined) {
      featuredImage =
        input.featured_image && isSafeMediaOrLinkUrl(input.featured_image, true)
          ? String(input.featured_image).trim()
          : '';
    }

    const seoTitle =
      input.seo_title !== undefined ? String(input.seo_title).trim().slice(0, 160) : existing.seo_title;
    const metaDescription =
      input.meta_description !== undefined
        ? String(input.meta_description).trim().slice(0, 320)
        : existing.meta_description;

    const now = new Date().toISOString();
    const publishedAt =
      nextStatus === 'published' ? existing.published_at || now : existing.published_at;

    await database
      .prepare(
        `UPDATE blogs SET
          title = ?,
          slug = ?,
          short_description = ?,
          content_html = ?,
          featured_image = ?,
          category_id = ?,
          category_name = ?,
          author_name = ?,
          status = ?,
          seo_title = ?,
          meta_description = ?,
          published_at = ?,
          updated_at = ?
         WHERE id = ?`
      )
      .run(
        title,
        uniqueSlug,
        shortDescription,
        contentHtml,
        featuredImage,
        resolvedCat.id || null,
        resolvedCat.name,
        authorName,
        nextStatus,
        seoTitle,
        metaDescription,
        publishedAt,
        now,
        id
      );

    return (await this.getAdminBlogById(id))!;
  },

  async updateBlogStatus(id: string, status: BlogStatus): Promise<BlogRecord> {
    await ensureBlogSchema();
    const existing = await this.getAdminBlogById(id);
    if (!existing) {
      throw new Error('Blog post not found.');
    }

    const nextStatus: BlogStatus = status === 'published' ? 'published' : 'unpublished';
    const now = new Date().toISOString();
    const publishedAt =
      nextStatus === 'published' ? existing.published_at || now : existing.published_at;

    await database
      .prepare('UPDATE blogs SET status = ?, published_at = ?, updated_at = ? WHERE id = ?')
      .run(nextStatus, publishedAt, now, id);

    return (await this.getAdminBlogById(id))!;
  },

  async deleteBlog(id: string): Promise<boolean> {
    await ensureBlogSchema();
    const result = await database.prepare('DELETE FROM blogs WHERE id = ?').run(id);
    return Number(result.changes || 0) > 0;
  },

  async listPublicBlogs(options?: {
    category?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    blogs: BlogRecord[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    categories: BlogCategoryRecord[];
  }> {
    await ensureBlogSchema();
    const page = Math.max(1, Number.parseInt(String(options?.page || 1), 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(String(options?.limit || 9), 10) || 9));
    const offset = (page - 1) * limit;

    const conditions: string[] = ["b.status = 'published'"];
    const params: any[] = [];

    const categoryFilter = String(options?.category || '').trim();
    if (categoryFilter && categoryFilter.toLowerCase() !== 'all') {
      conditions.push(
        '(b.category_id = ? OR lower(c.slug) = lower(?) OR lower(b.category_name) = lower(?))'
      );
      params.push(categoryFilter, categoryFilter, categoryFilter);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countRow = await database
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM blogs b
         LEFT JOIN blog_categories c ON b.category_id = c.id
         ${whereClause}`
      )
      .get(...params) as { cnt: number } | undefined;

    const total = Number(countRow?.cnt || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const safeOffset = (safePage - 1) * limit;

    const rows = await database
      .prepare(
        `SELECT b.*
         FROM blogs b
         LEFT JOIN blog_categories c ON b.category_id = c.id
         ${whereClause}
         ORDER BY COALESCE(b.published_at, b.created_at) DESC, b.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, safeOffset);

    const categories = await this.listCategories(true);

    return {
      blogs: rows.map(mapBlogRow),
      total,
      page: safePage,
      limit,
      totalPages,
      categories,
    };
  },

  async getPublicBlogBySlug(slug: string): Promise<{ blog: BlogRecord; relatedBlogs: BlogRecord[] } | null> {
    await ensureBlogSchema();
    const cleanSlug = String(slug || '').trim();
    if (!cleanSlug) return null;

    const row = await database
      .prepare("SELECT * FROM blogs WHERE lower(slug) = lower(?) AND status = 'published' LIMIT 1")
      .get(cleanSlug);

    if (!row) return null;
    const blog = mapBlogRow(row);

    const relatedRows = await database
      .prepare(
        `SELECT * FROM blogs
         WHERE status = 'published' AND id != ?
         ORDER BY CASE WHEN category_id = ? THEN 0 ELSE 1 END,
                  COALESCE(published_at, created_at) DESC,
                  id DESC
         LIMIT 3`
      )
      .all(blog.id, blog.category_id || '');

    return {
      blog,
      relatedBlogs: relatedRows.map(mapBlogRow),
    };
  },
};
