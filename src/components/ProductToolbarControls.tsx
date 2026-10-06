import React from 'react';
import { LayoutGrid, List, ChevronDown } from 'lucide-react';

export interface ProductToolbarControlsProps {
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

export const ProductToolbarControls: React.FC<ProductToolbarControlsProps> = ({
  viewMode,
  onViewModeChange,
  pageSize,
  onPageSizeChange,
  pageSizeOptions = [16, 32, 48, 64, 80, 96],
  className = '',
}) => {
  return (
    <div className={`flex items-center gap-2.5 sm:gap-3 ${className}`}>
      {/* Show: X Limit Selector Dropdown */}
      <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
        <span className="hidden sm:inline text-slate-400 font-medium">Show:</span>
        <div className="relative">
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="appearance-none pl-3 pr-7 py-1.5 sm:py-2 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] cursor-pointer transition-colors shadow-2xs"
            title="Items to show per page"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Divider */}
      <div className="h-5 w-px bg-slate-200 hidden sm:block" />

      {/* Grid / List View Switcher Buttons */}
      <div className="inline-flex items-center p-1 bg-slate-100/90 rounded-xl border border-slate-200/80 shadow-2xs gap-1">
        <button
          type="button"
          onClick={() => onViewModeChange('grid')}
          className={`flex items-center justify-center p-1.5 rounded-lg transition-all cursor-pointer ${
            viewMode === 'grid'
              ? 'bg-[#008080] text-white shadow-xs font-bold'
              : 'text-slate-500 hover:text-slate-900 hover:bg-white/80'
          }`}
          title="Grid View (বক্স ভিউ)"
          aria-label="Grid View"
        >
          <LayoutGrid className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onViewModeChange('list')}
          className={`flex items-center justify-center p-1.5 rounded-lg transition-all cursor-pointer ${
            viewMode === 'list'
              ? 'bg-[#008080] text-white shadow-xs font-bold'
              : 'text-slate-500 hover:text-slate-900 hover:bg-white/80'
          }`}
          title="List View (লিস্ট ভিউ)"
          aria-label="List View"
        >
          <List className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
