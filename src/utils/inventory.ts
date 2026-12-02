export const LOW_STOCK_THRESHOLD = 10;

export type InventoryHealthStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'inactive';

export function getProductStockCount(
  product: { stock?: number | string | null } | null | undefined
): number {
  if (!product) return 0;
  const parsed = Number(product.stock ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.floor(parsed));
}

export function isProductOutOfStock(
  product: { stock?: number | string | null; status?: string | null } | null | undefined
): boolean {
  if (!product) return true;
  return getProductStockCount(product) <= 0 || product.status === 'out_of_stock';
}

export function isProductLowStock(
  product: { stock?: number | string | null; status?: string | null } | null | undefined
): boolean {
  if (!product) return false;
  if (product.status === 'draft' || product.status === 'archived') return false;
  const stock = getProductStockCount(product);
  return stock > 0 && stock <= LOW_STOCK_THRESHOLD;
}

export function isProductPubliclyLive(
  product: { stock?: number | string | null; status?: string | null } | null | undefined
): boolean {
  if (!product) return false;
  const stock = getProductStockCount(product);
  return (
    stock > 0 &&
    product.status !== 'out_of_stock' &&
    product.status !== 'draft' &&
    product.status !== 'archived'
  );
}

export function getInventoryHealthStatus(
  product: { stock?: number | string | null; status?: string | null } | null | undefined
): InventoryHealthStatus {
  if (!product) return 'out_of_stock';
  if (product.status === 'draft' || product.status === 'archived') return 'inactive';
  const stock = getProductStockCount(product);
  if (stock <= 0 || product.status === 'out_of_stock') return 'out_of_stock';
  if (stock <= LOW_STOCK_THRESHOLD) return 'low_stock';
  return 'in_stock';
}
