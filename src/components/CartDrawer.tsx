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
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#008080]/10 text-[#008080] flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Shopping Cart</h2>
              <p className="text-xs text-slate-500">
                {items.length} {items.length === 1 ? 'item' : 'items'}
                {composition.isMixedCart && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 font-extrabold text-[10px]">
                    Mixed Cart
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mixed Cart Advance Warning Banner */}
        {composition.requiresAdvance && items.length > 0 && (
          <div className="mx-4 mt-3 p-3.5 bg-amber-50/90 border border-amber-300 rounded-xl space-y-1.5 shadow-2xs">
            <div className="flex items-center gap-1.5 font-extrabold text-amber-950 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Advance Payment Required</span>
            </div>
            <p className="text-[11px] font-bold text-amber-900 leading-snug">
              Your cart contains Wholesale or Import items. Please pay the required advance amount to confirm your order.
            </p>
            <div className="pt-1.5 flex items-center justify-between text-[11px] text-amber-800 border-t border-amber-200/80">
              <span className="font-medium">Mandatory Escrow Deposit:</span>
              <span className="font-extrabold text-amber-950 bg-amber-200/80 px-2 py-0.5 rounded-md">
                20% Advance (${financial.advanceAmount.toFixed(2)})
              </span>
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
              <ShoppingBag className="w-12 h-12 text-slate-300 mb-3 stroke-[1.5]" />
              <h3 className="text-base font-semibold text-slate-700">Your cart is empty</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Explore our Retail, Wholesale, or Import sections and add items to your cart.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-4 py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-lg transition-colors cursor-pointer"
              >
                Start Shopping
              </button>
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
                      ? 'bg-amber-50/40 border-amber-200/80'
                      : isImport
                      ? 'bg-teal-50/40 border-teal-200/80'
                      : 'bg-slate-50/60 border-slate-100'
                  }`}
                >
                  {/* Thumbnail */}
                  <div className="w-16 h-16 rounded-lg bg-slate-200 overflow-hidden shrink-0 border border-slate-200">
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
                      <h4 className="text-xs font-bold text-slate-900 truncate">
                        {item.product.title}
                      </h4>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(itemKey)}
                        className="text-slate-400 hover:text-rose-600 transition-colors p-0.5 cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {(item.selectedColor || item.selectedSize) && (
                      <p className="text-[11px] font-medium text-slate-600 truncate">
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
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                            {isWholesale && (
                              <span className="inline-flex items-center gap-1 font-bold text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded text-[10px]">
                                <Boxes className="w-3 h-3" /> Wholesale
                              </span>
                            )}
                            {isImport && (
                              <span className="inline-flex items-center gap-1 font-bold text-teal-800 bg-teal-100/90 px-1.5 py-0.5 rounded text-[10px]">
                                <Globe className="w-3 h-3" /> Import{isCarton ? ' · Carton' : ''}
                              </span>
                            )}
                            {shipBadge && (
                              <span className="inline-flex items-center font-bold text-sky-800 bg-sky-100 px-1.5 py-0.5 rounded text-[10px]">
                                {shipBadge}
                              </span>
                            )}
                            {!isWholesale && !isImport && (
                              <span className="capitalize text-slate-600 font-medium">Retail</span>
                            )}
                            <span>·</span>
                            <span className="text-[#008080] font-bold tabular-nums">
                              ৳{item.product.price.toLocaleString()}
                              {isCarton ? '/carton' : ''}
                            </span>
                          </div>

                          {/* Quantity Stepper */}
                          <div className="flex items-center justify-between mt-2 pt-1">
                            <div className="flex items-center border border-slate-200 rounded-md bg-white">
                              <button
                                type="button"
                                disabled={item.quantity <= minMoq}
                                onClick={() =>
                                  onUpdateQuantity(
                                    itemKey,
                                    Math.max(minMoq, item.quantity - 1)
                                  )
                                }
                                className="p-1 text-slate-500 hover:bg-slate-100 rounded-l-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2.5 text-xs font-semibold tabular-nums text-slate-800">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={typeof item.product.stock === 'number' && item.product.stock > 0 && item.quantity >= item.product.stock}
                                onClick={() =>
                                  onUpdateQuantity(itemKey, item.quantity + 1)
                                }
                                className="p-1 text-slate-500 hover:bg-slate-100 rounded-r-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            <span className="text-xs font-bold text-slate-900 tabular-nums">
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
          <div className="p-4 sm:p-5 border-t border-slate-100 bg-white space-y-3">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  ${subtotal.toFixed(2)}
                </span>
              </div>

              {composition.requiresAdvance && (
                <>
                  <div className="flex justify-between text-amber-800 font-semibold bg-amber-50/70 p-1.5 rounded-lg border border-amber-200/60">
                    <span className="flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-amber-600 fill-current" />
                      Required Advance (20%)
                    </span>
                    <span className="font-bold tabular-nums">
                      ${financial.advanceAmount.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex justify-between text-slate-500">
                    <span>Due on Delivery (80%)</span>
                    <span className="font-semibold text-slate-700 tabular-nums">
                      ${financial.dueAmount.toFixed(2)}
                    </span>
                  </div>
                </>
              )}

              <div className="flex justify-between text-slate-500">
                <span>Estimated Shipping</span>
                <span className="text-emerald-600 font-semibold">Calculated at Step 2</span>
              </div>

              <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-100">
                <span>Total Amount</span>
                <span className="text-lg text-[#008080] tabular-nums">
                  ${subtotal.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-teal-50/60 p-2.5 rounded-lg border border-teal-100">
              <ShieldCheck className="w-4 h-4 text-[#008080] shrink-0" />
              <span>Multi-Vendor Escrow Protection Active on All Orders</span>
            </div>

            {/* Dynamic Checkout / Pay Advance Button */}
            {composition.requiresAdvance ? (
              <button
                type="button"
                onClick={onCheckout}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-extrabold text-white bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 hover:from-amber-700 hover:to-amber-900 rounded-xl shadow-md transition-all cursor-pointer active:scale-98"
              >
                <Zap className="w-4 h-4 fill-current text-amber-200" />
                <span>Pay Advance (${financial.advanceAmount.toFixed(2)})</span>
                <ArrowRight className="w-4 h-4 ml-1" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onCheckout}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer active:scale-98"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
