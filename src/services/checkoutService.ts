import { CartItem, Product } from '../types/marketplace';
import { secureFetch } from './authApi';

export interface CartComposition {
  retailItems: CartItem[];
  wholesaleItems: CartItem[];
  importItems: CartItem[];
  wholesaleOrImportItems: CartItem[];
  hasRetail: boolean;
  hasWholesale: boolean;
  hasImport: boolean;
  hasWholesaleOrImport: boolean;
  isMixedCart: boolean;
  isPureRetail: boolean;
  isPureWholesaleOrImport: boolean;
  requiresAdvance: boolean;
  advancePercent: number;
}

/**
 * Checks if a given product belongs to wholesale or import segment or vendor type
 */
export function isWholesaleOrImportProduct(product: Product): boolean {
  if (!product) return false;
  const seg = String(product.segment || '').toLowerCase();
  const vType = String((product as any).vendor_type || '').toLowerCase();
  return (
    seg === 'wholesale' ||
    seg === 'import' ||
    vType === 'wholesale' ||
    vType === 'import' ||
    vType === 'wholesaler' ||
    vType === 'importer' ||
    vType.includes('wholesal') ||
    vType.includes('import') ||
    Boolean(product.moq && product.moq > 1 && seg !== 'retail')
  );
}

/**
 * Analyzes the cart composition to detect mixed cart, pure retail, or wholesale/import items
 */
export function analyzeCartComposition(items: CartItem[]): CartComposition {
  const retailItems: CartItem[] = [];
  const wholesaleItems: CartItem[] = [];
  const importItems: CartItem[] = [];
  const wholesaleOrImportItems: CartItem[] = [];

  for (const item of items) {
    if (isWholesaleOrImportProduct(item.product)) {
      wholesaleOrImportItems.push(item);
      const seg = String(item.product.segment || '').toLowerCase();
      const vType = String((item.product as any).vendor_type || '').toLowerCase();
      if (seg === 'wholesale' || vType.includes('wholesal')) {
        wholesaleItems.push(item);
      } else {
        importItems.push(item);
      }
    } else {
      retailItems.push(item);
    }
  }

  const hasRetail = retailItems.length > 0;
  const hasWholesale = wholesaleItems.length > 0;
  const hasImport = importItems.length > 0;
  const hasWholesaleOrImport = wholesaleOrImportItems.length > 0;
  const isMixedCart = hasRetail && hasWholesaleOrImport;
  const isPureRetail = hasRetail && !hasWholesaleOrImport;
  const isPureWholesaleOrImport = !hasRetail && hasWholesaleOrImport;

  // Rule: If cart has ANY wholesale or import product, advance payment is strictly required
  const requiresAdvance = hasWholesaleOrImport;
  const advancePercent = 20; // 20% mandatory advance for wholesale / import escrow

  return {
    retailItems,
    wholesaleItems,
    importItems,
    wholesaleOrImportItems,
    hasRetail,
    hasWholesale,
    hasImport,
    hasWholesaleOrImport,
    isMixedCart,
    isPureRetail,
    isPureWholesaleOrImport,
    requiresAdvance,
    advancePercent,
  };
}

/**
 * Calculates financial breakdown including required advance deposit and remaining due
 */
export function calculateAdvanceBreakdown(
  items: CartItem[],
  grandTotal: number,
  advancePercent = 20
) {
  const composition = analyzeCartComposition(items);

  if (!composition.requiresAdvance) {
    return {
      requiresAdvance: false,
      advancePercent: 0,
      advanceAmount: 0,
      dueAmount: grandTotal,
      grandTotal,
    };
  }

  // Calculate 20% advance deposit rounded to nearest integer
  const advanceAmount = Math.round((grandTotal * advancePercent) / 100);
  const dueAmount = Math.max(0, grandTotal - advanceAmount);

  return {
    requiresAdvance: true,
    advancePercent,
    advanceAmount,
    dueAmount,
    grandTotal,
  };
}

/**
 * Server checkout submission API helper with strict backend validation
 */
export async function submitCheckoutOrder(orderPayload: any): Promise<{
  success: boolean;
  order?: any;
  error?: string;
  requires_advance?: boolean;
}> {
  try {
    const headers: Record<string, string> = {};
    if (orderPayload?.idempotency_key) {
      headers['X-Idempotency-Key'] = String(orderPayload.idempotency_key);
    }

    const res = await secureFetch('/api/checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify(orderPayload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return {
        success: false,
        error: data.error || (res.status === 401 ? 'অর্ডার করতে আপনার অ্যাকাউন্টে লগইন করা আবশ্যক।' : 'Failed to complete checkout.'),
        requires_advance: data.requires_advance,
      };
    }

    return {
      success: true,
      order: data.order,
    };
  } catch (err: any) {
    console.error('Checkout API error:', err);
    return {
      success: false,
      error: err.message || 'নেটওয়ার্ক ত্রুটি! অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
    };
  }
}
