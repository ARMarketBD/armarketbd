/**
 * AR Market BD - CSV Export & Date Filter Utilities
 * Production-ready UTF-8 BOM encoding, RFC-4180 escaping, and inclusive date range matching.
 */

export interface DateRangeFilter {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

/**
 * Escapes a single CSV cell according to RFC-4180 standards.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }
  const str = String(value);
  // If the cell contains quotes, commas, or line breaks, quote it and escape internal quotes
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

/**
 * Generates an RFC-4180 compliant CSV string with a UTF-8 BOM (\uFEFF)
 * ensuring Excel and other spreadsheet viewers render Bengali text and ৳ symbols properly.
 */
export function buildCsvContent(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const rowLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM prefix (\uFEFF) + CRLF row termination
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n');
}

/**
 * Triggers a browser download of the CSV content as a file.
 */
export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Checks if a record's created_at or date timestamp falls inclusively
 * within the specified YYYY-MM-DD date range.
 * Range boundaries are evaluated as UTC day bounds for consistent behavior.
 */
export function isDateWithinRange(
  recordDate: string | undefined | null,
  range: DateRangeFilter
): boolean {
  if (!range.startDate && !range.endDate) {
    return true;
  }
  if (!recordDate) {
    return false;
  }

  const dateObj = new Date(recordDate);
  const time = dateObj.getTime();
  if (isNaN(time)) {
    return false;
  }

  if (range.startDate) {
    const startObj = new Date(`${range.startDate}T00:00:00.000Z`);
    if (!isNaN(startObj.getTime()) && time < startObj.getTime()) {
      return false;
    }
  }

  if (range.endDate) {
    const endObj = new Date(`${range.endDate}T23:59:59.999Z`);
    if (!isNaN(endObj.getTime()) && time > endObj.getTime()) {
      return false;
    }
  }

  return true;
}

/**
 * Returns formatted file name with section key and date stamp.
 */
export function generateExportFileName(section: string, range?: DateRangeFilter): string {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  if (range?.startDate && range?.endDate) {
    return `ar-market-${section}-${range.startDate}-to-${range.endDate}.csv`;
  }
  if (range?.startDate) {
    return `ar-market-${section}-from-${range.startDate}.csv`;
  }
  if (range?.endDate) {
    return `ar-market-${section}-until-${range.endDate}.csv`;
  }
  return `ar-market-${section}-all-data-${todayStr}.csv`;
}
