import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  createStorageService,
  PathTraversalError,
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

describe('Local filesystem integration', () => {
  let storage: StorageService;
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'armarket-storage-local-'));
    storage = createStorageService({
      FILESYSTEM_DISK: 'local',
      FILESYSTEM_LOCAL_ROOT: path.join(root, 'public'),
      FILESYSTEM_PRIVATE_ROOT: path.join(root, 'private'),
      FILESYSTEM_FAKES_ROOT: path.join(root, 'fakes'),
      FILESYSTEM_SIGNING_SECRET: 'local-storage-test-secret',
    });
  });

  afterEach(() => {
    storage.restoreAll();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('round-trips strings, binary buffers, byte arrays and streams', async () => {
    const disk = storage.disk('local');
    const textKey = 'integration/text/message.txt';
    const binaryKey = 'integration/binary/payload.bin';
    const streamKey = 'integration/streams/payload.txt';
    const bytes = Buffer.from([0, 1, 2, 127, 128, 255]);

    await disk.put(textKey, 'local filesystem works');
    await disk.put(binaryKey, bytes);
    await disk.putStream(streamKey, Readable.from([Buffer.from('stream '), Buffer.from('content')]));

    expect(await disk.get(textKey)).toBe('local filesystem works');
    expect(await disk.getBuffer(binaryKey)).toEqual(bytes);
    expect(Buffer.from(await disk.getBytes(binaryKey))).toEqual(bytes);
    expect(await disk.get(streamKey)).toBe('stream content');
  });

  it('returns metadata and Laravel-style metadata helpers', async () => {
    const disk = storage.disk('local');
    const key = 'integration/metadata/document.txt';
    const content = 'metadata checks';

    await disk.put(key, content, { contentType: 'text/plain' });

    const metadata = await disk.metadata(key);
    expect(metadata.contentLength).toBe(Buffer.byteLength(content));
    expect(metadata.lastModified).toBeInstanceOf(Date);
    expect(metadata.etag).toBeTruthy();
    expect(await disk.size(key)).toBe(Buffer.byteLength(content));
    expect(await disk.lastModified(key)).toBeInstanceOf(Date);
    expect(await disk.mimeType(key)).toBe('text/plain');
    expect(await disk.exists(key)).toBe(true);
    expect(await disk.missing(key)).toBe(false);
  });

  it('copies, moves and deletes files without changing their contents', async () => {
    const disk = storage.disk('local');
    const source = 'integration/operations/source.txt';
    const copied = 'integration/operations/copied.txt';
    const moved = 'integration/operations/moved.txt';

    await disk.put(source, 'operation content');
    await disk.copy(source, copied);
    expect(await disk.get(copied)).toBe('operation content');
    expect(await disk.exists(source)).toBe(true);

    await disk.move(copied, moved);
    expect(await disk.exists(copied)).toBe(false);
    expect(await disk.get(moved)).toBe('operation content');

    await disk.delete(moved);
    expect(await disk.missing(moved)).toBe(true);
  });

  it('lists files under a prefix and deletes only that prefix', async () => {
    const disk = storage.disk('local');
    await disk.put('integration/list/one.txt', 'one');
    await disk.put('integration/list/nested/two.txt', 'two');
    await disk.put('integration/keep/three.txt', 'three');

    const listing = await disk.listAll('integration/list');
    const paths = listedPaths(listing).join(' ');
    expect(paths).toContain('one.txt');
    expect(paths).toContain('two.txt');

    await disk.deleteAll('integration/list');
    expect(await disk.exists('integration/list/one.txt')).toBe(false);
    expect(await disk.exists('integration/list/nested/two.txt')).toBe(false);
    expect(await disk.get('integration/keep/three.txt')).toBe('three');
  });

  it('generates public URLs and signed local URLs', async () => {
    const disk = storage.disk('local');
    const key = 'integration/public/image.txt';
    await disk.put(key, 'public');

    expect(await disk.url(key)).toBe('/uploads/integration/public/image.txt');
    const signedUrl = await disk.signedUrl(key, { expiresIn: '5 minutes' });
    expect(signedUrl).toContain('/uploads/integration/public/image.txt?expires=');
    expect(signedUrl).toContain('&signature=');
  });

  it('keeps private files outside the public root and blocks public URLs', async () => {
    const disk = storage.privateDisk();
    const key = 'kyc/private-document.txt';
    await disk.put(key, 'private');

    expect(await disk.get(key)).toBe('private');
    expect(await disk.visibility(key)).toBe('private');
    await expect(disk.url(key)).rejects.toBeInstanceOf(StorageVisibilityError);
    await expect(disk.signedUrl(key)).rejects.toBeInstanceOf(StorageVisibilityError);
    expect(fs.existsSync(path.join(root, 'public', key))).toBe(false);
    expect(fs.existsSync(path.join(root, 'private', key))).toBe(true);
  });

  it('rejects traversal and encoded traversal keys before filesystem access', async () => {
    const disk = storage.disk('local');
    for (const key of [
      '../outside.txt',
      'nested/../../outside.txt',
      '%2e%2e/outside.txt',
      'nested/%2e%2e/outside.txt',
      '/absolute.txt',
      'C:/windows.txt',
      'nested\\outside.txt',
      'null\0byte.txt',
    ]) {
      await expect(disk.put(key, 'blocked')).rejects.toBeInstanceOf(PathTraversalError);
      await expect(disk.exists(key)).rejects.toBeInstanceOf(PathTraversalError);
    }
    expect(fs.existsSync(path.join(root, 'outside.txt'))).toBe(false);
  });

  it('supports isolated fake disks without writing to the configured root', async () => {
    const fake = storage.fake('local');
    const key = 'integration/fake/fake.txt';

    fake.assertMissing(key);
    await fake.put(key, 'fake content');
    fake.assertExists(key);
    expect(fs.existsSync(path.join(root, 'public', key))).toBe(false);
    storage.restore('local');
  });
});
