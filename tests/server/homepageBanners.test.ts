import { forEachAsync } from '../../app/Support/asyncCollections';
import http from 'node:http';
import cookieParser from 'cookie-parser';
import express from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase, database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { tokenService } from '../../app/Services/tokenService';
import { adminRouter } from '../../routes/adminRoutes';
import { marketplaceRouter } from '../../routes/marketplaceRoutes';

const IMAGE = '/uploads/banners/new.webp';

describe('homepage banners API', () => {
  let server: http.Server;
  let base = '';
  const tokens: Record<string, string> = {};
  const userIds: string[] = [];

  const addUser = async (key: string, fields: Record<string, unknown>) => {
    const user = await db.createUser({
      name: key,
      email: `banner_${key}_${Date.now()}@example.test`,
      password_hash: 'test-only-hash',
      is_verified: true,
      two_factor_enabled: false,
      ...fields,
    } as any);
    userIds.push(user.id);
    tokens[key] = tokenService.generateAccessToken({ userId: user.id, email: user.email, role: user.role });
  };
  const call = async (method: string, path: string, as?: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(as ? { Authorization: `Bearer ${tokens[as]}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  const publicBanners = async () => (await call('GET', '/api/homepage-banners')).body.banners;

  let originalBanners: Array<Record<string, unknown>> = [];

  beforeAll(async () => {
    originalBanners = await database.prepare('SELECT * FROM homepage_banners').all();
    await addUser('admin', { role: 'admin', admin_type: 'super_admin' });
    await addUser('viewer', { role: 'admin', admin_type: 'employee', permissions: ['module:social-footer:view'] });
    await addUser('buyer', { role: 'buyer' });
    const app = express();
    app.use(express.json(), cookieParser());
    app.use('/api/admin', adminRouter);
    app.use('/api', marketplaceRouter);
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  afterAll(async () => {
    await forEachAsync(userIds, async (id) => await db.deleteUser(id));
    await new Promise((resolve) => server.close(resolve));
  });
  beforeEach(async () => {
    await database.exec('DELETE FROM homepage_banners');
    for (const row of originalBanners) {
      const columns = Object.keys(row);
      await database
        .prepare(`INSERT INTO homepage_banners (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
        .run(...(Object.values(row) as any[]));
    }
  });

  it('starts with the original banners', async () => {
    const banners = await publicBanners();
    expect(banners.main.map((b: any) => b.id)).toEqual(['main-1', 'main-2', 'main-3']);
    expect(banners.side.map((b: any) => b.id)).toEqual(['side-1', 'side-2']);
    expect(banners.category).toEqual([]);
  });

  it('does not bring back deleted default banners after a restart', async () => {
    expect((await call('DELETE', '/api/admin/homepage-banners/main-1', 'admin')).status).toBe(200);
    await initializeDatabase();
    expect((await publicBanners()).main.map((b: any) => b.id)).toEqual(['main-2', 'main-3']);
  });

  it.each(['main', 'side', 'category'])('shows a new %s banner to every visitor and hides it when turned off', async (kind) => {
    const added = await call('POST', `/api/admin/homepage-banners/${kind}`, 'admin', { imageUrl: IMAGE, ctaLink: '/shop' });
    expect(added.status).toBe(200);
    const { id } = added.body.banner;
    expect((await publicBanners())[kind][0]).toMatchObject({ id, imageUrl: IMAGE, ctaLink: '/shop', isActive: true });

    await call('PATCH', `/api/admin/homepage-banners/${id}`, 'admin', { isActive: false });
    expect((await publicBanners())[kind].some((b: any) => b.id === id)).toBe(false);
    const all = (await call('GET', '/api/admin/homepage-banners', 'admin')).body.banners[kind];
    expect(all[0]).toMatchObject({ id, isActive: false, imageUrl: IMAGE });
  });

  it('lets only permitted staff make changes', async () => {
    const attempt = (as?: string) => call('POST', '/api/admin/homepage-banners/main', as, { imageUrl: IMAGE });
    expect((await attempt()).status).toBe(403); // Stopped by the CSRF check before sign-in is checked.
    expect((await attempt('buyer')).status).toBe(403);
    expect((await attempt('viewer')).status).toBe(403);
    expect((await call('DELETE', '/api/admin/homepage-banners/main-1', 'viewer')).status).toBe(403);
    expect((await call('GET', '/api/admin/homepage-banners', 'viewer')).status).toBe(200);
    expect((await publicBanners()).main).toHaveLength(3);
  });

  it.each([
    ['no image', {}],
    ['a script image', { imageUrl: 'javascript:alert(1)' }],
    ['an embedded image', { imageUrl: 'data:image/png;base64,AAAA' }],
    ['an insecure image', { imageUrl: 'http://example.test/a.png' }],
    ['a private upload', { imageUrl: '/uploads/kyc/id-card.webp' }],
    ['a path outside uploads', { imageUrl: '/uploads/../private/a.webp' }],
    ['a script link', { imageUrl: IMAGE, ctaLink: 'javascript:alert(1)' }],
    ['a link to another site without https', { imageUrl: IMAGE, ctaLink: '//example.test' }],
    ['a title that is too long', { imageUrl: IMAGE, title: 'x'.repeat(161) }],
    ['an invalid color', { imageUrl: IMAGE, badgeColor: 'red;' }],
  ])('rejects %s', async (_name, body) => {
    const res = await call('POST', '/api/admin/homepage-banners/main', 'admin', body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
    expect((await publicBanners()).main).toHaveLength(3);
  });

  it('rejects an unknown type and an unknown banner', async () => {
    expect((await call('POST', '/api/admin/homepage-banners/popup', 'admin', { imageUrl: IMAGE })).status).toBe(400);
    expect((await call('PATCH', '/api/admin/homepage-banners/missing', 'admin', { isActive: false })).status).toBe(404);
  });
});
