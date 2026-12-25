import React from 'react';
import { X, ArrowLeft, ShieldCheck, ShoppingBag, Package, Globe, CheckCircle } from 'lucide-react';
import { Product } from '../types/marketplace';
import { ProductCard } from './ProductCard';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

interface SegmentViewModalProps {
  segmentFile: 'retail.php' | 'wholesale.php' | 'importer.php' | null;
  onClose: () => void;
  products: Product[];
  onAddToCart: (product: Product) => void;
  onBuyNow: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onQuickView: (product: Product) => void;
}

export const SegmentViewModal: React.FC<SegmentViewModalProps> = ({
  segmentFile,
  onClose,
  products,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onQuickView,
}) => {
  if (!segmentFile) return null;

  const segmentType =
    segmentFile === 'retail.php'
      ? 'retail'
      : segmentFile === 'wholesale.php'
      ? 'wholesale'
      : 'import';

  const title =
    segmentFile === 'retail.php'
      ? 'Retail Department Catalog (retail.php)'
      : segmentFile === 'wholesale.php'
      ? 'Wholesale B2B Bulk Inventory (wholesale.php)'
      : 'Global Direct Imports Gateway (importer.php)';

  const subtitle =
    segmentFile === 'retail.php'
      ? 'Instant checkout items with zero minimum order quantities and 30-day returns.'
      : segmentFile === 'wholesale.php'
      ? 'Factory direct lots with Minimum Order Quantities (MOQ), tiered tier pricing, and freight support.'
      : 'Bonded international imports with customs clearance and door-to-door express delivery.';

  const filteredProducts = products.filter((p) => p.segment === segmentType);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={(e) => e.preventDefault()}
        className="p-0 sm:max-w-6xl overflow-hidden max-h-[90vh] flex flex-col gap-0"
      >
        {/* Header */}
        <div className="p-6 bg-brand-accent text-brand-foreground flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={onClose}
              variant="ghost" size="icon" aria-label="Back to Home"
              title="Back to Home"
            >
              <ArrowLeft />
            </Button>
            <div>
              <div className="text-xs uppercase tracking-wider text-brand-foreground/80 font-bold">
                Route: /{segmentFile}
              </div>
              <DialogTitle className="text-xl sm:text-2xl font-bold font-display">{title}</DialogTitle>
            </div>
          </div>
          <Button
            type="button"
            onClick={onClose}
            variant="ghost" size="icon"
          >
            <X />
          </Button>
        </div>

        {/* Info banner */}
        <div className="px-6 py-3 bg-primary/8 border-b border-primary/20 flex items-center justify-between text-xs text-primary">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-primary" />
            <span>{subtitle}</span>
          </div>
          <span className="font-bold tabular-nums">
            Showing {filteredProducts.length} items
          </span>
        </div>

        {/* Products Grid */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 md:p-8">
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onToggleWishlist={onToggleWishlist}
                isWishlisted={wishlistIds.includes(product.id)}
                onQuickView={onQuickView}
              />
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-muted border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <span>Viewing verified segment products on AR Market BD</span>
          <Button
            type="button"
            onClick={onClose}
          >
            Return to Home Page
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
