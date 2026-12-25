import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { initializeDatabase, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { sellerRouter } from '../../routes/sellerRoutes';
import { adminRouter } from '../../routes/adminRoutes';
import { handleCheckout, getServerDeliverySettings } from '../../routes/checkoutRoutes';
import { tokenService } from '../../app/Services/tokenService';
import {
  CalculationMethod,
  calculateImportLineMetrics,
  computeCbmFromDimensions,
  validateImporterProductConfig,
} from '../../src/utils/importShipping';
import { deliverySettingsService } from '../../src/services/deliverySettings';

describe('Import Product & Smart Shipping Management System (Backend + Calculation + Checkout)', () => {
  let server: http.Server;
  let baseUrl = '';

  const testPrefix = `imp_test_${Date.now()}`;
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdUserIds: string[] = [];
  let platformSettingsBackup: string | null = null;
  let platformSettingsExisted = false;

  let importerSellerId = '';
  let importerSellerToken = '';
  let adminToken = '';
  let buyerId = '';
  let buyerToken = '';

  beforeAll(async () => {
    await initializeDatabase();

    const settingsFile = PLATFORM_SETTINGS_FILE;
    if (fs.existsSync(settingsFile)) {
      platformSettingsExisted = true;
      platformSettingsBackup = fs.readFileSync(settingsFile, 'utf-8');
    }

    const existingAdmin = db.getAllUsers().find((u) => u.role === 'admin');
    let adminId = existingAdmin?.id || '';
    if (!existingAdmin) {
      const createdAdmin = await db.createUser({
        name: 'Import Test Admin',
        email: `${testPrefix}_admin@test.local`,
        phone: '01700000001',
        password_hash: 'hash',
        role: 'admin',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
      });
      adminId = createdAdmin.id;
      createdUserIds.push(adminId);
    }
    adminToken = tokenService.generateAccessToken({
      userId: adminId,
      email: existingAdmin?.email || `${testPrefix}_admin@test.local`,
      role: 'admin',
    });

    const createdSeller = await db.createUser({
      name: 'Global Import Hub',
      email: `${testPrefix}_seller@test.local`,
      phone: '01700000002',
      password_hash: 'hash',
      role: 'seller',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
      seller_status: 'approved',
      business_type: 'Importer',
      store_name: 'Global Import Hub',
    });
    importerSellerId = createdSeller.id;
    createdUserIds.push(importerSellerId);
    importerSellerToken = tokenService.generateAccessToken({
      userId: importerSellerId,
      email: `${testPrefix}_seller@test.local`,
      role: 'seller',
    });

    const createdBuyer = await db.createUser({
      name: 'Test Importer Buyer',
      email: `${testPrefix}_buyer@test.local`,
      phone: '01712345678',
      password_hash: 'hash',
      role: 'buyer',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
      customer_id: `CUST-${Date.now()}`,
    });
    buyerId = createdBuyer.id;
    createdUserIds.push(buyerId);
    buyerToken = tokenService.generateAccessToken({
      userId: buyerId,
      email: `${testPrefix}_buyer@test.local`,
      role: 'buyer',
    });

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/seller', sellerRouter);
    app.use('/api/admin', adminRouter);
    app.get('/api/delivery-settings', async (_req, res) => {
      res.json({ success: true, settings: await getServerDeliverySettings() });
    });
    app.post('/api/checkout', handleCheckout);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));

    for (const oid of createdOrderIds) {
      try {
        await database.prepare('DELETE FROM orders WHERE id = ?').run(oid);
      } catch {}
    }
    for (const pid of createdProductIds) {
      try {
        await database.prepare('DELETE FROM products WHERE id = ?').run(pid);
      } catch {}
    }
    for (const uid of createdUserIds) {
      try {
        await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
      } catch {}
    }

    const settingsFile = PLATFORM_SETTINGS_FILE;
    if (platformSettingsExisted && platformSettingsBackup !== null) {
      fs.writeFileSync(settingsFile, platformSettingsBackup, 'utf-8');
    } else if (!platformSettingsExisted && fs.existsSync(settingsFile)) {
      fs.unlinkSync(settingsFile);
    }
  });

  describe('1. Calculation Engine: All 9 Air × Sea Combinations, CBM, Carton Packaging & Cheapest Default', () => {
    const methods: CalculationMethod[] = ['kg', 'cbm', 'fixed'];

    it.each(
      methods.flatMap((airM) => methods.map((seaM) => ({ airM, seaM })))
    )('computes accurate shipping for Air=$airM × Sea=$seaM on Per Carton dimensions', ({ airM, seaM }) => {
      // 100cm x 50cm x 40cm = 200,000 cm3 = 0.2 CBM per carton; weight = 12.5 KG per carton; 20 pcs/carton
      const cbm = computeCbmFromDimensions(100, 50, 40);
      expect(cbm).toBe(0.2);

      const prod: any = {
        id: 'calc_combo',
        title: 'Smart Industrial Valve',
        segment: 'import',
        vendor_type: 'Importer',
        price: 15000,
        origin_country: 'China',
        packaging_type: 'per_carton',
        carton_weight: 12.5,
        pieces_per_carton: 20,
        cbm_input_mode: 'dimensions',
        dim_length_cm: 100,
        dim_width_cm: 50,
        dim_height_cm: 40,
        carton_cbm: cbm,
        minimum_order_quantity: 2,
        air_shipping_enabled: true,
        air_calculation_method: airM,
        air_rate_per_kg: airM === 'kg' ? 900 : undefined,
        air_rate_per_cbm: airM === 'cbm' ? 85000 : undefined,
        air_fixed_cost: airM === 'fixed' ? 18000 : undefined,
        sea_shipping_enabled: true,
        sea_calculation_method: seaM,
        sea_rate_per_kg: seaM === 'kg' ? 280 : undefined,
        sea_rate_per_cbm: seaM === 'cbm' ? 24000 : undefined,
        sea_fixed_cost: seaM === 'fixed' ? 7500 : undefined,
      };

      const qty = 3; // 3 cartons = 60 pcs, 37.5 KG, 0.6 CBM
      const expectedAir =
        airM === 'kg' ? 37.5 * 900 : airM === 'cbm' ? 0.6 * 85000 : 18000;
      const expectedSea =
        seaM === 'kg' ? 37.5 * 280 : seaM === 'cbm' ? 0.6 * 24000 : 7500;

      const airRes = calculateImportLineMetrics(prod, qty, 'air');
      expect(airRes.totalPieces).toBe(60);
      expect(airRes.totalWeightKg).toBe(37.5);
      expect(airRes.totalCbm).toBe(0.6);
      expect(airRes.selectedShippingMethod).toBe('air');
      expect(airRes.selectedCalculationMethod).toBe(airM);
      expect(airRes.importShippingCost).toBe(expectedAir);

      const seaRes = calculateImportLineMetrics(prod, qty, 'sea');
      expect(seaRes.selectedShippingMethod).toBe('sea');
      expect(seaRes.selectedCalculationMethod).toBe(seaM);
      expect(seaRes.importShippingCost).toBe(expectedSea);

      // Default selection chooses the cheapest calculated option
      const defaultRes = calculateImportLineMetrics(prod, qty);
      const expectedCheapest = expectedSea <= expectedAir ? 'sea' : 'air';
      expect(defaultRes.selectedShippingMethod).toBe(expectedCheapest);
      expect(defaultRes.importShippingCost).toBe(Math.min(expectedAir, expectedSea));
    });

    it('supports Air-only and Sea-only configurations and picks cheapest when Air < Sea', () => {
      const airOnlyProd = {
        segment: 'import',
        vendor_type: 'Importer',
        origin_country: 'Japan',
        packaging_type: 'per_piece',
        unit_weight: 0.45,
        minimum_order_quantity: 5,
        air_shipping_enabled: true,
        air_calculation_method: 'kg',
        air_rate_per_kg: 1100,
        sea_shipping_enabled: false,
      };
      const mAirOnly = calculateImportLineMetrics(airOnlyProd, 6);
      expect(mAirOnly.quotes).toHaveLength(1);
      expect(mAirOnly.selectedShippingMethod).toBe('air');
      expect(mAirOnly.importShippingCost).toBe(Math.round(6 * 0.45 * 1100 * 100) / 100);

      // Invalid request for Sea when only Air is enabled flags requestedMethodInvalid and stays on Air
      const invalidSeaReq = calculateImportLineMetrics(airOnlyProd, 6, 'sea');
      expect(invalidSeaReq.requestedMethodInvalid).toBe(true);
      expect(invalidSeaReq.selectedShippingMethod).toBe('air');

      // Air cheaper than Sea -> auto-picks Air
      const airCheaperProd = {
        segment: 'import',
        vendor_type: 'Importer',
        origin_country: 'Thailand',
        packaging_type: 'per_piece',
        unit_weight: 1,
        minimum_order_quantity: 1,
        air_shipping_enabled: true,
        air_calculation_method: 'fixed',
        air_fixed_cost: 1200,
        sea_shipping_enabled: true,
        sea_calculation_method: 'fixed',
        sea_fixed_cost: 3500,
      };
      const cheapest = calculateImportLineMetrics(airCheaperProd, 2);
      expect(cheapest.defaultShippingMethod).toBe('air');
      expect(cheapest.selectedShippingMethod).toBe('air');
      expect(cheapest.importShippingCost).toBe(1200);
    });

    it('falls back cleanly to legacy import_cost_bdt for unconfigured legacy DB products', () => {
      const legacyProd = {
        id: 'legacy_imp',
        segment: 'import',
        vendor_type: 'Importer',
        originCountry: 'China',
        price: 2500,
        weight_kg: 2,
        bd_import_cost: 350,
      };
      const metrics = calculateImportLineMetrics(legacyProd, 3);
      expect(metrics.isSmartConfigured).toBe(false);
      expect(metrics.selectedShippingMethod).toBe('legacy');
      expect(metrics.importShippingCost).toBe(1050);
    });

    it('validates & rejects conflicting multi-method payloads, zero/negative weights, and missing CBM', () => {
      const conflicting = validateImporterProductConfig({
        origin_country: 'China',
        packaging_type: 'per_piece',
        unit_weight: 1.2,
        minimum_order_quantity: 5,
        air_shipping_enabled: true,
        air_calculation_method: 'kg',
        air_rate_per_kg: 800,
        air_fixed_cost: 2000, // Conflicting!
      });
      expect(conflicting.valid).toBe(false);
      expect(conflicting.errors.some((e) => e.includes('only one calculation method'))).toBe(true);

      const missingCbm = validateImporterProductConfig({
        origin_country: 'China',
        packaging_type: 'per_carton',
        pieces_per_carton: 12,
        carton_weight: 10,
        minimum_order_quantity: 2,
        sea_shipping_enabled: true,
        sea_calculation_method: 'cbm',
        sea_rate_per_cbm: 22000,
      });
      expect(missingCbm.valid).toBe(false);
      expect(missingCbm.fieldErrors.carton_cbm).toBeTruthy();

      const negativeWeight = validateImporterProductConfig({
        origin_country: 'India',
        packaging_type: 'per_piece',
        unit_weight: -2,
        minimum_order_quantity: 1,
        air_shipping_enabled: true,
        air_calculation_method: 'fixed',
        air_fixed_cost: 500,
      });
      expect(negativeWeight.valid).toBe(false);
      expect(negativeWeight.fieldErrors.unit_weight).toBeTruthy();

      // Switching away from CBM Based (even with partial/incomplete dimensions left over) must NOT require CBM validation and clears stale CBM values
      const switchedFromCbm = validateImporterProductConfig({
        origin_country: 'China',
        packaging_type: 'per_piece',
        unit_weight: 2,
        minimum_order_quantity: 1,
        cbm_input_mode: 'dimensions',
        dim_length_cm: 50,
        dim_width_cm: 0, // Incomplete/partial from earlier CBM attempt
        air_shipping_enabled: true,
        air_calculation_method: 'kg',
        air_rate_per_kg: 750,
        sea_shipping_enabled: true,
        sea_calculation_method: 'fixed',
        sea_fixed_cost: 1200,
      });
      expect(switchedFromCbm.valid).toBe(true);
      expect(switchedFromCbm.normalized.unit_cbm).toBeUndefined();
      expect(switchedFromCbm.normalized.dim_length_cm).toBeUndefined();
    });

    it('calculates mixed cart delivery without double-counting Bangladesh delivery charges', () => {
      const importerItem: any = {
        product: {
          id: 'imp_1',
          title: 'Import Carton Item',
          segment: 'import',
          vendor_type: 'Importer',
          price: 10000,
          seller: { id: 'seller_imp', name: 'Importer Store' },
          origin_country: 'China',
          packaging_type: 'per_carton',
          pieces_per_carton: 10,
          carton_weight: 5,
          carton_cbm: 0.1,
          minimum_order_quantity: 1,
          air_shipping_enabled: true,
          air_calculation_method: 'kg',
          air_rate_per_kg: 700,
          sea_shipping_enabled: true,
          sea_calculation_method: 'cbm',
          sea_rate_per_cbm: 20000,
        },
        quantity: 2, // 10 KG, 0.2 CBM -> Air = 7000, Sea = 4000 (default Sea)
      };

      const retailItem: any = {
        product: {
          id: 'ret_1',
          title: 'Local Retail Item',
          segment: 'retail',
          vendor_type: 'Retailer',
          price: 1200,
          weight_kg: 0.5,
          seller: { id: 'seller_imp', name: 'Importer Store' }, // Same seller group
        },
        quantity: 2, // 1.0 KG
      };

      const summary = deliverySettingsService.calculateCheckoutDelivery(
        [importerItem, retailItem],
        'Dhaka',
        {
          global_extra_per_kg: 30,
          district_base_rates: deliverySettingsService.getSettings().district_base_rates,
          updated_at: new Date().toISOString(),
        }
      );

      // Same seller = 1 shipment group; Base charge 60 applied ONCE!
      // Total weight = 10 + 1 = 11 KG -> Extra = 10 KG * 30 = 300 -> BD delivery = 360
      // Import shipping = Sea (4000) because 4000 < 7000
      expect(summary.shipmentGroups).toHaveLength(1);
      expect(summary.totalBaseCharge).toBe(60);
      expect(summary.totalWeightCharge).toBe(300);
      expect(summary.totalBdDeliveryCharge).toBe(360);
      expect(summary.totalImportShippingCost).toBe(4000);
      expect(summary.finalTotalDeliveryCharge).toBe(4360);
    });
  });

  describe('2. SQLite Trigger Enforcement & Seller/Admin HTTP API Validation', () => {
    it('enforces single-method SQLite CHECK triggers against raw DB writes', async () => {
      const rawId = `${testPrefix}_trigger_test`;
      await expect(async () =>
        await database
          .prepare(
            `INSERT INTO products (
              id, seller_id, seller_name, title, category, vendor_type, price, stock, status,
              air_shipping_enabled, air_calculation_method, air_rate_per_kg, air_fixed_cost
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'kg', 800, 1500)`
          )
          .run(rawId, importerSellerId, 'Global Import Hub', 'Bad Multi Method', 'Electronics', 'Importer', 1000, 10, 'active')
      ).rejects.toThrow();
    });

    it('allows Importer Seller to create Per Carton product via POST /api/seller/products and rejects conflicting rate fields', async () => {
      const badRes = await fetch(`${baseUrl}/api/seller/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${importerSellerToken}`,
        },
        body: JSON.stringify({
          title: 'Invalid Conflict Product',
          category: 'Electronics',
          price: 12000,
          stock: 15,
          origin_country: 'China',
          packaging_type: 'per_carton',
          pieces_per_carton: 10,
          carton_weight: 8,
          minimum_order_quantity: 2,
          air_shipping_enabled: true,
          air_calculation_method: 'kg',
          air_rate_per_kg: 900,
          air_rate_per_cbm: 50000, // Conflict!
        }),
      });
      expect(badRes.status).toBe(400);

      const goodRes = await fetch(`${baseUrl}/api/seller/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${importerSellerToken}`,
        },
        body: JSON.stringify({
          title: 'Shenzhen Carton LED Projector',
          category: 'Electronics',
          description: 'High lumen LED projector sold per carton',
          price: 25000, // Price per carton
          stock: 20, // 20 cartons
          origin_country: 'China',
          packaging_type: 'per_carton',
          pieces_per_carton: 10,
          carton_weight: 10,
          cbm_input_mode: 'dimensions',
          dim_length_cm: 50,
          dim_width_cm: 40,
          dim_height_cm: 50, // 0.1 CBM per carton
          minimum_order_quantity: 2, // 2 cartons = 20 pcs
          air_shipping_enabled: true,
          air_calculation_method: 'kg',
          air_rate_per_kg: 800, // 2 cartons * 10kg * 800 = 16000
          sea_shipping_enabled: true,
          sea_calculation_method: 'cbm',
          sea_rate_per_cbm: 25000, // 2 cartons * 0.1cbm * 25000 = 5000
        }),
      });
      expect(goodRes.status).toBe(201);
      const createdJson = await goodRes.json();
      expect(createdJson.success).toBe(true);
      const prod = createdJson.product;
      createdProductIds.push(prod.id);

      expect(prod.origin_country).toBe('China');
      expect(prod.packaging_type).toBe('per_carton');
      expect(prod.pieces_per_carton).toBe(10);
      expect(prod.carton_weight).toBe(10);
      expect(prod.carton_cbm).toBe(0.1);
      expect(prod.minimum_order_quantity).toBe(2);
      expect(prod.minimum_order_unit).toBe('cartons');
      expect(prod.air_calculation_method).toBe('kg');
      expect(prod.air_rate_per_kg).toBe(800);
      expect(prod.air_rate_per_cbm).toBeUndefined();
      expect(prod.sea_calculation_method).toBe('cbm');
      expect(prod.sea_rate_per_cbm).toBe(25000);
    });

    it('updates delivery settings via PUT /api/admin/delivery-settings and enforces Admin importer validation', async () => {
      const res = await fetch(`${baseUrl}/api/admin/delivery-settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          global_extra_per_kg: 35,
          district_base_rates: deliverySettingsService.getSettings().district_base_rates,
        }),
      });
      expect(res.status).toBe(200);
      const getRes = await fetch(`${baseUrl}/api/delivery-settings`);
      const getJson = await getRes.json();
      expect(getJson.settings.global_extra_per_kg).toBe(35);
    });
  });

  describe('3. Authoritative Checkout Anti-Tampering, Validation & Immutable Order Snapshots', () => {
    it('recalculates tampered totals, blocks partial cartons / sub-MOQ / disabled shipping, and preserves immutable snapshots', async () => {
      // Create an Air=KG, Sea=Fixed importer product in DB
      const prod = await db.createProduct({
        seller_id: importerSellerId,
        seller_name: 'Global Import Hub',
        title: 'Air/Sea Snapshot Coffee Machine',
        description: 'Commercial espresso machines per carton',
        category: 'Appliances',
        vendor_type: 'Importer',
        price: 18000,
        stock: 15,
        status: 'active',
        origin_country: 'Italy',
        country_source: 'Italy',
        packaging_type: 'per_carton',
        pieces_per_carton: 4,
        carton_weight: 12,
        weight_kg: 12,
        carton_cbm: 0.15,
        cbm_input_mode: 'direct',
        minimum_order_quantity: 2,
        minimum_order_unit: 'cartons',
        moq: 2,
        air_shipping_enabled: true,
        air_calculation_method: 'kg',
        air_rate_per_kg: 1000,
        sea_shipping_enabled: true,
        sea_calculation_method: 'fixed',
        sea_fixed_cost: 6500,
      });
      createdProductIds.push(prod.id);

      // Reset global_extra_per_kg to 30 for clean math
      await fetch(`${baseUrl}/api/admin/delivery-settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          global_extra_per_kg: 30,
          district_base_rates: deliverySettingsService.getSettings().district_base_rates,
        }),
      });

      // 1. Reject partial carton quantity (2.5)
      const fractionalRes = await fetch(`${baseUrl}/api/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${buyerToken}`,
        },
        body: JSON.stringify({
          buyer_name: 'Test Importer Buyer',
          buyer_phone: '01712345678',
          delivery_address: 'House 12, Road 4, Dhanmondi',
          selectedDistrict: 'Dhaka',
          payment_method: 'bKash Direct',
          sender_number: '01712345678',
          transaction_id: 'TRXPARTIAL1',
          items: [{ product_id: prod.id, quantity: 2.5, selected_shipping_method: 'sea' }],
        }),
      });
      expect(fractionalRes.status).toBe(400);

      // 2. Reject quantity below MOQ (1 carton when MOQ is 2)
      const subMoqRes = await fetch(`${baseUrl}/api/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${buyerToken}`,
        },
        body: JSON.stringify({
          buyer_name: 'Test Importer Buyer',
          buyer_phone: '01712345678',
          delivery_address: 'House 12, Road 4, Dhanmondi',
          selectedDistrict: 'Dhaka',
          payment_method: 'bKash Direct',
          sender_number: '01712345678',
          transaction_id: 'TRXMOQFAIL1',
          items: [{ product_id: prod.id, quantity: 1, selected_shipping_method: 'sea' }],
        }),
      });
      expect(subMoqRes.status).toBe(400);
      const subMoqJson = await subMoqRes.json();
      expect(subMoqJson.code).toBe('MOQ_NOT_MET');

      // 3. Submit valid order with 3 cartons via Air Shipping while attempting to spoof price/shipping/grandTotal!
      // Expected Authoritative Math:
      // Products: 3 cartons * 18,000 = 54,000 (12 total pieces)
      // Weight: 3 cartons * 12kg = 36 KG
      // Air (KG Based): 36 * 1000 = 36,000
      // BD Delivery (Dhaka=60 base, extra=(36-1)*30=1050): 1110
      // Grand Total: 54,000 + 36,000 + 1,110 = 91,110
      const checkoutRes = await fetch(`${baseUrl}/api/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${buyerToken}`,
        },
        body: JSON.stringify({
          idempotency_key: `chk_${testPrefix}_1`,
          buyer_name: 'Test Importer Buyer',
          buyer_phone: '01712345678',
          delivery_address: 'House 12, Road 4, Dhanmondi',
          selectedDistrict: 'Dhaka',
          payment_method: 'bKash Direct',
          paymentChoice: 'advance',
          sender_number: '01712345678',
          transaction_id: `TRX${Date.now()}`,
          // Tampered client figures (must be ignored by server!):
          subtotal: 100,
          grandTotal: 150,
          import_cost: 0,
          final_delivery_charge: 1,
          items: [
            {
              product_id: prod.id,
              quantity: 3,
              price: 10, // Tampered price
              selected_shipping_method: 'air',
            },
          ],
        }),
      });

      expect(checkoutRes.status).toBe(200);
      const checkoutJson = await checkoutRes.json();
      expect(checkoutJson.success).toBe(true);
      const order = checkoutJson.order;
      createdOrderIds.push(order.id);

      expect(order.total_product_price).toBe(54000);
      expect(order.total_import_shipping_cost).toBe(36000);
      expect(order.total_bd_delivery_charge).toBe(1110);
      expect(order.grand_total).toBe(91110);
      expect(order.total_amount).toBe(91110);

      // Snapshot fields verification
      const snapItem = order.items[0];
      expect(snapItem.origin_country).toBe('Italy');
      expect(snapItem.packaging_type).toBe('per_carton');
      expect(snapItem.ordered_quantity).toBe(3);
      expect(snapItem.total_pieces).toBe(12);
      expect(snapItem.total_weight_snapshot).toBe(36);
      expect(snapItem.total_cbm_snapshot).toBe(0.45);
      expect(snapItem.selected_shipping_method).toBe('air');
      expect(snapItem.selected_calculation_method).toBe('kg');
      expect(snapItem.shipping_rate_snapshot).toBe(1000);
      expect(snapItem.import_shipping_cost).toBe(36000);

      // 4. Seller updates product price & switches shipping rates AFTER order placement -> Order snapshot stays immutable!
      await fetch(`${baseUrl}/api/seller/products/${prod.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${importerSellerToken}`,
        },
        body: JSON.stringify({
          price: 99000,
          origin_country: 'Germany',
          packaging_type: 'per_carton',
          pieces_per_carton: 8,
          carton_weight: 20,
          minimum_order_quantity: 5,
          air_shipping_enabled: false,
          sea_shipping_enabled: true,
          sea_calculation_method: 'fixed',
          sea_fixed_cost: 9500,
        }),
      });

      const persistedOrder = db.getAllOrders().find((o) => o.id === order.id)!;
      expect(persistedOrder.total_product_price).toBe(54000);
      expect(persistedOrder.total_import_shipping_cost).toBe(36000);
      expect(persistedOrder.grand_total).toBe(91110);
      expect(persistedOrder.items[0].origin_country).toBe('Italy');
      expect(persistedOrder.items[0].selected_shipping_method).toBe('air');
      expect(persistedOrder.items[0].shipping_rate_snapshot).toBe(1000);
      expect(persistedOrder.items[0].total_pieces).toBe(12);
    });
  });
});
