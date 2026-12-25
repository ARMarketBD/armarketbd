import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { database } from '../../database/drizzle';
import { db } from '../../app/Repositories/db';
import {
  KYC_DEFAULT_QUALITY,
  KYC_MAX_DIMENSION,
  KYC_MAX_FILE_BYTES,
  PRIVATE_KYC_ROOT,
  TEMP_KYC_DIR,
  canUserAccessKycDocument,
  enqueueKycDocumentUpload,
  getKycDocumentById,
  migrateLegacyKycImagesOnStartup,
  resolvePrivateKycPath,
  resolveSubmittedKycFieldValue,
  validateKycImageBuffer,
  waitForKycDocumentReady,
} from '../../app/Services/kycImageService';
import { ImageValidationError, UPLOADS_BASE_DIR } from '../../app/Services/imageOptimizationService';

describe('KYC Verification Automatic Private Image Optimization System', () => {
  const createdDocIds: string[] = [];
  const createdVaultDirs: string[] = [];
  const createdFiles: string[] = [];

  afterEach(async () => {
    for (const id of createdDocIds.splice(0, createdDocIds.length)) {
      try {
        await database.prepare('DELETE FROM kyc_jobs WHERE doc_id = ?').run(id);
        await database.prepare('DELETE FROM kyc_documents WHERE id = ?').run(id);
      } catch {
        // ignore cleanup
      }
    }
    for (const dir of createdVaultDirs.splice(0, createdVaultDirs.length)) {
      try {
        if (fs.existsSync(dir)) {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      } catch {
        // ignore cleanup
      }
    }
    for (const f of createdFiles.splice(0, createdFiles.length)) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore cleanup
      }
    }
  });

  it('enforces 80-85% quality (default 85%), 15 MB max size, and 6000x6000 px max dimension limits', () => {
    expect(KYC_DEFAULT_QUALITY).toBeGreaterThanOrEqual(80);
    expect(KYC_DEFAULT_QUALITY).toBeLessThanOrEqual(85);
    expect(KYC_MAX_FILE_BYTES).toBe(15 * 1024 * 1024);
    expect(KYC_MAX_DIMENSION).toBe(6000);
  });

  it('validates strictly JPG/JPEG/PNG/WebP/AVIF and rejects TIFF, disguised files, >15MB, and >6000px images', async () => {
    // Disallowed TIFF format
    const sampleTiff = await sharp({
      create: { width: 300, height: 200, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .tiff()
      .toBuffer();

    await expect(
      validateKycImageBuffer({
        buffer: sampleTiff,
        reportedMime: 'image/tiff',
        originalName: 'doc.tiff',
      })
    ).rejects.toThrow(ImageValidationError);

    // Disguised PNG bytes with video mime or fake text claiming to be image/png
    await expect(
      validateKycImageBuffer({
        buffer: Buffer.from('not-actually-a-png-payload-123456'),
        reportedMime: 'image/png',
        originalName: 'fake.png',
      })
    ).rejects.toThrow(ImageValidationError);

    // > 15 MB payload rejected
    const oversized = Buffer.alloc(KYC_MAX_FILE_BYTES + 1024, 0xff);
    await expect(
      validateKycImageBuffer({
        buffer: oversized,
        reportedMime: 'image/jpeg',
        originalName: 'huge.jpg',
      })
    ).rejects.toThrow(/15 MB/i);

    // > 6000x6000 px dimension rejected
    const hugeDimensionPng = await sharp({
      create: { width: 6100, height: 100, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .png()
      .toBuffer();

    await expect(
      validateKycImageBuffer({
        buffer: hugeDimensionPng,
        reportedMime: 'image/png',
        originalName: 'wide.png',
      })
    ).rejects.toThrow(/6000x6000/i);
  });

  it('queues non-blocking background conversion to private AVIF + WebP + Thumbnails, strips EXIF, and deletes temp original', async () => {
    const sampleWithExif = await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 4,
        background: { r: 245, g: 250, b: 252, alpha: 1 },
      },
    })
      .withMetadata({ exif: { IFD0: { Make: 'TestCam', Software: 'SensitiveEXIF' } } })
      .png()
      .toBuffer();

    const queued = await enqueueKycDocumentUpload({
      buffer: sampleWithExif,
      reportedMime: 'image/png',
      originalName: 'nid-front.png',
      sellerId: 'seller_test_kyc_1',
      fieldType: 'nid_front',
    });

    createdDocIds.push(queued.docId);
    expect(queued.url).toBe(`/api/kyc/documents/${queued.docId}/image`);
    expect(queued.thumbUrl).toBe(`/api/kyc/documents/${queued.docId}/image?variant=thumb`);
    expect(queued.url.startsWith('/uploads/')).toBe(false);

    const readyDoc = await waitForKycDocumentReady(queued.docId, 15000);
    expect(readyDoc).toBeTruthy();
    expect(readyDoc!.status).toBe('ready');
    expect(readyDoc!.quality).toBe(KYC_DEFAULT_QUALITY);
    expect(readyDoc!.width).toBe(1200);
    expect(readyDoc!.height).toBe(800);

    const absAvif = resolvePrivateKycPath(readyDoc!.avif_path)!;
    const absWebp = resolvePrivateKycPath(readyDoc!.webp_path)!;
    const absThumbAvif = resolvePrivateKycPath(readyDoc!.thumb_avif_path)!;
    const absThumbWebp = resolvePrivateKycPath(readyDoc!.thumb_webp_path)!;
    createdVaultDirs.push(path.dirname(absAvif));

    expect(absAvif.startsWith(PRIVATE_KYC_ROOT)).toBe(true);
    expect(fs.existsSync(absAvif)).toBe(true);
    expect(fs.existsSync(absWebp)).toBe(true);
    expect(fs.existsSync(absThumbAvif)).toBe(true);
    expect(fs.existsSync(absThumbWebp)).toBe(true);

    // Verify metadata stripped & aspect ratio preserved
    const avifMeta = await sharp(absAvif).metadata();
    expect(avifMeta.width).toBe(1200);
    expect(avifMeta.height).toBe(800);
    expect(avifMeta.exif).toBeUndefined();

    const thumbMeta = await sharp(absThumbAvif).metadata();
    expect(thumbMeta.width).toBe(400);
    expect(thumbMeta.height).toBe(267);

    // Ensure zero temporary original file remains in TEMP_KYC_DIR
    const remainingTemps = fs.existsSync(TEMP_KYC_DIR)
      ? fs.readdirSync(TEMP_KYC_DIR).filter((f) => f.includes(queued.docId))
      : [];
    expect(remainingTemps.length).toBe(0);

    // Deduplication check: identical image reuses private vault immediately without re-conversion
    const dupQueued = await enqueueKycDocumentUpload({
      buffer: sampleWithExif,
      reportedMime: 'image/png',
      originalName: 'nid-front-copy.png',
      sellerId: 'seller_test_kyc_1',
      fieldType: 'nid_front',
    });
    createdDocIds.push(dupQueued.docId);
    expect(dupQueued.status).toBe('ready');

    // Submission resolution verifies ownership and keeps private reference
    const resolvedUrl = await resolveSubmittedKycFieldValue({
      value: queued.url,
      sellerId: 'seller_test_kyc_1',
      fieldType: 'nid_front',
    });
    expect(resolvedUrl).toBe(queued.url);

    // Cross-seller submission attempt rejected
    await expect(
      resolveSubmittedKycFieldValue({
        value: queued.url,
        sellerId: 'another_seller_id',
        fieldType: 'nid_front',
      })
    ).rejects.toThrow(ImageValidationError);
  });

  it('enforces strict RBAC for private KYC access (Super Admin, Admin, Verification Staff, Owning Seller only)', async () => {
    const sampleJpg = await sharp({
      create: { width: 400, height: 300, channels: 3, background: { r: 0, g: 128, b: 128 } },
    })
      .jpeg()
      .toBuffer();

    const queued = await enqueueKycDocumentUpload({
      buffer: sampleJpg,
      reportedMime: 'image/jpeg',
      originalName: 'owner-photo.jpg',
      sellerId: 'seller_owner_99',
      fieldType: 'photo',
    });
    createdDocIds.push(queued.docId);
    const readyDoc = await waitForKycDocumentReady(queued.docId, 15000);
    expect(readyDoc?.status).toBe('ready');
    if (readyDoc?.avif_path) {
      createdVaultDirs.push(path.dirname(resolvePrivateKycPath(readyDoc.avif_path)!));
    }

    const doc = (await getKycDocumentById(queued.docId))!;

    expect(canUserAccessKycDocument({ id: 'adm1', role: 'admin', admin_type: 'super_admin' } as any, doc)).toBe(true);
    expect(canUserAccessKycDocument({ id: 'adm2', role: 'admin', admin_type: 'general_admin' } as any, doc)).toBe(true);
    expect(
      canUserAccessKycDocument(
        { id: 'staff1', role: 'admin', admin_type: 'employee', permissions: ['seller-verification'] } as any,
        doc
      )
    ).toBe(true);
    expect(canUserAccessKycDocument({ id: 'seller_owner_99', role: 'seller' } as any, doc)).toBe(true);

    // Unauthorized entities must be blocked
    expect(
      canUserAccessKycDocument(
        { id: 'staff2', role: 'admin', admin_type: 'employee', permissions: ['order-management'] } as any,
        doc
      )
    ).toBe(false);
    expect(canUserAccessKycDocument({ id: 'seller_other', role: 'seller' } as any, doc)).toBe(false);
    expect(canUserAccessKycDocument({ id: 'buyer_1', role: 'buyer' } as any, doc)).toBe(false);
    expect(canUserAccessKycDocument(undefined, doc)).toBe(false);
  });

  it('auto-migrates legacy /uploads/kyc/* files into private storage, updates DB paths, and deletes legacy originals only after verification', async () => {
    const legacyDir = path.join(UPLOADS_BASE_DIR, 'kyc');
    fs.mkdirSync(legacyDir, { recursive: true });
    const legacyFilename = `legacy-test-${Date.now()}.png`;
    const legacyAbsPath = path.join(legacyDir, legacyFilename);
    const legacyUrl = `/uploads/kyc/${legacyFilename}`;

    const legacyPng = await sharp({
      create: { width: 500, height: 350, channels: 3, background: { r: 220, g: 235, b: 240 } },
    })
      .png()
      .toBuffer();
    fs.writeFileSync(legacyAbsPath, legacyPng);
    createdFiles.push(legacyAbsPath);

    // Dedicated account: a fresh checkout has no users, because storage/data is not tracked in git.
    const testSeller = await db.createUser({
      name: 'KYC Migration Test Seller',
      email: `kyc_migration_${Date.now()}@test.local`,
      phone: '01788000104',
      role: 'seller',
      seller_status: 'approved',
      business_type: 'Retailer',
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
    const originalStatus = testSeller.seller_status;

    try {
      await db.updateUserKycPaths(testSeller.id, {
        nid_front_url: legacyUrl,
      });

      const stats = await migrateLegacyKycImagesOnStartup();
      expect(stats.migratedUsers).toBeGreaterThanOrEqual(1);
      expect(stats.migratedFields).toBeGreaterThanOrEqual(1);

      const migratedVal = testSeller.kyc_data?.nid_front_url || '';
      expect(migratedVal).toMatch(/^\/api\/kyc\/documents\/kycdoc_.*\/image$/);
      expect(testSeller.seller_status).toBe(originalStatus);
      // Old legacy original file must be deleted after verified conversion & DB update
      expect(fs.existsSync(legacyAbsPath)).toBe(false);

      const docId = migratedVal.split('/')[4];
      createdDocIds.push(docId);
      const doc = await getKycDocumentById(docId);
      expect(doc?.status).toBe('ready');
      if (doc?.avif_path) {
        const avifAbs = resolvePrivateKycPath(doc.avif_path)!;
        expect(fs.existsSync(avifAbs)).toBe(true);
        createdVaultDirs.push(path.dirname(avifAbs));
      }
    } finally {
      await db.deleteUser(testSeller.id);
    }
  });

  it('serves private KYC AVIF/WebP & thumbnails strictly to authorized Admin/Staff/Owner over HTTP with private caching', async () => {
    const express = (await import('express')).default;
    const { sellerRouter } = await import('../../routes/sellerRoutes');
    const { kycDocumentRouter } = await import('../../routes/kycDocumentRoutes');
    const { tokenService } = await import('../../app/Services/tokenService');

    const app = express();
    app.use(express.json());
    app.use('/api/seller', sellerRouter);
    app.use('/api/kyc', kycDocumentRouter);

    const server = await new Promise<import('http').Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    const createdUserIds: string[] = [];

    try {
      const addr = server.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      // Dedicated active accounts: legacy seeded demo accounts are banned at DB initialization,
      // which would block these requests with ACCOUNT_BANNED before KYC RBAC is exercised.
      const testPrefix = `kyc_http_${Date.now()}`;
      const baseUser = {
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
      };
      const seller = await db.createUser({
        ...baseUser,
        name: 'KYC HTTP Test Seller',
        email: `${testPrefix}_seller@test.local`,
        phone: '01788000101',
        role: 'seller',
        seller_status: 'approved',
        business_type: 'Retailer',
      });
      createdUserIds.push(seller.id);
      const admin = await db.createUser({
        ...baseUser,
        name: 'KYC HTTP Test Admin',
        email: `${testPrefix}_admin@test.local`,
        phone: '01788000102',
        role: 'admin',
        admin_type: 'super_admin',
        permissions: ['all'],
      });
      createdUserIds.push(admin.id);
      const buyer = await db.createUser({
        ...baseUser,
        name: 'KYC HTTP Test Buyer',
        email: `${testPrefix}_buyer@test.local`,
        phone: '01788000103',
        role: 'buyer',
      });
      createdUserIds.push(buyer.id);

      const sellerToken = tokenService.generateAccessToken({ userId: seller.id, email: seller.email, role: 'seller' });
      const adminToken = tokenService.generateAccessToken({ userId: admin.id, email: admin.email, role: 'admin' });
      const buyerToken = tokenService.generateAccessToken({ userId: buyer.id, email: buyer.email, role: 'buyer' });

      const samplePng = await sharp({
        create: { width: 900, height: 600, channels: 3, background: { r: 230, g: 245, b: 245 } },
      })
        .png()
        .toBuffer();

      const fd = new FormData();
      fd.append('file', new Blob([new Uint8Array(samplePng)], { type: 'image/png' }), 'nid-back.png');
      fd.append('fieldType', 'nid_back');

      const upRes = await fetch(`${baseUrl}/api/seller/kyc/upload-image`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${sellerToken}` },
        body: fd,
      });
      expect([201, 202]).toContain(upRes.status);
      const upJson = (await upRes.json()) as any;
      expect(upJson.success).toBe(true);
      createdDocIds.push(upJson.docId);

      // Unauthenticated access blocked (401)
      const unauthImg = await fetch(`${baseUrl}${upJson.url}`);
      expect(unauthImg.status).toBe(401);

      // Buyer access blocked (403 by KYC RBAC, not account status)
      const buyerImg = await fetch(`${baseUrl}${upJson.url}`, {
        headers: { Authorization: `Bearer ${buyerToken}`, Accept: 'image/avif' },
      });
      expect(buyerImg.status).toBe(403);
      expect((await buyerImg.json() as any).error).toMatch(/Access Denied/i);

      // Owning seller access allowed + serves AVIF with private Cache-Control
      const ownerAvif = await fetch(`${baseUrl}${upJson.url}`, {
        headers: { Authorization: `Bearer ${sellerToken}`, Accept: 'image/avif,image/webp' },
      });
      expect(ownerAvif.status).toBe(200);
      expect(ownerAvif.headers.get('content-type')).toBe('image/avif');
      expect(ownerAvif.headers.get('cache-control')).toContain('private');

      // Admin access with WebP-only Accept falls back to WebP cleanly + thumbnail variant works
      const adminWebpThumb = await fetch(`${baseUrl}${upJson.thumbUrl}`, {
        headers: { Authorization: `Bearer ${adminToken}`, Accept: 'image/webp' },
      });
      expect(adminWebpThumb.status).toBe(200);
      expect(adminWebpThumb.headers.get('content-type')).toBe('image/webp');
      const thumbBuf = Buffer.from(await adminWebpThumb.arrayBuffer());
      const thumbMeta = await sharp(thumbBuf).metadata();
      expect(thumbMeta.width).toBe(400);

      const readyDoc = await getKycDocumentById(upJson.docId);
      if (readyDoc?.avif_path) {
        createdVaultDirs.push(path.dirname(resolvePrivateKycPath(readyDoc.avif_path)!));
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      for (const id of createdUserIds) {
        await db.deleteUser(id);
      }
    }
  });
});
