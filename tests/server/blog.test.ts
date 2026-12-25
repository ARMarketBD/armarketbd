import { afterAll, describe, expect, it } from 'vitest';
import { blogService, sanitizeBlogHtml } from '../../app/Services/blogService';

describe('Blog Management Service & SQLite Persistence', () => {
  const createdBlogIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  afterAll(async () => {
    for (const id of createdBlogIds) {
      try {
        await blogService.deleteBlog(id);
      } catch {}
    }
    // Note: categories stay lightweight or only cleanup blogs
  });

  it('sanitizes XSS vectors while preserving formatted WYSIWYG editorial HTML', () => {
    const raw =
      '<h2 onclick="alert(1)">Wholesale Guide</h2><p>Read <strong>carefully</strong> and <a href="javascript:alert(2)">bad link</a> <a href="https://armarket.com/shop">good link</a></p><script>window.hacked=true;</script><img src="/uploads/blog/sample.webp" alt="Sample" onerror="evil()" />';
    const sanitized = sanitizeBlogHtml(raw);

    expect(sanitized).not.toContain('<script');
    expect(sanitized).not.toContain('onclick');
    expect(sanitized).not.toContain('onerror');
    expect(sanitized).not.toContain('javascript:');
    expect(sanitized).toContain('<h2>Wholesale Guide</h2>');
    expect(sanitized).toContain('<strong>carefully</strong>');
    expect(sanitized).toContain('href="https://armarket.com/shop"');
    expect(sanitized).toContain('src="/uploads/blog/sample.webp"');
  });

  it('creates custom categories dynamically and deduplicates matching names', async () => {
    const catName = `Import Guides ${uniqueSuffix}`;
    const first = await blogService.createCategory(catName);
    createdCategoryIds.push(first.category.id);

    expect(first.created).toBe(true);
    expect(first.category.name).toBe(catName);

    const duplicate = await blogService.createCategory(`  ${catName.toLowerCase()}  `);
    expect(duplicate.created).toBe(false);
    expect(duplicate.category.id).toBe(first.category.id);
  });

  it('creates blogs with unique slugs, enforces private unpublished drafts, toggles publish status, updates, paginates, and deletes', async () => {
    const cat = (await blogService.createCategory(`Retail Growth ${uniqueSuffix}`)).category;

    // 1. Create Published blog #1
    const title1 = `Testing Guide ${uniqueSuffix}`;
    const b1 = await blogService.createBlog({
      title: title1,
      short_description: 'Concise summary for test guide one.',
      content_html: '<h2>Section 1</h2><p>Complete helpful editorial body.</p>',
      featured_image: '/uploads/blog/cover-1.jpg',
      category_id: cat.id,
      author_name: 'AR Editorial',
      status: 'published',
      seo_title: `SEO ${title1}`,
      meta_description: 'Meta summary for search engines.',
    });
    createdBlogIds.push(b1.id);

    expect(b1.status).toBe('published');
    expect(b1.published_at).toBeTruthy();
    expect(b1.slug).toContain('testing-guide');

    // 2. Duplicate title creates unique -2 slug automatically
    const b2 = await blogService.createBlog({
      title: title1,
      short_description: 'Second article with same title.',
      content_html: '<p>Second body paragraph.</p>',
      category_id: cat.id,
      author_name: 'AR Editorial',
      status: 'published',
    });
    createdBlogIds.push(b2.id);

    expect(b2.slug).toBe(`${b1.slug}-2`);

    // 3. Create Unpublished draft blog #3
    const b3 = await blogService.createBlog({
      title: `Secret Draft ${uniqueSuffix}`,
      short_description: 'Should stay hidden from storefront.',
      content_html: '<p>Draft content not yet public.</p>',
      category_id: cat.id,
      author_name: 'AR Editorial',
      status: 'unpublished',
    });
    createdBlogIds.push(b3.id);

    expect(b3.status).toBe('unpublished');
    // Public lookup for unpublished slug MUST return null
    expect(await blogService.getPublicBlogBySlug(b3.slug)).toBeNull();

    // Public category filter should return only b1 and b2 (not b3)
    const publicByCat = await blogService.listPublicBlogs({ category: cat.slug, page: 1, limit: 10 });
    expect(publicByCat.total).toBe(2);
    expect(publicByCat.blogs.map((b) => b.id)).not.toContain(b3.id);

    // Public detail for b1 returns b1 + related published blog (b2) and never b3
    const detail = await blogService.getPublicBlogBySlug(b1.slug);
    expect(detail).not.toBeNull();
    expect(detail?.blog.id).toBe(b1.id);
    expect(detail?.relatedBlogs.some((r) => r.id === b2.id)).toBe(true);
    expect(detail?.relatedBlogs.some((r) => r.id === b3.id)).toBe(false);

    // 4. Toggle b1 -> unpublished hides it from public immediately while remaining in admin list
    const toggledOff = await blogService.updateBlogStatus(b1.id, 'unpublished');
    expect(toggledOff.status).toBe('unpublished');
    expect(await blogService.getPublicBlogBySlug(b1.slug)).toBeNull();
    expect((await blogService.listAdminBlogs({ status: 'unpublished' })).some((b) => b.id === b1.id)).toBe(
      true
    );

    // 5. Toggle b1 -> published restores public visibility
    const toggledOn = await blogService.updateBlogStatus(b1.id, 'published');
    expect(toggledOn.status).toBe('published');
    expect(await blogService.getPublicBlogBySlug(b1.slug)).not.toBeNull();

    // 6. Edit blog updates content & SEO metadata cleanly
    const updated = await blogService.updateBlog(b1.id, {
      title: `Updated Guide ${uniqueSuffix}`,
      seo_title: 'Updated Custom SEO Title',
    });
    expect(updated.title).toBe(`Updated Guide ${uniqueSuffix}`);
    expect(updated.seo_title).toBe('Updated Custom SEO Title');

    // 7. Pagination works with limit=1
    const page2 = await blogService.listPublicBlogs({ category: cat.slug, page: 2, limit: 1 });
    expect(page2.total).toBe(2);
    expect(page2.totalPages).toBe(2);
    expect(page2.page).toBe(2);
    expect(page2.blogs.length).toBe(1);

    // 8. Delete removes permanently
    expect(await blogService.deleteBlog(b2.id)).toBe(true);
    expect(await blogService.getAdminBlogById(b2.id)).toBeNull();
    expect(await blogService.getPublicBlogBySlug(b2.slug)).toBeNull();
  });
});
