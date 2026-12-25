import React, { useState, useEffect, useMemo } from 'react';
import { X, Star, ShieldCheck, ShoppingBag, Truck, ArrowRight, Heart } from 'lucide-react';
import { Product } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';
import { resolveProductAttributes } from '../utils/productAttributes';
import { Button } from './ui/button';
import { cn } from '../lib/utils';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="block p-0 sm:max-w-3xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <Button
          type="button"
          onClick={onClose}
          variant="secondary" size="icon" className="absolute top-4 right-4 z-20 rounded-full"
        >
          <X />
        </Button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Image Column */}
          <div className="relative bg-card aspect-square md:aspect-auto">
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
              <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary bg-card rounded-md shadow-xs">
                {product.segment.toUpperCase()}
              </span>
              {product.originCountry && (
                <span className="px-3 py-1 text-xs font-bold text-foreground bg-card rounded-md shadow-xs">
                  {product.originCountry}
                </span>
              )}
            </div>
          </div>

          {/* Details Column */}
          <div className="p-6 sm:p-8 flex flex-col justify-between">
            <div>
              {/* Category & Seller */}
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                <span>{product.category}</span>
                <span className="flex items-center gap-1 font-medium text-foreground">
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
              <DialogTitle className="text-xl font-bold text-foreground font-display leading-snug">
                {product.title}
              </DialogTitle>

              {/* Star Rating */}
              <div className="flex items-center gap-2 mt-2 text-xs">
                <div className="flex items-center text-rating">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        i < Math.floor(product.rating)
                          ? 'fill-rating text-rating'
                          : 'text-muted-foreground'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-bold text-foreground tabular-nums">{product.rating}</span>
                <span className="text-muted-foreground">({product.reviewsCount} customer reviews)</span>
              </div>

              {/* Price */}
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-2xl font-black text-primary tabular-nums font-display">
                  ${product.price.toFixed(2)}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="text-sm text-muted-foreground line-through tabular-nums">
                    ${product.originalPrice.toFixed(2)}
                  </span>
                )}
                {product.segment === 'wholesale' && (
                  <span className="text-xs text-warning bg-warning/8 px-2 py-0.5 rounded font-semibold">
                    Wholesale MOQ: {product.moq || 50} units
                  </span>
                )}
              </div>

              {/* Description */}
              <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
                {product.description}
              </p>

              {/* Segment specific highlights */}
              <div className="mt-4 p-3 bg-muted rounded-xl space-y-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-primary" />
                  <span>
                    {product.shippingTime || 'Standard 48-Hour Merchant Dispatch'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-success" />
                  <span>100% Guaranteed Authentic & Escrow Protected</span>
                </div>
              </div>
              {/* Conditional Color & Size Attributes */}
              {(hasColors || hasSizes) && (
                <div className="mt-4 pt-3 border-t border-border space-y-2.5">
                  {hasColors && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-foreground w-12 shrink-0">Color:</span>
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
                              className={`w-6 h-6 rounded-full border border-border cursor-pointer transition-all ${
                                isSelected ? 'ring-2 ring-ring ring-offset-1 scale-105' : ''
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                        <span className="text-[11px] text-muted-foreground ml-1">
                          {selectedColor || 'Select'}
                        </span>
                      </div>
                    </div>
                  )}
                  {hasSizes && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-foreground w-12 shrink-0">Size:</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {availableSizes.map((sz) => {
                          const isSelected = selectedSize === sz;
                          return (
                            <Button
                              key={sz}
                              type="button"
                              onClick={() => {
                                setSelectedSize(sz);
                                setAttrError(null);
                              }}
                              variant={isSelected ? 'default' : 'outline'} size="xs"
                            >
                              {sz}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {attrError && (
                    <p className="text-[11px] font-bold text-destructive">{attrError}</p>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="mt-6 pt-4 border-t border-border space-y-3">
              <div className="flex items-center gap-4">
                <div className="flex items-center border border-border rounded-lg">
                  <Button
                    type="button"
                    disabled={isOutOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    variant="ghost" size="sm"
                  >
                    -
                  </Button>
                  <span className="px-3 py-1.5 text-xs font-bold tabular-nums">
                    {isOutOfStock ? 0 : quantity}
                  </span>
                  <Button
                    type="button"
                    disabled={isOutOfStock || quantity >= maxStock}
                    onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                    variant="ghost" size="sm"
                  >
                    +
                  </Button>
                </div>

                <Button
                  type="button"
                  onClick={() => onToggleWishlist(product)}
                  variant={isWishlisted ? 'destructive' : 'outline'} size="icon-lg" aria-label="Wishlist"
                  title="Wishlist"
                >
                  <Heart className={cn(isWishlisted ? 'fill-destructive' : '')} />
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {isOutOfStock ? (
                  <Button
                    type="button"
                    disabled
                    variant="destructive" size="lg" className="col-span-2"
                  >
                    <span>Out of Stock · Currently Unavailable</span>
                  </Button>
                ) : product.segment === 'wholesale' ||
                product.segment === 'import' ||
                (product as any).vendor_type?.toLowerCase() === 'wholesaler' ||
                (product as any).vendor_type?.toLowerCase() === 'importer' ||
                (product as any).vendor_type?.toLowerCase() === 'wholesale' ||
                (product as any).vendor_type?.toLowerCase() === 'import' ? (
                  <>
                    <Button
                      type="button"
                      onClick={() => handleAction('cart')}
                      variant="outline" size="lg"
                    >
                      <ShoppingBag data-icon="inline-start" />
                      <span>Add to Cart</span>
                    </Button>

                    <Button
                      type="button"
                      onClick={() => handleAction('buy')}
                      size="lg"
                    >
                      <span>Pay Advance</span>
                      <ArrowRight data-icon="inline-end" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      onClick={() => handleAction('buy')}
                      size="lg"
                    >
                      <span>Buy Now</span>
                      <ArrowRight data-icon="inline-end" />
                    </Button>

                    <Button
                      type="button"
                      onClick={() => handleAction('cart')}
                      variant="outline" size="lg"
                    >
                      <ShoppingBag data-icon="inline-start" />
                      <span>Add to Cart</span>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
