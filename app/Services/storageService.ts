import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'node:stream';
// @ts-ignore
import { Disk, DriveManager } from 'flydrive';
// @ts-ignore
import { FSDriver } from 'flydrive/drivers/fs';
// @ts-ignore
import { S3Driver } from 'flydrive/drivers/s3';
export type StorageVisibility = 'public' | 'private';
export type ObjectVisibility = StorageVisibility;
export type ObjectMetaData = {
  contentType?: string;
  contentLength: number;
  etag: string;
  lastModified: Date;
};
export type WriteOptions = {
  visibility?: StorageVisibility;
  contentType?: string;
  contentLength?: number;
  [key: string]: any;
};
export type CopyMoveOptions = WriteOptions & { destinationBucket?: string };
export type ReadOptions = { range?: { start?: number; end?: number } };
export type SignedURLOptions = { expiresIn?: string | number; [key: string]: any };
export type DriverContract = any;


import {
  CustomDiskConfig,
  DiskConfig,
  FilesystemConfigError,
  FilesystemsConfig,
  LocalDiskConfig,
  S3DiskConfig,
  loadFilesystemsConfig,
  validateS3Env,
} from '../../config/filesystems';

export class PathTraversalError extends Error {
  readonly code = 'E_PATH_TRAVERSAL_DETECTED';
  constructor(key: string) {
    super(`Path traversal or unsafe path detected in storage key "${key}".`);
    this.name = 'PathTraversalError';
  }
}

export class StorageVisibilityError extends Error {
  readonly code = 'E_STORAGE_VISIBILITY';
  constructor(message: string) {
    super(message);
    this.name = 'StorageVisibilityError';
  }
}

export type StorageDriverFactory<TConfig extends DiskConfig = CustomDiskConfig> = (
  config: TConfig,
  diskName: string
) => DriverContract;

function parseExpiresInSeconds(expiresIn: string | number | undefined): number {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0) {
    return Math.floor(expiresIn);
  }
  if (typeof expiresIn === 'string') {
    const trimmed = expiresIn.trim().toLowerCase();
    const numOnly = Number(trimmed);
    if (Number.isFinite(numOnly) && numOnly > 0) {
      return Math.floor(numOnly);
    }
    const match = /^(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)$/.exec(
      trimmed
    );
    if (match) {
      const value = Number(match[1]);
      const unit = match[2];
      if (unit.startsWith('s')) return value;
      if (unit.startsWith('m')) return value * 60;
      if (unit.startsWith('h')) return value * 3600;
      if (unit.startsWith('d')) return value * 86400;
    }
  }
  return 1800; // Default 30 minutes
}

export function assertSafeStorageKey(rawKey: string): string {
  if (typeof rawKey !== 'string') {
    throw new PathTraversalError(String(rawKey));
  }
  if (rawKey.includes('\0') || rawKey.startsWith('/') || /^[a-zA-Z]:/.test(rawKey) || rawKey.includes('\\')) {
    throw new PathTraversalError(rawKey);
  }
  let decoded = rawKey;
  try {
    decoded = decodeURIComponent(rawKey);
  } catch {
    throw new PathTraversalError(rawKey);
  }
  if (decoded.includes('\0') || decoded.startsWith('/') || /^[a-zA-Z]:/.test(decoded) || decoded.includes('\\')) {
    throw new PathTraversalError(rawKey);
  }

  for (const candidate of [rawKey, decoded]) {
    const parts = candidate.split('/');
    for (const seg of parts) {
      if (seg === '..') {
        throw new PathTraversalError(rawKey);
      }
    }
  }

  const trimmed = rawKey.replace(/^\/+|\/+$/g, '');
  if (!trimmed || trimmed === '.') {
    throw new PathTraversalError(rawKey);
  }

  const normalized = path.posix.normalize(trimmed);
  if (
    !normalized ||
    normalized === '.' ||
    normalized === '..' ||
    normalized.startsWith('../') ||
    normalized.includes('/../') ||
    normalized.startsWith('/')
  ) {
    throw new PathTraversalError(rawKey);
  }

  return normalized;
}

function assertLocalRootConfinement(rootDir: string, normalizedKey: string): void {
  const absRoot = path.resolve(rootDir);
  const absTarget = path.resolve(absRoot, normalizedKey);
  if (absTarget !== absRoot && !absTarget.startsWith(absRoot + path.sep)) {
    throw new PathTraversalError(normalizedKey);
  }
}

export class StorageDisk {
  readonly name: string;
  protected readonly getRawDisk: () => Disk;
  protected readonly getDiskConfig: () => DiskConfig;
  protected readonly visibilityOverrides: Map<string, ObjectVisibility>;
  protected readonly defaultVisibility?: ObjectVisibility;
  protected readonly onBeforeWrite?: (key: string, options?: WriteOptions) => void;

  constructor(opts: {
    name: string;
    getRawDisk: () => Disk;
    getDiskConfig: () => DiskConfig;
    visibilityOverrides: Map<string, ObjectVisibility>;
    defaultVisibility?: ObjectVisibility;
  }) {
    this.name = opts.name;
    this.getRawDisk = opts.getRawDisk;
    this.getDiskConfig = opts.getDiskConfig;
    this.visibilityOverrides = opts.visibilityOverrides;
    this.defaultVisibility = opts.defaultVisibility;
  }

  protected sanitizeKey(key: string): string {
    const clean = assertSafeStorageKey(key);
    const cfg = this.getDiskConfig();
    if (cfg.driver === 'local') {
      assertLocalRootConfinement((cfg as LocalDiskConfig).root, clean);
    }
    return clean;
  }

  async put(
    key: string,
    contents: string | Uint8Array | Buffer,
    options?: WriteOptions
  ): Promise<void> {
    const clean = this.sanitizeKey(key);
    const payload = Buffer.isBuffer(contents)
      ? new Uint8Array(contents.buffer, contents.byteOffset, contents.byteLength)
      : contents;
    const visibility = options?.visibility ?? this.defaultVisibility ?? this.getDiskConfig().visibility;
    const writeOptions = visibility ? { ...options, visibility } : options;
    await this.getRawDisk().put(clean, payload, writeOptions);
    if (visibility) this.visibilityOverrides.set(clean, visibility);
  }

  async putStream(key: string, contents: Readable, options?: WriteOptions): Promise<void> {
    const clean = this.sanitizeKey(key);
    const visibility = options?.visibility ?? this.defaultVisibility ?? this.getDiskConfig().visibility;
    const writeOptions = visibility ? { ...options, visibility } : options;
    await this.getRawDisk().putStream(clean, contents, writeOptions);
    if (visibility) this.visibilityOverrides.set(clean, visibility);
  }

  async get(key: string): Promise<string> {
    const clean = this.sanitizeKey(key);
    return this.getRawDisk().get(clean);
  }

  async getBytes(key: string, options?: ReadOptions): Promise<Uint8Array> {
    const buf = await this.getBuffer(key, options);
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  async getBuffer(key: string, options?: ReadOptions): Promise<Buffer> {
    const clean = this.sanitizeKey(key);
    const readable = await this.getRawDisk().getStream(clean, options);
    const chunks: Buffer[] = [];
    for await (const chunk of readable) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async stream(key: string, options?: ReadOptions): Promise<Readable> {
    const clean = this.sanitizeKey(key);
    return this.getRawDisk().getStream(clean, options);
  }

  async exists(key: string): Promise<boolean> {
    const clean = this.sanitizeKey(key);
    return this.getRawDisk().exists(clean);
  }

  /** Laravel Storage::missing() equivalent. */
  async missing(key: string): Promise<boolean> {
    return !(await this.exists(key));
  }

  /** Laravel Storage::size() equivalent. */
  async size(key: string): Promise<number> {
    return (await this.metadata(key)).contentLength;
  }

  /** Laravel Storage::lastModified() equivalent. */
  async lastModified(key: string): Promise<Date> {
    return (await this.metadata(key)).lastModified;
  }

  /** Laravel Storage::mimeType() equivalent. */
  async mimeType(key: string): Promise<string | undefined> {
    return (await this.metadata(key)).contentType;
  }

  async delete(key: string): Promise<void> {
    const clean = this.sanitizeKey(key);
    await this.getRawDisk().delete(clean);
    this.visibilityOverrides.delete(clean);
  }

  async deleteAll(prefix: string = '/'): Promise<void> {
    const cleanPrefix = prefix === '/' || prefix === '' ? '/' : this.sanitizeKey(prefix);
    await this.getRawDisk().deleteAll(cleanPrefix);
    if (cleanPrefix === '/') {
      this.visibilityOverrides.clear();
    } else {
      for (const k of Array.from(this.visibilityOverrides.keys())) {
        if (k === cleanPrefix || k.startsWith(`${cleanPrefix}/`)) {
          this.visibilityOverrides.delete(k);
        }
      }
    }
  }

  async copy(source: string, destination: string, options?: CopyMoveOptions): Promise<void> {
    const cleanSource = this.sanitizeKey(source);
    const cleanDestination = this.sanitizeKey(destination);
    await this.getRawDisk().copy(cleanSource, cleanDestination, options);
    const inherited = options?.visibility || this.visibilityOverrides.get(cleanSource);
    if (inherited) {
      this.visibilityOverrides.set(cleanDestination, inherited);
    }
  }

  async move(source: string, destination: string, options?: CopyMoveOptions): Promise<void> {
    const cleanSource = this.sanitizeKey(source);
    const cleanDestination = this.sanitizeKey(destination);
    await this.getRawDisk().move(cleanSource, cleanDestination, options);
    const inherited = options?.visibility || this.visibilityOverrides.get(cleanSource);
    this.visibilityOverrides.delete(cleanSource);
    if (inherited) {
      this.visibilityOverrides.set(cleanDestination, inherited);
    }
  }

  async metadata(key: string): Promise<ObjectMetaData> {
    const clean = this.sanitizeKey(key);
    return this.getRawDisk().getMetaData(clean);
  }

  async visibility(key: string): Promise<ObjectVisibility> {
    const clean = this.sanitizeKey(key);
    const override = this.visibilityOverrides.get(clean);
    if (override) {
      return override;
    }
    return this.getRawDisk().getVisibility(clean);
  }

  async setVisibility(key: string, visibility: ObjectVisibility): Promise<void> {
    const clean = this.sanitizeKey(key);
    await this.getRawDisk().setVisibility(clean, visibility);
    this.visibilityOverrides.set(clean, visibility);
  }

  async url(key: string): Promise<string> {
    const clean = this.sanitizeKey(key);
    const vis = await this.visibility(clean);
    if (vis === 'private') {
      throw new StorageVisibilityError(
        `Cannot generate a public URL for private file "${clean}" on disk "${this.name}". Serve private files through authenticated application routes or signedUrl().`
      );
    }
    return this.getRawDisk().getUrl(clean);
  }

  async signedUrl(key: string, options?: SignedURLOptions): Promise<string> {
    const clean = this.sanitizeKey(key);
    const cfg = this.getDiskConfig();
    if (cfg.driver === 'local' && cfg.visibility === 'private') {
      throw new StorageVisibilityError(
        `Private local storage ("${this.name}") does not expose URLs directly; access "${clean}" via authenticated application routes.`
      );
    }
    return this.getRawDisk().getSignedUrl(clean, options);
  }

  async listAll(
    prefix?: string,
    options?: {
      recursive?: boolean;
      paginationToken?: string;
    }
  ) {
    const cleanPrefix = prefix && prefix !== '/' ? this.sanitizeKey(prefix) : '/';
    return this.getRawDisk().listAll(cleanPrefix, options);
  }

  get raw(): Disk {
    return this.getRawDisk();
  }
}

export class FakeStorageDisk extends StorageDisk {
  private readonly getFakeRaw: () => ReturnType<DriveManager<any>['fake']>;

  constructor(opts: {
    name: string;
    getRawDisk: () => ReturnType<DriveManager<any>['fake']>;
    getDiskConfig: () => DiskConfig;
    visibilityOverrides: Map<string, ObjectVisibility>;
  }) {
    super(opts);
    this.getFakeRaw = opts.getRawDisk;
  }

  assertExists(keys: string | string[]): void {
    const normalized = Array.isArray(keys)
      ? keys.map((k) => assertSafeStorageKey(k))
      : assertSafeStorageKey(keys);
    this.getFakeRaw().assertExists(normalized);
  }

  assertMissing(keys: string | string[]): void {
    const normalized = Array.isArray(keys)
      ? keys.map((k) => assertSafeStorageKey(k))
      : assertSafeStorageKey(keys);
    this.getFakeRaw().assertMissing(normalized);
  }

  clear(): void {
    this.visibilityOverrides.clear();
    this.getFakeRaw().clear();
  }
}

export class StorageService {
  private env: NodeJS.ProcessEnv;
  private config: FilesystemsConfig;
  private customDrivers = new Map<string, StorageDriverFactory<any>>();
  private customDiskConfigs = new Map<string, DiskConfig>();
  private visibilityMap = new Map<string, Map<string, ObjectVisibility>>();
  private fakeDirs = new Map<string, string>();
  private manager!: DriveManager<Record<string, () => DriverContract>>;
  private readonly signingSecret: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.env = env;
    this.config = loadFilesystemsConfig(env);
    this.signingSecret =
      env.FILESYSTEM_SIGNING_SECRET?.trim() ||
      env.JWT_ACCESS_SECRET?.trim() ||
      crypto.randomBytes(32).toString('hex');
    this.rebuildManager();
  }

  private getVisibilityStore(diskName: string): Map<string, ObjectVisibility> {
    let store = this.visibilityMap.get(diskName);
    if (!store) {
      store = new Map<string, ObjectVisibility>();
      this.visibilityMap.set(diskName, store);
    }
    return store;
  }

  private createLocalDriver(diskConfig: LocalDiskConfig): FSDriver {
    if (!fs.existsSync(diskConfig.root)) {
      fs.mkdirSync(diskConfig.root, { recursive: true });
    }

    const isPrivate = diskConfig.visibility === 'private';
    const urlPrefix = (diskConfig.urlPrefix || '/uploads').replace(/\/+$/, '');

    return new FSDriver({
      location: diskConfig.root,
      visibility: diskConfig.visibility,
      urlBuilder: isPrivate
        ? undefined
        : {
            generateURL: async (key: string) => {
              const clean = assertSafeStorageKey(key);
              return `${urlPrefix}/${clean}`;
            },
            generateSignedURL: async (key: string, _filePath: string, options: SignedURLOptions) => {
              const clean = assertSafeStorageKey(key);
              const ttlSec = parseExpiresInSeconds(options?.expiresIn);
              const expires = Math.floor(Date.now() / 1000) + ttlSec;
              const payload = `${clean}:${expires}`;
              const signature = crypto
                .createHmac('sha256', this.signingSecret)
                .update(payload)
                .digest('hex');
              return `${urlPrefix}/${clean}?expires=${expires}&signature=${signature}`;
            },
          },
    });
  }

  private createS3Driver(s3Config: S3DiskConfig): S3Driver {
    const normalizeS3Key = (key: string) => {
      const clean = assertSafeStorageKey(key);
      return s3Config.keyPrefix ? `${s3Config.keyPrefix}/${clean}` : clean;
    };

    const driver = new S3Driver({
      bucket: s3Config.bucket,
      region: s3Config.region,
      credentials: {
        accessKeyId: s3Config.accessKeyId,
        secretAccessKey: s3Config.secretAccessKey,
      },
      ...(s3Config.endpoint ? { endpoint: s3Config.endpoint } : {}),
      forcePathStyle: s3Config.forcePathStyle,
      supportsACL: s3Config.supportsACL,
      visibility: s3Config.visibility,
      ...(s3Config.cdnUrl ? { cdnUrl: s3Config.cdnUrl } : {}),
      ...(s3Config.keyPrefix
        ? {
            urlBuilder: {
              generateURL: async (key: string, bucket: string) => {
                const prefixedKey = normalizeS3Key(key);
                if (s3Config.cdnUrl) {
                  return `${s3Config.cdnUrl.replace(/\/+$/, '')}/${prefixedKey}`;
                }
                if (s3Config.endpoint) {
                  const base = s3Config.endpoint.replace(/\/+$/, '');
                  return s3Config.forcePathStyle
                    ? `${base}/${bucket}/${prefixedKey}`
                    : `${base}/${prefixedKey}`;
                }
                return `https://${bucket}.s3.${s3Config.region}.amazonaws.com/${prefixedKey}`;
              },
            },
          }
        : {}),
    });

    return driver;
  }

  private resolveDiskConfig(rawDiskName: string): DiskConfig {
    const diskName = (rawDiskName || '').trim().toLowerCase();
    const customCfg = this.customDiskConfigs.get(diskName);
    if (customCfg) return customCfg;

    if (diskName === 's3') {
      const cfg = this.config.disks.s3 ?? validateS3Env(this.env);
      this.config.disks.s3 = cfg;
      return cfg;
    }


    const builtIn = this.config.disks[diskName];
    if (!builtIn) {
      throw new FilesystemConfigError(
        `Filesystem disk "${diskName}" is not configured. Available disks: ${this.getConfiguredDiskNames().join(', ')}.`
      );
    }
    return builtIn;
  }

  private buildDriverForDisk(diskName: string): DriverContract {
    const diskConfig = this.resolveDiskConfig(diskName);

    if (diskConfig.driver === 'local') {
      return this.createLocalDriver(diskConfig as LocalDiskConfig);
    }

    if (diskConfig.driver === 's3') {
      return this.createS3Driver(diskConfig as S3DiskConfig);
    }

    const customFactory = this.customDrivers.get(diskConfig.driver);
    if (!customFactory) {
      throw new FilesystemConfigError(
        `No driver registered for driver "${diskConfig.driver}" (disk "${diskName}"). Call storage.extend("${diskConfig.driver}", factory) first.`
      );
    }
    return customFactory(diskConfig, diskName);
  }

  private rebuildManager(): void {
    const services: Record<string, () => DriverContract> = {};
    for (const diskName of this.getConfiguredDiskNames()) {
      services[diskName] = () => this.buildDriverForDisk(diskName);
    }
    if (!services.s3) {
      services.s3 = () => this.buildDriverForDisk('s3');
    }

    this.manager = new DriveManager({
      default: this.config.default,
      services,
      fakes: {
        location: this.config.fakesRoot,
        urlBuilder: {
          generateURL: async (key: string) => `/uploads/${assertSafeStorageKey(key)}`,
          generateSignedURL: async (key: string, _filePath: string, options: SignedURLOptions) => {
            const clean = assertSafeStorageKey(key);
            const ttlSec = parseExpiresInSeconds(options?.expiresIn);
            const expires = Math.floor(Date.now() / 1000) + ttlSec;
            const sig = crypto
              .createHmac('sha256', this.signingSecret)
              .update(`${clean}:${expires}`)
              .digest('hex');
            return `/uploads/${clean}?expires=${expires}&signature=${sig}`;
          },
        },
      },
    });
  }

  getConfiguredDiskNames(): string[] {
    const names = new Set<string>([
      ...Object.keys(this.config.disks),
      ...Array.from(this.customDiskConfigs.keys()),
      's3',
    ]);
    return Array.from(names);
  }

  getDefaultDiskName(): string {
    return this.config.default;
  }

  getPublicDiskName(): string {
    return this.config.publicDisk;
  }

  getPrivateDiskName(): string {
    return this.config.privateDisk;
  }

  getConfig(): FilesystemsConfig {
    return this.config;
  }

  /**
   * Register a custom storage driver factory (Laravel Storage::extend equivalent)
   * without modifying application business logic.
   */
  extend<TConfig extends DiskConfig = CustomDiskConfig>(
    driverName: string,
    factory: StorageDriverFactory<TConfig>,
    diskConfig?: Omit<TConfig, 'driver'> & { diskName?: string }
  ): this {
    const normalizedDriver = driverName.trim().toLowerCase();
    if (!normalizedDriver) {
      throw new FilesystemConfigError('Custom storage driver name must be non-empty.');
    }
    this.customDrivers.set(normalizedDriver, factory as StorageDriverFactory<any>);

    const targetDiskName = (diskConfig?.diskName || normalizedDriver).toLowerCase();
    if (diskConfig || !this.config.disks[targetDiskName]) {
      const { diskName: _ignored, ...rest } = diskConfig || ({} as any);
      this.customDiskConfigs.set(targetDiskName, {
        driver: normalizedDriver,
        visibility: 'public',
        ...rest,
      });
    }

    this.rebuildManager();
    return this;
  }

  /**
   * Register or override a named disk configuration dynamically.
   */
  registerDisk(rawDiskName: string, config: DiskConfig): this {
    const diskName = (rawDiskName || '').trim().toLowerCase();
    this.customDiskConfigs.set(diskName, config);
    this.rebuildManager();
    return this;
  }

  /**
   * Retrieve a disk handle (Laravel Storage::disk('s3') equivalent).
   * Defaults to configured FILESYSTEM_DISK.
   */
  disk(name?: string, defaultVisibility?: ObjectVisibility): StorageDisk {
    const targetName = (name?.trim() || this.config.default).toLowerCase();
    // Eagerly validate config for requested disk (triggers lazy S3 validation if needed)
    this.resolveDiskConfig(targetName);

    return new StorageDisk({
      name: targetName,
      getRawDisk: () => this.manager.use(targetName),
      getDiskConfig: () => this.resolveDiskConfig(targetName),
      visibilityOverrides: this.getVisibilityStore(targetName),
      defaultVisibility,
    });
  }

  publicDisk(): StorageDisk {
    return this.disk(this.config.publicDisk, 'public');
  }

  privateDisk(): StorageDisk {
    return this.disk(this.config.privateDisk, 'private');
  }

  /**
   * Laravel Storage::fake() equivalent: swaps a disk with an isolated temporary FSDriver
   * and returns a FakeStorageDisk with assertExists / assertMissing helpers.
   */
  fake(diskName?: string): FakeStorageDisk {
    const targetName = (diskName?.trim() || this.config.default).toLowerCase();
    if (!fs.existsSync(this.config.fakesRoot)) {
      fs.mkdirSync(this.config.fakesRoot, { recursive: true });
    }
    const fakeSubdir = path.join(this.config.fakesRoot, targetName);
    this.fakeDirs.set(targetName, fakeSubdir);
    this.visibilityMap.set(targetName, new Map<string, ObjectVisibility>());

    const fakeRaw = this.manager.fake(targetName);
    fakeRaw.clear();

    const defaultVis: ObjectVisibility =
      this.config.disks[targetName]?.visibility || (targetName === 'private' ? 'private' : 'public');

    return new FakeStorageDisk({
      name: targetName,
      getRawDisk: () => fakeRaw,
      getDiskConfig: () => ({
        driver: 'local',
        root: fakeSubdir,
        visibility: defaultVis,
        urlPrefix: '/uploads',
      }),
      visibilityOverrides: this.getVisibilityStore(targetName),
    });
  }

  /**
   * Restore a faked disk back to its configured driver and remove temporary fake files.
   */
  restore(diskName?: string): void {
    const targetName = (diskName?.trim() || this.config.default).toLowerCase();
    this.manager.restore(targetName);
    this.visibilityMap.delete(targetName);
    const fakeDir = this.fakeDirs.get(targetName);
    if (fakeDir && fs.existsSync(fakeDir)) {
      fs.rmSync(fakeDir, { recursive: true, force: true });
    }
    this.fakeDirs.delete(targetName);
  }

  restoreAll(): void {
    for (const targetName of Array.from(this.fakeDirs.keys())) {
      this.restore(targetName);
    }
    if (fs.existsSync(this.config.fakesRoot)) {
      try {
        const remaining = fs.readdirSync(this.config.fakesRoot);
        if (remaining.length === 0) {
          fs.rmdirSync(this.config.fakesRoot);
        }
      } catch {
        // ignore cleanup error
      }
    }
  }

  // Convenience proxies to the default configured disk
  put(key: string, contents: string | Uint8Array | Buffer, options?: WriteOptions) {
    return this.disk().put(key, contents, options);
  }
  putStream(key: string, contents: Readable, options?: WriteOptions) {
    return this.disk().putStream(key, contents, options);
  }
  get(key: string) {
    return this.disk().get(key);
  }
  getBytes(key: string, options?: ReadOptions) {
    return this.disk().getBytes(key, options);
  }
  getBuffer(key: string, options?: ReadOptions) {
    return this.disk().getBuffer(key, options);
  }
  stream(key: string, options?: ReadOptions) {
    return this.disk().stream(key, options);
  }
  exists(key: string) {
    return this.disk().exists(key);
  }
  missing(key: string) {
    return this.disk().missing(key);
  }
  size(key: string) {
    return this.disk().size(key);
  }
  lastModified(key: string) {
    return this.disk().lastModified(key);
  }
  mimeType(key: string) {
    return this.disk().mimeType(key);
  }
  delete(key: string) {
    return this.disk().delete(key);
  }
  deleteAll(prefix?: string) {
    return this.disk().deleteAll(prefix);
  }
  copy(source: string, destination: string, options?: CopyMoveOptions) {
    return this.disk().copy(source, destination, options);
  }
  move(source: string, destination: string, options?: CopyMoveOptions) {
    return this.disk().move(source, destination, options);
  }
  metadata(key: string) {
    return this.disk().metadata(key);
  }
  visibility(key: string) {
    return this.disk().visibility(key);
  }
  setVisibility(key: string, visibility: ObjectVisibility) {
    return this.disk().setVisibility(key, visibility);
  }
  url(key: string) {
    return this.disk().url(key);
  }
  signedUrl(key: string, options?: SignedURLOptions) {
    return this.disk().signedUrl(key, options);
  }
  listAll(prefix?: string, options?: { recursive?: boolean; paginationToken?: string }) {
    return this.disk().listAll(prefix, options);
  }
}

export function createStorageService(env: NodeJS.ProcessEnv = process.env): StorageService {
  return new StorageService(env);
}

export const storage = createStorageService(process.env);
export const createTempFakeDir = (prefix = 'flydrive-test-') =>
  fs.mkdtempSync(path.join(os.tmpdir(), prefix));
