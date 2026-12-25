import React, { useEffect, useRef, useState } from 'react';
import { LevelTierKey } from '../types/marketplace';
import {
  fetchPublicSellerBadges,
  getCachedPublicSellerLevel,
  getDefaultBadgeUrl,
  PublicSellerLevelInfo,
} from '../services/levelApi';
import { Button } from './ui/button';

interface SellerLevelBadgeProps {
  sellerId?: string | null;
  level?: LevelTierKey | null;
  label?: string | null;
  badgeUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  testId?: string;
}

const SIZE_CLASSES: Record<NonNullable<SellerLevelBadgeProps['size']>, string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-[18px] h-[18px]',
  lg: 'w-5 h-5',
};

function resolveTierDisplayLabel(level: LevelTierKey, explicitLabel?: string | null): string {
  if (explicitLabel && explicitLabel.trim()) return explicitLabel;
  if (level === 'bronze') return 'Bronze Seller';
  if (level === 'silver') return 'Silver Seller';
  if (level === 'gold') return 'Gold Seller';
  return '';
}

export function useResolvedSellerLevel(
  sellerId?: string | null,
  explicitLevel?: LevelTierKey | null,
  explicitLabel?: string | null,
  explicitBadgeUrl?: string | null
): PublicSellerLevelInfo | null {
  const [resolved, setResolved] = useState<PublicSellerLevelInfo | null>(() => {
    if (explicitLevel && explicitLevel !== 'unqualified') {
      return {
        level: explicitLevel,
        label: resolveTierDisplayLabel(explicitLevel, explicitLabel),
        badgeUrl: explicitBadgeUrl || getDefaultBadgeUrl(explicitLevel),
      };
    }
    return getCachedPublicSellerLevel(sellerId);
  });

  useEffect(() => {
    if (explicitLevel) {
      if (explicitLevel === 'unqualified') {
        setResolved(null);
      } else {
        setResolved({
          level: explicitLevel,
          label: resolveTierDisplayLabel(explicitLevel, explicitLabel),
          badgeUrl: explicitBadgeUrl || getDefaultBadgeUrl(explicitLevel),
        });
      }
      return;
    }

    if (!sellerId) {
      setResolved(null);
      return;
    }

    const cached = getCachedPublicSellerLevel(sellerId);
    if (cached) {
      setResolved(cached);
      return;
    }

    let cancelled = false;
    fetchPublicSellerBadges().then((map) => {
      if (cancelled) return;
      const found = map[sellerId] || null;
      setResolved(found);
    });
    return () => {
      cancelled = true;
    };
  }, [sellerId, explicitLevel, explicitLabel, explicitBadgeUrl]);

  return resolved;
}

/**
 * Compact inline Seller Level 3D Badge (Bronze / Silver / Gold).
 * - Never renders for 'unqualified' accounts or customers.
 * - Preserves the exact original 3D badge image without modifying shape, star, wing, color, or texture.
 * - Supports Desktop hover tooltip + Mobile tap popover showing the Level Name.
 */
export const SellerLevelBadge: React.FC<SellerLevelBadgeProps> = ({
  sellerId,
  level,
  label,
  badgeUrl,
  size = 'sm',
  className = '',
  testId,
}) => {
  const resolved = useResolvedSellerLevel(sellerId, level, label, badgeUrl);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen]);

  if (!resolved || resolved.level === 'unqualified') {
    return null;
  }

  const finalUrl = resolved.badgeUrl || getDefaultBadgeUrl(resolved.level);
  if (!finalUrl) return null;

  const displayLabel = resolveTierDisplayLabel(resolved.level, resolved.label);

  return (
    <span
      ref={containerRef}
      className={`relative inline-flex items-center justify-center align-middle shrink-0 ${className}`}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <Button variant="plain" size="plain"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        title={displayLabel}
        aria-label={displayLabel}
        data-testid={testId || `seller-level-badge-${sellerId || resolved.level}`}
        data-seller-level={resolved.level}
        className="inline-flex items-center justify-center p-0 m-0 border-0 bg-transparent cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-xs"
      >
        <img
          src={finalUrl}
          alt={displayLabel}
          className={`${SIZE_CLASSES[size]} object-contain shrink-0 select-none pointer-events-none`}
          loading="lazy"
        />
      </Button>

      {isOpen && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-50 px-2.5 py-1 rounded-lg bg-foreground text-background text-2xs font-bold whitespace-nowrap shadow-lg pointer-events-none animate-in fade-in duration-100"
        >
          {displayLabel}
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-background/20" />
        </span>
      )}
    </span>
  );
};
