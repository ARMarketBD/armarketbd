import React from 'react';
import { LayoutGrid, List, } from 'lucide-react';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Button } from './ui/button';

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
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
        <span className="hidden sm:inline text-muted-foreground font-medium">Show:</span>
        <div className="relative">
          <NativeSelect
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            title="Items to show per page"
          >
            {pageSizeOptions.map((opt) => (
              <NativeSelectOption key={opt} value={opt}>
                {opt}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      {/* Divider */}
      <div className="h-5 w-px bg-accent hidden sm:block" />

      {/* Grid / List View Switcher Buttons */}
      <div className="inline-flex items-center p-1 bg-muted rounded-xl border border-border shadow-2xs gap-1">
        <Button
          type="button"
          onClick={() => onViewModeChange('grid')}
          variant={viewMode === 'grid' ? 'default' : 'ghost'} size="icon-sm"
          title="Grid View"
          aria-label="Grid View"
        >
          <LayoutGrid />
        </Button>

        <Button
          type="button"
          onClick={() => onViewModeChange('list')}
          variant={viewMode === 'list' ? 'default' : 'ghost'} size="icon-sm"
          title="List View"
          aria-label="List View"
        >
          <List />
        </Button>
      </div>
    </div>
  );
};
