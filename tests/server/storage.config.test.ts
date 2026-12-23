import { describe, expect, it } from 'vitest';
import {
  FilesystemConfigError,
  loadFilesystemsConfig,
  validateS3Env,
} from '../../config/filesystems';

const awsEnv = {
  AWS_BUCKET: 'armarket-test-bucket',
  AWS_DEFAULT_REGION: 'eu-west-1',
  AWS_ACCESS_KEY_ID: 'test-access-key',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
};

describe('Filesystem provider configuration', () => {
  it('defaults to local storage without cloud credentials', () => {
    const config = loadFilesystemsConfig({
      FILESYSTEM_DISK: 'local',
      FILESYSTEM_LOCAL_ROOT: '/tmp/armarket-public',
      FILESYSTEM_PRIVATE_ROOT: '/tmp/armarket-private',
    });

    expect(config.default).toBe('local');
    expect(config.publicDisk).toBe('local');
    expect(config.privateDisk).toBe('private');
    expect(config.disks.local).toMatchObject({ driver: 'local', visibility: 'public' });
    expect(config.disks.private).toMatchObject({ driver: 'local', visibility: 'private' });
    expect(config.disks.s3).toBeUndefined();
  });

  it('validates standard Amazon S3 configuration', () => {
    expect(validateS3Env({
      ...awsEnv,
      AWS_USE_PATH_STYLE_ENDPOINT: 'false',
    })).toMatchObject({
      driver: 's3',
      bucket: 'armarket-test-bucket',
      region: 'eu-west-1',
      forcePathStyle: false,
      supportsACL: false,
      visibility: 'public',
    });
  });

  it('uses the same AWS variables and S3 driver for Cloudflare R2', () => {
    expect(validateS3Env({
      ...awsEnv,
      AWS_DEFAULT_REGION: 'auto',
      AWS_ENDPOINT: 'https://account-123.r2.cloudflarestorage.com',
      AWS_USE_PATH_STYLE_ENDPOINT: 'false',
    })).toMatchObject({
      driver: 's3',
      bucket: 'armarket-test-bucket',
      region: 'auto',
      endpoint: 'https://account-123.r2.cloudflarestorage.com',
      forcePathStyle: false,
      supportsACL: false,
    });
  });

  it('rejects incomplete credentials when S3-compatible storage is selected', () => {
    expect(() => loadFilesystemsConfig({ FILESYSTEM_DISK: 's3' })).toThrow(FilesystemConfigError);
    expect(() => validateS3Env({ ...awsEnv, AWS_SECRET_ACCESS_KEY: '' })).toThrow(/AWS_SECRET_ACCESS_KEY/);
  });

  it('rejects invalid endpoint URLs and path-style values', () => {
    expect(() => validateS3Env({ ...awsEnv, AWS_ENDPOINT: 'ftp://storage.example.test' })).toThrow(/http\\(s\\) URL/);
    expect(() => validateS3Env({ ...awsEnv, AWS_USE_PATH_STYLE_ENDPOINT: 'sometimes' })).toThrow(/boolean/);
  });

  it('selects the S3-compatible disk when configured as the default', () => {
    const config = loadFilesystemsConfig({
      FILESYSTEM_DISK: 's3',
      ...awsEnv,
    });

    expect(config.default).toBe('s3');
    expect(config.publicDisk).toBe('s3');
    expect(config.disks.s3?.driver).toBe('s3');
  });
});
