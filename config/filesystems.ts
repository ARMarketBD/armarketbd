import path from 'path';

export type BuiltinDriverName = 'local' | 's3';
export type StorageVisibility = 'public' | 'private';

export interface LocalDiskConfig {
  driver: 'local';
  root: string;
  visibility: StorageVisibility;
  urlPrefix?: string;
}

export interface S3DiskConfig {
  driver: 's3';
  visibility: StorageVisibility;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  forcePathStyle: boolean;
  supportsACL: boolean;
  cdnUrl?: string;
  keyPrefix?: string;
}

export interface CustomDiskConfig {
  driver: string;
  visibility?: StorageVisibility;
  [key: string]: unknown;
}

export type DiskConfig = LocalDiskConfig | S3DiskConfig | CustomDiskConfig;

export interface FilesystemsConfig {
  default: string;
  publicDisk: string;
  privateDisk: string;
  fakesRoot: string;
  disks: {
    local: LocalDiskConfig;
    public: LocalDiskConfig;
    private: LocalDiskConfig;
    s3?: S3DiskConfig;
    r2?: S3DiskConfig;
    [diskName: string]: DiskConfig | undefined;
  };
}

export class FilesystemConfigError extends Error {
  readonly code = 'E_FILESYSTEM_CONFIG';
  constructor(message: string) {
    super(message);
    this.name = 'FilesystemConfigError';
  }
}

function parseBooleanEnv(value: string | undefined, defaultValue: boolean, varName: string): boolean {
  if (value === undefined || value.trim() === '') return defaultValue;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  throw new FilesystemConfigError(`Environment variable ${varName} must be a boolean ("true" or "false"), received "${value}".`);
}

function validateOptionalUrlEnv(value: string | undefined, varName: string): string | undefined {
  if (!value || value.trim() === '') return undefined;
  const trimmed = value.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Unsupported protocol');
    }
    return trimmed.replace(/\/+$/, '');
  } catch {
    throw new FilesystemConfigError(`Environment variable ${varName} must be a valid http(s) URL, received "${value}".`);
  }
}

export function validateS3Env(env: NodeJS.ProcessEnv = process.env): S3DiskConfig {
  const missing: string[] = [];

  const bucket = (env.AWS_BUCKET || env.S3_BUCKET)?.trim() || '';
  const region = (env.AWS_DEFAULT_REGION || env.AWS_REGION || env.S3_REGION)?.trim() || 'us-east-1';
  const accessKeyId = (env.AWS_ACCESS_KEY_ID || env.S3_ACCESS_KEY_ID)?.trim() || '';
  const secretAccessKey = (env.AWS_SECRET_ACCESS_KEY || env.S3_SECRET_ACCESS_KEY)?.trim() || '';

  if (!bucket) missing.push('AWS_BUCKET / S3_BUCKET');
  if (!region) missing.push('AWS_DEFAULT_REGION / S3_REGION');
  if (!accessKeyId) missing.push('AWS_ACCESS_KEY_ID / S3_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('AWS_SECRET_ACCESS_KEY / S3_SECRET_ACCESS_KEY');

  if (missing.length > 0) {
    throw new FilesystemConfigError(
      `Missing required S3 filesystem environment variables: ${missing.join(', ')}. Configure them in .env or switch FILESYSTEM_DISK=local.`
    );
  }

  const endpoint = validateOptionalUrlEnv(env.AWS_ENDPOINT || env.S3_ENDPOINT, 'AWS_ENDPOINT');
  const cdnUrl = validateOptionalUrlEnv(env.AWS_CDN_URL || env.S3_CDN_URL, 'AWS_CDN_URL');
  const pathStyleVal = env.AWS_USE_PATH_STYLE_ENDPOINT ?? env.S3_FORCE_PATH_STYLE;
  const forcePathStyle = parseBooleanEnv(pathStyleVal, Boolean(endpoint), 'AWS_USE_PATH_STYLE_ENDPOINT');
  const supportsACL = parseBooleanEnv(env.S3_SUPPORTS_ACL, true, 'S3_SUPPORTS_ACL');
  const rawVis = env.S3_VISIBILITY?.trim().toLowerCase();
  if (rawVis && rawVis !== 'public' && rawVis !== 'private') {
    throw new FilesystemConfigError(`S3_VISIBILITY must be "public" or "private", received "${env.S3_VISIBILITY}".`);
  }
  const visibility: StorageVisibility = rawVis === 'private' ? 'private' : 'public';
  const keyPrefix = (env.AWS_KEY_PREFIX || env.S3_KEY_PREFIX)?.trim().replace(/^\/+|\/+$/g, '') || undefined;

  return {
    driver: 's3',
    visibility,
    bucket,
    region,
    accessKeyId,
    secretAccessKey,
    endpoint,
    forcePathStyle,
    supportsACL,
    cdnUrl,
    keyPrefix,
  };
}


/**
 * Cloudflare R2 uses the S3 API, but has its own endpoint, credentials and
 * default region. Keeping it as a named disk makes provider selection explicit.
 */
export function validateR2Env(env: NodeJS.ProcessEnv = process.env): S3DiskConfig {
  const accountId = env.CLOUDFLARE_R2_ACCOUNT_ID?.trim() || env.R2_ACCOUNT_ID?.trim() || '';
  const bucket = env.CLOUDFLARE_R2_BUCKET?.trim() || env.R2_BUCKET?.trim() || '';
  const accessKeyId = env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim() || env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = env.CLOUDFLARE_R2_SECRET_ACCESS_KEY?.trim() || env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const missing: string[] = [];
  if (!accountId) missing.push('CLOUDFLARE_R2_ACCOUNT_ID');
  if (!bucket) missing.push('CLOUDFLARE_R2_BUCKET');
  if (!accessKeyId) missing.push('CLOUDFLARE_R2_ACCESS_KEY_ID');
  if (!secretAccessKey) missing.push('CLOUDFLARE_R2_SECRET_ACCESS_KEY');
  if (missing.length) {
    throw new FilesystemConfigError(`Missing required Cloudflare R2 filesystem environment variables: ${missing.join(', ')}. Configure them or switch FILESYSTEM_DISK=local.`);
  }

  const endpoint = validateOptionalUrlEnv(
    env.CLOUDFLARE_R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`,
    'CLOUDFLARE_R2_ENDPOINT'
  );
  const cdnUrl = validateOptionalUrlEnv(env.CLOUDFLARE_R2_CDN_URL || env.R2_CDN_URL, 'CLOUDFLARE_R2_CDN_URL');
  const keyPrefix = (env.CLOUDFLARE_R2_KEY_PREFIX || env.R2_KEY_PREFIX)?.trim().replace(new RegExp('^[/]+|[/]+$', 'g'), '') || undefined;

  const rawVisibility = (env.CLOUDFLARE_R2_VISIBILITY || 'public').trim().toLowerCase();
  if (rawVisibility !== 'public' && rawVisibility !== 'private') {
    throw new FilesystemConfigError(`CLOUDFLARE_R2_VISIBILITY must be "public" or "private", received "${env.CLOUDFLARE_R2_VISIBILITY}".`);
  }

  return {
    driver: 's3',
    visibility: rawVisibility as StorageVisibility,
    bucket,
    region: env.CLOUDFLARE_R2_REGION?.trim() || 'auto',
    accessKeyId,
    secretAccessKey,
    endpoint,
    forcePathStyle: parseBooleanEnv(env.CLOUDFLARE_R2_FORCE_PATH_STYLE, true, 'CLOUDFLARE_R2_FORCE_PATH_STYLE'),
    supportsACL: false,
    cdnUrl,
    keyPrefix,
  };
}

export function validateLocalDiskConfig(env: NodeJS.ProcessEnv = process.env): {
  local: LocalDiskConfig;
  public: LocalDiskConfig;
  private: LocalDiskConfig;
} {
  const cwd = process.cwd();
  const localRootRel = env.FILESYSTEM_LOCAL_ROOT?.trim() || path.join('storage', 'uploads');
  const privateRootRel = env.FILESYSTEM_PRIVATE_ROOT?.trim() || path.join('storage', 'private');

  const urlPrefixRaw = env.FILESYSTEM_LOCAL_URL?.trim() || '/uploads';
  const urlPrefix = urlPrefixRaw.startsWith('http://') || urlPrefixRaw.startsWith('https://')
    ? urlPrefixRaw.replace(/\/+$/, '')
    : `/${urlPrefixRaw.replace(/^\/+|\/+$/g, '')}`;

  const publicLocalConfig: LocalDiskConfig = {
    driver: 'local',
    root: path.resolve(cwd, localRootRel),
    visibility: 'public',
    urlPrefix: urlPrefix === '/' ? '/uploads' : urlPrefix,
  };

  const privateLocalConfig: LocalDiskConfig = {
    driver: 'local',
    root: path.resolve(cwd, privateRootRel),
    visibility: 'private',
  };

  return {
    local: publicLocalConfig,
    public: { ...publicLocalConfig },
    private: privateLocalConfig,
  };
}

export function loadFilesystemsConfig(
  env: NodeJS.ProcessEnv = process.env,
  extraDiskNames: string[] = []
): FilesystemsConfig {
  const localDisks = validateLocalDiskConfig(env);

  const defaultDisk = (env.FILESYSTEM_DISK?.trim() || 'local').toLowerCase();
  const allowedDiskNames = new Set(['local', 'public', 'private', 's3', 'r2', ...extraDiskNames]);

  if (!allowedDiskNames.has(defaultDisk)) {
    throw new FilesystemConfigError(
      `Invalid FILESYSTEM_DISK="${env.FILESYSTEM_DISK}". Supported disks: ${Array.from(allowedDiskNames).join(', ')}.`
    );
  }

  // Strictly validate the active disk immediately; validate S3 lazily unless it is the active disk
  let s3Config: S3DiskConfig | undefined;
  let r2Config: S3DiskConfig | undefined;
  const publicDiskEnv = env.FILESYSTEM_PUBLIC_DISK?.trim().toLowerCase();
  const privateDiskEnv = env.FILESYSTEM_PRIVATE_DISK?.trim().toLowerCase();
  if (defaultDisk === 's3' || publicDiskEnv === 's3' || privateDiskEnv === 's3') s3Config = validateS3Env(env);
  if (defaultDisk === 'r2' || publicDiskEnv === 'r2' || privateDiskEnv === 'r2') r2Config = validateR2Env(env);

  const publicDisk = (env.FILESYSTEM_PUBLIC_DISK?.trim() || (['s3', 'r2'].includes(defaultDisk) ? defaultDisk : 'local')).toLowerCase();
  const privateDisk = (env.FILESYSTEM_PRIVATE_DISK?.trim() || 'private').toLowerCase();

  if (!allowedDiskNames.has(publicDisk)) {
    throw new FilesystemConfigError(`Invalid FILESYSTEM_PUBLIC_DISK="${env.FILESYSTEM_PUBLIC_DISK}".`);
  }
  if (!allowedDiskNames.has(privateDisk)) {
    throw new FilesystemConfigError(`Invalid FILESYSTEM_PRIVATE_DISK="${env.FILESYSTEM_PRIVATE_DISK}".`);
  }

  return {
    default: defaultDisk,
    publicDisk,
    privateDisk,
    fakesRoot: path.resolve(process.cwd(), env.FILESYSTEM_FAKES_ROOT?.trim() || path.join('storage', 'private', '.flydrive-fakes')),
    disks: {
      local: localDisks.local,
      public: localDisks.public,
      private: localDisks.private,
      ...(s3Config ? { s3: s3Config } : {}),
      ...(r2Config ? { r2: r2Config } : {}),
    },
  };
}
