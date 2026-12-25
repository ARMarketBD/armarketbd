import React from 'react';
import { ChevronDown, CheckCircle2, Sparkles } from 'lucide-react';
import { Button } from './ui/button';

export interface LoadMorePaginationProps {
  visibleCount: number;
  totalCount: number;
  pageSize: number;
  onLoadMore: () => void;
  className?: string;
}

export const LoadMorePagination: React.FC<LoadMorePaginationProps> = ({
  visibleCount,
  totalCount,
  pageSize,
  onLoadMore,
  className = '',
}) => {
  if (totalCount === 0) return null;

  const currentShowing = Math.min(visibleCount, totalCount);
  const remaining = Math.max(0, totalCount - visibleCount);
  const nextBatch = Math.min(pageSize, remaining);
  const progressPercent = Math.min(100, Math.round((currentShowing / totalCount) * 100));
  const hasMore = visibleCount < totalCount;

  return (
    <div className={`mt-10 mb-4 flex flex-col items-center justify-center text-center ${className}`}>
      {/* Progress Counter & Bar */}
      <div className="w-full max-w-md mx-auto mb-4">
        <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground mb-1.5">
          <span>
            Showing <strong className="text-foreground font-bold tabular-nums">{currentShowing}</strong> of{' '}
            <strong className="text-foreground font-bold tabular-nums">{totalCount}</strong> products
          </span>
          <span className="text-primary font-bold tabular-nums">{progressPercent}%</span>
        </div>

        {/* Progress Bar Track */}
        <div className="w-full h-1.5 bg-accent rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-brand-accent to-brand-accent rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Load More Button or All Loaded Message */}
      {hasMore ? (
        <Button
          type="button"
          onClick={onLoadMore}
          size="lg" className="group"
        >
          <span>Load More ({nextBatch} More Products)</span>
          <ChevronDown data-icon="inline-end" className="transition-transform group-hover:translate-y-0.5" />
        </Button>
      ) : (
        <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-primary/6 border border-primary/30 text-foreground text-xs font-semibold shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-primary" />
          <span>You have viewed all {totalCount} products in this selection</span>
        </div>
      )}
    </div>
  );
};
