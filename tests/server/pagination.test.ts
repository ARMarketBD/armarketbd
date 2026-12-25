import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { database } from '../../database/drizzle';
import {
  ALLOWED_PAGE_SIZES,
  DEFAULT_SERVER_PAGE_SIZE,
  MAX_SERVER_PAGE_SIZE,
  buildPaginationMeta,
  paginateArray,
  parsePaginationQuery,
} from '../../app/Support/pagination';
import { getLevelHistoryPaginated } from '../../app/Services/levelService';

function mockRequest(query: Record<string, unknown>): Request {
  return { query } as unknown as Request;
}

describe('Server Pagination Utilities & Level History SQLite Pagination', () => {
  const unique = `pagtest_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const insertedHistoryIds: string[] = [];

  beforeAll(async () => {
    const insertStmt = database.prepare(`
      INSERT INTO level_history (
        id, user_id, user_name, user_role, previous_level, new_level,
        change_type, reason, changed_by_id, changed_by_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const baseTime = Date.now();
    for (let i = 0; i < 65; i++) {
      const id = `${unique}_hist_${i}`;
      insertedHistoryIds.push(id);
      const role = i % 2 === 0 ? 'seller' : 'customer';
      const changeType = i % 3 === 0 ? 'manual_change' : 'auto_upgrade';
      const createdAt = new Date(baseTime - i * 1000).toISOString();
      await insertStmt.run(
        id,
        `${unique}_user_${i}`,
        `PagTest User ${i} ${unique}`,
        role,
        'unqualified',
        'bronze',
        changeType,
        `Reason audit ${unique} #${i}`,
        'admin_1',
        'Super Admin',
        createdAt
      );
    }
  });

  afterAll(async () => {
    const delStmt = database.prepare('DELETE FROM level_history WHERE id = ?');
    for (const id of insertedHistoryIds) {
      await delStmt.run(id);
    }
  });

  it('parsePaginationQuery preserves backward compatibility when params are omitted and safely parses/clamps params when provided', () => {
    expect(ALLOWED_PAGE_SIZES).toEqual([25, 50, 100]);
    expect(DEFAULT_SERVER_PAGE_SIZE).toBe(25);
    expect(MAX_SERVER_PAGE_SIZE).toBe(100);

    const omitted = parsePaginationQuery(mockRequest({}));
    expect(omitted.isPaginated).toBe(false);
    expect(omitted.page).toBe(1);
    expect(omitted.pageSize).toBe(25);
    expect(omitted.offset).toBe(0);

    const standard = parsePaginationQuery(mockRequest({ page: '2', limit: '50' }));
    expect(standard).toEqual({
      isPaginated: true,
      page: 2,
      pageSize: 50,
      offset: 50,
    });

    const withPageSizeAlias = parsePaginationQuery(mockRequest({ page: '3', pageSize: '100' }));
    expect(withPageSizeAlias).toEqual({
      isPaginated: true,
      page: 3,
      pageSize: 100,
      offset: 200,
    });

    const clamped = parsePaginationQuery(mockRequest({ page: '-5', limit: '9999' }));
    expect(clamped).toEqual({
      isPaginated: true,
      page: 1,
      pageSize: 100,
      offset: 0,
    });

    const invalid = parsePaginationQuery(mockRequest({ page: 'abc', limit: '0' }));
    expect(invalid).toEqual({
      isPaginated: true,
      page: 1,
      pageSize: 25,
      offset: 0,
    });
  });

  it('buildPaginationMeta and paginateArray accurately compute ranges, clamping, and flags', () => {
    const meta1 = buildPaginationMeta(60, 1, 25);
    expect(meta1).toEqual({
      page: 1,
      pageSize: 25,
      total: 60,
      totalPages: 3,
      hasNext: true,
      hasPrev: false,
    });

    const metaClamped = buildPaginationMeta(60, 99, 25);
    expect(metaClamped).toEqual({
      page: 3,
      pageSize: 25,
      total: 60,
      totalPages: 3,
      hasNext: false,
      hasPrev: true,
    });

    const items = Array.from({ length: 60 }, (_, idx) => ({ id: idx + 1 }));
    const query = parsePaginationQuery(mockRequest({ page: '2', limit: '25' }));
    const result = paginateArray(items, query);
    expect(result.items.length).toBe(25);
    expect(result.items[0].id).toBe(26);
    expect(result.items[24].id).toBe(50);
    expect(result.pagination).toEqual({
      page: 2,
      pageSize: 25,
      total: 60,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
    });
  });

  it('getLevelHistoryPaginated queries SQLite with LIMIT/OFFSET, filters, and accurate total counts', async () => {
    const page1 = await getLevelHistoryPaginated({
      search: unique,
      page: 1,
      limit: 25,
    });
    expect(page1.history.length).toBe(25);
    expect(page1.pagination).toEqual({
      page: 1,
      pageSize: 25,
      total: 65,
      totalPages: 3,
      hasNext: true,
      hasPrev: false,
    });

    const page2 = await getLevelHistoryPaginated({
      search: unique,
      page: 2,
      limit: 25,
    });
    expect(page2.history.length).toBe(25);
    expect(page2.pagination.page).toBe(2);
    expect(page2.pagination.hasNext).toBe(true);
    expect(page2.pagination.hasPrev).toBe(true);
    // Ensure page 1 and page 2 records do not overlap
    const page1Ids = new Set(page1.history.map((r) => r.id));
    expect(page2.history.some((r) => page1Ids.has(r.id))).toBe(false);

    const page3 = await getLevelHistoryPaginated({
      search: unique,
      page: 3,
      limit: 25,
    });
    expect(page3.history.length).toBe(15);
    expect(page3.pagination.hasNext).toBe(false);
    expect(page3.pagination.hasPrev).toBe(true);

    const page50 = await getLevelHistoryPaginated({
      search: unique,
      page: 1,
      limit: 50,
    });
    expect(page50.history.length).toBe(50);
    expect(page50.pagination.totalPages).toBe(2);

    const page100 = await getLevelHistoryPaginated({
      search: unique,
      page: 1,
      limit: 100,
    });
    expect(page100.history.length).toBe(65);
    expect(page100.pagination.totalPages).toBe(1);

    // Filter by roleScope & changeType
    const filtered = await getLevelHistoryPaginated({
      search: unique,
      roleScope: 'seller',
      changeType: 'manual_change',
      page: 1,
      limit: 25,
    });
    expect(filtered.history.every((r) => r.user_role === 'seller' && r.change_type === 'manual_change')).toBe(true);
    // i in [0..64] where i % 2 === 0 and i % 3 === 0 => i % 6 === 0 => 0,6,...,60 => 11 rows
    expect(filtered.pagination.total).toBe(11);
  });
});
