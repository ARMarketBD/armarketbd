import React, { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';

export interface PostImageLightboxProps {
  images: string[];
  initialIndex?: number;
  caption?: string;
  onClose: () => void;
}

export const PostImageLightbox: React.FC<PostImageLightboxProps> = ({
  images,
  initialIndex = 0,
  caption,
  onClose,
}) => {
  const safeImages = Array.isArray(images) ? images.filter(Boolean) : [];
  const [currentIndex, setCurrentIndex] = useState<number>(
    Math.min(Math.max(0, initialIndex), Math.max(0, safeImages.length - 1))
  );
  const [isZoomed, setIsZoomed] = useState<boolean>(false);

  useEffect(() => {
    setCurrentIndex(Math.min(Math.max(0, initialIndex), Math.max(0, safeImages.length - 1)));
    setIsZoomed(false);
  }, [initialIndex, safeImages.length]);

  useEffect(() => {
    if (safeImages.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (safeImages.length > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsZoomed(false);
        setCurrentIndex((prev) => (prev - 1 + safeImages.length) % safeImages.length);
      } else if (safeImages.length > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        setIsZoomed(false);
        setCurrentIndex((prev) => (prev + 1) % safeImages.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, safeImages.length]);

  if (safeImages.length === 0) return null;

  const activeSrc = safeImages[currentIndex] || safeImages[0];

  return (
    <div
      data-testid="post-image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Full image view"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="fixed top-3 sm:top-5 left-4 right-4 z-[125] flex items-center justify-between gap-3 pointer-events-none"
      >
        <div className="flex items-center gap-2 pointer-events-auto">
          {safeImages.length > 1 && (
            <span className="px-3 py-1.5 rounded-full bg-slate-900/80 border border-white/15 text-white text-xs font-bold tabular-nums shadow-lg">
              {currentIndex + 1} / {safeImages.length}
            </span>
          )}
          {caption && (
            <span className="hidden sm:inline-block max-w-md truncate px-3.5 py-1.5 rounded-full bg-slate-900/80 border border-white/15 text-slate-100 text-xs font-medium shadow-lg">
              {caption}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed((prev) => !prev);
            }}
            aria-label={isZoomed ? 'Zoom out' : 'Zoom in'}
            title={isZoomed ? 'Reset zoom' : 'Zoom in'}
            className="w-10 h-10 rounded-full bg-slate-900/85 hover:bg-[#008080] text-white border border-white/20 flex items-center justify-center shadow-lg transition-colors cursor-pointer"
          >
            {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
          </button>

          <button
            type="button"
            data-testid="lightbox-close-btn"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Close full image view"
            title="Close (Esc)"
            className="w-10 h-10 rounded-full bg-slate-900/85 hover:bg-rose-600 text-white border border-white/20 flex items-center justify-center shadow-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Previous Button (Multi-photo posts) */}
      {safeImages.length > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsZoomed(false);
            setCurrentIndex((prev) => (prev - 1 + safeImages.length) % safeImages.length);
          }}
          aria-label="Previous image"
          className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-[125] w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-900/80 hover:bg-[#008080] text-white border border-white/20 flex items-center justify-center shadow-xl transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}

      {/* Main Uncropped Full Image */}
      <div
        className={`relative max-w-[92vw] max-h-[86vh] flex items-center justify-center ${
          isZoomed ? 'overflow-auto max-w-[96vw] max-h-[90vh]' : 'overflow-hidden'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <OptimizedImage
          src={activeSrc}
          alt={caption ? `${caption} (${currentIndex + 1})` : `Full view photo ${currentIndex + 1}`}
          referrerPolicy="no-referrer"
          onClick={() => setIsZoomed((prev) => !prev)}
          className={`rounded-xl shadow-2xl transition-transform duration-200 select-none ${
            isZoomed
              ? 'max-w-none max-h-none scale-125 sm:scale-150 cursor-zoom-out'
              : 'max-w-[90vw] max-h-[84vh] w-auto h-auto object-contain cursor-zoom-in'
          }`}
        />
      </div>

      {/* Next Button (Multi-photo posts) */}
      {safeImages.length > 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsZoomed(false);
            setCurrentIndex((prev) => (prev + 1) % safeImages.length);
          }}
          aria-label="Next image"
          className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-[125] w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-900/80 hover:bg-[#008080] text-white border border-white/20 flex items-center justify-center shadow-xl transition-colors cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}
    </div>
  );
};
