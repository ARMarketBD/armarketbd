import React from 'react';
import { ChevronDown, CheckCircle2, Sparkles } from 'lucide-react';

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
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1.5">
          <span>
            Showing <strong className="text-slate-900 font-bold tabular-nums">{currentShowing}</strong> of{' '}
            <strong className="text-slate-900 font-bold tabular-nums">{totalCount}</strong> products
          </span>
          <span className="text-[#008080] font-bold tabular-nums">{progressPercent}%</span>
        </div>

        {/* Progress Bar Track */}
        <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#008080] to-teal-400 rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Load More Button or All Loaded Message */}
      {hasMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          className="inline-flex items-center gap-2 px-8 py-3 rounded-2xl bg-[#008080] hover:bg-[#006666] active:scale-95 text-white font-extrabold text-xs sm:text-sm shadow-md hover:shadow-lg transition-all cursor-pointer group"
        >
          <span>Load More ({nextBatch} More Products)</span>
          <ChevronDown className="w-4 h-4 transition-transform group-hover:translate-y-0.5" />
        </button>
      ) : (
        <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-teal-50/80 border border-teal-200/60 text-slate-700 text-xs font-semibold shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-[#008080]" />
          <span>You have viewed all {totalCount} products in this selection</span>
        </div>
      )}
    </div>
  );
};
