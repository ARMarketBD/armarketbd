import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Loader2 } from 'lucide-react';
import { blogService } from '../services/blogService';
import { BlogPost } from '../types/blog';
import {
  formatBlogDate,
  resetDefaultSeo,
  sanitizeBlogDisplayHtml,
  updatePageSeo,
} from '../utils/seo';
import { OptimizedImage } from '../components/OptimizedImage';
import { BlogCard } from '../components/BlogCard';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Spinner } from '../components/ui/spinner';

interface BlogDetailPageProps {
  slug: string;
  onNavigatePage: (page: string, urlPath?: string) => void;
}

export const BlogDetailPage: React.FC<BlogDetailPageProps> = ({ slug, onNavigatePage }) => {
  const [blog, setBlog] = useState<BlogPost | null>(null);
  const [relatedBlogs, setRelatedBlogs] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    async function loadArticle() {
      setLoading(true);
      setNotFound(false);
      try {
        const res = await blogService.getPublicBlogBySlug(slug);
        if (cancelled) return;
        setBlog(res.blog);
        setRelatedBlogs(res.relatedBlogs || []);

        const seoTitle = res.blog.seo_title?.trim() || `${res.blog.title} | AR Market BD Blog`;
        const metaDesc = res.blog.meta_description?.trim() || res.blog.short_description;
        updatePageSeo({
          title: seoTitle,
          description: metaDesc,
          ogTitle: seoTitle,
          ogDescription: metaDesc,
          ogImage: res.blog.featured_image || undefined,
          ogType: 'article',
          canonicalPath: `/blog/${res.blog.slug}`,
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: res.blog.title,
            description: metaDesc,
            image: res.blog.featured_image ? [res.blog.featured_image] : undefined,
            datePublished: res.blog.published_at || res.blog.created_at,
            dateModified: res.blog.updated_at || res.blog.created_at,
            author: {
              '@type': 'Person',
              name: res.blog.author_name,
            },
            publisher: {
              '@type': 'Organization',
              name: 'AR Market BD',
            },
            articleSection: res.blog.category_name,
          },
        });
      } catch {
        if (!cancelled) {
          setNotFound(true);
          setBlog(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (slug) {
      loadArticle();
    } else {
      setLoading(false);
      setNotFound(true);
    }

    return () => {
      cancelled = true;
      resetDefaultSeo();
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 text-muted-foreground bg-muted/40">
        <Spinner className="w-7 h-7 text-primary" />
        <span className="text-xs font-semibold">Loading article...</span>
      </div>
    );
  }

  if (notFound || !blog) {
    return (
      <div className="min-h-[65vh] bg-muted/40 flex items-center justify-center px-4 py-16">
        <Card className="block max-w-md w-full p-8 text-center space-y-4 gap-0 overflow-visible">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-foreground font-display">Article Not Found</h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            This blog post may have been unpublished or moved. Explore our published articles instead.
          </p>
          <Button
            type="button"
            onClick={() => onNavigatePage('blog', '/blog')}
            size="lg"
          >
            <ArrowLeft data-icon="inline-start" />
            <span>Back to Blog</span>
          </Button>
        </Card>
      </div>
    );
  }

  const safeHtml = sanitizeBlogDisplayHtml(blog.content_html);

  return (
    <div className="bg-card min-h-screen">
      {/* Main Article Container */}
      <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-14">
        {/* Back link */}
        <Button
          type="button"
          onClick={() => onNavigatePage('blog', '/blog')}
          variant="ghost" size="sm" className="mb-6"
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to All Blogs</span>
        </Button>

        {/* Clean Unboxed Article Header Metadata */}
        <header className="space-y-4 mb-8">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-bold uppercase tracking-wider text-primary">
              {blog.category_name}
            </span>
            <span className="text-muted-foreground" aria-hidden="true">
              ·
            </span>
            <span className="font-semibold text-foreground">By {blog.author_name}</span>
            <span className="text-muted-foreground" aria-hidden="true">
              ·
            </span>
            <time
              dateTime={blog.published_at || blog.created_at}
              className="text-muted-foreground font-medium"
            >
              {formatBlogDate(blog.published_at || blog.created_at)}
            </time>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-foreground tracking-tight leading-[1.18] font-display">
            {blog.title}
          </h1>

          {blog.short_description && (
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
              {blog.short_description}
            </p>
          )}
        </header>

        {/* 16:9 Featured Cover Image */}
        {blog.featured_image && (
          <div className="aspect-video w-full rounded-2xl overflow-hidden bg-muted border border-border mb-10 shadow-sm">
            <OptimizedImage
              src={blog.featured_image}
              alt={blog.title}
              priority
              sizes="(max-width: 1024px) 100vw, 896px"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Formatted Editorial Blog Content */}
        <div
          className="max-w-[780px] mx-auto text-base sm:text-[17px] leading-[1.8] text-foreground [&_h2]:font-display [&_h2]:text-2xl sm:[&_h2]:text-[28px] [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-10 [&_h2]:mb-4 [&_h2]:tracking-tight [&_h3]:font-display [&_h3]:text-xl sm:[&_h3]:text-[22px] [&_h3]:font-bold [&_h3]:text-foreground [&_h3]:mt-8 [&_h3]:mb-3 [&_p]:my-5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-5 [&_ul]:space-y-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-5 [&_ol]:space-y-2 [&_li]:leading-relaxed [&_strong]:font-bold [&_strong]:text-foreground [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_a]:font-semibold hover:[&_a]:text-primary [&_img]:w-full [&_img]:rounded-xl [&_img]:my-7 [&_img]:border [&_img]:border-border [&_blockquote]:my-6 [&_blockquote]:px-5 [&_blockquote]:py-4 [&_blockquote]:rounded-xl [&_blockquote]:bg-muted [&_blockquote]:text-foreground [&_blockquote]:italic"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      </article>

      {/* Related Blogs Section */}
      {relatedBlogs.length > 0 && (
        <section className="bg-muted border-t border-border py-12 sm:py-16">
          <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-4 mb-8">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Keep Reading
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-foreground font-display mt-1">
                  Related Blogs
                </h2>
              </div>
              <Button
                type="button"
                onClick={() => onNavigatePage('blog', '/blog')}
                variant="link" size="sm"
              >
                View All Blogs →
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedBlogs.map((rel) => (
                <BlogCard
                  key={rel.id}
                  blog={rel}
                  onReadMore={(relSlug) =>
                    onNavigatePage('blog-detail', `/blog/${encodeURIComponent(relSlug)}`)
                  }
                />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
