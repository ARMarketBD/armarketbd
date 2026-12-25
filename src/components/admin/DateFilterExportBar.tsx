import React, { useState, useRef, useEffect } from 'react';
import { Calendar, Download, X, Check, Filter } from 'lucide-react';
import { DateRangeFilter } from '../../utils/csvExport';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

interface DateFilterExportBarProps {
  dateRange: DateRangeFilter;
  onApplyDateRange: (range: DateRangeFilter) => void;
  onResetDateRange: () => void;
  onExportCsv: () => void;
  isExporting?: boolean;
  totalAvailableCount?: number;
  filteredCount?: number;
  sectionName?: string;
  className?: string;
  canExport?: boolean;
}

export const DateFilterExportBar: React.FC<DateFilterExportBarProps> = ({
  dateRange,
  onApplyDateRange,
  onResetDateRange,
  onExportCsv,
  isExporting = false,
  totalAvailableCount,
  filteredCount,
  sectionName = 'records',
  className = '',
  canExport = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [startInput, setStartInput] = useState(dateRange.startDate || '');
  const [endInput, setEndInput] = useState(dateRange.endDate || '');
  const [validationError, setValidationError] = useState<string | null>(null);

  const popoverRef = useRef<HTMLDivElement>(null);

  // Sync internal input state when external dateRange prop changes
  useEffect(() => {
    setStartInput(dateRange.startDate || '');
    setEndInput(dateRange.endDate || '');
    setValidationError(null);
  }, [dateRange]);

  // Click outside listener
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const isRangeActive = Boolean(dateRange.startDate || dateRange.endDate);

  const handleApply = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (startInput && endInput && startInput > endInput) {
      setValidationError('Start Date cannot be later than End Date.');
      return;
    }
    setValidationError(null);
    onApplyDateRange({
      startDate: startInput,
      endDate: endInput,
    });
    setIsOpen(false);
  };

  const handleClear = () => {
    setStartInput('');
    setEndInput('');
    setValidationError(null);
    onResetDateRange();
    setIsOpen(false);
  };

  // Date Preset Helpers
  const applyPreset = (daysAgo: number) => {
    const today = new Date();
    const endStr = today.toISOString().slice(0, 10);
    const start = new Date();
    start.setDate(today.getDate() - daysAgo);
    const startStr = start.toISOString().slice(0, 10);

    setStartInput(startStr);
    setEndInput(endStr);
    setValidationError(null);
    onApplyDateRange({
      startDate: startStr,
      endDate: endStr,
    });
    setIsOpen(false);
  };

  const applyThisMonth = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const startStr = `${year}-${month}-01`;
    const endStr = today.toISOString().slice(0, 10);

    setStartInput(startStr);
    setEndInput(endStr);
    setValidationError(null);
    onApplyDateRange({
      startDate: startStr,
      endDate: endStr,
    });
    setIsOpen(false);
  };

  const formatDateDisplay = (dateStr: string) => {
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const getFilterButtonLabel = () => {
    if (dateRange.startDate && dateRange.endDate) {
      return `${formatDateDisplay(dateRange.startDate)} – ${formatDateDisplay(dateRange.endDate)}`;
    }
    if (dateRange.startDate) {
      return `From ${formatDateDisplay(dateRange.startDate)}`;
    }
    if (dateRange.endDate) {
      return `Until ${formatDateDisplay(dateRange.endDate)}`;
    }
    return 'Date Filter (All Data)';
  };

  return (
    <div className={`relative inline-flex items-center gap-2 ${className}`}>
      {/* 1. Date Filter Popover Trigger Button */}
      <div className="relative" ref={popoverRef}>
        <Button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          variant="outline"
          title={isRangeActive ? 'Filter applied. Click to modify date range' : 'Filter records by date range'}
        >
          <Calendar data-icon="inline-start" />
          <span className="truncate max-w-[200px] sm:max-w-none">{getFilterButtonLabel()}</span>
          {isRangeActive && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              title="Clear date filter"
              className="p-0.5 rounded-md hover:bg-primary/22 text-primary transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </span>
          )}
        </Button>

        {/* Popover Dropdown Panel */}
        {isOpen && (
          <div className="absolute right-0 sm:right-auto sm:left-0 top-full mt-2 w-80 sm:w-88 bg-card rounded-2xl shadow-xl border border-border z-50 p-4 space-y-3.5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <Filter className="w-3.5 h-3.5 text-primary" />
                <span>Filter by Date Range</span>
              </div>
              {isRangeActive && (
                <Button
                  type="button"
                  onClick={handleClear}
                  variant="ghost" size="sm"
                >
                  Reset to All
                </Button>
              )}
            </div>

            {/* Quick Presets */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Quick Presets</span>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <Button
                  type="button"
                  onClick={() => applyPreset(0)}
                  variant="outline" size="xs"
                >
                  Today
                </Button>
                <Button
                  type="button"
                  onClick={() => applyPreset(7)}
                  variant="outline" size="xs"
                >
                  Last 7 Days
                </Button>
                <Button
                  type="button"
                  onClick={() => applyPreset(30)}
                  variant="outline" size="xs"
                >
                  Last 30 Days
                </Button>
                <Button
                  type="button"
                  onClick={applyThisMonth}
                  variant="outline" size="xs"
                >
                  This Month
                </Button>
                <Button
                  type="button"
                  onClick={handleClear}
                  variant="outline" size="xs"
                >
                  All Time
                </Button>
              </div>
            </div>

            {/* Custom Range Inputs */}
            <form onSubmit={handleApply} className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label htmlFor="csv-filter-start-date" className="block text-[11px] font-bold text-foreground mb-1">
                    Start Date
                  </label>
                  <Input
                    id="csv-filter-start-date"
                    type="date"
                    value={startInput}
                    onChange={(e) => {
                      setStartInput(e.target.value);
                      setValidationError(null);
                    }}
                  />
                </div>
                <div>
                  <label htmlFor="csv-filter-end-date" className="block text-[11px] font-bold text-foreground mb-1">
                    End Date
                  </label>
                  <Input
                    id="csv-filter-end-date"
                    type="date"
                    value={endInput}
                    onChange={(e) => {
                      setEndInput(e.target.value);
                      setValidationError(null);
                    }}
                  />
                </div>
              </div>

              {validationError && (
                <div className="text-[11px] text-destructive bg-destructive/8 border border-destructive/30 rounded-lg px-2.5 py-1.5">
                  {validationError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <Button
                  type="button"
                  onClick={handleClear}
                  variant="ghost" size="sm"
                >
                  All Data
                </Button>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    variant="ghost" size="sm"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                  >
                    <Check data-icon="inline-start" />
                    <span>Apply Filter</span>
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* 2. Export CSV Button */}
      {canExport && (
        <Button
          type="button"
          onClick={onExportCsv}
          disabled={isExporting}
          title={`Export ${isRangeActive ? 'date-filtered' : 'all'} ${sectionName} as CSV`}
        >
          <Download data-icon="inline-start" />
          <span>Export CSV</span>
          {typeof filteredCount === 'number' && (
            <span className="text-[10px] font-mono opacity-85 px-1 py-0.2 bg-primary-foreground/20 rounded-md">
              {filteredCount}
            </span>
          )}
        </Button>
      )}
    </div>
  );
};
