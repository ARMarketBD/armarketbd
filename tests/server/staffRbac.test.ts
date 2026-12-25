import http from 'http';
import fs from 'fs';
import express from 'express';
import cookieParser from 'cookie-parser';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, User } from '../../app/Repositories/db';
import { database } from '../../database/drizzle';
import { authRouter } from '../../routes/authRoutes';
import { staffRbacRouter } from '../../routes/staffRbacRoutes';
import { adminRouter } from '../../routes/adminRoutes';
import { tokenService } from '../../app/Services/tokenService';
import {
  listEmployeeAuditLogs,
  processExpiredSuspensions,
  resolvePrivateStaffFilePath,
} from '../../app/Services/staffRbacService';
import { ALL_GRANULAR_PERMISSION_KEYS } from '../../src/utils/rbacCatalog';

function extractCookieValue(res: globalThis.Response, name: string): string | null {
  const getSetCookie = (res.headers as any).getSetCookie;
  const cookies: string[] =
    typeof getSetCookie === 'function'
      ? getSetCookie.call(res.headers)
      : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];

  for (const raw of cookies) {
    const parts = raw.split(';');
    const [k, ...rest] = parts[0].split('=');
    if (k?.trim() === name) {
      return rest.join('=').trim();
    }
  }
  return null;
}

describe('Advanced Employee Management & Granular RBAC System (Backend)', () => {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const createdUserIds: string[] = [];
  const createdRoleIds: string[] = [];
  const createdDocPaths: string[] = [];
  let initialEmpSeq = 0;

  let testServer: http.Server;
  let baseUrl = '';

  let superAdminUser: User;
  let superAdminToken = '';
  let samplePngBuffer: Buffer;

  beforeAll(async () => {
    const seqRow = await database
      .prepare("SELECT last_seq FROM employee_id_sequence WHERE id = 'employee'")
      .get() as { last_seq?: number } | undefined;
    initialEmpSeq = Number(seqRow?.last_seq || 0);

    // Ensure Super Admin exists
    let sa = await db.findUserByEmail('admin@armarket.com') || await db.findUserById('usr_armarket_super_admin');
    if (!sa) {
      sa = await db.createUser({
        name: 'AR Super Admin',
        email: 'admin@armarket.com',
        password_hash: 'hash',
        role: 'admin',
        admin_type: 'super_admin',
        role_id: 'role_super_admin',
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
    }
    superAdminUser = sa;
    superAdminToken = tokenService.generateAccessToken({
      userId: sa.id,
      email: sa.email,
      role: 'admin',
      sessionVersion: Number(sa.session_version || 1),
    });

    samplePngBuffer = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 0, g: 128, b: 128 },
      },
    })
      .png()
      .toBuffer();

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/uploads/private', (_req, res) => {
      res.status(403).json({
        success: false,
        error: 'Private staff documents require authenticated RBAC access.',
      });
    });
    app.use('/api/auth', authRouter);
    app.use('/api/admin', staffRbacRouter);
    app.use('/api/admin', adminRouter);

    await new Promise<void>((resolve) => {
      testServer = app.listen(0, '127.0.0.1', () => {
        const addr = testServer.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (testServer) {
      await new Promise<void>((resolve) => testServer.close(() => resolve()));
    }

    for (const relPath of createdDocPaths) {
      const abs = resolvePrivateStaffFilePath(relPath);
      if (abs && fs.existsSync(abs)) {
        try {
          fs.unlinkSync(abs);
        } catch {}
      }
    }

    for (const uid of createdUserIds) {
      try {
        const docs = await database
          .prepare('SELECT webp_rel_path FROM employee_documents WHERE employee_user_id = ?')
          .all(uid) as Array<{ webp_rel_path?: string }>;
        for (const d of docs) {
          const abs = resolvePrivateStaffFilePath(d.webp_rel_path);
          if (abs && fs.existsSync(abs)) fs.unlinkSync(abs);
        }
        await database.prepare('DELETE FROM employee_documents WHERE employee_user_id = ?').run(uid);
        await database.prepare('DELETE FROM employee_audit_logs WHERE target_user_id = ? OR actor_id = ?').run(uid, uid);
        await database.prepare('DELETE FROM employee_profiles WHERE user_id = ?').run(uid);
        await database.prepare('DELETE FROM users WHERE id = ?').run(uid);
      } catch {}
    }

    for (const rid of createdRoleIds) {
      try {
        await database.prepare('DELETE FROM employee_audit_logs WHERE target_user_id = ?').run(rid);
        await database.prepare('DELETE FROM rbac_roles WHERE id = ?').run(rid);
      } catch {}
    }

    try {
      await database
        .prepare("UPDATE employee_id_sequence SET last_seq = ? WHERE id = 'employee'")
        .run(initialEmpSeq);
    } catch {}
  });

  const adminFetch = (path: string, init: RequestInit = {}, token = superAdminToken) =>
    fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    });

  it('seeds Super Admin and starter role templates and protects Super Admin role from edit or deletion', async () => {
    const res = await adminFetch('/api/admin/roles');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    const roleIds = data.roles.map((r: any) => r.id);
    expect(roleIds).not.toContain('role_super_admin');
    expect(roleIds).toContain('role_order_ops_manager');
    expect(roleIds).toContain('role_support_chat_specialist');
    expect(roleIds).toContain('role_verification_compliance_officer');
    expect(roleIds).toContain('role_catalog_marketing_coordinator');

    const editSuperRes = await adminFetch('/api/admin/roles/role_super_admin', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Hacked Role', permissions: ['module:overview:view'] }),
    });
    expect(editSuperRes.status).toBe(403);

    const delSuperRes = await adminFetch('/api/admin/roles/role_super_admin', {
      method: 'DELETE',
    });
    expect(delSuperRes.status).toBe(403);
  });

  it('supports custom role CRUD, duplication, permission synchronization, and blocks protected Super Admin account mutations', async () => {
    // Create custom role
    const createRoleRes = await adminFetch('/api/admin/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `QA Order Lead ${unique}`,
        description: 'Handles order inspections',
        permissions: ['module:order-management:view', 'module:order-management:edit'],
      }),
    });
    expect(createRoleRes.status).toBe(201);
    const createdRoleData = await createRoleRes.json();
    const roleId = createdRoleData.role.id as string;
    createdRoleIds.push(roleId);

    // Duplicate role
    const dupRes = await adminFetch(`/api/admin/roles/${roleId}/duplicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `QA Order Lead Copy ${unique}` }),
    });
    expect(dupRes.status).toBe(201);
    const dupData = await dupRes.json();
    createdRoleIds.push(dupData.role.id);
    expect(dupData.role.permissions).toContain('module:order-management:edit');

    // Super Admin account must remain protected against delete, ban, suspend, and role modification
    const protectedId = superAdminUser.id;
    const banSa = await adminFetch(`/api/admin/staff/${protectedId}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Unauthorized attempt' }),
    });
    expect(banSa.status).toBe(403);

    const suspendSa = await adminFetch(`/api/admin/staff/${protectedId}/suspend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ duration_preset: '24_hours', reason: 'Test' }),
    });
    expect(suspendSa.status).toBe(403);

    const delSa = await adminFetch(`/api/admin/staff/${protectedId}`, { method: 'DELETE' });
    expect(delSa.status).toBe(403);

    const editSa = await adminFetch(`/api/admin/staff/${protectedId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role_id: roleId }),
    });
    expect(editSa.status).toBe(403);

    // Delete duplicated custom role cleanly
    const delDup = await adminFetch(`/api/admin/roles/${dupData.role.id}`, { method: 'DELETE' });
    expect(delDup.status).toBe(200);
  });

  it('generates monotonic non-reusable AR-EMP IDs and converts NID/photo uploads strictly to private WebP images', async () => {
    const createRoleRes = await adminFetch('/api/admin/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `Test Ops ${unique}`,
        description: 'Temp role',
        permissions: [
          'module:order-management:view',
          'module:order-management:edit',
          'overview:card:total_orders:view',
          'analytics:module:orders:view',
        ],
      }),
    });
    const roleData = await createRoleRes.json();
    const customRoleId = roleData.role.id as string;
    createdRoleIds.push(customRoleId);

    // Create Emp 1 with PNG uploads -> converted to .webp
    const form1 = new FormData();
    form1.append('name', `Employee One ${unique}`);
    form1.append('email', `emp1_${unique}@armarketbd.com`);
    form1.append('phone', '01711111111');
    form1.append('designation', 'Order Officer');
    form1.append('nid_number', '1990123456789');
    form1.append('password', 'StaffPass@2026');
    form1.append('role_id', customRoleId);
    form1.append('nid_front', new Blob([new Uint8Array(samplePngBuffer)], { type: 'image/png' }), 'front.png');
    form1.append('nid_back', new Blob([new Uint8Array(samplePngBuffer)], { type: 'image/png' }), 'back.png');
    form1.append('photo', new Blob([new Uint8Array(samplePngBuffer)], { type: 'image/png' }), 'photo.png');

    const res1 = await adminFetch('/api/admin/staff', { method: 'POST', body: form1 });
    expect(res1.status).toBe(201);
    const data1 = await res1.json();
    const emp1 = data1.staffMember;
    createdUserIds.push(emp1.id);
    expect(emp1.employee_id).toMatch(/^AR-EMP-\d{4}$/);

    // Verify stored WebP files & private RBAC-protected document route
    const docs1 = await database
      .prepare('SELECT doc_type, webp_rel_path, size_bytes FROM employee_documents WHERE employee_user_id = ?')
      .all(emp1.id) as Array<{ doc_type: string; webp_rel_path: string; size_bytes: number }>;
    expect(docs1.length).toBe(3);
    for (const d of docs1) {
      expect(d.webp_rel_path.endsWith('.webp')).toBe(true);
      expect(d.size_bytes).toBeGreaterThan(0);
      const abs = resolvePrivateStaffFilePath(d.webp_rel_path);
      expect(abs && fs.existsSync(abs)).toBe(true);
      createdDocPaths.push(d.webp_rel_path);
    }

    // Direct /uploads/private/* request must return 403
    const directPrivateRes = await fetch(`${baseUrl}/uploads/private/staff-kyc/any.webp`);
    expect(directPrivateRes.status).toBe(403);

    // Unauthenticated document fetch -> 401
    const unauthDoc = await fetch(`${baseUrl}/api/admin/staff/${emp1.id}/document/nid_front`);
    expect(unauthDoc.status).toBe(401);

    // Super Admin document fetch -> 200 image/webp
    const authDoc = await adminFetch(`/api/admin/staff/${emp1.id}/document/nid_front`);
    expect(authDoc.status).toBe(200);
    expect(authDoc.headers.get('content-type')).toContain('image/webp');

    // Create Emp 2 -> then permanently delete Emp 2 -> verify files deleted -> Emp 3 gets incremented ID
    const form2 = new FormData();
    form2.append('name', `Employee Two ${unique}`);
    form2.append('email', `emp2_${unique}@armarketbd.com`);
    form2.append('phone', '01722222222');
    form2.append('designation', 'Order Specialist');
    form2.append('nid_number', `NID2${unique.replace(/[^A-Za-z0-9]/g, '')}`);
    form2.append('password', 'StaffPass@2026');
    form2.append('role_id', customRoleId);
    form2.append('nid_front', new Blob([new Uint8Array(samplePngBuffer)], { type: 'image/png' }), 'front2.png');

    const res2 = await adminFetch('/api/admin/staff', { method: 'POST', body: form2 });
    expect(res2.status).toBe(201);
    const emp2 = (await res2.json()).staffMember;
    createdUserIds.push(emp2.id);

    const num1 = parseInt(emp1.employee_id.replace('AR-EMP-', ''), 10);
    const num2 = parseInt(emp2.employee_id.replace('AR-EMP-', ''), 10);
    expect(num2).toBe(num1 + 1);

    const emp2DocRow = await database
      .prepare('SELECT webp_rel_path FROM employee_documents WHERE employee_user_id = ?')
      .get(emp2.id) as { webp_rel_path?: string } | undefined;
    const emp2Abs = resolvePrivateStaffFilePath(emp2DocRow?.webp_rel_path);
    expect(emp2Abs && fs.existsSync(emp2Abs)).toBe(true);

    // Permanently delete Emp 2
    const del2Res = await adminFetch(`/api/admin/staff/${emp2.id}`, { method: 'DELETE' });
    expect(del2Res.status).toBe(200);
    expect(emp2Abs && fs.existsSync(emp2Abs)).toBe(false);
    expect(await db.findUserById(emp2.id)).toBeUndefined();

    // Create Emp 3 -> must NOT reuse deleted emp2.employee_id
    const form3 = new FormData();
    form3.append('name', `Employee Three ${unique}`);
    form3.append('email', `emp3_${unique}@armarketbd.com`);
    form3.append('phone', '01733333333');
    form3.append('designation', 'Order Coordinator');
    form3.append('nid_number', `NID3${unique.replace(/[^A-Za-z0-9]/g, '')}`);
    form3.append('password', 'StaffPass@2026');
    form3.append('role_id', customRoleId);

    const res3 = await adminFetch('/api/admin/staff', { method: 'POST', body: form3 });
    expect(res3.status).toBe(201);
    const emp3 = (await res3.json()).staffMember;
    createdUserIds.push(emp3.id);

    const num3 = parseInt(emp3.employee_id.replace('AR-EMP-', ''), 10);
    expect(num3).toBe(num2 + 1);
    expect(emp3.employee_id).not.toBe(emp2.employee_id);
  });

  it('enforces granular API RBAC, suspension/ban gates, immediate session revocation, and auto-unsuspend on expiry', async () => {
    const createRoleRes = await adminFetch('/api/admin/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `Order Viewer ${unique}`,
        description: 'Can only view orders and 1 overview card',
        permissions: [
          'module:order-management:view',
          'overview:card:total_orders:view',
          'analytics:module:orders:view',
        ],
      }),
    });
    const roleId = (await createRoleRes.json()).role.id as string;
    createdRoleIds.push(roleId);

    const form = new FormData();
    form.append('name', `Scoped Emp ${unique}`);
    form.append('email', `scoped_${unique}@armarketbd.com`);
    form.append('phone', '01744444444');
    form.append('designation', 'Scoped Auditor');
    form.append('nid_number', `NID4${unique.replace(/[^A-Za-z0-9]/g, '')}`);
    form.append('password', 'StaffPass@2026');
    form.append('role_id', roleId);

    const empRes = await adminFetch('/api/admin/staff', { method: 'POST', body: form });
    expect(empRes.status).toBe(201);
    const emp = (await empRes.json()).staffMember;
    createdUserIds.push(emp.id);

    // Employee signs in with real password
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `scoped_${unique}@armarketbd.com`,
        password: 'StaffPass@2026',
        role: 'admin',
      }),
    });
    expect(loginRes.status).toBe(200);
    const empTokenBeforeSuspend = extractCookieValue(loginRes, 'access_token')!;
    expect(empTokenBeforeSuspend).toBeTruthy();

    // Granular RBAC: allowed GET /orders -> 200; forbidden GET /sellers -> 403; forbidden PUT /orders/:id/status -> 403
    const ordersRes = await adminFetch('/api/admin/orders', {}, empTokenBeforeSuspend);
    expect(ordersRes.status).toBe(200);

    const sellersRes = await adminFetch('/api/admin/sellers', {}, empTokenBeforeSuspend);
    expect(sellersRes.status).toBe(403);

    const updateOrderRes = await adminFetch(
      '/api/admin/orders/nonexistent/status',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'processing' }),
      },
      empTokenBeforeSuspend
    );
    expect(updateOrderRes.status).toBe(403);

    // Overview stats permitted when employee holds at least one overview:card:*:view permission
    const overviewRes = await adminFetch('/api/admin/overview-stats', {}, empTokenBeforeSuspend);
    expect(overviewRes.status).toBe(200);
    const overviewData = await overviewRes.json();
    expect(overviewData.success).toBe(true);
    expect(overviewData.breakdown).toBeDefined();

    // Financial analytics module denied for employee without financial permission
    const finAnalyticsRes = await adminFetch(
      '/api/admin/analytics/module/revenue-profit',
      {},
      empTokenBeforeSuspend
    );
    expect(finAnalyticsRes.status).toBe(403);

    // Role update synchronizes employee permissions & revokes/bumps session_version
    const updateRoleRes = await adminFetch(`/api/admin/roles/${roleId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        permissions: [
          'module:order-management:view',
          'module:manage-customers:view',
          'overview:card:total_orders:view',
        ],
      }),
    });
    expect(updateRoleRes.status).toBe(200);
    const updatedEmpRow = await db.findUserById(emp.id);
    expect(updatedEmpRow?.permissions).toContain('module:manage-customers:view');

    // Re-login to get current session token
    const loginRes2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `scoped_${unique}@armarketbd.com`,
        password: 'StaffPass@2026',
        role: 'admin',
      }),
    });
    const empTokenActive = extractCookieValue(loginRes2, 'access_token')!;

    // Now GET /customers works (200)
    const custRes = await adminFetch('/api/admin/customers', {}, empTokenActive);
    expect(custRes.status).toBe(200);

    // Suspend employee temporarily (custom future date)
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const suspendRes = await adminFetch(`/api/admin/staff/${emp.id}/suspend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        duration_preset: 'custom',
        custom_until: futureIso,
        reason: 'Policy review',
      }),
    });
    expect(suspendRes.status).toBe(200);

    // Active session is blocked immediately on all non-auth admin APIs
    const blockedWhileSuspended = await adminFetch('/api/admin/orders', {}, empTokenActive);
    expect(blockedWhileSuspended.status).toBe(403);
    const blockedPayload = await blockedWhileSuspended.json();
    expect(blockedPayload.code).toBe('ACCOUNT_SUSPENDED');
    expect(blockedPayload.suspended_at).toBeTruthy();

    // Suspended employee CAN sign in with valid credentials to reach the Account Suspended lock screen,
    // while every non-auth API stays blocked (403) and /api/auth/me exposes timestamps + reason
    const suspendedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `scoped_${unique}@armarketbd.com`,
        password: 'StaffPass@2026',
        role: 'admin',
      }),
    });
    expect(suspendedLogin.status).toBe(200);
    const suspLoginData = await suspendedLogin.json();
    expect(suspLoginData.user?.is_suspended).toBe(true);
    expect(suspLoginData.user?.suspended_at).toBeTruthy();
    expect(suspLoginData.user?.suspended_until).toBeTruthy();
    expect(suspLoginData.user?.suspension_reason).toBe('Policy review');
    const empTokenSuspended = extractCookieValue(suspendedLogin, 'access_token')!;
    expect(empTokenSuspended).toBeTruthy();

    const blockedSuspendedOrders = await adminFetch('/api/admin/orders', {}, empTokenSuspended);
    expect(blockedSuspendedOrders.status).toBe(403);
    expect((await blockedSuspendedOrders.json()).code).toBe('ACCOUNT_SUSPENDED');

    const suspMeRes = await adminFetch('/api/auth/me', {}, empTokenSuspended);
    expect(suspMeRes.status).toBe(200);
    const suspMeData = await suspMeRes.json();
    expect(suspMeData.user?.is_suspended).toBe(true);
    expect(suspMeData.user?.suspended_at).toBeTruthy();

    // Simulate expired suspended_until -> auto-unsuspend on expiry
    const pastIso = new Date(Date.now() - 5000).toISOString();
    await db.updateUser(emp.id, { suspended_until: pastIso });
    const restoredCount = await processExpiredSuspensions();
    expect(restoredCount).toBeGreaterThanOrEqual(1);

    // Prior token from before suspension remains permanently invalidated via session_version!
    const staleTokenAfterRestore = await adminFetch('/api/admin/orders', {}, empTokenActive);
    expect(staleTokenAfterRestore.status).toBe(401);
    expect((await staleTokenAfterRestore.json()).code).toBe('SESSION_REVOKED');

    // Fresh login succeeds after auto-unsuspend
    const restoredLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `scoped_${unique}@armarketbd.com`,
        password: 'StaffPass@2026',
        role: 'admin',
      }),
    });
    expect(restoredLogin.status).toBe(200);
    const empTokenRestored = extractCookieValue(restoredLogin, 'access_token')!;

    // Ban & unban employee + login-into-lock-screen & API lockdown check
    const banRes = await adminFetch(`/api/admin/staff/${emp.id}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Severe misconduct' }),
    });
    expect(banRes.status).toBe(200);
    const banResJson = await banRes.json();
    expect(banResJson.staffMember?.banned_at).toBeTruthy();

    const blockedBanned = await adminFetch('/api/admin/orders', {}, empTokenRestored);
    expect(blockedBanned.status).toBe(403);
    const blockedBannedJson = await blockedBanned.json();
    expect(blockedBannedJson.code).toBe('ACCOUNT_BANNED');
    expect(blockedBannedJson.banned_at).toBeTruthy();

    // Banned employee CAN sign in to view the Account Banned screen, but all non-auth APIs remain 403
    const bannedLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `scoped_${unique}@armarketbd.com`,
        password: 'StaffPass@2026',
        role: 'admin',
      }),
    });
    expect(bannedLogin.status).toBe(200);
    const bannedLoginJson = await bannedLogin.json();
    expect(bannedLoginJson.user?.is_banned).toBe(true);
    expect(bannedLoginJson.user?.ban_reason).toBe('Severe misconduct');
    expect(bannedLoginJson.user?.banned_at).toBeTruthy();
    const empTokenBanned = extractCookieValue(bannedLogin, 'access_token')!;

    const blockedBannedStaffApi = await adminFetch('/api/admin/staff', {}, empTokenBanned);
    expect(blockedBannedStaffApi.status).toBe(403);
    expect((await blockedBannedStaffApi.json()).code).toBe('ACCOUNT_BANNED');

    const unbanRes = await adminFetch(`/api/admin/staff/${emp.id}/unban`, { method: 'POST' });
    expect(unbanRes.status).toBe(200);

    // Permanently delete employee -> login by email/phone rejected (401) and old tokens rejected (401)
    const delEmpRes = await adminFetch(`/api/admin/staff/${emp.id}`, { method: 'DELETE' });
    expect(delEmpRes.status).toBe(200);

    const deletedEmailLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `scoped_${unique}@armarketbd.com`,
        password: 'StaffPass@2026',
        role: 'admin',
      }),
    });
    expect(deletedEmailLogin.status).toBe(401);

    const deletedTokenCheck = await adminFetch('/api/auth/me', {}, empTokenBanned);
    expect(deletedTokenCheck.status).toBe(401);
    expect((await deletedTokenCheck.json()).code).toBe('USER_NOT_FOUND');

    const auditLogs = await listEmployeeAuditLogs({ targetUserId: emp.id });
    const actionTypes = auditLogs.map((l) => l.action_type);
    expect(actionTypes).toContain('employee_created');
    expect(actionTypes).toContain('employee_suspended');
    expect(actionTypes).toContain('employee_auto_unsuspended');
    expect(actionTypes).toContain('employee_banned');
    expect(actionTypes).toContain('employee_unbanned');
    expect(actionTypes).toContain('employee_deleted');

    // Sanity check full granular catalog size
    expect(ALL_GRANULAR_PERMISSION_KEYS.length).toBeGreaterThan(130);
  }, 20000);
});
