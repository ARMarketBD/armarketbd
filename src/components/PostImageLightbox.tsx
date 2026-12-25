import React, { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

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
  }, [safeImages.length]);

  if (safeImages.length === 0) return null;

  const activeSrc = safeImages[currentIndex] || safeImages[0];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="post-image-lightbox" showCloseButton={false} aria-describedby={undefined} onClick={onClose} className="flex items-center justify-center top-0 left-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 rounded-none bg-transparent p-4 ring-0 sm:max-w-none">
        <DialogTitle className="sr-only">Full image view</DialogTitle>
      {/* Top Toolbar */}
      <div
        className="fixed top-3 sm:top-5 left-4 right-4 z-[125] flex items-center justify-between gap-3 pointer-events-none"
      >
        <div className="flex items-center gap-2 pointer-events-auto">
          {safeImages.length > 1 && (
            <span className="px-3 py-1.5 rounded-full bg-black/80 border border-white/15 text-white text-xs font-bold tabular-nums shadow-lg">
              {currentIndex + 1} / {safeImages.length}
            </span>
          )}
          {caption && (
            <span className="hidden sm:inline-block max-w-md truncate px-3.5 py-1.5 rounded-full bg-black/80 border border-white/15 text-white/90 text-xs font-medium shadow-lg">
              {caption}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <Button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed((prev) => !prev);
            }}
            aria-label={isZoomed ? 'Zoom out' : 'Zoom in'}
            title={isZoomed ? 'Reset zoom' : 'Zoom in'}
            variant="outline" size="icon-lg" className="rounded-full"
          >
            {isZoomed ? <ZoomOut /> : <ZoomIn />}
          </Button>

          <Button
            type="button"
            data-testid="lightbox-close-btn"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Close full image view"
            title="Close (Esc)"
            variant="outline" size="icon-lg" className="rounded-full"
          >
            <X />
          </Button>
        </div>
      </div>

      {/* Previous Button (Multi-photo posts) */}
      {safeImages.length > 1 && (
        <Button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsZoomed(false);
            setCurrentIndex((prev) => (prev - 1 + safeImages.length) % safeImages.length);
          }}
          aria-label="Previous image"
          variant="outline" size="icon-lg" className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-[125] sm:w-11 rounded-full"
        >
          <ChevronLeft />
        </Button>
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
        <Button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsZoomed(false);
            setCurrentIndex((prev) => (prev + 1) % safeImages.length);
          }}
          aria-label="Next image"
          variant="outline" size="icon-lg" className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-[125] sm:w-11 rounded-full"
        >
          <ChevronRight />
        </Button>
      )}
      </DialogContent>
    </Dialog>
  );
};
