import React from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { BlogPost } from '../types/blog';
import { formatBlogDate } from '../utils/seo';
import { OptimizedImage } from './OptimizedImage';

interface BlogCardProps {
  blog: BlogPost;
  onReadMore: (slug: string) => void;
}

export const BlogCard: React.FC<BlogCardProps> = ({ blog, onReadMore }) => {
  return (
    <article
      onClick={() => onReadMore(blog.slug)}
      className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#008080]/40 overflow-hidden shadow-2xs hover:shadow-lg transition-all duration-200 flex flex-col cursor-pointer"
    >
      {/* 16:9 Editorial Featured Image */}
      <div className="aspect-video w-full bg-slate-100 overflow-hidden relative">
        {blog.featured_image ? (
          <OptimizedImage
            src={blog.featured_image}
            alt={blog.title}
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#008080]/10 to-teal-50 flex items-center justify-center text-[#008080]/50">
            <BookOpen className="w-10 h-10" />
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-5 sm:p-6 flex flex-col flex-1">
        {/* Clean unboxed typographic metadata (Zero-pill discipline) */}
        <div className="flex flex-wrap items-center gap-2 text-xs mb-2.5">
          <span className="font-bold uppercase tracking-wider text-[#008080]">
            {blog.category_name}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <time
            dateTime={blog.published_at || blog.created_at}
            className="text-slate-500 font-medium"
          >
            {formatBlogDate(blog.published_at || blog.created_at)}
          </time>
        </div>

        {/* Title */}
        <h3 className="text-lg sm:text-xl font-bold text-slate-900 group-hover:text-[#008080] transition-colors font-display leading-snug line-clamp-2 mb-2.5">
          {blog.title}
        </h3>

        {/* Short Description */}
        <p className="text-sm text-slate-600 leading-relaxed line-clamp-2 mb-5 flex-1">
          {blog.short_description}
        </p>

        {/* Read More CTA */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReadMore(blog.slug);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#008080] group-hover:text-[#006666] transition-colors cursor-pointer"
          >
            <span>Read More</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>
    </article>
  );
};
