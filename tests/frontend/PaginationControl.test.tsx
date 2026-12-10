// @vitest-environment jsdom
/// <reference types="vitest" />
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { normalizePageSize, usePagination } from '../../src/hooks/usePagination';
import { PaginationControl } from '../../src/components/PaginationControl';

const HookHarness: React.FC<{
  totalItems: number;
  initialPageSize?: 25 | 50 | 100;
  filterKey?: string;
}> = ({ totalItems, initialPageSize = 25, filterKey = 'all' }) => {
  const [tick, setTick] = useState(0);
  const pagination = usePagination({
    totalItems,
    initialPageSize,
    resetKey: [filterKey],
  });

  const allItems = Array.from({ length: totalItems }, (_, i) => `Item #${i + 1}`);
  const visible = pagination.paginateItems(allItems);

  return (
    <div>
      <div data-testid="hook-state">
        {`page=${pagination.page};size=${pagination.pageSize};totalPages=${pagination.totalPages};count=${visible.length};first=${visible[0] ?? 'none'};tick=${tick}`}
      </div>
      <button type="button" data-testid="bg-refresh" onClick={() => setTick((t) => t + 1)}>
        Background Refresh
      </button>
      <PaginationControl
        page={pagination.page}
        pageSize={pagination.pageSize}
        totalItems={pagination.totalItems}
        totalPages={pagination.totalPages}
        onPageChange={pagination.setPage}
        onPageSizeChange={pagination.setPageSize}
        itemLabel="entries"
        hideWhenEmpty
      />
    </div>
  );
};

describe('usePagination & PaginationControl', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('normalizePageSize accepts 25/50/100 and falls back to 25 for invalid values', () => {
    expect(normalizePageSize(25)).toBe(25);
    expect(normalizePageSize(50)).toBe(50);
    expect(normalizePageSize(100)).toBe(100);
    expect(normalizePageSize(10)).toBe(25);
    expect(normalizePageSize(200)).toBe(25);
    expect(normalizePageSize(NaN)).toBe(25);
  });

  it('defaults to 25 per page, renders 25/50/100 options, slices items, and resets to page 1 on pageSize or resetKey change', () => {
    const { rerender } = render(<HookHarness totalItems={60} />);

    const select = screen.getByTestId('pagination-page-size') as HTMLSelectElement;
    const optionValues = Array.from(select.options).map((o) => o.value);
    expect(optionValues).toEqual(['25', '50', '100']);
    expect(select.value).toBe('25');

    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 1–25 of 60 entries');
    expect(screen.getByTestId('hook-state').textContent).toContain('page=1;size=25;totalPages=3;count=25;first=Item #1');

    // Navigate to Page 2
    fireEvent.click(screen.getByTestId('pagination-page-2'));
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 26–50 of 60 entries');
    expect(screen.getByTestId('hook-state').textContent).toContain('page=2;size=25;totalPages=3;count=25;first=Item #26');

    // Background refresh keeping same resetKey preserves page 2
    fireEvent.click(screen.getByTestId('bg-refresh'));
    expect(screen.getByTestId('hook-state').textContent).toContain('page=2;size=25;totalPages=3;count=25;first=Item #26;tick=1');

    // Navigate to Page 3 via Next button
    fireEvent.click(screen.getByTestId('pagination-next'));
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 51–60 of 60 entries');
    expect(screen.getByTestId('hook-state').textContent).toContain('page=3;size=25;totalPages=3;count=10;first=Item #51');
    expect((screen.getByTestId('pagination-next') as HTMLButtonElement).disabled).toBe(true);

    // Navigate back with Previous button
    fireEvent.click(screen.getByTestId('pagination-prev'));
    expect(screen.getByTestId('hook-state').textContent).toContain('page=2;size=25');

    // Changing page size to 50 resets cleanly to Page 1
    fireEvent.change(select, { target: { value: '50' } });
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 1–50 of 60 entries');
    expect(screen.getByTestId('hook-state').textContent).toContain('page=1;size=50;totalPages=2;count=50;first=Item #1');

    // Switching to page 2 then changing filterKey resets to page 1
    fireEvent.click(screen.getByTestId('pagination-page-2'));
    expect(screen.getByTestId('hook-state').textContent).toContain('page=2;size=50');
    rerender(<HookHarness totalItems={60} filterKey="gold" />);
    expect(screen.getByTestId('hook-state').textContent).toContain('page=1;size=50');

    // Changing page size to 100 renders all 60 items on Page 1
    fireEvent.change(select, { target: { value: '100' } });
    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 1–60 of 60 entries');
    expect(screen.getByTestId('hook-state').textContent).toContain('page=1;size=100;totalPages=1;count=60;first=Item #1');
  });

  it('hides PaginationControl when hideWhenEmpty is true and totalItems is 0', () => {
    render(<HookHarness totalItems={0} />);
    expect(screen.queryByTestId('pagination-control')).toBeNull();
  });

  it('supports controlled callbacks directly for server-paginated views', () => {
    const onPageChange = vi.fn();
    const onPageSizeChange = vi.fn();

    render(
      <PaginationControl
        page={2}
        pageSize={25}
        totalItems={120}
        totalPages={5}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="events"
      />
    );

    expect(screen.getByTestId('pagination-summary').textContent).toContain('Showing 26–50 of 120 events');
    fireEvent.click(screen.getByTestId('pagination-prev'));
    expect(onPageChange).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByTestId('pagination-next'));
    expect(onPageChange).toHaveBeenCalledWith(3);

    fireEvent.click(screen.getByTestId('pagination-page-5'));
    expect(onPageChange).toHaveBeenCalledWith(5);

    fireEvent.change(screen.getByTestId('pagination-page-size'), { target: { value: '100' } });
    expect(onPageSizeChange).toHaveBeenCalledWith(100);
  });
});
