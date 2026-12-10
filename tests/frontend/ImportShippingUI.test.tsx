// @vitest-environment jsdom
/// <reference types="vitest" />
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import {
  ImportShippingFieldsSection,
  createDefaultImportShippingState,
  buildImportShippingPayload,
  ImportShippingFormState,
} from '../../src/components/ImportShippingFieldsSection';
import { validateImporterProductConfig } from '../../src/utils/importShipping';
import { ProductDetailsPage } from '../../src/pages/ProductDetailsPage';
import { CheckoutPage } from '../../src/pages/CheckoutPage';
import { InvoiceView } from '../../src/components/InvoiceView';
import { INITIAL_DISTRICTS } from '../../src/services/deliverySettings';
import { Product, CartItem } from '../../src/types/marketplace';

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'buyer_test_1',
      name: 'Nadia Rahman',
      email: 'nadia@example.com',
      phone: '01711223344',
      role: 'buyer',
    },
    isAuthenticated: true,
    isLoading: false,
    role: 'buyer',
    csrfToken: 'test-csrf',
  }),
}));

vi.mock('qrcode', () => ({
  default: {
    toDataURL: vi.fn(() => Promise.resolve('data:image/png;base64,iVBORw0KGgo=')),
  },
}));

vi.mock('html2canvas', () => ({
  default: vi.fn(),
}));

vi.mock('jspdf', () => ({
  jsPDF: vi.fn(),
}));

function ImportShippingFormHarness({ initial }: { initial?: Partial<ImportShippingFormState> }) {
  const [state, setState] = useState<ImportShippingFormState>({
    ...createDefaultImportShippingState(),
    ...initial,
  });
  return (
    <div>
      <ImportShippingFieldsSection value={state} onChange={setState} />
      <pre data-testid="harness-state">{JSON.stringify(state)}</pre>
    </div>
  );
}

const cartonImporterProduct: Product = {
  id: 'prod_imp_smart_1',
  title: 'Industrial Ultrasonic Cleaner Carton',
  segment: 'import',
  category: 'Machinery',
  price: 15000, // Price per carton
  originalPrice: 18000,
  rating: 4.8,
  reviewsCount: 34,
  image: '/uploads/cleaner.png',
  images: ['/uploads/cleaner.png'],
  seller: {
    id: 'sel_imp_1',
    name: 'Global Bridge Imports',
    badge: 'Verified Importer',
    verified: true,
    location: 'Dhaka',
  },
  inStock: true,
  stock: 20, // 20 cartons
  description: 'Direct imported industrial cleaner packed per carton.',
  originCountry: 'China',
  origin_country: 'China',
  packaging_type: 'per_carton',
  carton_weight: 10,
  weight_kg: 10,
  pieces_per_carton: 10,
  cbm_input_mode: 'direct',
  carton_cbm: 0.2,
  minimum_order_quantity: 2,
  minimum_order_unit: 'cartons',
  moq: 2,
  // Air: 2 cartons * 10 KG * 800 = 16,000
  air_shipping_enabled: true,
  air_calculation_method: 'kg',
  air_rate_per_kg: 800,
  // Sea: 2 cartons * 0.2 CBM * 24,000 = 9,600 (cheapest)
  sea_shipping_enabled: true,
  sea_calculation_method: 'cbm',
  sea_rate_per_cbm: 24000,
};

describe('Import Product & Smart Shipping UI Flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    localStorage.clear();
    sessionStorage.clear();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/delivery-settings')) {
          return new Response(
            JSON.stringify({
              success: true,
              settings: {
                global_extra_per_kg: 30,
                district_base_rates: INITIAL_DISTRICTS.map((d) =>
                  d.name === 'Dhaka' ? { ...d, base_charge: 100 } : d
                ),
                updated_at: new Date().toISOString(),
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/admin/advance-payment-settings')) {
          return new Response(
            JSON.stringify({
              success: true,
              settings: {
                minAdvancePercent: 20,
                allowFullPayment: true,
                accountsInfo: {
                  bkashNumber: '01711-234567',
                  bkashAccountType: 'Merchant',
                  nagadNumber: '01811-987654',
                  nagadAccountType: 'Personal',
                  rocketNumber: '01911-554433-8',
                  rocketAccountType: 'Personal',
                  bankName: 'City Bank PLC',
                  bankAccountName: 'AR MARKET BD LTD',
                  bankAccountNumber: '1102983746001',
                  bankBranch: 'Gulshan Branch, Dhaka',
                  bankRoutingNumber: '225271890',
                  instructionsBn: 'Pay advance.',
                  instructionsEn: 'Pay advance.',
                },
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/coupons')) {
          return new Response(JSON.stringify({ success: true, coupons: [] }), { status: 200 });
        }
        if (url.includes('/api/user/addresses')) {
          return new Response(JSON.stringify({ success: true, addresses: [] }), { status: 200 });
        }
        if (url.includes('/api/reviews')) {
          return new Response(JSON.stringify({ success: true, reviews: [] }), { status: 200 });
        }
        if (url.includes('/api/orders/track/')) {
          return new Response(JSON.stringify({ success: false }), { status: 404 });
        }
        if (url.includes('/api/site-branding')) {
          return new Response(JSON.stringify({ success: false }), { status: 404 });
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe('ImportShippingFieldsSection', () => {
    it('keeps CBM fields completely hidden unless Air or Sea uses CBM Based, renders once inside Air & Sea section, computes (L*W*H)/1,000,000, and clears CBM validation on method switch', () => {
      render(<ImportShippingFormHarness />);

      const section = screen.getByTestId('import-smart-shipping-section');
      const airSeaSection = screen.getByTestId('import-air-sea-shipping-section');
      expect(section).toBeTruthy();
      expect(airSeaSection).toBeTruthy();

      // Rule 1 & 5: Initially (neither enabled), CBM fields must be completely hidden
      expect(screen.queryByTestId('import-cbm-fields-block')).toBeNull();

      // Switch to Per Carton
      fireEvent.click(screen.getByRole('button', { name: 'Per Carton' }));
      expect(screen.getByText(/Minimum Total Pieces = 1 Cartons × 12 Pcs\/Carton/i)).toBeTruthy();

      // Update Pieces Per Carton & MOQ (Cartons)
      const ppcInput = screen.getByPlaceholderText('e.g. 24') as HTMLInputElement;
      const moqInput = screen.getByPlaceholderText('e.g. 2') as HTMLInputElement;
      fireEvent.change(ppcInput, { target: { value: '15' } });
      fireEvent.change(moqInput, { target: { value: '3' } });
      expect(screen.getByText(/Minimum Total Pieces = 3 Cartons × 15 Pcs\/Carton/i)).toBeTruthy();
      expect(screen.getByText('45 Pieces')).toBeTruthy();

      // Enable Air Shipping -> defaults to KG Based -> CBM fields MUST STILL remain hidden!
      fireEvent.click(screen.getByRole('switch', { name: 'Enable Air Shipping' }));
      expect(screen.queryByTestId('import-cbm-fields-block')).toBeNull();

      const airCard = screen.getByTestId('import-air-shipping-card');
      const airKgInput = within(airCard).getByPlaceholderText('e.g. 850') as HTMLInputElement;
      fireEvent.change(airKgInput, { target: { value: '950' } });
      expect(airKgInput.value).toBe('950');

      // Switch Air to CBM Based -> clears KG rate and immediately shows shared Unit Volume (CBM) inside Air & Sea section!
      fireEvent.click(within(airCard).getByRole('button', { name: 'CBM Based' }));
      expect(within(airCard).queryByPlaceholderText('e.g. 850')).toBeNull();
      expect(within(airCard).getByPlaceholderText('e.g. 120000')).toBeTruthy();

      const cbmBlocks1 = within(airSeaSection).getAllByTestId('import-cbm-fields-block');
      expect(cbmBlocks1).toHaveLength(1);
      expect(within(cbmBlocks1[0]).getByText(/Unit Volume \(CBM\)/i)).toBeTruthy();
      expect(within(cbmBlocks1[0]).getByText(/Per Carton Outer Packaging/i)).toBeTruthy();
      expect(within(cbmBlocks1[0]).getByText(/Shared for Air Shipping/i)).toBeTruthy();

      // Enter Length (CM), Width (CM), Height (CM) -> (100 * 50 * 40) / 1,000,000 = 0.200000 CBM
      fireEvent.change(within(cbmBlocks1[0]).getByLabelText(/Length \(CM\)/i), { target: { value: '100' } });
      fireEvent.change(within(cbmBlocks1[0]).getByLabelText(/Width \(CM\)/i), { target: { value: '50' } });
      fireEvent.change(within(cbmBlocks1[0]).getByLabelText(/Height \(CM\)/i), { target: { value: '40' } });
      expect(within(cbmBlocks1[0]).getByTestId('import-calculated-cbm').textContent).toContain(
        'Calculated Volume (CBM) = 0.200000 CBM / Carton'
      );
      expect(within(cbmBlocks1[0]).getByText(/MOQ Total: 0\.600000 CBM/i)).toBeTruthy();

      // Enable Sea Shipping (defaults to CBM Based) -> BOTH Air and Sea are CBM Based -> CBM block STILL appears ONLY ONCE!
      fireEvent.click(screen.getByRole('switch', { name: 'Enable Sea Shipping' }));
      const seaCard = screen.getByTestId('import-sea-shipping-card');
      expect(within(seaCard).getByPlaceholderText('e.g. 42000')).toBeTruthy();
      const cbmBlocksBoth = within(airSeaSection).getAllByTestId('import-cbm-fields-block');
      expect(cbmBlocksBoth).toHaveLength(1);
      expect(within(cbmBlocksBoth[0]).getByText(/Shared for Air Shipping & Sea Shipping/i)).toBeTruthy();

      // Check Per Piece packaging updates CBM packaging context
      fireEvent.click(screen.getByRole('button', { name: 'Per Piece' }));
      expect(within(cbmBlocksBoth[0]).getByText(/Per Piece Outer Packaging/i)).toBeTruthy();
      expect(within(cbmBlocksBoth[0]).getByTestId('import-calculated-cbm').textContent).toContain(
        'Calculated Volume (CBM) = 0.200000 CBM / Piece'
      );

      // Switch Air to Fixed Cost & Sea to KG Based -> CBM fields MUST immediately disappear!
      fireEvent.change(within(airCard).getByPlaceholderText('e.g. 120000'), { target: { value: '110000' } });
      fireEvent.click(within(airCard).getByRole('button', { name: 'Fixed Cost' }));
      fireEvent.change(within(airCard).getByPlaceholderText('e.g. 2500'), { target: { value: '2200' } });
      // Still visible while Sea is CBM Based
      expect(screen.getByTestId('import-cbm-fields-block')).toBeTruthy();

      fireEvent.click(within(seaCard).getByRole('button', { name: 'KG Based' }));
      fireEvent.change(within(seaCard).getByPlaceholderText('e.g. 280'), { target: { value: '310' } });
      // Both Air (Fixed) & Sea (KG) are non-CBM -> completely hidden now!
      expect(screen.queryByTestId('import-cbm-fields-block')).toBeNull();

      const parsedStateFinal = JSON.parse(screen.getByTestId('harness-state').textContent || '{}');
      expect(parsedStateFinal.air_shipping_enabled).toBe(true);
      expect(parsedStateFinal.air_calculation_method).toBe('fixed');
      expect(parsedStateFinal.air_rate_per_cbm).toBe('');
      expect(parsedStateFinal.sea_shipping_enabled).toBe(true);
      expect(parsedStateFinal.sea_calculation_method).toBe('kg');
      expect(parsedStateFinal.sea_rate_per_kg).toBe('310');

      // Ensure payload built after switching away clears CBM & passes validation cleanly
      const payload = buildImportShippingPayload(parsedStateFinal);
      expect(payload.unit_cbm).toBeUndefined();
      expect(payload.carton_cbm).toBeUndefined();
      expect(payload.dim_length_cm).toBeUndefined();
      const validation = validateImporterProductConfig(payload, { requireAtLeastOneShippingMode: true });
      expect(validation.valid).toBe(true);
    });
  });

  describe('ProductDetailsPage Smart Import Shipping', () => {
    it('displays Per Carton unit price, enforces MOQ cartons, preselects cheapest Sea option, and updates freight/callbacks on Air switch', () => {
      const onAddToCart = vi.fn();
      const onBuyNow = vi.fn();

      render(
        <ProductDetailsPage
          productId={cartonImporterProduct.id}
          allProducts={[cartonImporterProduct]}
          onAddToCart={onAddToCart}
          onBuyNow={onBuyNow}
          onToggleWishlist={vi.fn()}
          wishlistIds={[]}
          onNavigatePage={vi.fn()}
          onShowToast={vi.fn()}
        />
      );

      // Per Carton price suffix
      expect(screen.getByText('৳15,000')).toBeTruthy();
      expect(screen.getByText('/ Carton (10 pcs)')).toBeTruthy();

      // MOQ enforcement: starts at 2 cartons, decrease button disabled
      const decBtn = screen.getByRole('button', { name: 'Decrease quantity' }) as HTMLButtonElement;
      expect(decBtn.disabled).toBe(true);
      expect(screen.getByText('Min 2 cartons')).toBeTruthy();

      // Smart shipping card displays Sea (৳9,600) as cheapest default vs Air (৳16,000)
      const card = screen.getByTestId('pdp-import-shipping-card');
      expect(within(card).getByText('Origin: China')).toBeTruthy();
      expect(within(card).getByText('2 Cartons (20 pcs)')).toBeTruthy();
      expect(within(card).getByText('Total Pieces (2 Cartons):')).toBeTruthy();
      expect(within(card).getByText('20 pcs')).toBeTruthy();
      expect(within(card).getByText('20 KG')).toBeTruthy();
      expect(within(card).getByText('0.4 CBM')).toBeTruthy();

      const seaOpt = screen.getByTestId('pdp-shipping-option-sea');
      const airOpt = screen.getByTestId('pdp-shipping-option-air');
      expect(within(seaOpt).getByText('Cheapest')).toBeTruthy();
      expect(within(seaOpt).getByText('৳9,600')).toBeTruthy();
      expect(within(airOpt).getByText('৳16,000')).toBeTruthy();

      // Default Estimated Total: 2 * 15,000 (30,000) + Sea 9,600 = 39,600
      expect(within(card).getByText('৳39,600')).toBeTruthy();

      // Switch to Air Shipping -> 30,000 + 16,000 = 46,000
      fireEvent.click(airOpt);
      expect(within(card).getByText('৳46,000')).toBeTruthy();

      // Add to Cart & Pay Advance pass selectedShippingMethod: 'air'
      fireEvent.click(screen.getByRole('button', { name: /Add to Cart/i }));
      expect(onAddToCart).toHaveBeenCalledWith(cartonImporterProduct, 2, {
        selectedShippingMethod: 'air',
      });

      fireEvent.click(screen.getByRole('button', { name: /Pay Advance/i }));
      expect(onBuyNow).toHaveBeenCalledWith(cartonImporterProduct, 2, {
        selectedShippingMethod: 'air',
      });
    });
  });

  describe('CheckoutPage Smart Import Shipping', () => {
    it('shows carton pieces/weight/CBM, switches Air/Sea dynamically without double-counting BD delivery, and keeps totals accurate', async () => {
      const cart: CartItem[] = [
        {
          product: cartonImporterProduct,
          quantity: 2,
          selectedShippingMethod: 'sea',
        },
      ];

      render(
        <CheckoutPage
          cart={cart}
          onClearCart={vi.fn()}
          onNavigatePage={vi.fn()}
          onShowToast={vi.fn()}
        />
      );

      // Product & carton specs
      expect(screen.getByText('Per Carton (10 pcs/carton)')).toBeTruthy();
      expect(screen.getByText('Total Pieces: 20 pcs')).toBeTruthy();

      // Wait for server delivery settings fetch (Dhaka base = 100, extra/kg = 30 -> 20 KG => 100 + 19*30 = 670 BD delivery)
      await waitFor(() => {
        expect(screen.getByTestId('checkout-products-subtotal').textContent).toBe('৳30,000');
        expect(screen.getByTestId('checkout-import-shipping-cost').textContent).toBe('৳9,600');
        // Grand Total = 30,000 + 9,600 + 670 = 40,270
        expect(screen.getByTestId('checkout-grand-total').textContent).toBe('৳40,270');
      });

      // Switch shipping method on Checkout from Sea (9,600) to Air (16,000)
      fireEvent.click(screen.getByTestId(`checkout-shipping-toggle-${cartonImporterProduct.id}-air`));

      await waitFor(() => {
        expect(screen.getByTestId('checkout-products-subtotal').textContent).toBe('৳30,000');
        expect(screen.getByTestId('checkout-import-shipping-cost').textContent).toBe('৳16,000');
        // Grand Total = 30,000 + 16,000 + 670 = 46,670
        expect(screen.getByTestId('checkout-grand-total').textContent).toBe('৳46,670');
      });
    });
  });

  describe('InvoiceView Import Snapshot & Retail Isolation', () => {
    it('renders immutable import shipping snapshot (showing only the selected calculation method) and itemized payment summary', () => {
      render(
        <InvoiceView
          order={{
            id: '#AR55443322',
            created_at: '2026-11-30T10:00:00.000Z',
            buyer_name: 'Nadia Rahman',
            buyer_phone: '01711223344',
            delivery_address: 'House 8, Road 12, Banani',
            district: 'Dhaka',
            seller_name: 'Global Bridge Imports',
            order_segment: 'import',
            payment_method: 'bKash Advance',
            trx_id: 'TRX998877',
            status: 'confirmed',
            subtotal: 30000,
            total_product_price: 30000,
            total_import_shipping_cost: 9600,
            total_bd_delivery_charge: 660,
            base_delivery_charge: 100,
            extra_weight_charge: 560,
            final_delivery_charge: 660,
            total_weight_kg: 20,
            grand_total: 40260,
            items: [
              {
                product_id: 'prod_imp_smart_1',
                title: 'Industrial Ultrasonic Cleaner Carton',
                sku: 'AR-IMP-100',
                quantity: 2,
                ordered_quantity: 2,
                price: 15000,
                origin_country: 'China',
                packaging_type: 'per_carton',
                pieces_per_carton_snapshot: 10,
                total_pieces: 20,
                total_weight_snapshot: 20,
                total_cbm_snapshot: 0.4,
                selected_shipping_method: 'sea',
                selected_calculation_method: 'cbm',
                shipping_rate_snapshot: 24000,
                shipping_fixed_cost_snapshot: 0,
                import_shipping_cost: 9600,
              },
            ],
          }}
          onNavigatePage={() => {}}
        />
      );

      const importSection = screen.getByTestId('invoice-import-shipping-section');
      expect(importSection).toBeTruthy();

      const itemCard = screen.getByTestId('invoice-import-item-0');
      expect(itemCard.textContent).toContain('Sea Shipping');
      expect(itemCard.textContent).toContain('China · Per Carton');
      expect(itemCard.textContent).toContain('2 Cartons (20 pcs)');
      expect(itemCard.textContent).toContain('20 KG · 0.4 CBM');
      expect(itemCard.textContent).toContain('CBM Based · Rate ৳24,000/CBM');
      // Strictly only selected calculation method is shown
      expect(itemCard.textContent).not.toContain('KG Based');
      expect(itemCard.textContent).not.toContain('Fixed Shipping Cost');

      // Payment summary breakdown
      expect(screen.getByText('Total Product Price')).toBeTruthy();
      expect(screen.getByTestId('invoice-import-shipping-total').textContent).toBe('৳9,600');
      expect(screen.getByText('BD Delivery Charge')).toBeTruthy();
      expect(screen.getByText('৳40,260')).toBeTruthy();
    });

    it('never renders import shipping section for standard Retail orders', () => {
      render(
        <InvoiceView
          order={{
            id: '#AR11223344',
            created_at: '2026-11-30T10:00:00.000Z',
            buyer_name: 'Karim Ahmed',
            buyer_phone: '01712345678',
            delivery_address: 'House 12, Dhanmondi',
            district: 'Dhaka',
            seller_name: 'AR Retail Store',
            order_segment: 'retail',
            payment_method: 'Cash on Delivery',
            status: 'pending',
            subtotal: 2000,
            final_delivery_charge: 100,
            grand_total: 2100,
            items: [
              {
                product_id: 'prod_ret_1',
                title: 'Cotton T-Shirt',
                quantity: 1,
                price: 2000,
              },
            ],
          }}
          onNavigatePage={() => {}}
        />
      );

      expect(screen.queryByTestId('invoice-import-shipping-section')).toBeNull();
      expect(screen.queryByTestId('invoice-import-shipping-total')).toBeNull();
    });
  });
});
