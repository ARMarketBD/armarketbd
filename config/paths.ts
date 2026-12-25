import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * Each test file gets its own temporary data folder, like its own temporary database.
 * Without this, tests read each other's leftovers and write test accounts into real data.
 */
function resolveDataDir(): string {
  const isVitest = process.env.VITEST === 'true' && process.env.AR_TEST_USE_MAIN_DB !== 'true';
  if (!isVitest) return process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(STORAGE_ROOT, 'data');
  const shared = globalThis as { __arTestDataDir?: string };
  if (!shared.__arTestDataDir) {
    const prefix = 'armarket-vitest-data-';
    // Test workers are stopped without an exit event, so remove folders left by earlier runs here.
    for (const name of fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith(prefix))) {
      const old = path.join(os.tmpdir(), name);
      const stat = fs.statSync(old, { throwIfNoEntry: false });
      if (stat && Date.now() - stat.mtimeMs > 60 * 60 * 1000) fs.rmSync(old, { recursive: true, force: true });
    }
    shared.__arTestDataDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  }
  return shared.__arTestDataDir;
}

/**
 * Runtime storage locations (relative to the process working directory).
 *
 * storage/
 * ├── data/     SQLite database and JSON snapshot files
 * ├── uploads/  Publicly served uploads (mounted at the /uploads URL prefix)
 * └── private/  Private files (KYC, temp staging, FlyDrive fakes); never served
 *
 * Public URLs keep the /uploads/... prefix, so stored URLs remain valid.
 */
export const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
export const DATA_DIR = resolveDataDir();
export const UPLOADS_DIR = path.join(STORAGE_ROOT, 'uploads');
export const PRIVATE_STORAGE_DIR = path.join(STORAGE_ROOT, 'private');

export const PLATFORM_SETTINGS_FILE = path.join(DATA_DIR, 'platform_settings.json');
