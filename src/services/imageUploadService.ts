export type ClientUploadScope =
  | 'products'
  | 'profiles'
  | 'banners'
  | 'groups'
  | 'coupons'
  | 'tickets'
  | 'reviews'
  | 'feed'
  | 'blog'
  | 'general';

export const SUPPORTED_RASTER_AND_VECTOR_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/jfif',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/bmp',
  'image/x-ms-bmp',
  'image/tiff',
  'image/x-tiff',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
]);

export const SUPPORTED_IMAGE_EXT_REGEX =
  /\.(png|jpe?g|jfif|webp|avif|gif|bmp|tiff?|heic|heif|ico|svg|raw|cr2|nef|arw|dng)$/i;

const EXPLICIT_NON_IMAGE_EXT_REGEX =
  /\.(mp4|mov|avi|mkv|webm|wmv|flv|m4v|3gp|mp3|wav|ogg|m4a|pdf|zip|rar|7z|exe|sh|js|html?|css|txt|csv|json)$/i;

export const KYC_MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const STRICT_KYC_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const STRICT_KYC_EXT_REGEX = /\.(jpe?g|png|webp|avif)$/i;

export function isStrictKycImageFile(file: File): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  const name = (file.name || '').trim().toLowerCase();

  if (mime.startsWith('video/') || mime.startsWith('audio/') || EXPLICIT_NON_IMAGE_EXT_REGEX.test(name)) {
    return false;
  }

  if (mime) {
    if (STRICT_KYC_MIME_TYPES.has(mime)) {
      return !name || STRICT_KYC_EXT_REGEX.test(name) || !name.includes('.');
    }
    if (mime === 'application/octet-stream' || mime === 'binary/octet-stream') {
      return STRICT_KYC_EXT_REGEX.test(name);
    }
    return false;
  }

  return STRICT_KYC_EXT_REGEX.test(name);
}

export function isSupportedImageFile(file: File, allowSvg = true): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (!allowSvg && (mime === 'image/svg+xml' || /\.svg$/i.test(name))) {
    return false;
  }
  if (mime.startsWith('video/') || mime.startsWith('audio/') || EXPLICIT_NON_IMAGE_EXT_REGEX.test(name)) {
    return false;
  }
  if (mime.startsWith('image/')) {
    return true;
  }
  if (mime && SUPPORTED_RASTER_AND_VECTOR_MIME_TYPES.has(mime)) {
    return true;
  }
  if (SUPPORTED_IMAGE_EXT_REGEX.test(name)) {
    return true;
  }
  // Allow browsers that report empty or generic octet-stream MIME for unusual image formats; server Sharp validates signature
  return !mime || mime === 'application/octet-stream';
}

export interface UploadOptimizedImageResult {
  success: boolean;
  url: string;
  filename: string;
  mimeType: string;
  size: number;
  optimizationStatus?: string;
}

/**
 * Automatically uploads any non-KYC image (all image formats & sizes)
 * to the Express Sharp optimization queue endpoint and returns the hosted URL immediately.
 */
export async function uploadOptimizedImage(
  fileOrBlob: File | Blob,
  scope: ClientUploadScope = 'general',
  filenameOverride?: string
): Promise<UploadOptimizedImageResult> {
  const formData = new FormData();
  if (fileOrBlob instanceof File) {
    formData.append('file', fileOrBlob, filenameOverride || fileOrBlob.name);
  } else {
    const ext = fileOrBlob.type === 'image/png' ? 'png' : fileOrBlob.type === 'image/webp' ? 'webp' : 'jpg';
    formData.append('file', fileOrBlob, filenameOverride || `${scope}-upload-${Date.now()}.${ext}`);
  }
  formData.append('scope', scope);

  const res = await fetch(`/api/upload/image?scope=${encodeURIComponent(scope)}`, {
    method: 'POST',
    body: formData,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.url) {
    throw new Error(data.error || 'Failed to upload image to server.');
  }

  return data as UploadOptimizedImageResult;
}
