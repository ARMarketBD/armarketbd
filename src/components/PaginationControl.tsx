import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from '../types/pagination';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Button } from './ui/button';

export interface PaginationControlProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages?: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  itemLabel?: string;
  loading?: boolean;
  hideWhenEmpty?: boolean;
  className?: string;
}

type PageToken = number | 'ellipsis-left' | 'ellipsis-right';

function buildPageTokens(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const tokens: PageToken[] = [1];
  const leftSibling = Math.max(2, currentPage - 1);
  const rightSibling = Math.min(totalPages - 1, currentPage + 1);

  if (leftSibling > 2) {
    tokens.push('ellipsis-left');
  } else if (leftSibling === 2) {
    // No ellipsis needed before page 2
  }

  for (let p = leftSibling; p <= rightSibling; p++) {
    tokens.push(p);
  }

  if (rightSibling < totalPages - 1) {
    tokens.push('ellipsis-right');
  }

  tokens.push(totalPages);
  return tokens;
}

export const PaginationControl: React.FC<PaginationControlProps> = ({
  page,
  pageSize,
  totalItems,
  totalPages: totalPagesProp,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'entries',
  loading = false,
  hideWhenEmpty = false,
  className = '',
}) => {
  const safeTotal = Math.max(0, Math.floor(totalItems || 0));
  if (hideWhenEmpty && safeTotal === 0) {
    return null;
  }

  const safePageSize = PAGE_SIZE_OPTIONS.includes(pageSize as any) ? pageSize : 25;
  const computedTotalPages = Math.max(1, totalPagesProp || Math.ceil(safeTotal / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page || 1)), computedTotalPages);

  const rangeStart = safeTotal === 0 ? 0 : (safePage - 1) * safePageSize + 1;
  const rangeEnd = safeTotal === 0 ? 0 : Math.min(safeTotal, safePage * safePageSize);
  const tokens = buildPageTokens(safePage, computedTotalPages);

  const canGoPrev = safePage > 1 && !loading;
  const canGoNext = safePage < computedTotalPages && safeTotal > 0 && !loading;

  return (
    <div
      className={`px-4 py-3 border-t border-border bg-muted flex flex-col sm:flex-row items-center justify-between gap-3 text-xs ${className}`}
      data-testid="pagination-control"
    >
      {/* Left: Page Size Dropdown + Range Summary */}
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-muted-foreground">
        <label className="inline-flex items-center gap-2 font-semibold text-muted-foreground">
          <span>Show</span>
          <NativeSelect
            aria-label="Rows per page"
            data-testid="pagination-page-size"
            value={safePageSize}
            disabled={loading}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <NativeSelectOption key={opt} value={opt}>
                {opt}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <span>per page</span>
        </label>

        <span className="hidden sm:inline text-muted-foreground">|</span>

        <span className="text-muted-foreground font-medium tabular-nums" data-testid="pagination-summary">
          Showing <strong className="text-foreground font-bold">{rangeStart}</strong>–
          <strong className="text-foreground font-bold">{rangeEnd}</strong> of{' '}
          <strong className="text-foreground font-bold">{safeTotal.toLocaleString()}</strong> {itemLabel}
        </span>
      </div>

      {/* Right: Previous / Page Numbers / Next */}
      <nav aria-label="Pagination Navigation" className="flex flex-wrap items-center justify-center gap-1.5">
        <Button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={!canGoPrev}
          data-testid="pagination-prev"
          variant="outline" size="sm"
        >
          <ChevronLeft data-icon="inline-start" />
          <span>Previous</span>
        </Button>

        <div className="flex items-center gap-1">
          {tokens.map((token) => {
            if (typeof token !== 'number') {
              return (
                <span
                  key={token}
                  className="px-1.5 py-1 text-muted-foreground font-bold select-none"
                  aria-hidden="true"
                >
                  …
                </span>
              );
            }
            const isActive = token === safePage;
            return (
              <Button
                key={token}
                type="button"
                onClick={() => onPageChange(token)}
                disabled={loading}
                aria-current={isActive ? 'page' : undefined}
                data-testid={`pagination-page-${token}`}
                variant={isActive ? 'default' : 'outline'} size="sm" className="min-w-[30px]"
              >
                {token}
              </Button>
            );
          })}
        </div>

        <Button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={!canGoNext}
          data-testid="pagination-next"
          variant="outline" size="sm"
        >
          <span>Next</span>
          <ChevronRight data-icon="inline-end" />
        </Button>
      </nav>
    </div>
  );
};

export default PaginationControl;
