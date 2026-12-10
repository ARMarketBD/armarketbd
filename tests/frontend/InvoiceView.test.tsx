// @vitest-environment jsdom
/// <reference types="vitest" />
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { InvoiceView } from '../../src/components/InvoiceView';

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

describe('InvoiceView Order Items Color & Size Rendering', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          json: () => Promise.resolve({}),
        })
      )
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const baseOrder = {
    id: '#AR90817263',
    created_at: '2026-11-20T10:00:00.000Z',
    buyer_name: 'Karim Ahmed',
    buyer_phone: '01712345678',
    buyer_email: 'karim@example.com',
    delivery_address: 'House 12, Road 4, Dhanmondi',
    district: 'Dhaka',
    seller_name: 'AR Official Store',
    order_segment: 'retail',
    payment_method: 'Cash on Delivery',
    status: 'pending',
    subtotal: 2500,
    final_delivery_charge: 100,
    grand_total: 2600,
  };

  it('displays Color swatch + Color name AND Size when both are selected', () => {
    render(
      <InvoiceView
        order={{
          ...baseOrder,
          items: [
            {
              product_id: 'prod_both',
              title: 'Premium Linen Panjabi',
              sku: 'AR-PAN-01',
              quantity: 1,
              price: 2500,
              selected_color: 'Pearl White',
              selected_color_hex: '#F8FAFC',
              selected_size: 'M',
            },
          ],
        }}
        onNavigatePage={() => {}}
      />
    );

    const itemInfo = screen.getByTestId('invoice-item-info');
    expect(itemInfo.textContent).toContain('Premium Linen Panjabi');
    expect(itemInfo.textContent).toContain('SKU: AR-PAN-01');
    expect(itemInfo.textContent).not.toContain('Color:');
    expect(itemInfo.textContent).not.toContain('Size:');

    const attrRow = screen.getByTestId('invoice-item-attributes');
    expect(itemInfo.contains(attrRow)).toBe(false);
    const colorBlock = within(attrRow).getByTestId('invoice-item-color');
    const swatch = within(attrRow).getByTestId('invoice-item-color-swatch');
    const sizeBlock = within(attrRow).getByTestId('invoice-item-size');

    expect(colorBlock.textContent).toContain('Color:');
    expect(colorBlock.textContent).toContain('Pearl White');
    expect((swatch as HTMLElement).style.backgroundColor).toBe('rgb(248, 250, 252)');
    expect((swatch as HTMLElement).style.border).toContain('1px solid');
    expect(sizeBlock.textContent).toContain('Size:');
    expect(sizeBlock.textContent).toContain('M');
  });

  it('displays ONLY Color swatch + Color name when only Color is selected', () => {
    render(
      <InvoiceView
        order={{
          ...baseOrder,
          items: [
            {
              product_id: 'prod_color_only',
              title: 'Leather Crossbody Bag',
              sku: 'AR-BAG-02',
              quantity: 2,
              price: 1250,
              selected_color: 'Emerald Teal',
            },
          ],
        }}
        onNavigatePage={() => {}}
      />
    );

    const colorBlock = screen.getByTestId('invoice-item-color');
    const swatch = screen.getByTestId('invoice-item-color-swatch');

    expect(colorBlock.textContent).toContain('Color:');
    expect(colorBlock.textContent).toContain('Emerald Teal');
    expect((swatch as HTMLElement).style.backgroundColor).toBe('rgb(0, 128, 128)');
    expect(screen.queryByTestId('invoice-item-size')).toBeNull();
  });

  it('displays ONLY Size when only Size is selected (without Color swatch)', () => {
    render(
      <InvoiceView
        order={{
          ...baseOrder,
          items: [
            {
              product_id: 'prod_size_only',
              title: 'Running Sneakers',
              sku: 'AR-SHOE-03',
              quantity: 1,
              price: 2500,
              selected_size: '42',
            },
          ],
        }}
        onNavigatePage={() => {}}
      />
    );

    const sizeBlock = screen.getByTestId('invoice-item-size');
    expect(sizeBlock.textContent).toContain('Size:');
    expect(sizeBlock.textContent).toContain('42');
    expect(screen.queryByTestId('invoice-item-color')).toBeNull();
    expect(screen.queryByTestId('invoice-item-color-swatch')).toBeNull();
  });

  it('hides Color and Size completely when neither is present or values are whitespace', () => {
    render(
      <InvoiceView
        order={{
          ...baseOrder,
          items: [
            {
              product_id: 'prod_none',
              title: 'Wireless Charging Pad',
              sku: 'AR-TECH-04',
              quantity: 1,
              price: 2500,
              selected_color: '   ',
              selected_size: '',
            },
          ],
        }}
        onNavigatePage={() => {}}
      />
    );

    expect(screen.getByText('Wireless Charging Pad')).toBeTruthy();
    expect(screen.getByText(/SKU:\s*AR-TECH-04/i)).toBeTruthy();
    expect(screen.queryByTestId('invoice-item-attributes')).toBeNull();
    expect(screen.queryByTestId('invoice-item-color')).toBeNull();
    expect(screen.queryByTestId('invoice-item-size')).toBeNull();
  });

  it('resolves custom hex swatch from product colors when falling back to order.cart', () => {
    render(
      <InvoiceView
        order={{
          ...baseOrder,
          items: [],
          cart: [
            {
              quantity: 1,
              selectedColor: 'Sunset Coral',
              selectedSize: 'L',
              product: {
                id: 'prod_cart_custom',
                title: 'Custom Polo Tee',
                price: 950,
                sku: 'AR-POLO-05',
                colors: [{ name: 'Sunset Coral', hex: '#FF5E4D' }],
              },
            },
          ],
        }}
        onNavigatePage={() => {}}
      />
    );

    const colorBlock = screen.getByTestId('invoice-item-color');
    const swatch = screen.getByTestId('invoice-item-color-swatch');
    const sizeBlock = screen.getByTestId('invoice-item-size');

    expect(colorBlock.textContent).toContain('Sunset Coral');
    expect((swatch as HTMLElement).style.backgroundColor).toBe('rgb(255, 94, 77)');
    expect(sizeBlock.textContent).toContain('L');
  });

  it('sanitizes oklch, oklab, and color-mix colors during PDF Download html2canvas onclone', async () => {
    const saveMock = vi.fn();
    vi.mocked(jsPDF).mockImplementation(function () {
      return {
        internal: {
          pageSize: {
            getWidth: () => 148,
            getHeight: () => 210,
          },
        },
        getImageProperties: () => ({ width: 850, height: 1100 }),
        addImage: vi.fn(),
        save: saveMock,
      } as any;
    });

    vi.mocked(html2canvas).mockImplementation(async (el, options: any) => {
      const clonedDoc = document.implementation.createHTMLDocument('invoice-pdf-clone');
      const styleEl = clonedDoc.createElement('style');
      styleEl.textContent =
        ':root { --color-slate-200: oklch(0.929 0.013 255.508); } .invoice-card { border-top-color: oklch(0.85 0.05 240); box-shadow: 0 1px 2px oklch(0 0 0 / 0.05); }';
      clonedDoc.head.appendChild(styleEl);

      const clonedTarget = el.cloneNode(true) as HTMLElement;
      clonedTarget.setAttribute(
        'style',
        'border-top-color: oklch(0.85 0.05 240); background-color: color-mix(in oklab, oklch(0.6 0.1 180) 20%, transparent);'
      );
      clonedDoc.body.appendChild(clonedTarget);

      options?.onclone?.(clonedDoc, clonedTarget);

      expect(styleEl.textContent || '').not.toMatch(/oklch|oklab|color-mix/i);
      expect(clonedTarget.getAttribute('style') || '').not.toMatch(/oklch|oklab|color-mix/i);

      return {
        toDataURL: () => 'data:image/jpeg;base64,fake',
      } as any;
    });

    render(
      <InvoiceView
        order={{
          ...baseOrder,
          items: [
            {
              product_id: 'prod_pdf',
              title: 'Export Test Item',
              quantity: 1,
              price: 2500,
            },
          ],
        }}
        onNavigatePage={() => {}}
      />
    );

    const downloadBtn = screen.getByRole('button', { name: /PDF Download/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(saveMock).toHaveBeenCalledWith('AR_MARKET_BD_Invoice_AR90817263.pdf');
    });
  });
});
