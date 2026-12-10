// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
import {
  escapeCsvCell,
  buildCsvContent,
  isDateWithinRange,
  generateExportFileName,
} from '../../src/utils/csvExport';
import { DateFilterExportBar } from '../../src/components/admin/DateFilterExportBar';

describe('CSV Export & Date Filter Utilities', () => {
  it('correctly escapes standard and special characters for RFC-4180 compliance', () => {
    expect(escapeCsvCell('Simple Text')).toBe('"Simple Text"');
    expect(escapeCsvCell(null)).toBe('""');
    expect(escapeCsvCell(undefined)).toBe('""');
    expect(escapeCsvCell('Hello, World')).toBe('"Hello, World"');
    expect(escapeCsvCell('He said "Hello"')).toBe('"He said ""Hello"""');
    expect(escapeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell(12500)).toBe('"12500"');
    expect(escapeCsvCell('৳ 5,000')).toBe('"৳ 5,000"');
  });

  it('generates CSV string with UTF-8 BOM prefix (\\uFEFF) and correct CRLF formatting', () => {
    const headers = ['Order ID', 'Buyer Name', 'Amount (BDT)'];
    const rows = [
      ['ORD-101', 'Abir Hossain', 4500],
      ['ORD-102', 'Nusrat Jahan, Dhaka', 12000],
    ];
    const csv = buildCsvContent(headers, rows);

    // Checks UTF-8 BOM is present at the beginning
    expect(csv.startsWith('\uFEFF')).toBe(true);
    // Header row present
    expect(csv).toContain('"Order ID","Buyer Name","Amount (BDT)"');
    // Rows correctly formatted and escaped
    expect(csv).toContain('"ORD-101","Abir Hossain","4500"');
    expect(csv).toContain('"ORD-102","Nusrat Jahan, Dhaka","12000"');
    expect(csv).toContain('\r\n');
  });

  it('evaluates inclusive date boundaries accurately', () => {
    const range = { startDate: '2026-12-01', endDate: '2026-12-05' };

    // Within range
    expect(isDateWithinRange('2026-12-01T08:30:00.000Z', range)).toBe(true);
    expect(isDateWithinRange('2026-12-03T14:15:00.000Z', range)).toBe(true);
    expect(isDateWithinRange('2026-12-05T20:00:00.000Z', range)).toBe(true);

    // Outside range
    expect(isDateWithinRange('2026-11-30T23:59:59.000Z', range)).toBe(false);
    expect(isDateWithinRange('2026-12-06T00:00:01.000Z', range)).toBe(false);

    // Empty range matches all records
    expect(isDateWithinRange('2026-05-10T10:00:00.000Z', { startDate: '', endDate: '' })).toBe(true);

    // Open-ended start only
    expect(isDateWithinRange('2026-12-02T10:00:00.000Z', { startDate: '2026-12-01', endDate: '' })).toBe(true);
    expect(isDateWithinRange('2026-11-30T10:00:00.000Z', { startDate: '2026-12-01', endDate: '' })).toBe(false);

    // Open-ended end only
    expect(isDateWithinRange('2026-11-15T10:00:00.000Z', { startDate: '', endDate: '2026-12-01' })).toBe(true);
    expect(isDateWithinRange('2026-12-02T10:00:00.000Z', { startDate: '', endDate: '2026-12-01' })).toBe(false);
  });

  it('generates informative filenames based on section and date bounds', () => {
    expect(
      generateExportFileName('orders', { startDate: '2026-12-01', endDate: '2026-12-05' })
    ).toBe('ar-market-orders-2026-12-01-to-2026-12-05.csv');

    expect(generateExportFileName('customers', { startDate: '2026-12-01', endDate: '' })).toBe(
      'ar-market-customers-from-2026-12-01.csv'
    );

    expect(generateExportFileName('advance-payment-orders', { startDate: '', endDate: '' })).toMatch(
      /^ar-market-advance-payment-orders-all-data-\d{4}-\d{2}-\d{2}\.csv$/
    );
  });
});

describe('DateFilterExportBar UI Component', () => {
  it('renders Date Filter and Export CSV buttons with accurate initial state', () => {
    const applySpy = vi.fn();
    const resetSpy = vi.fn();
    const exportSpy = vi.fn();

    render(
      <DateFilterExportBar
        dateRange={{ startDate: '', endDate: '' }}
        onApplyDateRange={applySpy}
        onResetDateRange={resetSpy}
        onExportCsv={exportSpy}
        totalAvailableCount={24}
        filteredCount={24}
        sectionName="Orders"
      />
    );

    expect(screen.getByRole('button', { name: /Date Filter/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export CSV/i })).toBeTruthy();
    expect(screen.getByText('24')).toBeTruthy();
  });

  it('opens popover, applies date range filter, and triggers export', () => {
    const applySpy = vi.fn();
    const resetSpy = vi.fn();
    const exportSpy = vi.fn();

    render(
      <DateFilterExportBar
        dateRange={{ startDate: '', endDate: '' }}
        onApplyDateRange={applySpy}
        onResetDateRange={resetSpy}
        onExportCsv={exportSpy}
        totalAvailableCount={50}
        filteredCount={50}
        sectionName="Advance Payment Orders"
      />
    );

    // 1. Click Date Filter button to open popover
    fireEvent.click(screen.getByRole('button', { name: /Date Filter/i }));
    expect(screen.getByText('Filter by Date Range')).toBeTruthy();

    // 2. Fill Start Date and End Date
    const startInput = screen.getByLabelText(/Start Date/i) as HTMLInputElement;
    const endInput = screen.getByLabelText(/End Date/i) as HTMLInputElement;

    fireEvent.change(startInput, { target: { value: '2026-12-01' } });
    fireEvent.change(endInput, { target: { value: '2026-12-05' } });

    // 3. Click Apply Filter
    fireEvent.click(screen.getByRole('button', { name: /Apply Filter/i }));
    expect(applySpy).toHaveBeenCalledWith({
      startDate: '2026-12-01',
      endDate: '2026-12-05',
    });

    // 4. Click Export CSV
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/i }));
    expect(exportSpy).toHaveBeenCalledTimes(1);
  });

  it('validates start date cannot be later than end date', () => {
    const applySpy = vi.fn();

    render(
      <DateFilterExportBar
        dateRange={{ startDate: '', endDate: '' }}
        onApplyDateRange={applySpy}
        onResetDateRange={() => {}}
        onExportCsv={() => {}}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Date Filter/i }));

    const startInput = screen.getByLabelText(/Start Date/i);
    const endInput = screen.getByLabelText(/End Date/i);

    fireEvent.change(startInput, { target: { value: '2026-12-10' } });
    fireEvent.change(endInput, { target: { value: '2026-12-05' } });

    fireEvent.click(screen.getByRole('button', { name: /Apply Filter/i }));

    expect(screen.getByText('Start Date cannot be later than End Date.')).toBeTruthy();
    expect(applySpy).not.toHaveBeenCalled();
  });
});
