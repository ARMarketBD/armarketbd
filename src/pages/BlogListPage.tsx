import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { blogService } from '../services/blogService';
import { BlogCategory, BlogPost } from '../types/blog';
import { resetDefaultSeo, updatePageSeo } from '../utils/seo';
import { BlogCard } from '../components/BlogCard';
import { Button } from '../components/ui/button';

interface BlogListPageProps {
  onNavigatePage: (page: string, urlPath?: string) => void;
}

const POSTS_PER_PAGE = 9;

export const BlogListPage: React.FC<BlogListPageProps> = ({ onNavigatePage }) => {
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    updatePageSeo({
      title: 'AR Market BD Blog — Guides, Business Insights & Marketplace Updates',
      description:
        'Explore helpful buying guides, wholesale sourcing strategies, seller insights, and official updates from AR Market BD.',
      ogType: 'website',
      canonicalPath: '/blog',
      jsonLd: null,
    });
    return () => {
      resetDefaultSeo();
    };
  }, []);

  const fetchBlogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await blogService.getPublicBlogs({
        category: selectedCategory,
        page,
        limit: POSTS_PER_PAGE,
      });
      setBlogs(data.blogs);
      setCategories(data.categories);
      setTotalPages(data.totalPages);
      setTotal(data.total);
    } catch (err: any) {
      setError(err?.message || 'Unable to load blog posts.');
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, page]);

  useEffect(() => {
    fetchBlogs();
  }, [fetchBlogs]);

  const handleSelectCategory = (catValue: string) => {
    setSelectedCategory(catValue);
    setPage(1);
  };

  const handleChangePage = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-[75vh] bg-muted/40">
      {/* 1. Clean Hero Section (Teal #008080 & White Theme) */}
      <section className="bg-gradient-to-br from-brand-accent via-brand to-brand text-brand-foreground border-b border-primary/30">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-foreground/90">
              <BookOpen className="w-4 h-4 text-brand-foreground/80" />
              <span>Official Editorial Hub</span>
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight font-display text-brand-foreground">
              AR Market BD Blog
            </h1>
            <p className="text-sm sm:text-base text-brand-foreground/90 leading-relaxed max-w-2xl">
              Discover helpful shopping guides, wholesale &amp; import business insights, seller growth strategies, and the latest marketplace updates.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Minimal Category Filter Bar + 3-Column Blog Grid + Pagination */}
      <section className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Category Filter Controls */}
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-8">
            <Button
              type="button"
              onClick={() => handleSelectCategory('all')}
              variant={selectedCategory === 'all' ? 'default' : 'outline'}
            >
              All Articles
            </Button>
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.slug || selectedCategory === cat.id;
              return (
                <Button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.slug)}
                  variant={isSelected ? 'default' : 'outline'}
                >
                  {cat.name}
                  {typeof cat.publishedCount === 'number' && cat.publishedCount > 0 && (
                    <span className={`ml-1.5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`}>
                      ({cat.publishedCount})
                    </span>
                  )}
                </Button>
              );
            })}
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-7 h-7 animate-spin text-primary" />
            <span className="text-xs font-semibold">Loading articles...</span>
          </div>
        ) : error ? (
          <div className="bg-card rounded-2xl border border-destructive/30 p-8 text-center space-y-3">
            <p className="text-sm font-bold text-foreground">Could not load blog posts</p>
            <p className="text-xs text-muted-foreground">{error}</p>
            <Button
              type="button"
              onClick={fetchBlogs}
            >
              Try Again
            </Button>
          </div>
        ) : blogs.length === 0 ? (
          <div className="bg-card rounded-2xl border border-border p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-foreground font-display">
              No published articles yet
            </h2>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {selectedCategory !== 'all'
                ? 'No published articles match the selected category right now.'
                : 'Check back soon for new guides and marketplace stories from AR Market BD.'}
            </p>
            {selectedCategory !== 'all' && (
              <Button
                type="button"
                onClick={() => handleSelectCategory('all')}
              >
                Show All Articles
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* 3-Column Blog Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {blogs.map((blog) => (
                <BlogCard
                  key={blog.id}
                  blog={blog}
                  onReadMore={(slug) =>
                    onNavigatePage('blog-detail', `/blog/${encodeURIComponent(slug)}`)
                  }
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <nav
                aria-label="Blog pagination"
                className="mt-10 pt-6 border-t border-border flex flex-wrap items-center justify-between gap-4"
              >
                <p className="text-xs text-muted-foreground font-medium">
                  Page <span className="font-bold text-foreground">{page}</span> of{' '}
                  <span className="font-bold text-foreground">{totalPages}</span> ({total}{' '}
                  articles)
                </p>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    onClick={() => handleChangePage(page - 1)}
                    disabled={page <= 1}
                    variant="outline"
                  >
                    <ChevronLeft data-icon="inline-start" />
                    <span>Prev</span>
                  </Button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                    <Button
                      key={pageNum}
                      type="button"
                      onClick={() => handleChangePage(pageNum)}
                      variant={pageNum === page ? 'default' : 'outline'} className="w-9"
                    >
                      {pageNum}
                    </Button>
                  ))}

                  <Button
                    type="button"
                    onClick={() => handleChangePage(page + 1)}
                    disabled={page >= totalPages}
                    variant="outline"
                  >
                    <span>Next</span>
                    <ChevronRight data-icon="inline-end" />
                  </Button>
                </div>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
};
