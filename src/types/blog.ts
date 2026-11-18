export type BlogStatus = 'published' | 'unpublished';

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  publishedCount?: number;
  created_at: string;
  updated_at: string;
}

export interface BlogPost {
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

export interface BlogFormPayload {
  title: string;
  slug: string;
  short_description: string;
  content_html: string;
  featured_image: string;
  category_id: string;
  category_name: string;
  author_name: string;
  status: BlogStatus;
  seo_title: string;
  meta_description: string;
}

export interface PublicBlogListResponse {
  success: boolean;
  blogs: BlogPost[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  categories: BlogCategory[];
}

export interface PublicBlogDetailResponse {
  success: boolean;
  blog: BlogPost;
  relatedBlogs: BlogPost[];
}
