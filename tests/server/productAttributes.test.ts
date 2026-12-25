import { describe, it, expect } from 'vitest';
import { db } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { getCartVariantKey, getCartItemMatchKey } from '../../src/utils/productAttributes';

describe('Product Attributes Persistence, Cart Variants & Order Variants', () => {
  it('persists attributes_enabled, colors_json, and sizes_json in SQLite and reloads cleanly', async () => {
    const created = await db.createProduct({
      seller_id: 'sel_attr_test',
      seller_name: 'Attr Store',
      title: `Attr Shirt ${Date.now()}`,
      description: 'Premium cotton shirt',
      category: 'Fashion',
      vendor_type: 'Retailer',
      price: 1200,
      stock: 40,
      status: 'active',
      sku: `SKU-ATTR-${Date.now()}`,
      attributes_enabled: true,
      colors: [
        { name: 'Emerald Teal', hex: '#008080' },
        { name: 'Crimson Red', hex: '#DC2626' },
      ],
      sizes: ['M', 'L', 'XL'],
    });

    expect(created.attributes_enabled).toBe(true);
    expect(created.colors).toHaveLength(2);
    expect(created.sizes).toEqual(['M', 'L', 'XL']);

    const row: any = await database
      .prepare('SELECT attributes_enabled, colors_json, sizes_json FROM products WHERE id = ?')
      .get(created.id);
    expect(row).toBeDefined();
    expect(Number(row.attributes_enabled)).toBe(1);
    expect(JSON.parse(row.colors_json)).toEqual([
      { name: 'Emerald Teal', hex: '#008080' },
      { name: 'Crimson Red', hex: '#DC2626' },
    ]);
    expect(JSON.parse(row.sizes_json)).toEqual(['M', 'L', 'XL']);

    // Updating to Size-only clears colors while keeping attributes_enabled = true
    const updated = await db.updateProduct(created.id, {
      attributes_enabled: true,
      colors: [],
      sizes: ['42'],
    });
    expect(updated?.colors).toEqual([]);
    expect(updated?.sizes).toEqual(['42']);
  });

  it('creates distinct cart variant keys per Color and Size combination', () => {
    const keyA = getCartVariantKey('prod_1', 'Red', 'M');
    const keyB = getCartVariantKey('prod_1', 'Red', 'L');
    const keyC = getCartVariantKey('prod_1', 'Blue', 'M');
    const keyPlain = getCartVariantKey('prod_1');

    expect(new Set([keyA, keyB, keyC, keyPlain]).size).toBe(4);
    expect(
      getCartItemMatchKey({
        product: { id: 'prod_1' } as any,
        selectedColor: 'Red',
        selectedSize: 'M',
      })
    ).toBe(keyA);
  });

  it('preserves selected_color and selected_size in orders and does not false-positive duplicate different variants', async () => {
    const prod = await db.createProduct({
      seller_id: 'sel_attr_order',
      seller_name: 'Order Attr Store',
      title: `Variant Hoodie ${Date.now()}`,
      description: 'Fleece hoodie with attributes',
      category: 'Fashion',
      vendor_type: 'Retailer',
      price: 1500,
      stock: 10,
      status: 'active',
      sku: `SKU-VAR-${Date.now()}`,
      attributes_enabled: true,
      colors: [
        { name: 'Black', hex: '#0F172A' },
        { name: 'Teal', hex: '#008080' },
      ],
      sizes: ['M', 'L'],
    });

    const first = await db.createOrderWithInventoryStrict({
      buyer_id: 'buyer_var_test',
      buyer_name: 'Buyer One',
      buyer_phone: '01711112222',
      buyer_address: 'Dhaka',
      buyer_district: 'Dhaka',
      total_amount: 1500,
      items: [
        {
          product_id: prod.id,
          seller_id: prod.seller_id,
          title: prod.title,
          quantity: 1,
          price: 1500,
          selected_color: 'Black',
          selected_size: 'M',
        },
      ],
    });

    expect(first.duplicatePrevented).toBe(false);
    expect(first.order.items[0].selected_color).toBe('Black');
    expect(first.order.items[0].selected_size).toBe('M');

    // Second immediate order with a DIFFERENT Color/Size must create a new order, not be treated as duplicate
    const second = await db.createOrderWithInventoryStrict({
      buyer_id: 'buyer_var_test',
      buyer_name: 'Buyer One',
      buyer_phone: '01711112222',
      buyer_address: 'Dhaka',
      buyer_district: 'Dhaka',
      total_amount: 1500,
      items: [
        {
          product_id: prod.id,
          seller_id: prod.seller_id,
          title: prod.title,
          quantity: 1,
          price: 1500,
          selected_color: 'Teal',
          selected_size: 'L',
        },
      ],
    });

    expect(second.duplicatePrevented).toBe(false);
    expect(second.order.id).not.toBe(first.order.id);
    expect(second.order.items[0].selected_color).toBe('Teal');
    expect(second.order.items[0].selected_size).toBe('L');

    // Stock decremented by 2 total
    const afterProd = db.getAllProducts().find((p) => p.id === prod.id);
    expect(afterProd?.stock).toBe(8);
  });

  it('persists and reloads 28+ colors and 28+ sizes without dropping any options', async () => {
    const colors28 = Array.from({ length: 28 }, (_, i) => ({
      name: `Palette ${i + 1}`,
      hex: `#${String((i * 3 + 10) % 90 + 10)}5580`,
    }));
    const sizes28 = Array.from({ length: 28 }, (_, i) => `Size-${i + 1}`);

    const created = await db.createProduct({
      seller_id: 'sel_many_attr',
      seller_name: 'Many Attr Store',
      title: `Many Attr Product ${Date.now()}`,
      description: 'Lots of variants',
      category: 'Fashion',
      vendor_type: 'Retailer',
      price: 900,
      stock: 50,
      status: 'active',
      sku: `SKU-MANY-${Date.now()}`,
      attributes_enabled: true,
      colors: colors28,
      sizes: sizes28,
    });

    expect(created.colors).toHaveLength(28);
    expect(created.sizes).toHaveLength(28);

    const reloaded = db.getAllProducts().find((p) => p.id === created.id);
    expect(reloaded?.colors).toHaveLength(28);
    expect(reloaded?.sizes).toHaveLength(28);
  });
});
