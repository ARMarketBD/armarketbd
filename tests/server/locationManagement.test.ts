import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import { initializeDatabase, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { adminRouter } from '../../routes/adminRoutes';
import { handleCheckout, getServerDeliverySettings } from '../../routes/checkoutRoutes';
import { ensureLocationsSeeded, locationService } from '../../app/Services/locationService';
import { tokenService } from '../../app/Services/tokenService';
import { INITIAL_DISTRICTS } from '../../src/services/deliverySettings';

describe('Central Location Management System (Backend APIs, Sync, RBAC & Checkout)', () => {
  let server: http.Server;
  let baseUrl = '';

  const testPrefix = `loc_test_${Date.now()}`;
  const createdCountryIds: string[] = [];
  const createdDistrictIds: string[] = [];
  const createdThanaIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdOrderIds: string[] = [];
  const createdUserIds: string[] = [];

  let platformSettingsBackup: string | null = null;
  let platformSettingsExisted = false;

  let superAdminToken = '';
  let restrictedEmployeeToken = '';
  let countryEmployeeToken = '';
  let buyerId = '';
  let buyerToken = '';
  let sellerId = '';
  let testProductId = '';

  beforeAll(async () => {
    await initializeDatabase();
    await ensureLocationsSeeded();

    const settingsFile = PLATFORM_SETTINGS_FILE;
    if (fs.existsSync(settingsFile)) {
      platformSettingsExisted = true;
      platformSettingsBackup = fs.readFileSync(settingsFile, 'utf-8');
    }

    const superAdmin = await db.createUser({
      name: 'Loc Super Admin',
      email: `${testPrefix}_super@test.local`,
      phone: '01700001001',
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(superAdmin.id);
    superAdminToken = tokenService.generateAccessToken({
      userId: superAdmin.id,
      email: superAdmin.email,
      role: 'admin',
    });

    const restrictedEmp = await db.createUser({
      name: 'Loc Restricted Staff',
      email: `${testPrefix}_emp_none@test.local`,
      phone: '01700001002',
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['order-management'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(restrictedEmp.id);
    restrictedEmployeeToken = tokenService.generateAccessToken({
      userId: restrictedEmp.id,
      email: restrictedEmp.email,
      role: 'admin',
    });

    const countryEmp = await db.createUser({
      name: 'Loc Country Staff',
      email: `${testPrefix}_emp_country@test.local`,
      phone: '01700001003',
      password_hash: 'hash',
      role: 'admin',
      admin_type: 'employee',
      permissions: ['location:countries'],
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
    });
    createdUserIds.push(countryEmp.id);
    countryEmployeeToken = tokenService.generateAccessToken({
      userId: countryEmp.id,
      email: countryEmp.email,
      role: 'admin',
    });

    const seller = await db.createUser({
      name: 'Loc Test Seller',
      email: `${testPrefix}_seller@test.local`,
      phone: '01700001004',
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
      business_type: 'Retailer',
      store_name: 'Loc Test Store',
    });
    sellerId = seller.id;
    createdUserIds.push(sellerId);

    const buyer = await db.createUser({
      name: 'Loc Test Buyer',
      email: `${testPrefix}_buyer@test.local`,
      phone: '01712345679',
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
      customer_id: `CUST-LOC-${Date.now()}`,
    });
    buyerId = buyer.id;
    createdUserIds.push(buyerId);
    buyerToken = tokenService.generateAccessToken({
      userId: buyerId,
      email: buyer.email,
      role: 'buyer',
    });

    const createdProd = await db.createProduct({
      seller_id: sellerId,
      seller_name: 'Loc Test Store',
      title: 'Central Location Test Shirt',
      description: 'Test product for central location checkout verification.',
      category: 'Fashion',
      price: 1000,
      stock: 50,
      weight_kg: 1.0,
      vendor_type: 'Retailer',
      status: 'active',
    });
    testProductId = createdProd.id;
    createdProductIds.push(testProductId);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/admin', adminRouter);
    app.get('/api/locations/public', async (_req, res) => {
      res.json({ success: true, ...await locationService.getPublicLocationsPayload() });
    });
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
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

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
    for (const tid of createdThanaIds) {
      try {
        await database.prepare('DELETE FROM thanas WHERE id = ?').run(tid);
      } catch {}
    }
    for (const did of createdDistrictIds) {
      try {
        await database.prepare('DELETE FROM districts WHERE id = ?').run(did);
      } catch {}
    }
    for (const cid of createdCountryIds) {
      try {
        await database.prepare('DELETE FROM countries WHERE id = ?').run(cid);
      } catch {}
    }
    for (const uid of createdUserIds) {
      try {
        await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
      } catch {}
    }

    // Ensure default display settings are restored cleanly
    try {
      await locationService.updateDisplaySettings([
        { page_key: 'shop', show_country: true, show_district: true, show_thana: false },
        { page_key: 'retail', show_country: true, show_district: true, show_thana: false },
        { page_key: 'wholesale', show_country: true, show_district: true, show_thana: false },
        { page_key: 'import', show_country: true, show_district: true, show_thana: false },
        { page_key: 'sellers', show_country: true, show_district: true, show_thana: false },
        { page_key: 'checkout', show_country: false, show_district: true, show_thana: true },
        { page_key: 'importer_form', show_country: true, show_district: false, show_thana: false },
      ]);
    } catch {}

    const settingsFile = PLATFORM_SETTINGS_FILE;
    if (platformSettingsExisted && platformSettingsBackup !== null) {
      fs.writeFileSync(settingsFile, platformSettingsBackup, 'utf-8');
    } else if (!platformSettingsExisted && fs.existsSync(settingsFile)) {
      fs.unlinkSync(settingsFile);
    }
  });

  it('seeds all 64 original Bangladesh districts, international countries, and 7 display setting rows', async () => {
    const res = await fetch(`${baseUrl}/api/locations/public`);
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.success).toBe(true);
    const bdCountry = data.countries.find((c: any) => c.id === 'bd' || c.code === 'BD');
    expect(bdCountry).toBeTruthy();
    expect(bdCountry.name).toBe('Bangladesh');

    const chinaCountry = data.countries.find((c: any) => c.name === 'China');
    expect(chinaCountry).toBeTruthy();

    // All original 64 BD district IDs must exist cleanly
    const bdDistIds = new Set(data.bdDistricts.map((d: any) => d.id));
    for (const orig of INITIAL_DISTRICTS) {
      expect(bdDistIds.has(orig.id)).toBe(true);
    }

    expect(Object.keys(data.thanasByDistrictId.dhaka ? { ok: true } : {}).length).toBeGreaterThan(0);
    expect(data.thanasByDistrictId.dhaka.length).toBeGreaterThan(5);
    expect(data.displaySettings.checkout.show_country).toBe(false);
    expect(data.displaySettings.checkout.show_district).toBe(true);
    expect(data.displaySettings.checkout.show_thana).toBe(true);
    expect(data.displaySettings.importer_form.show_country).toBe(true);
  });

  it('enforces RBAC on /api/admin/locations/* routes for Super Admin and Employee Admin permissions', async () => {
    // Restricted staff denied
    const resDenied = await fetch(`${baseUrl}/api/admin/locations/countries`, {
      headers: { Authorization: `Bearer ${restrictedEmployeeToken}` },
    });
    expect(resDenied.status).toBe(403);

    // Country-scoped employee allowed to read & manage countries, denied district mutation
    const resCountryOk = await fetch(`${baseUrl}/api/admin/locations/countries`, {
      headers: { Authorization: `Bearer ${countryEmployeeToken}` },
    });
    expect(resCountryOk.status).toBe(200);

    const resDistrictDenied = await fetch(`${baseUrl}/api/admin/locations/districts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${countryEmployeeToken}`,
      },
      body: JSON.stringify({ country_id: 'bd', name: `${testPrefix}_DeniedDist` }),
    });
    expect(resDistrictDenied.status).toBe(403);

    // Super Admin allowed everywhere
    const resSuperOk = await fetch(`${baseUrl}/api/admin/locations/display-settings`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(resSuperOk.status).toBe(200);
  });

  it('supports Country CRUD, duplicate blocking, active/inactive public filtering, and in-use delete protection', async () => {
    // Create new country
    const createRes = await fetch(`${baseUrl}/api/admin/locations/countries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({ name: `${testPrefix}_Brazil`, code: 'BR', is_active: true }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()).country;
    createdCountryIds.push(created.id);
    expect(created.name).toBe(`${testPrefix}_Brazil`);

    // Duplicate name blocked
    const dupRes = await fetch(`${baseUrl}/api/admin/locations/countries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({ name: `${testPrefix}_Brazil`, code: 'ZZ' }),
    });
    expect(dupRes.status).toBe(409);

    // Deactivate country -> disappears from /api/locations/public
    const toggleOff = await fetch(`${baseUrl}/api/admin/locations/countries/${created.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    expect(toggleOff.status).toBe(200);

    const pubAfterOff = await (await fetch(`${baseUrl}/api/locations/public`)).json();
    expect(pubAfterOff.countries.some((c: any) => c.id === created.id)).toBe(false);

    // Reactivate -> reappears
    await fetch(`${baseUrl}/api/admin/locations/countries/${created.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({ is_active: true }),
    });

    // Attach a district -> delete country blocked with 409
    const childDistRes = await fetch(`${baseUrl}/api/admin/locations/districts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        country_id: created.id,
        name: `${testPrefix}_SaoPaulo`,
        is_active: true,
      }),
    });
    expect(childDistRes.status).toBe(201);
    const childDist = (await childDistRes.json()).district;
    createdDistrictIds.push(childDist.id);

    const delBlockedRes = await fetch(`${baseUrl}/api/admin/locations/countries/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(delBlockedRes.status).toBe(409);

    // Delete child district first -> now country deletion succeeds
    const delDistRes = await fetch(`${baseUrl}/api/admin/locations/districts/${childDist.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(delDistRes.status).toBe(200);

    const delCountryRes = await fetch(`${baseUrl}/api/admin/locations/countries/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(delCountryRes.status).toBe(200);
  });

  it('syncs ONLY Bangladesh districts to Delivery Settings and enforces unconfigured BD district hidden-on-checkout rule until charge saved', async () => {
    const newBdDistName = `${testPrefix}_NewBDDistrict`;
    const newIntlDistName = `${testPrefix}_IntlDistrict`;

    // 1. Create BD District (starts with unconfigured charge)
    const bdRes = await fetch(`${baseUrl}/api/admin/locations/districts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        country_id: 'bd',
        name: newBdDistName,
        division: 'Dhaka',
        is_inside_dhaka: false,
        is_active: true,
      }),
    });
    expect(bdRes.status).toBe(201);
    const bdDist = (await bdRes.json()).district;
    createdDistrictIds.push(bdDist.id);

    // Duplicate in same country rejected
    const dupBdRes = await fetch(`${baseUrl}/api/admin/locations/districts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        country_id: 'bd',
        name: newBdDistName,
      }),
    });
    expect(dupBdRes.status).toBe(409);

    // 2. Create International (China) District -> never syncs to Delivery Settings
    const cnRes = await fetch(`${baseUrl}/api/admin/locations/districts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        country_id: 'cn',
        name: newIntlDistName,
        division: 'China',
        is_active: true,
      }),
    });
    expect(cnRes.status).toBe(201);
    const cnDist = (await cnRes.json()).district;
    createdDistrictIds.push(cnDist.id);

    // Admin delivery-settings contains new BD district marked unconfigured, NOT China district
    const adminDelivRes = await fetch(`${baseUrl}/api/admin/delivery-settings`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(adminDelivRes.status).toBe(200);
    const adminDeliv = (await adminDelivRes.json()).settings;
    const syncedBdRow = adminDeliv.district_base_rates.find((d: any) => d.id === bdDist.id);
    expect(syncedBdRow).toBeTruthy();
    expect(syncedBdRow.is_charge_configured).toBe(false);
    expect(adminDeliv.district_base_rates.some((d: any) => d.id === cnDist.id)).toBe(false);

    // Public delivery-settings hides unconfigured BD district
    const pubDelivBefore = (await (await fetch(`${baseUrl}/api/delivery-settings`)).json()).settings;
    expect(pubDelivBefore.district_base_rates.some((d: any) => d.id === bdDist.id)).toBe(false);

    // Checkout rejects order targeting unconfigured BD district
    const checkoutFailRes = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        items: [{ product_id: testProductId, quantity: 1 }],
        selectedDistrict: newBdDistName,
        buyer_name: 'Loc Test Buyer',
        buyer_phone: '01712345679',
        delivery_address: 'House 10, Road 2, Main Bazar',
        payment_method: 'cod',
      }),
    });
    expect(checkoutFailRes.status).toBe(400);
    const failBody = await checkoutFailRes.json();
    expect(failBody.code).toBe('INVALID_DELIVERY_LOCATION');

    // Add an Active Thana inside this new BD district
    const thanaRes = await fetch(`${baseUrl}/api/admin/locations/thanas`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        district_id: bdDist.id,
        name: `${testPrefix}_CentralThana`,
        is_active: true,
      }),
    });
    expect(thanaRes.status).toBe(201);
    const createdThana = (await thanaRes.json()).thana;
    createdThanaIds.push(createdThana.id);

    // Admin saves a numeric delivery charge for the new BD district
    const updatedRates = adminDeliv.district_base_rates.map((r: any) =>
      r.id === bdDist.id
        ? { ...r, base_charge: 145, configured_charge: 145, is_charge_configured: true }
        : r
    );
    const saveDelivRes = await fetch(`${baseUrl}/api/admin/delivery-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        global_extra_per_kg: adminDeliv.global_extra_per_kg ?? 30,
        district_base_rates: updatedRates,
      }),
    });
    expect(saveDelivRes.status).toBe(200);

    // Now public delivery-settings includes the configured BD district with charge 145
    const pubDelivAfter = (await (await fetch(`${baseUrl}/api/delivery-settings`)).json()).settings;
    const pubRow = pubDelivAfter.district_base_rates.find((d: any) => d.id === bdDist.id);
    expect(pubRow).toBeTruthy();
    expect(pubRow.base_charge).toBe(145);

    // Checkout now SUCCEEDS and stores buyer_thana!
    const checkoutPassRes = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        items: [{ product_id: testProductId, quantity: 1 }],
        selectedDistrict: newBdDistName,
        selectedThana: createdThana.name,
        buyer_name: 'Loc Test Buyer',
        buyer_phone: '01712345679',
        delivery_address: 'House 10, Road 2, Main Bazar',
        payment_method: 'cod',
      }),
    });
    expect(checkoutPassRes.status).toBe(200);
    const checkoutBody = await checkoutPassRes.json();
    expect(checkoutBody.success).toBe(true);
    if (checkoutBody.order?.id) {
      createdOrderIds.push(checkoutBody.order.id);
      const dbOrder = await database
        .prepare('SELECT buyer_district, buyer_thana, total_bd_delivery_charge FROM orders WHERE id = ?')
        .get(checkoutBody.order.id) as any;
      expect(dbOrder.buyer_district).toBe(newBdDistName);
      expect(dbOrder.buyer_thana).toBe(createdThana.name);
      expect(Number(dbOrder.total_bd_delivery_charge)).toBe(145);
    }

    // Deactivating the Thana hides it from /api/locations/public and blocks it at checkout
    await fetch(`${baseUrl}/api/admin/locations/thanas/${createdThana.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    const pubAfterThanaOff = (await (await fetch(`${baseUrl}/api/locations/public`)).json());
    expect(pubAfterThanaOff.thanasByDistrictName[newBdDistName.toLowerCase()] || []).not.toContain(
      createdThana.name
    );

    const checkoutInactiveThana = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({
        items: [{ product_id: testProductId, quantity: 1 }],
        selectedDistrict: newBdDistName,
        selectedThana: createdThana.name,
        buyer_name: 'Loc Test Buyer',
        buyer_phone: '01712345679',
        delivery_address: 'House 10, Road 2, Main Bazar',
        payment_method: 'cod',
      }),
    });
    expect(checkoutInactiveThana.status).toBe(400);
  });

  it('persists Location Display Settings and keeps Checkout Country permanently disabled (BD-only)', async () => {
    const updateRes = await fetch(`${baseUrl}/api/admin/locations/display-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superAdminToken}`,
      },
      body: JSON.stringify({
        settings: [
          { page_key: 'shop', show_country: false, show_district: true, show_thana: true },
          { page_key: 'checkout', show_country: true, show_district: true, show_thana: false },
        ],
      }),
    });
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()).settings;

    const shopRow = updated.find((r: any) => r.page_key === 'shop');
    const checkoutRow = updated.find((r: any) => r.page_key === 'checkout');
    expect(shopRow.show_country).toBe(false);
    expect(shopRow.show_district).toBe(true);
    expect(shopRow.show_thana).toBe(true);
    // Checkout country MUST stay false
    expect(checkoutRow.show_country).toBe(false);
    expect(checkoutRow.show_thana).toBe(false);
  });
});
