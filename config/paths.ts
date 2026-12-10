import path from 'path';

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
export const DATA_DIR = path.join(STORAGE_ROOT, 'data');
export const UPLOADS_DIR = path.join(STORAGE_ROOT, 'uploads');
export const PRIVATE_STORAGE_DIR = path.join(STORAGE_ROOT, 'private');

export const PLATFORM_SETTINGS_FILE = path.join(DATA_DIR, 'platform_settings.json');
