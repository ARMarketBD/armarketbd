import React, { useState, useRef, useEffect } from 'react';
import { Calendar, Download, X, Check, Filter } from 'lucide-react';
import { DateRangeFilter } from '../../utils/csvExport';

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
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-all flex items-center gap-2 cursor-pointer shadow-2xs whitespace-nowrap ${
            isRangeActive
              ? 'bg-teal-50 border-[#008080] text-[#008080] hover:bg-teal-100 font-bold'
              : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
          }`}
          title={isRangeActive ? 'Filter applied. Click to modify date range' : 'Filter records by date range'}
        >
          <Calendar className={`w-3.5 h-3.5 shrink-0 ${isRangeActive ? 'text-[#008080]' : 'text-slate-500'}`} />
          <span className="truncate max-w-[200px] sm:max-w-none">{getFilterButtonLabel()}</span>
          {isRangeActive && (
            <span
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              title="Clear date filter"
              className="p-0.5 rounded-md hover:bg-teal-200 text-[#008080] transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </span>
          )}
        </button>

        {/* Popover Dropdown Panel */}
        {isOpen && (
          <div className="absolute right-0 sm:right-auto sm:left-0 top-full mt-2 w-80 sm:w-88 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 p-4 space-y-3.5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Filter className="w-3.5 h-3.5 text-[#008080]" />
                <span>Filter by Date Range</span>
              </div>
              {isRangeActive && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Reset to All
                </button>
              )}
            </div>

            {/* Quick Presets */}
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Quick Presets</span>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => applyPreset(0)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-teal-50 hover:text-[#008080] hover:border-teal-200 border border-slate-200 rounded-lg text-slate-700 transition-colors cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(7)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-teal-50 hover:text-[#008080] hover:border-teal-200 border border-slate-200 rounded-lg text-slate-700 transition-colors cursor-pointer"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(30)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-teal-50 hover:text-[#008080] hover:border-teal-200 border border-slate-200 rounded-lg text-slate-700 transition-colors cursor-pointer"
                >
                  Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={applyThisMonth}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-teal-50 hover:text-[#008080] hover:border-teal-200 border border-slate-200 rounded-lg text-slate-700 transition-colors cursor-pointer"
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-slate-700 transition-colors cursor-pointer"
                >
                  All Time
                </button>
              </div>
            </div>

            {/* Custom Range Inputs */}
            <form onSubmit={handleApply} className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label htmlFor="csv-filter-start-date" className="block text-[11px] font-bold text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    id="csv-filter-start-date"
                    type="date"
                    value={startInput}
                    onChange={(e) => {
                      setStartInput(e.target.value);
                      setValidationError(null);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] text-slate-800 font-medium"
                  />
                </div>
                <div>
                  <label htmlFor="csv-filter-end-date" className="block text-[11px] font-bold text-slate-700 mb-1">
                    End Date
                  </label>
                  <input
                    id="csv-filter-end-date"
                    type="date"
                    value={endInput}
                    onChange={(e) => {
                      setEndInput(e.target.value);
                      setValidationError(null);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] text-slate-800 font-medium"
                  />
                </div>
              </div>

              {validationError && (
                <div className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  {validationError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
                >
                  All Data
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-bold bg-[#008080] hover:bg-[#006666] text-white rounded-xl shadow-xs transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Filter</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* 2. Export CSV Button */}
      {canExport && (
        <button
          type="button"
          onClick={onExportCsv}
          disabled={isExporting}
          className="px-3.5 py-2 text-xs font-bold bg-[#008080] hover:bg-[#006666] text-white rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          title={`Export ${isRangeActive ? 'date-filtered' : 'all'} ${sectionName} as CSV`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Export CSV</span>
          {typeof filteredCount === 'number' && (
            <span className="text-[10px] font-mono opacity-85 px-1 py-0.2 bg-white/20 rounded-md">
              {filteredCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
};
