import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { blogService } from '../services/blogService';
import { BlogPost } from '../types/blog';
import { BlogCard } from './BlogCard';

interface HomeBlogSectionProps {
  onNavigatePage: (page: string, urlPath?: string) => void;
}

export const HomeBlogSection: React.FC<HomeBlogSectionProps> = ({ onNavigatePage }) => {
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [loaded, setLoaded] = useState(false);

  const loadLatestBlogs = useCallback(async () => {
    try {
      const data = await blogService.getPublicBlogs({ page: 1, limit: 3 });
      setBlogs(data.blogs.slice(0, 3));
    } catch {
      setBlogs([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadLatestBlogs();
    const handleBlogsUpdated = () => {
      loadLatestBlogs();
    };
    window.addEventListener('blogs-updated', handleBlogsUpdated);
    return () => window.removeEventListener('blogs-updated', handleBlogsUpdated);
  }, [loadLatestBlogs]);

  return (
    <section
      id="ar-market-blog"
      className="py-10 sm:py-12 bg-white border-b border-slate-100"
    >
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#008080] mb-1.5">
              <BookOpen className="w-4 h-4 text-[#008080]" />
              <span>AR Market Editorial</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight font-display">
              From the AR Market Blog
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Discover helpful guides, business insights and the latest marketplace updates.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigatePage('blog', '/blog')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>View All Blogs</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Content: Latest 3 Published Blogs */}
        {!loaded ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden animate-pulse"
              >
                <div className="aspect-video w-full bg-slate-200" />
                <div className="p-6 space-y-3">
                  <div className="h-3 w-32 bg-slate-200 rounded" />
                  <div className="h-5 w-full bg-slate-200 rounded" />
                  <div className="h-4 w-4/5 bg-slate-200 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : blogs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFA] py-10 px-6 text-center space-y-2.5">
            <p className="text-sm font-bold text-slate-800 font-display">
              Editorial Guides Coming Soon
            </p>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Published articles from AR Market BD will appear here automatically. Visit the blog page to explore published updates.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
        )}
      </div>
    </section>
  );
};
