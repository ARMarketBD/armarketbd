// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { BlogCard } from '../../src/components/BlogCard';
import { HomeBlogSection } from '../../src/components/HomeBlogSection';
import { BlogListPage } from '../../src/pages/BlogListPage';
import { BlogPost } from '../../src/types/blog';

const sampleBlogs: BlogPost[] = [
  {
    id: 'b1',
    title: 'How Wholesale Buyers Source Smarter in 2026',
    slug: 'how-wholesale-buyers-source-smarter',
    short_description: 'Actionable checklist for verifying factory MOQs and delivery timelines.',
    content_html: '<p>Full wholesale sourcing guide.</p>',
    featured_image: '/uploads/blog/cover-1.jpg',
    category_id: 'cat_1',
    category_name: 'Business Insights',
    author_name: 'AR Editorial',
    status: 'published',
    seo_title: 'Wholesale Sourcing Guide',
    meta_description: 'Checklist for wholesale sourcing.',
    published_at: '2026-11-10T10:00:00.000Z',
    created_at: '2026-11-10T10:00:00.000Z',
    updated_at: '2026-11-10T10:00:00.000Z',
  },
  {
    id: 'b2',
    title: 'Direct Air Freight Import Basics for Retailers',
    slug: 'direct-air-freight-import-basics',
    short_description: 'Understand customs clearance, duties, and landed cost calculations.',
    content_html: '<p>Air freight guide.</p>',
    featured_image: '/uploads/blog/cover-2.jpg',
    category_id: 'cat_2',
    category_name: 'Marketplace Guides',
    author_name: 'AR Editorial',
    status: 'published',
    seo_title: '',
    meta_description: '',
    published_at: '2026-11-09T10:00:00.000Z',
    created_at: '2026-11-09T10:00:00.000Z',
    updated_at: '2026-11-09T10:00:00.000Z',
  },
  {
    id: 'b3',
    title: 'Optimizing Product Photos for Higher Conversion',
    slug: 'optimizing-product-photos-higher-conversion',
    short_description: 'Simple lighting and framing tips for verified sellers.',
    content_html: '<p>Product photography tips.</p>',
    featured_image: '/uploads/blog/cover-3.jpg',
    category_id: 'cat_3',
    category_name: 'Seller Tips',
    author_name: 'AR Editorial',
    status: 'published',
    seo_title: '',
    meta_description: '',
    published_at: '2026-11-08T10:00:00.000Z',
    created_at: '2026-11-08T10:00:00.000Z',
    updated_at: '2026-11-08T10:00:00.000Z',
  },
];

describe('Blog Storefront UI Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders BlogCard with 16:9 image frame, clean metadata, and Read More click handler', () => {
    const onReadMore = vi.fn();
    const { container } = render(<BlogCard blog={sampleBlogs[0]} onReadMore={onReadMore} />);

    expect(container.querySelector('.aspect-video')).toBeTruthy();
    expect(screen.getByText('Business Insights')).toBeTruthy();
    expect(screen.getByText(sampleBlogs[0].title)).toBeTruthy();
    expect(screen.getByText(sampleBlogs[0].short_description)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Read More/i }));
    expect(onReadMore).toHaveBeenCalledWith(sampleBlogs[0].slug);
  });

  it('renders HomeBlogSection with title, subtitle, 3 latest blogs, and View All Blogs CTA', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        blogs: sampleBlogs,
        total: 3,
        page: 1,
        limit: 3,
        totalPages: 1,
        categories: [],
      }),
    } as Response);

    const onNavigatePage = vi.fn();
    render(<HomeBlogSection onNavigatePage={onNavigatePage} />);

    expect(screen.getByText('From the AR Market Blog')).toBeTruthy();
    expect(
      screen.getByText('Discover helpful guides, business insights and the latest marketplace updates.')
    ).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText(sampleBlogs[0].title)).toBeTruthy();
      expect(screen.getByText(sampleBlogs[1].title)).toBeTruthy();
      expect(screen.getByText(sampleBlogs[2].title)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /View All Blogs/i }));
    expect(onNavigatePage).toHaveBeenCalledWith('blog', '/blog');
  });

  it('renders BlogListPage hero, category filter pills, blog grid, and pagination', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        blogs: sampleBlogs,
        total: 12,
        page: 1,
        limit: 9,
        totalPages: 2,
        categories: [
          {
            id: 'cat_1',
            name: 'Business Insights',
            slug: 'business-insights',
            publishedCount: 4,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      }),
    } as Response);

    const onNavigatePage = vi.fn();
    render(<BlogListPage onNavigatePage={onNavigatePage} />);

    expect(screen.getByText('AR Market BD Blog')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText(sampleBlogs[0].title)).toBeTruthy();
    });

    expect(screen.getByRole('button', { name: /All Articles/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Business Insights/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Business Insights/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('category=business-insights'));
    });

    const page2Btn = screen.getByRole('button', { name: '2' });
    fireEvent.click(page2Btn);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('page=2'));
    });
  });
});
