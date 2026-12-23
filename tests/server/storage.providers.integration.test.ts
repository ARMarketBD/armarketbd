import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import {
  CreateBucketCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  createStorageService,
  StorageVisibilityError,
  type StorageService,
} from '../../app/Services/storageService';

function listedPaths(listing: { objects?: unknown }): string[] {
  const objects = listing.objects;
  if (objects instanceof Map) {
    return Array.from(objects.entries()).flatMap(([key, value]) => [
      String(key),
      typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value),
    ]);
  }
  if (Array.isArray(objects)) {
    return objects.map((item) => typeof item === 'string' ? item : JSON.stringify(item));
  }
  return Object.entries((objects || {}) as Record<string, unknown>).flatMap(([key, value]) => [
    key,
    typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value),
  ]);
}

type Provider = {
  name: 'S3 (MinIO)' | 'Amazon S3' | 'Cloudflare R2';
  disk: 's3' | 'r2';
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  accountId?: string;
  createBucket: boolean;
};

const s3Provider = (): Provider | undefined => {
  const bucket = process.env.STORAGE_S3_TEST_BUCKET;
  const accessKeyId = process.env.STORAGE_S3_TEST_ACCESS_KEY_ID;
  const secretAccessKey = process.env.STORAGE_S3_TEST_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey) return undefined;
  return {
    name: 'S3 (MinIO)',
    disk: 's3',
    bucket,
    region: process.env.STORAGE_S3_TEST_REGION || 'us-east-1',
    endpoint: process.env.STORAGE_S3_TEST_ENDPOINT || undefined,
    accessKeyId,
    secretAccessKey,
    createBucket: process.env.STORAGE_S3_TEST_CREATE_BUCKET === 'true',
  };
};

const awsProvider = (): Provider | undefined => {
  const bucket = process.env.STORAGE_AWS_TEST_BUCKET;
  const accessKeyId = process.env.STORAGE_AWS_TEST_ACCESS_KEY_ID;
  const secretAccessKey = process.env.STORAGE_AWS_TEST_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey) return undefined;
  return {
    name: 'Amazon S3',
    disk: 's3',
    bucket,
    region: process.env.STORAGE_AWS_TEST_REGION || 'us-east-1',
    endpoint: process.env.STORAGE_AWS_TEST_ENDPOINT || undefined,
    accessKeyId,
    secretAccessKey,
    createBucket: false,
  };
};

const r2Provider = (): Provider | undefined => {
  const accountId = process.env.STORAGE_R2_TEST_ACCOUNT_ID;
  const bucket = process.env.STORAGE_R2_TEST_BUCKET;
  const accessKeyId = process.env.STORAGE_R2_TEST_ACCESS_KEY_ID;
  const secretAccessKey = process.env.STORAGE_R2_TEST_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return undefined;
  return {
    name: 'Cloudflare R2',
    disk: 'r2',
    bucket,
    region: 'auto',
    endpoint: process.env.STORAGE_R2_TEST_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
    accessKeyId,
    secretAccessKey,
    accountId,
    createBucket: false,
  };
};

const providers = [s3Provider(), awsProvider(), r2Provider()].filter(
  (provider): provider is Provider => Boolean(provider)
);

function providerEnv(provider: Provider): NodeJS.ProcessEnv {
  const common = {
    ...process.env,
    FILESYSTEM_DISK: provider.disk,
    FILESYSTEM_LOCAL_ROOT: '/tmp/armarket-storage-provider-public',
    FILESYSTEM_PRIVATE_ROOT: '/tmp/armarket-storage-provider-private',
    FILESYSTEM_FAKES_ROOT: '/tmp/armarket-storage-provider-fakes',
    FILESYSTEM_SIGNING_SECRET: 'provider-storage-test-secret',
  };

  if (provider.disk === 's3') {
    return {
      ...common,
      AWS_BUCKET: provider.bucket,
      AWS_DEFAULT_REGION: provider.region,
      AWS_ACCESS_KEY_ID: provider.accessKeyId,
      AWS_SECRET_ACCESS_KEY: provider.secretAccessKey,
      ...(provider.endpoint ? { AWS_ENDPOINT: provider.endpoint } : {}),
      AWS_USE_PATH_STYLE_ENDPOINT: provider.endpoint ? 'true' : 'false',
      S3_SUPPORTS_ACL: 'false',
      S3_VISIBILITY: 'public',
    };
  }

  return {
    ...common,
    CLOUDFLARE_R2_ACCOUNT_ID: provider.accountId,
    CLOUDFLARE_R2_BUCKET: provider.bucket,
    CLOUDFLARE_R2_ACCESS_KEY_ID: provider.accessKeyId,
    CLOUDFLARE_R2_SECRET_ACCESS_KEY: provider.secretAccessKey,
    CLOUDFLARE_R2_ENDPOINT: provider.endpoint,
    CLOUDFLARE_R2_REGION: provider.region,
    CLOUDFLARE_R2_FORCE_PATH_STYLE: 'true',
    CLOUDFLARE_R2_VISIBILITY: 'public',
  };
}

async function ensureLocalS3Bucket(provider: Provider): Promise<void> {
  if (!provider.createBucket || !provider.endpoint) return;
  const client = new S3Client({
    region: provider.region,
    endpoint: provider.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: provider.accessKeyId,
      secretAccessKey: provider.secretAccessKey,
    },
  });
  try {
    await client.send(new CreateBucketCommand({ Bucket: provider.bucket }));
  } catch (error) {
    const name = (error as { name?: string }).name;
    if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') throw error;
  } finally {
    client.destroy();
  }
}

const providerTimeout = 60_000;

for (const provider of providers) {
  describe(`${provider.name} object-storage integration`, () => {
    let storage: StorageService;
    let prefix: string;

    beforeAll(async () => {
      await ensureLocalS3Bucket(provider);
      prefix = `automated-storage-tests/${process.env.GITHUB_RUN_ID || 'local'}-${process.pid}-${provider.disk}`;
      storage = createStorageService(providerEnv(provider));
    }, providerTimeout);

    afterAll(async () => {
      if (storage && prefix) {
        try {
          await storage.disk(provider.disk).deleteAll(prefix);
        } finally {
          storage.restoreAll();
        }
      }
    }, providerTimeout);

    const key = (name: string) => `${prefix}/${name}`;

    it('writes, reads, streams and deletes objects', async () => {
      const disk = storage.disk(provider.disk);
      const textKey = key('objects/message.txt');
      const binaryKey = key('objects/binary.bin');
      const streamKey = key('objects/stream.txt');
      const bytes = Buffer.from([0, 1, 2, 127, 128, 255]);

      await disk.put(textKey, 'object storage works', { contentType: 'text/plain' });
      await disk.put(binaryKey, bytes);
      await disk.putStream(streamKey, Readable.from(['stream ', 'payload']), {
        contentLength: Buffer.byteLength('stream payload'),
      });

      expect(await disk.get(textKey)).toBe('object storage works');
      expect(await disk.getBuffer(binaryKey)).toEqual(bytes);
      expect(Buffer.from(await disk.getBytes(binaryKey))).toEqual(bytes);
      expect(await disk.get(streamKey)).toBe('stream payload');
      expect(await disk.exists(textKey)).toBe(true);
      expect(await disk.missing(key('objects/missing.txt'))).toBe(true);

      await disk.delete(textKey);
      expect(await disk.exists(textKey)).toBe(false);
    }, providerTimeout);

    it('returns object metadata through the storage facade', async () => {
      const disk = storage.disk(provider.disk);
      const objectKey = key('metadata/readme.txt');
      const content = 'provider metadata';

      await disk.put(objectKey, content, { contentType: 'text/plain' });
      const metadata = await disk.metadata(objectKey);

      expect(metadata.contentLength).toBe(Buffer.byteLength(content));
      expect(metadata.lastModified).toBeInstanceOf(Date);
      expect(metadata.etag).toBeTruthy();
      expect(await disk.size(objectKey)).toBe(Buffer.byteLength(content));
      expect(await disk.lastModified(objectKey)).toBeInstanceOf(Date);
      expect(await disk.mimeType(objectKey)).toBe('text/plain');
    }, providerTimeout);

    it('copies and moves objects while preserving their contents', async () => {
      const disk = storage.disk(provider.disk);
      const source = key('operations/source.txt');
      const copied = key('operations/copied.txt');
      const moved = key('operations/moved.txt');

      await disk.put(source, 'copy and move');
      await disk.copy(source, copied);
      expect(await disk.get(copied)).toBe('copy and move');
      expect(await disk.exists(source)).toBe(true);

      await disk.move(copied, moved);
      expect(await disk.exists(copied)).toBe(false);
      expect(await disk.get(moved)).toBe('copy and move');
    }, providerTimeout);

    it('lists objects by prefix and deletes only objects under that prefix', async () => {
      const disk = storage.disk(provider.disk);
      const first = key('listing/first.txt');
      const second = key('listing/nested/second.txt');
      const keep = key('retained/keep.txt');

      await disk.put(first, 'first');
      await disk.put(second, 'second');
      await disk.put(keep, 'keep');

      const listing = await disk.listAll(key('listing'));
      const paths = listedPaths(listing).join(' ');
      expect(paths).toContain('first.txt');
      expect(paths).toContain('second.txt');

      await disk.deleteAll(key('listing'));
      expect(await disk.exists(first)).toBe(false);
      expect(await disk.exists(second)).toBe(false);
      expect(await disk.get(keep)).toBe('keep');
    }, providerTimeout);

    it('generates public object URLs', async () => {
      const disk = storage.disk(provider.disk);
      const objectKey = key('public/asset.txt');
      await disk.put(objectKey, 'public asset');
      const url = await disk.url(objectKey);
      expect(url).toMatch(/^https?:\/\//);
      expect(url).toContain('asset.txt');
    }, providerTimeout);

    it('does not generate public URLs for private S3-compatible disks', async () => {
      const privateEnv = providerEnv(provider);
      if (provider.disk === 's3') privateEnv.S3_VISIBILITY = 'private';
      else privateEnv.CLOUDFLARE_R2_VISIBILITY = 'private';

      const privateStorage = createStorageService(privateEnv);
      try {
        const disk = privateStorage.disk(provider.disk);
        const privateKey = key('private/identity-document.txt');
        await disk.put(privateKey, 'private object');
        expect(await disk.visibility(privateKey)).toBe('private');
        await expect(disk.url(privateKey)).rejects.toBeInstanceOf(StorageVisibilityError);
      } finally {
        await privateStorage.disk(provider.disk).deleteAll(key('private'));
        privateStorage.restoreAll();
      }
    }, providerTimeout);
  });
}

if (providers.length === 0) {
  describe('S3-compatible provider integration', () => {
    it.skip('runs when STORAGE_S3_TEST_* or STORAGE_R2_TEST_* credentials are configured', () => {});
  });
}
