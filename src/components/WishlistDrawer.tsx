import React from 'react';
import { X, Heart, ShoppingBag, Trash2, ArrowRight } from 'lucide-react';
import { Product } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { Button } from './ui/button';
import { Sheet, SheetContent, SheetTitle } from './ui/sheet';

interface WishlistDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: Product[];
  onRemoveItem: (productId: string) => void;
  onAddToCart: (product: Product) => boolean | void;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onRemoveItem,
  onAddToCart,
}) => {
  if (!isOpen) return null;

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        aria-describedby={undefined}
        className="p-0 data-[side=right]:sm:max-w-md gap-0 overflow-y-auto data-[side=right]:w-full"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between bg-muted/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-destructive/8 text-destructive flex items-center justify-center">
              <Heart className="w-4 h-4 fill-destructive" />
            </div>
            <div>
              <SheetTitle className="text-base font-bold text-foreground">Saved Wishlist</SheetTitle>
              <p className="text-xs text-muted-foreground">
                {items.length} {items.length === 1 ? 'item saved' : 'items saved'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={onClose}
            variant="ghost" size="icon-sm"
          >
            <X />
          </Button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <Heart className="w-12 h-12 text-muted-foreground mb-3 stroke-[1.5]" />
              <h3 className="text-base font-semibold text-foreground">Wishlist is empty</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                Click the heart icon on any product card to save items for future purchases.
              </p>
              <Button
                type="button"
                onClick={onClose}
                className="mt-4"
              >
                Browse Marketplace
              </Button>
            </div>
          ) : (
            items.map((product) => (
              <div
                key={product.id}
                className="flex gap-3 p-3 bg-muted rounded-xl border border-border"
              >
                <div className="w-16 h-16 rounded-lg bg-accent overflow-hidden shrink-0 border border-border">
                  <OptimizedImage
                    src={
                      product.image ||
                      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                    }
                    alt={product.title}
                    sizes="64px"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-foreground truncate">
                      {product.title}
                    </h4>
                    <Button
                      type="button"
                      onClick={() => onRemoveItem(product.id)}
                      variant="ghost" size="icon-xs" aria-label="Remove from wishlist"
                      title="Remove from wishlist"
                    >
                      <Trash2 />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="capitalize">{product.segment}</span>
                    <span>·</span>
                    <span className="text-primary font-bold tabular-nums">
                      ${product.price.toFixed(2)}
                    </span>
                  </div>

                  <div className="mt-2 pt-1 flex items-center justify-end">
                    <Button
                      type="button"
                      onClick={() => {
                        const added = onAddToCart(product);
                        if (added !== false) {
                          onRemoveItem(product.id);
                        } else {
                          onClose();
                        }
                      }}
                      size="sm"
                    >
                      <ShoppingBag data-icon="inline-start" />
                      <span>Move to Cart</span>
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
