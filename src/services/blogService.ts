import { secureFetch } from './authApi';
import {
  BlogCategory,
  BlogFormPayload,
  BlogPost,
  BlogStatus,
  PublicBlogDetailResponse,
  PublicBlogListResponse,
} from '../types/blog';

export const blogService = {
  async getPublicBlogs(params?: {
    category?: string;
    page?: number;
    limit?: number;
  }): Promise<PublicBlogListResponse> {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') {
      query.set('category', params.category);
    }
    if (params?.page) {
      query.set('page', String(params.page));
    }
    if (params?.limit) {
      query.set('limit', String(params.limit));
    }

    const qs = query.toString();
    const res = await fetch(`/api/blogs/public${qs ? `?${qs}` : ''}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to load blog posts.');
    }
    return data as PublicBlogListResponse;
  },

  async getPublicBlogBySlug(slug: string): Promise<PublicBlogDetailResponse> {
    const res = await fetch(`/api/blogs/public/${encodeURIComponent(slug)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.blog) {
      throw new Error(data.error || 'Blog post not found.');
    }
    return data as PublicBlogDetailResponse;
  },

  async adminGetBlogs(filters?: {
    status?: string;
    search?: string;
  }): Promise<{ blogs: BlogPost[]; categories: BlogCategory[] }> {
    const query = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') {
      query.set('status', filters.status);
    }
    if (filters?.search && filters.search.trim()) {
      query.set('search', filters.search.trim());
    }
    const qs = query.toString();
    const res = await secureFetch(`/api/admin/blogs${qs ? `?${qs}` : ''}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to load admin blog posts.');
    }
    return {
      blogs: Array.isArray(data.blogs) ? data.blogs : [],
      categories: Array.isArray(data.categories) ? data.categories : [],
    };
  },

  async adminCreateBlog(
    payload: BlogFormPayload
  ): Promise<{ blog: BlogPost; categories: BlogCategory[] }> {
    const res = await secureFetch('/api/admin/blogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.blog) {
      throw new Error(data.error || 'Failed to create blog post.');
    }
    return {
      blog: data.blog,
      categories: Array.isArray(data.categories) ? data.categories : [],
    };
  },

  async adminUpdateBlog(
    id: string,
    payload: Partial<BlogFormPayload>
  ): Promise<{ blog: BlogPost; categories: BlogCategory[] }> {
    const res = await secureFetch(`/api/admin/blogs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.blog) {
      throw new Error(data.error || 'Failed to update blog post.');
    }
    return {
      blog: data.blog,
      categories: Array.isArray(data.categories) ? data.categories : [],
    };
  },

  async adminUpdateBlogStatus(id: string, status: BlogStatus): Promise<BlogPost> {
    const res = await secureFetch(`/api/admin/blogs/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.blog) {
      throw new Error(data.error || 'Failed to update publish status.');
    }
    return data.blog;
  },

  async adminDeleteBlog(id: string): Promise<void> {
    const res = await secureFetch(`/api/admin/blogs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to delete blog post.');
    }
  },

  async adminGetCategories(): Promise<BlogCategory[]> {
    const res = await secureFetch('/api/admin/blog-categories');
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to load blog categories.');
    }
    return Array.isArray(data.categories) ? data.categories : [];
  },

  async adminCreateCategory(
    name: string
  ): Promise<{ category: BlogCategory; created: boolean; categories: BlogCategory[] }> {
    const res = await secureFetch('/api/admin/blog-categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.category) {
      throw new Error(data.error || 'Failed to create blog category.');
    }
    return {
      category: data.category,
      created: Boolean(data.created),
      categories: Array.isArray(data.categories) ? data.categories : [],
    };
  },
};
