import React, { useState, useEffect, useMemo } from 'react';
import { X, Star, ShieldCheck, ShoppingBag, Truck, ArrowRight, Heart } from 'lucide-react';
import { Product } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';
import { resolveProductAttributes } from '../utils/productAttributes';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    quantity: number,
    attributes?: { selectedColor?: string; selectedSize?: string }
  ) => void;
  onBuyNow: (
    product: Product,
    quantity: number,
    attributes?: { selectedColor?: string; selectedSize?: string }
  ) => void;
  onToggleWishlist: (product: Product) => void;
  isWishlisted: boolean;
}

export const QuickViewModal: React.FC<QuickViewModalProps> = ({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  isWishlisted,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [attrError, setAttrError] = useState<string | null>(null);

  const { colors: availableColors, sizes: availableSizes } = useMemo(
    () => resolveProductAttributes(product),
    [product]
  );

  useEffect(() => {
    setQuantity(1);
    setSelectedColor('');
    setSelectedSize('');
    setAttrError(null);
  }, [product?.id]);

  if (!product) return null;

  const hasColors = availableColors.length > 0;
  const hasSizes = availableSizes.length > 0;

  const handleAction = (mode: 'cart' | 'buy') => {
    if (hasColors && !selectedColor) {
      setAttrError('Please select a Color first.');
      return;
    }
    if (hasSizes && !selectedSize) {
      setAttrError('Please select a Size first.');
      return;
    }
    setAttrError(null);
    const chosen =
      selectedColor || selectedSize
        ? {
            ...(selectedColor ? { selectedColor } : {}),
            ...(selectedSize ? { selectedSize } : {}),
          }
        : undefined;
    if (mode === 'cart') {
      if (chosen) onAddToCart(product, quantity, chosen);
      else onAddToCart(product, quantity);
    } else {
      if (chosen) onBuyNow(product, quantity, chosen);
      else onBuyNow(product, quantity);
    }
    onClose();
  };

  const isOutOfStock =
    !product.inStock ||
    product.status === 'out_of_stock' ||
    (typeof product.stock === 'number' && product.stock <= 0);
  const maxStock = typeof product.stock === 'number' && product.stock > 0 ? product.stock : Infinity;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden z-10 animate-in zoom-in-95 duration-200">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white/90 text-slate-500 hover:text-slate-900 flex items-center justify-center shadow-md transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Image Column */}
          <div className="relative bg-white aspect-square md:aspect-auto">
            <OptimizedImage
              src={
                product.image ||
                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
              }
              alt={product.title}
              sizes="(max-width: 768px) 100vw, 400px"
              className="w-full h-full object-cover"
            />
            {/* Top Badges */}
            <div className="absolute top-4 left-4 flex flex-col gap-1.5">
              <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#008080] bg-white rounded-md shadow-xs">
                {product.segment.toUpperCase()}
              </span>
              {product.originCountry && (
                <span className="px-3 py-1 text-xs font-bold text-slate-800 bg-white rounded-md shadow-xs">
                  {product.originCountry}
                </span>
              )}
            </div>
          </div>

          {/* Details Column */}
          <div className="p-6 sm:p-8 flex flex-col justify-between">
            <div>
              {/* Category & Seller */}
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>{product.category}</span>
                <span className="flex items-center gap-1 font-medium text-slate-700">
                  <span>{product.seller.name}</span>
                  <SellerLevelBadge
                    sellerId={product.seller.id}
                    level={product.seller.level}
                    label={product.seller.levelLabel}
                    badgeUrl={product.seller.badgeUrl}
                    size="xs"
                  />
                </span>
              </div>

              {/* Title */}
              <h2 className="text-xl font-bold text-slate-900 font-display leading-snug">
                {product.title}
              </h2>

              {/* Star Rating */}
              <div className="flex items-center gap-2 mt-2 text-xs">
                <div className="flex items-center text-amber-400">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        i < Math.floor(product.rating)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-bold text-slate-800 tabular-nums">{product.rating}</span>
                <span className="text-slate-400">({product.reviewsCount} customer reviews)</span>
              </div>

              {/* Price */}
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-2xl font-black text-[#008080] tabular-nums font-display">
                  ${product.price.toFixed(2)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="text-sm text-slate-400 line-through tabular-nums">
                    ${product.originalPrice.toFixed(2)}
                  </span>
                )}
                {product.segment === 'wholesale' && (
                  <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-semibold">
                    Wholesale MOQ: {product.moq || 50} units
                  </span>
                )}
              </div>

              {/* Description */}
              <p className="mt-4 text-xs text-slate-600 leading-relaxed">
                {product.description}
              </p>

              {/* Segment specific highlights */}
              <div className="mt-4 p-3 bg-slate-50 rounded-xl space-y-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[#008080]" />
                  <span>
                    {product.shippingTime || 'Standard 48-Hour Merchant Dispatch'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>100% Guaranteed Authentic & Escrow Protected</span>
                </div>
              </div>
              {/* Conditional Color & Size Attributes */}
              {(hasColors || hasSizes) && (
                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                  {hasColors && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-700 w-12 shrink-0">Color:</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {availableColors.map((c) => {
                          const isSelected = selectedColor === c.name;
                          return (
                            <button
                              key={c.name}
                              type="button"
                              title={c.name}
                              aria-label={`Select color ${c.name}`}
                              onClick={() => {
                                setSelectedColor(c.name);
                                setAttrError(null);
                              }}
                              className={`w-6 h-6 rounded-full border border-slate-300 cursor-pointer transition-all ${
                                isSelected ? 'ring-2 ring-[#008080] ring-offset-1 scale-105' : ''
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                        <span className="text-[11px] text-slate-500 ml-1">
                          {selectedColor || 'Select'}
                        </span>
                      </div>
                    </div>
                  )}
                  {hasSizes && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-700 w-12 shrink-0">Size:</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {availableSizes.map((sz) => {
                          const isSelected = selectedSize === sz;
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => {
                                setSelectedSize(sz);
                                setAttrError(null);
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-[#008080] border-[#008080] text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-[#008080]'
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {attrError && (
                    <p className="text-[11px] font-bold text-rose-600">{attrError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center gap-4">
                <div className="flex items-center border border-slate-200 rounded-lg">
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3 py-1.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-40"
                  >
                    -
                  </button>
                  <span className="px-3 py-1.5 text-xs font-bold tabular-nums">
                    {isOutOfStock ? 0 : quantity}
                  </span>
                  <button
                    type="button"
                    disabled={isOutOfStock || quantity >= maxStock}
                    onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                    className="px-3 py-1.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-40"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product)}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    isWishlisted
                      ? 'border-rose-300 bg-rose-50 text-rose-600'
                      : 'border-slate-200 text-slate-600 hover:text-rose-600'
                  }`}
                  title="Wishlist"
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-500' : ''}`} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {isOutOfStock ? (
                  <button
                    type="button"
                    disabled
                    className="col-span-2 flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl cursor-not-allowed"
                  >
                    <span>Out of Stock · Currently Unavailable</span>
                  </button>
                ) : product.segment === 'wholesale' ||
                product.segment === 'import' ||
                (product as any).vendor_type?.toLowerCase() === 'wholesaler' ||
                (product as any).vendor_type?.toLowerCase() === 'importer' ||
                (product as any).vendor_type?.toLowerCase() === 'wholesale' ||
                (product as any).vendor_type?.toLowerCase() === 'import' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction('cart')}
                      className="flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-[#008080] bg-[#008080]/10 hover:bg-[#008080] hover:text-white rounded-xl border border-[#008080]/20 transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Add to Cart</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAction('buy')}
                      className="flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 rounded-xl shadow-md transition-colors cursor-pointer"
                    >
                      <span>Pay Advance</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction('buy')}
                      className="flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-colors cursor-pointer"
                    >
                      <span>Buy Now</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAction('cart')}
                      className="flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-[#008080] bg-[#008080]/10 hover:bg-[#008080] hover:text-white rounded-xl border border-[#008080]/20 transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Add to Cart</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
