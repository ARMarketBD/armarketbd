import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createStorageService, StorageService, PathTraversalError } from '../../app/Services/storageService';
import fs from 'fs';
import path from 'path';
import { PRIVATE_STORAGE_DIR } from '../../config/paths';

describe('Laravel-Like Multi-Driver Filesystem (FlyDrive)', () => {
  let storage: StorageService;
  const testRoot = path.resolve(PRIVATE_STORAGE_DIR, '.test-storage-root');

  beforeEach(() => {
    if (fs.existsSync(testRoot)) {
      fs.rmSync(testRoot, { recursive: true, force: true });
    }
    storage = createStorageService({
      FILESYSTEM_DISK: 'local',
      FILESYSTEM_LOCAL_ROOT: testRoot,
      FILESYSTEM_PRIVATE_ROOT: path.join(testRoot, 'private'),
    });
  });

  afterEach(() => {
    storage.restoreAll();
    if (fs.existsSync(testRoot)) {
      try {
        fs.rmSync(testRoot, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  });

  it('performs basic CRUD operations (put, get, exists, delete) on local disk', async () => {
    const disk = storage.disk('local');
    const key = 'uploads/categories/test-cat.txt';
    const content = 'Hello FlyDrive Storage!';

    expect(await disk.exists(key)).toBe(false);

    await disk.put(key, content);
    expect(await disk.exists(key)).toBe(true);

    const readStr = await disk.get(key);
    expect(readStr).toBe(content);

    const meta = await disk.metadata(key);
    expect(meta.contentLength).toBe(Buffer.byteLength(content));
    expect(await disk.missing(key)).toBe(false);
    expect(await disk.size(key)).toBe(Buffer.byteLength(content));
    expect(await disk.lastModified(key)).toBeInstanceOf(Date);

    await disk.delete(key);
    expect(await disk.exists(key)).toBe(false);
    expect(await disk.missing(key)).toBe(true);
  });

  it('supports copy and move operations', async () => {
    const disk = storage.disk('local');
    const srcKey = 'uploads/products/source.txt';
    const destKey = 'uploads/products/destination.txt';

    await disk.put(srcKey, 'Copy and move content');
    expect(await disk.exists(srcKey)).toBe(true);

    await disk.copy(srcKey, destKey);
    expect(await disk.exists(srcKey)).toBe(true);
    expect(await disk.exists(destKey)).toBe(true);
    expect(await disk.get(destKey)).toBe('Copy and move content');

    const moveKey = 'uploads/products/moved.txt';
    await disk.move(destKey, moveKey);
    expect(await disk.exists(destKey)).toBe(false);
    expect(await disk.exists(moveKey)).toBe(true);
    expect(await disk.get(moveKey)).toBe('Copy and move content');
  });

  it('strictly protects against path traversal attacks', async () => {
    const disk = storage.disk('local');
    const traversalKeys = [
      '../outside.txt',
      'foo/../../bar.txt',
      '/absolute/path.txt',
      'foo\\bar.txt',
      'foo\0bar.txt',
    ];

    for (const badKey of traversalKeys) {
      await expect(disk.put(badKey, 'hack')).rejects.toThrow(PathTraversalError);
      await expect(disk.exists(badKey)).rejects.toThrow(PathTraversalError);
    }
  });

  it('supports Storage::fake() testing with assertions and cleanup', async () => {
    const fakeDisk = storage.fake('local');
    const testKey = 'uploads/badges/badge-gold.txt';

    fakeDisk.assertMissing(testKey);

    await fakeDisk.put(testKey, 'Gold Badge Content');
    fakeDisk.assertExists(testKey);

    fakeDisk.clear();
    fakeDisk.assertMissing(testKey);

    storage.restore('local');
  });

  it('supports custom driver extension without touching core application code', async () => {
    const customDriverMock = {
      exists: async () => true,
      get: async () => 'mock custom content',
      getStream: async () => {
        throw new Error('Not implemented');
      },
      getBytes: async () => new Uint8Array(),
      getMetaData: async () => ({ contentLength: 19, etag: 'mock', lastModified: new Date() }),
      getVisibility: async () => 'public' as const,
      getUrl: async () => 'https://mock.custom/file',
      getSignedUrl: async () => 'https://mock.custom/signed',
      getSignedUploadUrl: async () => 'https://mock.custom/upload',
      setVisibility: async () => {},
      put: async () => {},
      putStream: async () => {},
      copy: async () => {},
      move: async () => {},
      delete: async () => {},
      deleteAll: async () => {},
      listAll: async () => ({ objects: [] }),
      bucket: function () {
        return this;
      },
    };

    storage.extend('memory-mock', () => customDriverMock as any, {
      diskName: 'memoryDisk',
      visibility: 'public',
    });

    const disk = storage.disk('memoryDisk');
    expect(await disk.get('any.txt')).toBe('mock custom content');
    expect(await disk.exists('any.txt')).toBe(true);
  });
});



describe('S3-compatible filesystem configuration', () => {
  it('keeps private files private when public and private storage share S3', async () => {
    const s3Storage = createStorageService({
      FILESYSTEM_DISK: 's3',
      FILESYSTEM_PUBLIC_DISK: 's3',
      FILESYSTEM_PRIVATE_DISK: 's3',
      AWS_ACCESS_KEY_ID: 'test-access-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret-key',
      AWS_DEFAULT_REGION: 'auto',
      AWS_BUCKET: 'armarket-assets',
      AWS_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
      AWS_USE_PATH_STYLE_ENDPOINT: 'false',
      FILESYSTEM_FAKES_ROOT: '/tmp/armarket-private-s3-fakes',
    });

    const fakeDisk = s3Storage.fake('s3');
    try {
      const privateDisk = s3Storage.privateDisk();
      const key = 'kyc/identity-document.txt';
      await privateDisk.put(key, 'private document');
      expect(await privateDisk.visibility(key)).toBe('private');
      await expect(privateDisk.url(key)).rejects.toThrow();
      fakeDisk.assertExists(key);
    } finally {
      s3Storage.restoreAll();
    }
  });

  it('uses the shared AWS environment variables for Cloudflare R2', () => {
    const r2Storage = createStorageService({
      FILESYSTEM_DISK: 's3',
      AWS_ACCESS_KEY_ID: 'test-access-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret-key',
      AWS_DEFAULT_REGION: 'auto',
      AWS_BUCKET: 'armarket-assets',
      AWS_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
      AWS_USE_PATH_STYLE_ENDPOINT: 'false',
    });

    expect(r2Storage.getDefaultDiskName()).toBe('s3');
    expect(r2Storage.getPublicDiskName()).toBe('s3');
    expect(r2Storage.getConfiguredDiskNames()).toContain('s3');
    expect(r2Storage.getConfig().disks.s3).toMatchObject({
      driver: 's3',
      bucket: 'armarket-assets',
      region: 'auto',
      endpoint: 'https://account123.r2.cloudflarestorage.com',
      forcePathStyle: false,
      supportsACL: false,
    });
  });

  it('can use the same S3-compatible disk for public and private storage', () => {
    const s3Storage = createStorageService({
      FILESYSTEM_DISK: 's3',
      FILESYSTEM_PUBLIC_DISK: 's3',
      FILESYSTEM_PRIVATE_DISK: 's3',
      AWS_ACCESS_KEY_ID: 'test-access-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret-key',
      AWS_DEFAULT_REGION: 'auto',
      AWS_BUCKET: 'armarket-assets',
      AWS_ENDPOINT: 'https://account123.r2.cloudflarestorage.com',
      AWS_USE_PATH_STYLE_ENDPOINT: 'false',
    });

    expect(s3Storage.getPublicDiskName()).toBe('s3');
    expect(s3Storage.getPrivateDiskName()).toBe('s3');
    expect(s3Storage.disk('s3').name).toBe('s3');
  });
});
