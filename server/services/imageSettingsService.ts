import fs from 'fs';
import path from 'path';

export interface ImageOptimizationConfig {
  avifQuality: number;
  avifEffort: number;
  webpQuality: number;
  webpAlphaQuality: number;
  webpEffort: number;
  responsiveWidths: number[];
  maxDimension: number;
  qualityVersion: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'platform_settings.json');

const DEFAULT_CONFIG: ImageOptimizationConfig = {
  avifQuality: 78,
  avifEffort: 4,
  webpQuality: 84,
  webpAlphaQuality: 92,
  webpEffort: 4,
  responsiveWidths: [320, 640, 960, 1280],
  maxDimension: 1920,
  qualityVersion: 1,
};

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizeWidths(val: unknown, fallback: number[]): number[] {
  if (typeof val === 'string') {
    const parsed = val
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 120 && n <= 3840)
      .map((n) => Math.round(n));
    return parsed.length > 0 ? Array.from(new Set(parsed)).sort((a, b) => a - b) : fallback;
  }
  if (Array.isArray(val)) {
    const parsed = val
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n >= 120 && n <= 3840)
      .map((n) => Math.round(n));
    return parsed.length > 0 ? Array.from(new Set(parsed)).sort((a, b) => a - b) : fallback;
  }
  return fallback;
}

function readPlatformJson(): Record<string, any> {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[ImageSettingsService] Could not parse platform_settings.json:', err);
  }
  return {};
}

function writePlatformJson(data: Record<string, any>): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${SETTINGS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, SETTINGS_FILE);
}

export function getImageSettings(): ImageOptimizationConfig {
  const platformData = readPlatformJson();
  const stored = (platformData.imageOptimization || {}) as Partial<ImageOptimizationConfig>;

  const envAvifQ = process.env.IMAGE_AVIF_QUALITY;
  const envAvifEffort = process.env.IMAGE_AVIF_EFFORT;
  const envWebpQ = process.env.IMAGE_WEBP_QUALITY;
  const envWebpAlphaQ = process.env.IMAGE_WEBP_ALPHA_QUALITY;
  const envWebpEffort = process.env.IMAGE_WEBP_EFFORT;
  const envWidths = process.env.IMAGE_RESPONSIVE_WIDTHS;
  const envMaxDim = process.env.IMAGE_MAX_DIMENSION;

  return {
    avifQuality: clampInt(envAvifQ ?? stored.avifQuality, 45, 95, DEFAULT_CONFIG.avifQuality),
    avifEffort: clampInt(envAvifEffort ?? stored.avifEffort, 0, 9, DEFAULT_CONFIG.avifEffort),
    webpQuality: clampInt(envWebpQ ?? stored.webpQuality, 50, 95, DEFAULT_CONFIG.webpQuality),
    webpAlphaQuality: clampInt(envWebpAlphaQ ?? stored.webpAlphaQuality, 50, 100, DEFAULT_CONFIG.webpAlphaQuality),
    webpEffort: clampInt(envWebpEffort ?? stored.webpEffort, 0, 6, DEFAULT_CONFIG.webpEffort),
    responsiveWidths: sanitizeWidths(envWidths ?? stored.responsiveWidths, DEFAULT_CONFIG.responsiveWidths),
    maxDimension: clampInt(envMaxDim ?? stored.maxDimension, 640, 4096, DEFAULT_CONFIG.maxDimension),
    qualityVersion: clampInt(stored.qualityVersion, 1, 1_000_000, DEFAULT_CONFIG.qualityVersion),
  };
}

export function updateImageSettings(
  updates: Partial<Omit<ImageOptimizationConfig, 'qualityVersion'>>
): ImageOptimizationConfig {
  const platformData = readPlatformJson();
  const current = getImageSettings();

  const next: ImageOptimizationConfig = {
    avifQuality:
      updates.avifQuality !== undefined
        ? clampInt(updates.avifQuality, 45, 95, current.avifQuality)
        : current.avifQuality,
    avifEffort:
      updates.avifEffort !== undefined
        ? clampInt(updates.avifEffort, 0, 9, current.avifEffort)
        : current.avifEffort,
    webpQuality:
      updates.webpQuality !== undefined
        ? clampInt(updates.webpQuality, 50, 95, current.webpQuality)
        : current.webpQuality,
    webpAlphaQuality:
      updates.webpAlphaQuality !== undefined
        ? clampInt(updates.webpAlphaQuality, 50, 100, current.webpAlphaQuality)
        : current.webpAlphaQuality,
    webpEffort:
      updates.webpEffort !== undefined
        ? clampInt(updates.webpEffort, 0, 6, current.webpEffort)
        : current.webpEffort,
    responsiveWidths:
      updates.responsiveWidths !== undefined
        ? sanitizeWidths(updates.responsiveWidths, current.responsiveWidths)
        : current.responsiveWidths,
    maxDimension:
      updates.maxDimension !== undefined
        ? clampInt(updates.maxDimension, 640, 4096, current.maxDimension)
        : current.maxDimension,
    qualityVersion: current.qualityVersion,
  };

  const qualityChanged =
    next.avifQuality !== current.avifQuality ||
    next.avifEffort !== current.avifEffort ||
    next.webpQuality !== current.webpQuality ||
    next.webpAlphaQuality !== current.webpAlphaQuality ||
    next.webpEffort !== current.webpEffort ||
    next.maxDimension !== current.maxDimension ||
    JSON.stringify(next.responsiveWidths) !== JSON.stringify(current.responsiveWidths);

  if (qualityChanged) {
    next.qualityVersion = current.qualityVersion + 1;
  }

  platformData.imageOptimization = next;
  writePlatformJson(platformData);

  return next;
}
