import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS, PageSizeOption } from '../types/pagination';

export interface UsePaginationOptions {
  totalItems: number;
  initialPageSize?: PageSizeOption;
  /**
   * Optional serialized filter/search/tab signature.
   * When this key changes after initial mount, pagination automatically resets to page 1.
   * Background polling refreshes that keep the same resetKey will preserve the current page.
   */
  resetKey?: string | number | boolean | readonly unknown[];
}

export interface UsePaginationResult {
  page: number;
  pageSize: PageSizeOption;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  setPage: (nextPage: number) => void;
  setPageSize: (nextSize: number) => void;
  resetPage: () => void;
  paginateItems: <T>(items: readonly T[]) => T[];
}

function normalizeResetKey(resetKey: UsePaginationOptions['resetKey']): string {
  if (resetKey === undefined || resetKey === null) return '';
  if (Array.isArray(resetKey)) {
    return resetKey.map((v) => String(v ?? '')).join('\u0001');
  }
  return String(resetKey);
}

export function normalizePageSize(value: number): PageSizeOption {
  if (PAGE_SIZE_OPTIONS.includes(value as PageSizeOption)) {
    return value as PageSizeOption;
  }
  return DEFAULT_PAGE_SIZE;
}

export function usePagination({
  totalItems,
  initialPageSize = DEFAULT_PAGE_SIZE,
  resetKey,
}: UsePaginationOptions): UsePaginationResult {
  const [page, setPageRaw] = useState<number>(1);
  const [pageSize, setPageSizeRaw] = useState<PageSizeOption>(() => normalizePageSize(initialPageSize));

  const safeTotalItems = Math.max(0, Number.isFinite(totalItems) ? Math.floor(totalItems) : 0);
  const totalPages = Math.max(1, Math.ceil(safeTotalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const serializedResetKey = normalizeResetKey(resetKey);
  const prevResetKeyRef = useRef<string>(serializedResetKey);

  // Reset to page 1 ONLY when user-controlled filter/search/tab key changes
  useEffect(() => {
    if (prevResetKeyRef.current !== serializedResetKey) {
      prevResetKeyRef.current = serializedResetKey;
      setPageRaw(1);
    }
  }, [serializedResetKey]);

  // Keep state clamped if totalPages shrinks after deletion or background refresh
  useEffect(() => {
    if (page > totalPages) {
      setPageRaw(totalPages);
    } else if (page < 1) {
      setPageRaw(1);
    }
  }, [page, totalPages]);

  const setPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.min(Math.max(1, Math.floor(nextPage) || 1), totalPages);
      setPageRaw(clamped);
    },
    [totalPages]
  );

  const setPageSize = useCallback((nextSize: number) => {
    const normalized = normalizePageSize(nextSize);
    setPageSizeRaw(normalized);
    setPageRaw(1);
  }, []);

  const resetPage = useCallback(() => {
    setPageRaw(1);
  }, []);

  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(safeTotalItems, startIndex + pageSize);

  const paginateItems = useCallback(
    <T,>(items: readonly T[]): T[] => {
      return items.slice(startIndex, startIndex + pageSize);
    },
    [startIndex, pageSize]
  );

  return useMemo(
    () => ({
      page: safePage,
      pageSize,
      totalItems: safeTotalItems,
      totalPages,
      startIndex,
      endIndex,
      setPage,
      setPageSize,
      resetPage,
      paginateItems,
    }),
    [safePage, pageSize, safeTotalItems, totalPages, startIndex, endIndex, setPage, setPageSize, resetPage, paginateItems]
  );
}
