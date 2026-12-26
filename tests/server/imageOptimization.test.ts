import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { PLATFORM_SETTINGS_FILE } from '../../config/paths';
import sharp from 'sharp';
import { uploadRouter } from '../../routes/uploadRoutes';
import { adminRouter } from '../../routes/adminRoutes';
import { imageDeliveryMiddleware } from '../../app/Http/Middleware/imageDeliveryMiddleware';
import {
  UPLOADS_BASE_DIR,
  OPTIMIZED_BASE_DIR,
  TEMP_UPLOADS_DIR,
  getImageAssetByPublicUrl,
  isKycUploadPath,
  cleanupAndMigrateLegacyUploadsOnStartup,
} from '../../app/Services/imageOptimizationService';
import { database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import { tokenService } from '../../app/Services/tokenService';

async function waitForAssetCompleted(publicUrl: string, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const asset = await getImageAssetByPublicUrl(publicUrl);
    if (asset && (asset.status === 'completed' || asset.status === 'skipped' || asset.status === 'failed')) {
      return asset;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return await getImageAssetByPublicUrl(publicUrl);
}

async function waitForTemporaryUploadCleanup(assetId: string, timeoutMs = 5000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const remaining = fs.existsSync(TEMP_UPLOADS_DIR)
      ? fs.readdirSync(TEMP_UPLOADS_DIR).filter((name) => name.includes(assetId))
      : [];
    if (remaining.length === 0) return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return false;
}

describe('Automatic Sharp Image Conversion, Content Negotiation & Quality Settings', () => {
  let server: http.Server;
  let baseUrl = '';
  const createdPublicUrls: string[] = [];
  const createdSha256s: string[] = [];
  const createdFiles: string[] = [];
  const createdUserIds: string[] = [];
  const settingsFile = PLATFORM_SETTINGS_FILE;
  let originalSettingsContent: string | null = null;

  beforeAll(async () => {
    if (fs.existsSync(settingsFile)) {
      originalSettingsContent = fs.readFileSync(settingsFile, 'utf-8');
    }

    const app = express();
    app.use(express.json());
    app.use('/uploads', imageDeliveryMiddleware);
    app.use('/uploads', express.static(UPLOADS_BASE_DIR));
    app.use('/api/upload', uploadRouter);
    app.use('/api/admin', adminRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    for (const id of createdUserIds) await db.deleteUser(id);
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // Clean up DB rows
    for (const url of createdPublicUrls) {
      try {
        await database.prepare('DELETE FROM image_jobs WHERE asset_id IN (SELECT id FROM image_assets WHERE public_url = ?)').run(url);
        await database.prepare('DELETE FROM image_assets WHERE public_url = ?').run(url);
      } catch {
        // ignore
      }
    }

    // Clean up uploaded files and generated _optimized directories
    for (const f of createdFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
    for (const sha of createdSha256s) {
      try {
        const dir = path.join(OPTIMIZED_BASE_DIR, sha);
        if (fs.existsSync(dir)) {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      } catch {
        // ignore
      }
    }

    // Restore platform_settings.json if we modified it
    try {
      if (originalSettingsContent !== null) {
        fs.writeFileSync(settingsFile, originalSettingsContent, 'utf-8');
      } else if (fs.existsSync(settingsFile)) {
        fs.unlinkSync(settingsFile);
      }
    } catch {
      // ignore
    }
  });

  async function uploadBuffer(
    endpoint: string,
    buffer: Buffer,
    filename: string,
    mimeType: string
  ): Promise<{ status: number; json: any }> {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(buffer)], { type: mimeType });
    form.append('file', blob, filename);

    const res = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      body: form,
    });
    const json = await res.json();
    if (json?.url) {
      createdPublicUrls.push(json.url);
      const rel = String(json.url).replace(/^\/uploads\//, '');
      createdFiles.push(path.join(UPLOADS_BASE_DIR, rel));
    }
    return { status: res.status, json };
  }

  it('1. Uploads PNG with alpha, generates AVIF + WebP + responsive widths, preserves alpha & aspect ratio', async () => {
    const pngBuf = await sharp({
      create: {
        width: 1000,
        height: 800,
        channels: 4,
        background: { r: 0, g: 128, b: 128, alpha: 0.5 },
      },
    })
      .png()
      .toBuffer();

    const { status, json } = await uploadBuffer('/api/upload/image?scope=products', pngBuf, 'alpha-test.png', 'image/png');
    expect(status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.url).toMatch(/^\/uploads\/products\/.*\.avif$/);
    expect(json.mimeType).toBe('image/avif');

    const asset = await waitForAssetCompleted(json.url);
    expect(asset).toBeDefined();
    expect(asset?.status).toBe('completed');
    expect(asset?.original_path).toBe('');
    expect(asset?.has_alpha).toBe(1);
    expect(asset?.width).toBe(1000);
    expect(asset?.height).toBe(800);
    if (asset?.sha256) createdSha256s.push(asset.sha256);

    const manifest = JSON.parse(asset!.variants_json!);
    expect(manifest.avif?.orig).toBeTruthy();
    expect(manifest.avif?.['320']).toBeTruthy();
    expect(manifest.avif?.['640']).toBeTruthy();
    expect(manifest.avif?.['960']).toBeTruthy();
    expect(manifest.avif?.['1280']).toBeUndefined(); // must NOT upscale >1000
    expect(manifest.webp?.orig).toBeTruthy();
    expect(manifest.webp?.['320']).toBeTruthy();

    // The worker marks the asset completed just before its finally block removes the staging file.
    // Wait for that guaranteed cleanup to finish instead of racing the worker in CI.
    expect(await waitForTemporaryUploadCleanup(asset!.id)).toBe(true);

    // Verify NO original file or staging file remains on disk or in job table
    const publicRel = String(json.url).replace(/^\/uploads\//, '');
    expect(fs.existsSync(path.join(UPLOADS_BASE_DIR, publicRel))).toBe(false);
    const jobRow = await database
      .prepare('SELECT temp_path, status FROM image_jobs WHERE asset_id = ?')
      .get(asset!.id) as { temp_path: string; status: string } | undefined;
    expect(jobRow?.status).toBe('completed');
    expect(jobRow?.temp_path || '').toBe('');
    const leftoverTemps = fs.existsSync(TEMP_UPLOADS_DIR)
      ? fs.readdirSync(TEMP_UPLOADS_DIR).filter((n) => n.includes(asset!.id))
      : [];
    expect(leftoverTemps.length).toBe(0);

    // Content negotiation: AVIF primary when browser accepts image/avif
    const avifRes = await fetch(`${baseUrl}${json.url}`, {
      headers: { Accept: 'image/avif,image/webp,image/png,*/*' },
    });
    expect(avifRes.status).toBe(200);
    expect(avifRes.headers.get('content-type')).toBe('image/avif');
    expect(avifRes.headers.get('vary')).toContain('Accept');
    expect(avifRes.headers.get('cache-control')).toContain('immutable');
    const etag = avifRes.headers.get('etag');
    expect(etag).toBeTruthy();

    const avifBytes = Buffer.from(await avifRes.arrayBuffer());
    const avifMeta = await sharp(avifBytes).metadata();
    expect(avifMeta.format).toBe('heif');
    expect(avifMeta.hasAlpha).toBe(true);
    expect(avifMeta.width).toBe(1000);
    expect(avifMeta.height).toBe(800);

    // ETag conditional 304 check
    const notModifiedRes = await fetch(`${baseUrl}${json.url}`, {
      headers: {
        Accept: 'image/avif,image/webp,*/*',
        'If-None-Match': etag!,
      },
    });
    expect(notModifiedRes.status).toBe(304);

    // Responsive ?w=320 request preserves exact 5:4 ratio (320x256)
    const w320Res = await fetch(`${baseUrl}${json.url}?w=320`, {
      headers: { Accept: 'image/avif,image/webp,*/*' },
    });
    expect(w320Res.status).toBe(200);
    expect(w320Res.headers.get('content-type')).toBe('image/avif');
    const w320Meta = await sharp(Buffer.from(await w320Res.arrayBuffer())).metadata();
    expect(w320Meta.width).toBe(320);
    expect(w320Meta.height).toBe(256);

    // WebP fallback when browser only accepts image/webp
    const webpRes = await fetch(`${baseUrl}${json.url}`, {
      headers: { Accept: 'image/webp,image/png,*/*' },
    });
    expect(webpRes.status).toBe(200);
    expect(webpRes.headers.get('content-type')).toBe('image/webp');
    const webpMeta = await sharp(Buffer.from(await webpRes.arrayBuffer())).metadata();
    expect(webpMeta.format).toBe('webp');
    expect(webpMeta.hasAlpha).toBe(true);

    // Even when client only asks for PNG/*/*, NEVER serve an original PNG — serve converted WebP instead
    const fallbackRes = await fetch(`${baseUrl}${json.url}`, {
      headers: { Accept: 'image/png,*/*' },
    });
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.headers.get('content-type')).toBe('image/webp');
    const fallbackMeta = await sharp(Buffer.from(await fallbackRes.arrayBuffer())).metadata();
    expect(fallbackMeta.format).toBe('webp');
  });

  it('2. Supports JPEG, WebP, and AVIF uploads and avoids upscaling small images', async () => {
    const smallJpg = await sharp({
      create: { width: 200, height: 150, channels: 3, background: { r: 220, g: 80, b: 40 } },
    })
      .jpeg({ quality: 90 })
      .toBuffer();

    const webpBuf = await sharp({
      create: { width: 400, height: 400, channels: 3, background: { r: 30, g: 140, b: 200 } },
    })
      .webp()
      .toBuffer();

    const avifBuf = await sharp({
      create: { width: 400, height: 200, channels: 3, background: { r: 100, g: 60, b: 180 } },
    })
      .avif()
      .toBuffer();

    const jpgUp = await uploadBuffer('/api/upload/image?scope=products', smallJpg, 'small.jpg', 'image/jpeg');
    const webpUp = await uploadBuffer('/api/upload/image?scope=profiles', webpBuf, 'avatar.webp', 'image/webp');
    const avifUp = await uploadBuffer('/api/upload/image?scope=banners', avifBuf, 'hero.avif', 'image/avif');

    expect(jpgUp.status).toBe(200);
    expect(webpUp.status).toBe(200);
    expect(avifUp.status).toBe(200);

    const jpgAsset = await waitForAssetCompleted(jpgUp.json.url);
    const webpAsset = await waitForAssetCompleted(webpUp.json.url);
    const avifAsset = await waitForAssetCompleted(avifUp.json.url);

    [jpgAsset, webpAsset, avifAsset].forEach((a) => {
      if (a?.sha256) createdSha256s.push(a.sha256);
    });

    expect(jpgAsset?.status).toBe('completed');
    expect(webpAsset?.status).toBe('completed');
    expect(avifAsset?.status).toBe('completed');

    // Small 200x150 image must not generate upscaled responsive sizes
    const jpgManifest = JSON.parse(jpgAsset!.variants_json!);
    expect(jpgManifest.avif?.orig).toBeTruthy();
    expect(jpgManifest.avif?.['320']).toBeUndefined();
    expect(jpgManifest.avif?.['640']).toBeUndefined();

    // Requesting ?w=640 on a 200px image returns 200px (never upscaled)
    const smallRes = await fetch(`${baseUrl}${jpgUp.json.url}?w=640`, {
      headers: { Accept: 'image/avif,*/*' },
    });
    expect(smallRes.status).toBe(200);
    const smallMeta = await sharp(Buffer.from(await smallRes.arrayBuffer())).metadata();
    expect(smallMeta.width).toBe(200);
    expect(smallMeta.height).toBe(150);
  });

  it('3. Deduplicates identical SHA-256 uploads immediately', async () => {
    const dupBuf = await sharp({
      create: { width: 350, height: 350, channels: 3, background: { r: 12, g: 99, b: 155 } },
    })
      .png()
      .toBuffer();

    const first = await uploadBuffer('/api/upload/image?scope=products', dupBuf, 'dup1.png', 'image/png');
    expect(first.status).toBe(200);
    const firstAsset = await waitForAssetCompleted(first.json.url);
    expect(firstAsset?.status).toBe('completed');
    if (firstAsset?.sha256) createdSha256s.push(firstAsset.sha256);

    const second = await uploadBuffer('/api/upload/image?scope=products', dupBuf, 'dup2.png', 'image/png');
    expect(second.status).toBe(200);
    // Second upload reuses completed variants immediately
    expect(second.json.optimizationStatus).toBe('completed');

    const secondAsset = await getImageAssetByPublicUrl(second.json.url);
    expect(secondAsset?.sha256).toBe(firstAsset?.sha256);
    expect(secondAsset?.variants_json).toBe(firstAsset?.variants_json);
  });

  it('4. Rasterizes validated SVGs, rejects XSS SVGs, and leaves /uploads/kyc/ strictly untouched', async () => {
    const validSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#008080"/></svg>', 'utf-8');
    const badSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf-8');

    const svgUp = await uploadBuffer('/api/upload/image?scope=brands', validSvg, 'logo.svg', 'image/svg+xml');
    expect(svgUp.status).toBe(200);
    expect(svgUp.json.url).toMatch(/\.avif$/);
    const svgAsset = await waitForAssetCompleted(svgUp.json.url);
    expect(svgAsset?.is_svg).toBe(0);
    expect(svgAsset?.skip_optimization).toBe(0);
    expect(svgAsset?.status).toBe('completed');

    const svgGet = await fetch(`${baseUrl}${svgUp.json.url}`, {
      headers: { Accept: 'image/avif,image/webp,image/svg+xml' },
    });
    expect(svgGet.status).toBe(200);
    expect(svgGet.headers.get('content-type')).toContain('image/avif');

    const badUp = await uploadBuffer('/api/upload/image?scope=brands', badSvg, 'xss.svg', 'image/svg+xml');
    expect(badUp.status).toBe(400);

    // KYC path verification: blocked from public static delivery and never registered in public image_assets
    expect(isKycUploadPath('/uploads/kyc/test-nid.png')).toBe(true);
    const kycDir = path.join(UPLOADS_BASE_DIR, 'kyc');
    if (!fs.existsSync(kycDir)) fs.mkdirSync(kycDir, { recursive: true });
    const kycFile = path.join(kycDir, `test-kyc-${Date.now()}.png`);
    const kycPng = await sharp({
      create: { width: 100, height: 60, channels: 3, background: { r: 200, g: 200, b: 200 } },
    })
      .png()
      .toBuffer();
    fs.writeFileSync(kycFile, kycPng);
    createdFiles.push(kycFile);

    const kycUrl = `/uploads/kyc/${path.basename(kycFile)}`;
    const kycRes = await fetch(`${baseUrl}${kycUrl}`, {
      headers: { Accept: 'image/avif,image/webp,image/png' },
    });
    expect(kycRes.status).toBe(403);
    expect(await getImageAssetByPublicUrl(kycUrl)).toBeNull();
  });

  it('5. Protects and updates /api/admin/image-settings with qualityVersion tracking', async () => {
    const unauthRes = await fetch(`${baseUrl}/api/admin/image-settings`);
    expect(unauthRes.status).toBe(401);

    // Dedicated account: a fresh checkout has no users, because storage/data is not tracked in git.
    const adminUser = await db.createUser({
      name: 'Image Settings Test Admin',
      email: `image_settings_${Date.now()}@test.local`,
      phone: '01788000105',
      role: 'admin',
      admin_type: 'super_admin',
      permissions: ['all'],
      password_hash: 'test-hash',
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
      reset_token_hash: null,
      reset_token_expires: null,
      refresh_token_hash: null,
      two_factor_secret: null,
      two_factor_enabled: false,
      is_banned: false,
      account_active: true,
    });
    createdUserIds.push(adminUser.id);
    const adminToken = tokenService.generateAccessToken({
      userId: adminUser.id,
      email: adminUser.email,
      role: 'admin',
    });

    const getRes = await fetch(`${baseUrl}/api/admin/image-settings`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.success).toBe(true);
    const prevVersion = getJson.settings.qualityVersion;

    const putRes = await fetch(`${baseUrl}/api/admin/image-settings`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        avifQuality: 81,
        webpQuality: 86,
      }),
    });
    expect(putRes.status).toBe(200);
    const putJson = await putRes.json();
    expect(putJson.success).toBe(true);
    expect(putJson.settings.avifQuality).toBe(81);
    expect(putJson.settings.webpQuality).toBe(86);
    expect(putJson.settings.qualityVersion).toBe(prevVersion + 1);
  });

  it('6. Accepts >5MB images and extended formats (TIFF, BMP, safe SVG) on /api/upload/feed-assets and generates Sharp AVIF + WebP', async () => {
    // 1. Construct a >6MB uncompressed 24-bit BMP (1500x1500 -> ~6.75 MB)
    const width = 1500;
    const height = 1500;
    const rowStride = Math.floor((24 * width + 31) / 32) * 4;
    const pixelBytes = rowStride * height;
    const largeBmp = Buffer.alloc(54 + pixelBytes);
    largeBmp.write('BM', 0, 'ascii');
    largeBmp.writeUInt32LE(54 + pixelBytes, 2);
    largeBmp.writeUInt32LE(54, 10);
    largeBmp.writeUInt32LE(40, 14);
    largeBmp.writeInt32LE(width, 18);
    largeBmp.writeInt32LE(height, 22);
    largeBmp.writeUInt16LE(1, 26);
    largeBmp.writeUInt16LE(24, 28);
    largeBmp.fill(0x55, 54);
    expect(largeBmp.length).toBeGreaterThan(5 * 1024 * 1024);

    // 2. Construct a valid TIFF buffer via Sharp
    const tiffBuf = await sharp({
      create: { width: 600, height: 400, channels: 3, background: { r: 10, g: 140, b: 120 } },
    })
      .tiff()
      .toBuffer();

    // 3. Construct a safe SVG buffer (allowed on feed and rasterized into AVIF/WebP)
    const safeSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#008080"/></svg>',
      'utf-8'
    );

    const form = new FormData();
    form.append('files', new Blob([new Uint8Array(largeBmp)], { type: 'image/bmp' }), 'huge-photo.bmp');
    form.append('files', new Blob([new Uint8Array(tiffBuf)], { type: 'image/tiff' }), 'camera-scan.tiff');
    form.append('files', new Blob([new Uint8Array(safeSvg)], { type: 'image/svg+xml' }), 'badge.svg');

    const res = await fetch(`${baseUrl}/api/upload/feed-assets`, {
      method: 'POST',
      body: form,
    });
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(Array.isArray(json.urls)).toBe(true);
    expect(json.urls.length).toBe(3);

    for (const hostedUrl of json.urls as string[]) {
      expect(hostedUrl).toMatch(/^\/uploads\/feed\/feed-img-.*\.avif$/);
      createdPublicUrls.push(hostedUrl);
      const rawFilePath = path.join(UPLOADS_BASE_DIR, hostedUrl.replace(/^\/uploads\//, ''));
      createdFiles.push(rawFilePath);

      const asset = await waitForAssetCompleted(hostedUrl, 20000);
      expect(asset?.status).toBe('completed');
      expect(asset?.original_path).toBe('');
      if (asset?.sha256) createdSha256s.push(asset.sha256);

      // No original raster copy retained in uploads/feed/ or TEMP_UPLOADS_DIR
      expect(fs.existsSync(rawFilePath)).toBe(false);

      const manifest = JSON.parse(asset!.variants_json!);
      expect(manifest.avif?.orig).toBeTruthy();
      expect(manifest.webp?.orig).toBeTruthy();

      const avifFetch = await fetch(`${baseUrl}${hostedUrl}`, {
        headers: { Accept: 'image/avif,image/webp,*/*' },
      });
      expect(avifFetch.status).toBe(200);
      expect(avifFetch.headers.get('content-type')).toBe('image/avif');
    }

    // 4. Still reject non-image video uploads and XSS SVGs cleanly
    const badVideoForm = new FormData();
    badVideoForm.append('files', new Blob([Buffer.from('fake-mp4-data')], { type: 'video/mp4' }), 'clip.mp4');
    const badVideoRes = await fetch(`${baseUrl}/api/upload/feed-assets`, {
      method: 'POST',
      body: badVideoForm,
    });
    expect(badVideoRes.status).toBe(400);

    const badSvgForm = new FormData();
    badSvgForm.append(
      'files',
      new Blob([Buffer.from('<svg><script>alert(1)</script></svg>')], { type: 'image/svg+xml' }),
      'bad.svg'
    );
    const badSvgRes = await fetch(`${baseUrl}/api/upload/feed-assets`, {
      method: 'POST',
      body: badSvgForm,
    });
    expect(badSvgRes.status).toBe(400);
  }, 25000);

  it('7. Startup cleanup migrates legacy originals to AVIF/WebP, updates DB URLs, and deletes legacy copies & stale temps', async () => {
    const prodDir = path.join(UPLOADS_BASE_DIR, 'products');
    if (!fs.existsSync(prodDir)) fs.mkdirSync(prodDir, { recursive: true });

    const token = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const legacyFilename = `legacy-migrate-${token}.png`;
    const legacyAbs = path.join(prodDir, legacyFilename);
    const legacyUrl = `/uploads/products/${legacyFilename}`;
    const expectedAvifUrl = `/uploads/products/legacy-migrate-${token}.avif`;

    const pngBuf = await sharp({
      create: { width: 300, height: 240, channels: 3, background: { r: 25, g: 135, b: 130 } },
    })
      .png()
      .toBuffer();
    fs.writeFileSync(legacyAbs, pngBuf);
    createdFiles.push(legacyAbs);

    // Also place a stray temp file in TEMP_UPLOADS_DIR
    if (!fs.existsSync(TEMP_UPLOADS_DIR)) fs.mkdirSync(TEMP_UPLOADS_DIR, { recursive: true });
    const strayTemp = path.join(TEMP_UPLOADS_DIR, `stray-${token}.upload.tmp`);
    fs.writeFileSync(strayTemp, Buffer.from('stale'));
    createdFiles.push(strayTemp);

    const testProdId = `prod-legacy-${token}`;
    const nowIso = new Date().toISOString();
    await database
      .prepare(
        `INSERT INTO products (id, seller_id, title, description, price, category, stock, status, image_url, created_at, updated_at)
         VALUES (?, 'seller-test', 'Legacy Img Product', 'Legacy migration test', 100, 'Electronics', 5, 'active', ?, ?, ?)`
      )
      .run(testProdId, legacyUrl, nowIso, nowIso);

    try {
      const stats = await cleanupAndMigrateLegacyUploadsOnStartup();
      expect(stats.migratedFiles).toBeGreaterThanOrEqual(1);
      expect(stats.deletedOriginals).toBeGreaterThanOrEqual(1);
      expect(stats.deletedTempFiles).toBeGreaterThanOrEqual(1);

      // Legacy original PNG & stray temp MUST be deleted
      expect(fs.existsSync(legacyAbs)).toBe(false);
      expect(fs.existsSync(strayTemp)).toBe(false);

      // DB product row updated to .avif and asset has original_path = ''
      const prodRow = await database.prepare('SELECT image_url FROM products WHERE id = ?').get(testProdId) as { image_url: string };
      expect(prodRow.image_url).toBe(expectedAvifUrl);

      const asset = await getImageAssetByPublicUrl(expectedAvifUrl);
      expect(asset).toBeTruthy();
      expect(asset?.status).toBe('completed');
      expect(asset?.original_path).toBe('');
      createdPublicUrls.push(expectedAvifUrl);
      if (asset?.sha256) createdSha256s.push(asset.sha256);

      // Converted AVIF serves cleanly
      const res = await fetch(`${baseUrl}${expectedAvifUrl}`, {
        headers: { Accept: 'image/avif,image/webp,*/*' },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/avif');
    } finally {
      await database.prepare('DELETE FROM products WHERE id = ?').run(testProdId);
    }
  });

  it('8. Immediately cleans up temp staging file on failed conversion', async () => {
    const badAssetId = `img_fail_${Date.now()}`;
    const badJobId = `job_fail_${Date.now()}`;
    const badUrl = `/uploads/products/fail-test-${Date.now()}.avif`;
    if (!fs.existsSync(TEMP_UPLOADS_DIR)) fs.mkdirSync(TEMP_UPLOADS_DIR, { recursive: true });
    const badTemp = path.join(TEMP_UPLOADS_DIR, `${badAssetId}.upload.tmp`);
    fs.writeFileSync(badTemp, Buffer.from('not-a-valid-image-payload'));
    createdFiles.push(badTemp);
    createdPublicUrls.push(badUrl);

    const now = new Date().toISOString();
    await database
      .prepare(
        `INSERT INTO image_assets (
          id, public_url, sha256, original_path, mime_type, is_svg, skip_optimization,
          quality_version, status, created_at, updated_at
        ) VALUES (?, ?, ?, '', 'image/avif', 0, 0, 1, 'pending', ?, ?)`
      )
      .run(badAssetId, badUrl, `failsha_${Date.now()}`, now, now);

    await database
      .prepare(
        `INSERT INTO image_jobs (id, asset_id, sha256, quality_version, temp_path, status, attempts, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, 'pending', 0, ?, ?)`
      )
      .run(badJobId, badAssetId, `failsha_${Date.now()}`, badTemp, now, now);

    // Trigger queue drain via a valid tiny upload or startImageQueueWorker recovery
    const tinyPng = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 0, g: 128, b: 128 } },
    })
      .png()
      .toBuffer();
    const okUp = await uploadBuffer('/api/upload/image?scope=products', tinyPng, 'trigger.png', 'image/png');
    expect(okUp.status).toBe(200);
    const okAsset = await waitForAssetCompleted(okUp.json.url);
    if (okAsset?.sha256) createdSha256s.push(okAsset.sha256);

    const failedAsset = await waitForAssetCompleted(badUrl, 10000);
    expect(failedAsset?.status).toBe('failed');
    expect(fs.existsSync(badTemp)).toBe(false);

    const failedJob = await database.prepare('SELECT status, temp_path FROM image_jobs WHERE id = ?').get(badJobId) as {
      status: string;
      temp_path: string;
    };
    expect(failedJob.status).toBe('failed');
    expect(failedJob.temp_path || '').toBe('');
  });
});
