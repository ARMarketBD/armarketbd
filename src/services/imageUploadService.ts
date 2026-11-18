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
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
]);

export const SUPPORTED_IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

export function isSupportedImageFile(file: File, allowSvg = true): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (!allowSvg && (mime === 'image/svg+xml' || /\.svg$/i.test(name))) {
    return false;
  }
  if (mime && SUPPORTED_RASTER_AND_VECTOR_MIME_TYPES.has(mime)) {
    return true;
  }
  return SUPPORTED_IMAGE_EXT_REGEX.test(name);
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
 * Automatically uploads any non-KYC image (JPG, JPEG, PNG, WebP, AVIF, GIF, SVG)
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
