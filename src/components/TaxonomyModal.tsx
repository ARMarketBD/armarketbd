import React from 'react';
import { X, Grid, Tag, ArrowRight } from 'lucide-react';
import { CATEGORIES, BRANDS } from '../data/mockData';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

interface TaxonomyModalProps {
  type: 'categories' | 'brands' | null;
  onClose: () => void;
  onSelectCategory: (categoryName: string) => void;
  onSelectBrand: (brandName: string) => void;
}

export const TaxonomyModal: React.FC<TaxonomyModalProps> = ({
  type,
  onClose,
  onSelectCategory,
  onSelectBrand,
}) => {
  if (!type || type === 'categories') return null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="sm:max-w-2xl overflow-hidden p-6 sm:p-8 max-h-[85vh] flex flex-col gap-0"
      >
        <div className="flex items-center justify-between pb-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-foreground font-display">
                All Featured Brands
              </DialogTitle>
              <p className="text-xs text-muted-foreground">
                Official brand catalogs and manufacturer storefronts
              </p>
            </div>
          </div>

          <Button aria-label="Close"
            type="button"
            onClick={onClose}
            variant="ghost" size="icon-sm"
          >
            <X />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto py-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {BRANDS.map((brand) => (
              <Button variant="plain" size="plain"
                key={brand.id}
                type="button"
                onClick={() => {
                  onSelectBrand(brand.name);
                  onClose();
                }}
                className="p-4 rounded-xl border border-border hover:border-primary hover:bg-primary/4 transition-all text-center cursor-pointer group flex flex-col items-center"
              >
                <span className="text-sm font-bold text-foreground group-hover:text-primary">
                  {brand.name}
                </span>
                <span className="text-2xs text-muted-foreground tabular-nums mt-1">
                  {brand.productsCount}+ catalog items ({brand.origin})
                </span>
              </Button>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
