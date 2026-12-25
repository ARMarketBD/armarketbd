import React from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { BlogPost } from '../types/blog';
import { formatBlogDate } from '../utils/seo';
import { OptimizedImage } from './OptimizedImage';
import { Button } from './ui/button';

interface BlogCardProps {
  blog: BlogPost;
  onReadMore: (slug: string) => void;
}

export const BlogCard: React.FC<BlogCardProps> = ({ blog, onReadMore }) => {
  return (
    <article
      onClick={() => onReadMore(blog.slug)}
      className="group bg-card rounded-2xl border border-border hover:border-primary/40 overflow-hidden shadow-2xs hover:shadow-lg transition-all duration-200 flex flex-col cursor-pointer"
    >
      {/* 16:9 Editorial Featured Image */}
      <div className="aspect-video w-full bg-muted overflow-hidden relative">
        {blog.featured_image ? (
          <OptimizedImage
            src={blog.featured_image}
            alt={blog.title}
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-primary/10 to-primary/8 flex items-center justify-center text-primary/50">
            <BookOpen className="w-10 h-10" />
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-5 sm:p-6 flex flex-col flex-1">
        {/* Clean unboxed typographic metadata (Zero-pill discipline) */}
        <div className="flex flex-wrap items-center gap-2 text-xs mb-2.5">
          <span className="font-bold uppercase tracking-wider text-primary">
            {blog.category_name}
          </span>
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

        {/* Title */}
        <h3 className="text-lg sm:text-xl font-bold text-foreground group-hover:text-primary transition-colors font-display leading-snug line-clamp-2 mb-2.5">
          {blog.title}
        </h3>

        {/* Short Description */}
        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2 mb-5 flex-1">
          {blog.short_description}
        </p>

        {/* Read More CTA */}
        <div className="pt-3 border-t border-border flex items-center justify-between">
          <Button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReadMore(blog.slug);
            }}
            variant="ghost" size="sm"
          >
            <span>Read More</span>
            <ArrowRight data-icon="inline-end" className="group-hover:translate-x-0.5 transition-transform" />
          </Button>
        </div>
      </div>
    </article>
  );
};
