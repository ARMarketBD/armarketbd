import { Request } from 'express';

export const ALLOWED_PAGE_SIZES = [25, 50, 100] as const;
export const DEFAULT_SERVER_PAGE_SIZE = 25;
export const MAX_SERVER_PAGE_SIZE = 100;

export interface ParsedPaginationQuery {
  isPaginated: boolean;
  page: number;
  pageSize: number;
  offset: number;
}

export interface ServerPaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Parses optional ?page=&limit= (or ?pageSize=) query params safely.
 * Preserves full backward compatibility when neither page nor limit/pageSize is sent.
 */
export function parsePaginationQuery(req: Request, defaultSize = DEFAULT_SERVER_PAGE_SIZE): ParsedPaginationQuery {
  const hasPage = req.query.page !== undefined && req.query.page !== '';
  const rawLimitParam = req.query.limit ?? req.query.pageSize;
  const hasLimit = rawLimitParam !== undefined && rawLimitParam !== '';
  const isPaginated = hasPage || hasLimit;

  const parsedPage = Math.floor(Number(req.query.page));
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedLimit = Math.floor(Number(rawLimitParam));
  const rawSize = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? parsedLimit : defaultSize;
  const pageSize = Math.min(MAX_SERVER_PAGE_SIZE, Math.max(1, rawSize));
  const offset = (page - 1) * pageSize;

  return { isPaginated, page, pageSize, offset };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number
): ServerPaginationMeta {
  const safeTotal = Math.max(0, Math.floor(total));
  const safePageSize = Math.min(MAX_SERVER_PAGE_SIZE, Math.max(1, Math.floor(pageSize)));
  const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  return {
    page: safePage,
    pageSize: safePageSize,
    total: safeTotal,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrev: safePage > 1,
  };
}

export function paginateArray<T>(
  items: readonly T[],
  query: ParsedPaginationQuery
): { items: T[]; pagination: ServerPaginationMeta } {
  const safeTotal = items.length;
  const meta = buildPaginationMeta(safeTotal, query.page, query.pageSize);
  const start = (meta.page - 1) * meta.pageSize;
  return {
    items: items.slice(start, start + meta.pageSize),
    pagination: meta,
  };
}
