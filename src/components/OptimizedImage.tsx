import React from 'react';

export interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** Set true for above-the-fold hero/LCP images so they load eagerly instead of lazily */
  priority?: boolean;
}

const RESPONSIVE_WIDTHS = [320, 640, 960, 1280];

function isOptimizableServerUpload(src: string | undefined): boolean {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed.startsWith('/uploads/')) return false;
  const lower = trimmed.toLowerCase().split('?')[0];
  if (lower.includes('/kyc/') || lower.startsWith('/uploads/kyc')) return false;
  if (lower.endsWith('.svg')) return false;
  return true;
}

function buildResponsiveSrcSet(src: string): string {
  const cleanPath = src.split('?')[0];
  return RESPONSIVE_WIDTHS.map((w) => `${cleanPath}?w=${w} ${w}w`).join(', ');
}

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  srcSet,
  sizes,
  loading,
  decoding,
  priority = false,
  ...rest
}) => {
  const normalizedSrc = typeof src === 'string' ? src.trim() : src;
  if (!normalizedSrc) {
    return null;
  }

  const canBuildSrcSet = !srcSet && isOptimizableServerUpload(normalizedSrc);
  const resolvedSrcSet = canBuildSrcSet ? buildResponsiveSrcSet(normalizedSrc) : srcSet;
  const resolvedSizes = canBuildSrcSet && !sizes ? '100vw' : sizes;
  const resolvedLoading = loading ?? (priority ? 'eager' : 'lazy');
  const resolvedDecoding = decoding ?? 'async';

  return (
    <img
      src={normalizedSrc}
      srcSet={resolvedSrcSet}
      sizes={resolvedSizes}
      loading={resolvedLoading}
      decoding={resolvedDecoding}
      {...(priority ? { fetchPriority: 'high' as const } : {})}
      {...rest}
    />
  );
};

export default OptimizedImage;
