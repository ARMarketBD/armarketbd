import { describe, expect, it } from 'vitest';
import {
  FilesystemConfigError,
  loadFilesystemsConfig,
  validateR2Env,
  validateS3Env,
} from '../../config/filesystems';

const s3Env = {
  AWS_BUCKET: 'armarket-test-bucket',
  AWS_DEFAULT_REGION: 'eu-west-1',
  AWS_ACCESS_KEY_ID: 'test-access-key',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
};

const r2Env = {
  CLOUDFLARE_R2_ACCOUNT_ID: 'account-123',
  CLOUDFLARE_R2_BUCKET: 'armarket-assets',
  CLOUDFLARE_R2_ACCESS_KEY_ID: 'r2-access-key',
  CLOUDFLARE_R2_SECRET_ACCESS_KEY: 'r2-secret-key',
};

describe('Filesystem provider configuration', () => {
  it('defaults to isolated local public and private disks without cloud credentials', () => {
    const config = loadFilesystemsConfig({
      FILESYSTEM_LOCAL_ROOT: '/tmp/armarket-public',
      FILESYSTEM_PRIVATE_ROOT: '/tmp/armarket-private',
    });

    expect(config.default).toBe('local');
    expect(config.publicDisk).toBe('local');
    expect(config.privateDisk).toBe('private');
    expect(config.disks.local).toMatchObject({ driver: 'local', visibility: 'public' });
    expect(config.disks.private).toMatchObject({ driver: 'local', visibility: 'private' });
    expect(config.disks.s3).toBeUndefined();
    expect(config.disks.r2).toBeUndefined();
  });

  it('validates standard Amazon S3 credentials and endpoint options', () => {
    expect(validateS3Env({
      ...s3Env,
      AWS_ENDPOINT: 'http://localhost:9000',
      AWS_USE_PATH_STYLE_ENDPOINT: 'true',
      S3_SUPPORTS_ACL: 'false',
      S3_KEY_PREFIX: '/assets/',
      S3_CDN_URL: 'https://cdn.example.com/',
    })).toMatchObject({
      driver: 's3',
      bucket: 'armarket-test-bucket',
      region: 'eu-west-1',
      endpoint: 'http://localhost:9000',
      forcePathStyle: true,
      supportsACL: false,
      keyPrefix: 'assets',
      cdnUrl: 'https://cdn.example.com',
      visibility: 'public',
    });
  });

  it('rejects incomplete Amazon S3 credentials when S3 is selected', () => {
    expect(() => loadFilesystemsConfig({ FILESYSTEM_DISK: 's3' })).toThrow(FilesystemConfigError);
    expect(() => validateS3Env({ ...s3Env, AWS_SECRET_ACCESS_KEY: '' })).toThrow(/AWS_SECRET_ACCESS_KEY/);
  });

  it('configures Cloudflare R2 with its default endpoint, region and S3-compatible options', () => {
    expect(validateR2Env(r2Env)).toMatchObject({
      driver: 's3',
      bucket: 'armarket-assets',
      region: 'auto',
      endpoint: 'https://account-123.r2.cloudflarestorage.com',
      forcePathStyle: true,
      supportsACL: false,
      visibility: 'public',
    });
  });

  it('supports R2 aliases and custom endpoint, CDN and key prefix', () => {
    expect(validateR2Env({
      R2_ACCOUNT_ID: 'alias-account',
      R2_BUCKET: 'alias-bucket',
      R2_ACCESS_KEY_ID: 'alias-key',
      R2_SECRET_ACCESS_KEY: 'alias-secret',
      CLOUDFLARE_R2_ENDPOINT: 'https://objects.example.test/',
      CLOUDFLARE_R2_CDN_URL: 'https://cdn.example.test/',
      CLOUDFLARE_R2_KEY_PREFIX: '/uploads/',
      CLOUDFLARE_R2_VISIBILITY: 'private',
      CLOUDFLARE_R2_FORCE_PATH_STYLE: 'false',
    })).toMatchObject({
      bucket: 'alias-bucket',
      endpoint: 'https://objects.example.test',
      cdnUrl: 'https://cdn.example.test',
      keyPrefix: 'uploads',
      visibility: 'private',
      forcePathStyle: false,
      supportsACL: false,
    });
  });

  it('rejects missing or invalid R2 configuration', () => {
    expect(() => loadFilesystemsConfig({ FILESYSTEM_DISK: 'r2' })).toThrow(FilesystemConfigError);
    expect(() => validateR2Env({ ...r2Env, CLOUDFLARE_R2_BUCKET: '' })).toThrow(/CLOUDFLARE_R2_BUCKET/);
    expect(() => validateR2Env({ ...r2Env, CLOUDFLARE_R2_VISIBILITY: 'shared' })).toThrow(/VISIBILITY/);
    expect(() => validateR2Env({ ...r2Env, CLOUDFLARE_R2_ENDPOINT: 'ftp://r2.example.test' })).toThrow(/http\(s\) URL/);
  });

  it('allows public and private storage to select different providers', () => {
    const config = loadFilesystemsConfig({
      FILESYSTEM_DISK: 'local',
      FILESYSTEM_PUBLIC_DISK: 'r2',
      FILESYSTEM_PRIVATE_DISK: 's3',
      ...s3Env,
      ...r2Env,
    });

    expect(config.publicDisk).toBe('r2');
    expect(config.privateDisk).toBe('s3');
    expect(config.disks.r2?.driver).toBe('s3');
    expect(config.disks.s3?.driver).toBe('s3');
  });
});
