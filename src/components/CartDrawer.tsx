import React from 'react';
import {
  X,
  Trash2,
  ShoppingBag,
  ArrowRight,
  ShieldCheck,
  Plus,
  Minus,
  AlertTriangle,
  Zap,
  Boxes,
  Globe,
} from 'lucide-react';
import { CartItem } from '../types/marketplace';
import { analyzeCartComposition, calculateAdvanceBreakdown } from '../services/checkoutService';
import { OptimizedImage } from './OptimizedImage';
import { getCartItemMatchKey } from '../utils/productAttributes';
import { Button } from './ui/button';
import { Sheet, SheetContent, SheetTitle } from './ui/sheet';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}) => {
  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  const composition = analyzeCartComposition(items);
  const financial = calculateAdvanceBreakdown(items, subtotal);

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
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <SheetTitle className="text-base font-bold text-foreground">Shopping Cart</SheetTitle>
              <p className="text-xs text-muted-foreground">
                {items.length} {items.length === 1 ? 'item' : 'items'}
                {composition.isMixedCart && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-warning/14 text-warning font-extrabold text-[10px]">
                    Mixed Cart
                  </span>
                )}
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

        {/* Mixed Cart Advance Warning Banner */}
        {composition.requiresAdvance && items.length > 0 && (
          <div className="mx-4 mt-3 p-3.5 bg-warning/7 border border-warning/30 rounded-xl space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-1.5 font-extrabold text-warning text-xs">
              <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
              <span>Advance Payment Required</span>
            </div>
            <p className="text-[11px] font-bold text-warning leading-snug">
              Your cart contains Wholesale or Import items. Please pay the required advance amount to confirm your order.
            </p>
            <div className="pt-1.5 flex items-center justify-between text-[11px] text-warning border-t border-warning/30">
              <span className="font-medium">Mandatory Escrow Deposit:</span>
              <span className="font-extrabold text-warning bg-warning/18 px-2 py-0.5 rounded-md">
                20% Advance (${financial.advanceAmount.toFixed(2)})
              </span>
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
              <ShoppingBag className="w-12 h-12 text-muted-foreground mb-3 stroke-[1.5]" />
              <h3 className="text-base font-semibold text-foreground">Your cart is empty</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                Explore our Retail, Wholesale, or Import sections and add items to your cart.
              </p>
              <Button
                type="button"
                onClick={onClose}
                className="mt-4"
              >
                Start Shopping
              </Button>
            </div>
          ) : (
            items.map((item) => {
              const itemKey = getCartItemMatchKey(item);
              const isWholesale =
                item.product.segment === 'wholesale' ||
                String((item.product as any).vendor_type || '').toLowerCase().includes('wholesal');
              const isImport =
                item.product.segment === 'import' ||
                String((item.product as any).vendor_type || '').toLowerCase().includes('import');

              return (
                <div
                  key={itemKey}
                  className={`flex gap-3 p-3 rounded-xl border transition-all ${
                    isWholesale
                      ? 'bg-warning/4 border-warning/30'
                      : isImport
                      ? 'bg-primary/4 border-primary/30'
                      : 'bg-muted border-border'
                  }`}
                >
                  {/* Thumbnail */}
                  <div className="w-16 h-16 rounded-lg bg-accent overflow-hidden shrink-0 border border-border">
                    <OptimizedImage
                      src={
                        item.product.image ||
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                      }
                      alt={item.product.title}
                      sizes="64px"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-bold text-foreground truncate">
                        {item.product.title}
                      </h4>
                      <Button
                        type="button"
                        onClick={() => onRemoveItem(itemKey)}
                        variant="ghost" size="icon-xs" aria-label="Remove item"
                        title="Remove item"
                      >
                        <Trash2 />
                      </Button>
                    </div>

                    {(item.selectedColor || item.selectedSize) && (
                      <p className="text-[11px] font-medium text-muted-foreground truncate">
                        {[
                          item.selectedColor ? `Color: ${item.selectedColor}` : null,
                          item.selectedSize ? `Size: ${item.selectedSize}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}

                    {(() => {
                      const minMoq =
                        isImport || isWholesale
                          ? Math.max(
                              1,
                              Math.floor(
                                Number(item.product.minimum_order_quantity ?? item.product.moq ?? 1) || 1
                              )
                            )
                          : 1;
                      const isCarton = isImport && item.product.packaging_type === 'per_carton';
                      const shipBadge =
                        isImport && item.selectedShippingMethod
                          ? item.selectedShippingMethod === 'air'
                            ? 'Air Shipping'
                            : 'Sea Shipping'
                          : null;
                      return (
                        <>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground flex-wrap">
                            {isWholesale && (
                              <span className="inline-flex items-center gap-1 font-bold text-warning bg-warning/13 px-1.5 py-0.5 rounded text-[10px]">
                                <Boxes className="w-3 h-3" /> Wholesale
                              </span>
                            )}
                            {isImport && (
                              <span className="inline-flex items-center gap-1 font-bold text-primary bg-primary/13 px-1.5 py-0.5 rounded text-[10px]">
                                <Globe className="w-3 h-3" /> Import{isCarton ? ' · Carton' : ''}
                              </span>
                            )}
                            {shipBadge && (
                              <span className="inline-flex items-center font-bold text-info bg-info/14 px-1.5 py-0.5 rounded text-[10px]">
                                {shipBadge}
                              </span>
                            )}
                            {!isWholesale && !isImport && (
                              <span className="capitalize text-muted-foreground font-medium">Retail</span>
                            )}
                            <span>·</span>
                            <span className="text-primary font-bold tabular-nums">
                              ৳{item.product.price.toLocaleString()}
                              {isCarton ? '/carton' : ''}
                            </span>
                          </div>

                          {/* Quantity Stepper */}
                          <div className="flex items-center justify-between mt-2 pt-1">
                            <div className="flex items-center border border-border rounded-md bg-card">
                              <Button
                                type="button"
                                disabled={item.quantity <= minMoq}
                                onClick={() =>
                                  onUpdateQuantity(
                                    itemKey,
                                    Math.max(minMoq, item.quantity - 1)
                                  )
                                }
                                variant="ghost" size="icon-xs"
                              >
                                <Minus />
                              </Button>
                              <span className="px-2.5 text-xs font-semibold tabular-nums text-foreground">
                                {item.quantity}
                              </span>
                              <Button
                                type="button"
                                disabled={typeof item.product.stock === 'number' && item.product.stock > 0 && item.quantity >= item.product.stock}
                                onClick={() =>
                                  onUpdateQuantity(itemKey, item.quantity + 1)
                                }
                                variant="ghost" size="icon-xs"
                              >
                                <Plus />
                              </Button>
                            </div>

                            <span className="text-xs font-bold text-foreground tabular-nums">
                              ৳{(item.product.price * item.quantity).toLocaleString()}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer with Subtotal & Checkout */}
        {items.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-border bg-card space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-semibold text-foreground tabular-nums">
                  ${subtotal.toFixed(2)}
                </span>
              </div>

              {composition.requiresAdvance && (
                <>
                  <div className="flex justify-between text-warning font-semibold bg-warning/6 p-1.5 rounded-lg border border-warning/30">
                    <span className="flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-warning fill-current" />
                      Required Advance (20%)
                    </span>
                    <span className="font-bold tabular-nums">
                      ${financial.advanceAmount.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between text-muted-foreground">
                    <span>Due on Delivery (80%)</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      ${financial.dueAmount.toFixed(2)}
                    </span>
                  </div>
                </>
              )}

              <div className="flex justify-between text-muted-foreground">
                <span>Estimated Shipping</span>
                <span className="text-success font-semibold">Calculated at Step 2</span>
              </div>

              <div className="flex justify-between text-sm font-bold text-foreground pt-2 border-t border-border">
                <span>Total Amount</span>
                <span className="text-lg text-primary tabular-nums">
                  ${subtotal.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-muted-foreground bg-primary/5 p-2.5 rounded-lg border border-primary/20">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
              <span>Multi-Vendor Escrow Protection Active on All Orders</span>
            </div>

            {/* Dynamic Checkout / Pay Advance Button */}
            {composition.requiresAdvance ? (
              <Button
                type="button"
                onClick={onCheckout}
                size="lg" className="w-full"
              >
                <Zap data-icon="inline-start" className="fill-current text-rating" />
                <span>Pay Advance (${financial.advanceAmount.toFixed(2)})</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={onCheckout}
                size="lg" className="w-full"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};
