import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Store } from 'lucide-react';
import { Seller } from '../types/marketplace';
import { SellerProfileCard, mapPublicSellerRecord } from './SellerProfileCard';

interface FeaturedSellersProps {
  onVisitSeller: (seller: Seller) => void;
  onViewProfile?: (seller: Seller) => void;
  onBrowseAllSellers: () => void;
}

const AUTO_SCROLL_SPEED_PX_PER_SEC = 48;
const EDGE_PAUSE_MS = 1000;
const INTERACTION_RESUME_DELAY_MS = 2200;

export const FeaturedSellers: React.FC<FeaturedSellersProps> = ({
  onVisitSeller,
  onViewProfile,
  onBrowseAllSellers,
}) => {
  const [sellersList, setSellersList] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [canScroll, setCanScroll] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Refs for seamless, uninterrupted rAF animation without resetting direction or state on hover/drag
  const isHoveringRef = useRef(false);
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const manualPauseUntilRef = useRef(0);
  const edgePauseUntilRef = useRef(0);
  const directionRef = useRef<'forward' | 'backward'>('forward');
  const virtualScrollLeftRef = useRef(0);
  const lastProgrammaticTargetRef = useRef(0);
  const lastProgrammaticTimeRef = useRef(0);
  const dragStateRef = useRef<{ startX: number; startScrollLeft: number }>({
    startX: 0,
    startScrollLeft: 0,
  });
  const glideAnimationRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    const fetchSellers = async (attempt = 0) => {
      try {
        const res = await fetch('/api/sellers/public');
        if (res.ok) {
          const contentType = res.headers?.get?.('content-type') || '';
          if (contentType.includes('text/html')) {
            if (attempt === 0 && active) {
              await new Promise((r) => setTimeout(r, 400));
              if (active) return fetchSellers(1);
            }
            return;
          }
          const data = await res.json();
          if (active && data.success && Array.isArray(data.sellers)) {
            const mapped = data.sellers.map(mapPublicSellerRecord);
            // Sort by rating & reviews descending (highest rated & reviewed first)
            const sorted = [...mapped].sort((a, b) => {
              const scoreA = (a.rating || 0) * 100 + (a.reviewsCount || 0);
              const scoreB = (b.rating || 0) * 100 + (b.reviewsCount || 0);
              if (scoreB !== scoreA) return scoreB - scoreA;
              return (b.salesCount || 0) - (a.salesCount || 0);
            });
            // Prioritize sellers with actual reviews/ratings; fallback cleanly if none have reviews yet
            const ratedSellers = sorted.filter(
              (s) => (s.rating || 0) > 0 || (s.reviewsCount || 0) > 0
            );
            setSellersList(ratedSellers.length > 0 ? ratedSellers : sorted);
          }
        }
      } catch (err) {
        console.error('Failed to fetch public sellers:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchSellers();
    return () => {
      active = false;
    };
  }, []);

  const syncScrollMetrics = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScroll(maxScroll > 2);
    if (virtualScrollLeftRef.current > maxScroll) {
      virtualScrollLeftRef.current = Math.max(0, maxScroll);
    }
  }, []);

  // Continuous requestAnimationFrame sub-pixel auto-scroll + ResizeObserver
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || sellersList.length === 0) {
      setCanScroll(false);
      return;
    }

    syncScrollMetrics();
    virtualScrollLeftRef.current = el.scrollLeft;

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        syncScrollMetrics();
      });
      resizeObserver.observe(el);
      if (el.firstElementChild) {
        Array.from(el.children).forEach((child) => resizeObserver?.observe(child));
      }
    }

    const handleWindowResize = () => syncScrollMetrics();
    window.addEventListener('resize', handleWindowResize);

    let rafId: number | null = null;
    let lastTimestamp: number | null = null;

    const tick = (now: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = now;
      }
      const dtSeconds = Math.min(0.064, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const maxScrollLeft = el.scrollWidth - el.clientWidth;
      const isScrollable = maxScrollLeft > 2;

      const wallNow = performance.now();
      const pausedByUser =
        isHoveringRef.current ||
        isDraggingRef.current ||
        wallNow < manualPauseUntilRef.current ||
        glideAnimationRef.current !== null;

      if (isScrollable && !pausedByUser && now >= edgePauseUntilRef.current) {
        // Keep virtual accumulator synced if user scrolled externally earlier
        if (Math.abs(el.scrollLeft - virtualScrollLeftRef.current) > 3) {
          virtualScrollLeftRef.current = el.scrollLeft;
        }

        const step = AUTO_SCROLL_SPEED_PX_PER_SEC * dtSeconds;

        if (directionRef.current === 'forward') {
          const next = virtualScrollLeftRef.current + step;
          if (next >= maxScrollLeft) {
            virtualScrollLeftRef.current = maxScrollLeft;
            lastProgrammaticTargetRef.current = maxScrollLeft;
            lastProgrammaticTimeRef.current = wallNow;
            el.scrollLeft = maxScrollLeft;
            edgePauseUntilRef.current = now + EDGE_PAUSE_MS;
            directionRef.current = 'backward';
          } else {
            virtualScrollLeftRef.current = next;
            lastProgrammaticTargetRef.current = next;
            lastProgrammaticTimeRef.current = wallNow;
            el.scrollLeft = next;
          }
        } else {
          const next = virtualScrollLeftRef.current - step;
          if (next <= 0) {
            virtualScrollLeftRef.current = 0;
            lastProgrammaticTargetRef.current = 0;
            lastProgrammaticTimeRef.current = wallNow;
            el.scrollLeft = 0;
            edgePauseUntilRef.current = now + EDGE_PAUSE_MS;
            directionRef.current = 'forward';
          } else {
            virtualScrollLeftRef.current = next;
            lastProgrammaticTargetRef.current = next;
            lastProgrammaticTimeRef.current = wallNow;
            el.scrollLeft = next;
          }
        }
      } else {
        // While paused or dragging, track live scrollLeft so resume has zero jump
        virtualScrollLeftRef.current = el.scrollLeft;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (glideAnimationRef.current !== null) {
        cancelAnimationFrame(glideAnimationRef.current);
        glideAnimationRef.current = null;
      }
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [sellersList, syncScrollMetrics]);

  // Smooth manual drag via window listeners (mouse only, leaves touch swipe 100% native)
  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const deltaX = e.clientX - dragStateRef.current.startX;
      if (Math.abs(deltaX) > 4) {
        didDragRef.current = true;
      }
      const nextScroll = Math.max(
        0,
        Math.min(el.scrollWidth - el.clientWidth, dragStateRef.current.startScrollLeft - deltaX)
      );
      lastProgrammaticTargetRef.current = nextScroll;
      lastProgrammaticTimeRef.current = performance.now();
      el.scrollLeft = nextScroll;
      virtualScrollLeftRef.current = nextScroll;
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      manualPauseUntilRef.current = performance.now() + INTERACTION_RESUME_DELAY_MS;
      // Clear didDragRef after any synthetic click phase finishes
      setTimeout(() => {
        didDragRef.current = false;
      }, 50);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea')) return;

    const el = scrollContainerRef.current;
    if (!el) return;

    if (glideAnimationRef.current !== null) {
      cancelAnimationFrame(glideAnimationRef.current);
      glideAnimationRef.current = null;
    }

    didDragRef.current = false;
    isDraggingRef.current = true;
    setIsDragging(true);
    dragStateRef.current = {
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      didDragRef.current = false;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;

    // Pause auto-scroll cleanly on any horizontal wheel / Shift+wheel interaction
    if (Math.abs(e.deltaX) > 0 || (e.shiftKey && Math.abs(e.deltaY) > 0)) {
      if (e.shiftKey && e.deltaX === 0 && e.deltaY !== 0) {
        el.scrollLeft += e.deltaY;
      }
      virtualScrollLeftRef.current = el.scrollLeft;
      manualPauseUntilRef.current = performance.now() + INTERACTION_RESUME_DELAY_MS;
    }
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const now = performance.now();
    const recentlyProgrammatic =
      now - lastProgrammaticTimeRef.current < 80 &&
      Math.abs(el.scrollLeft - lastProgrammaticTargetRef.current) <= 3;

    if (!recentlyProgrammatic && !isDraggingRef.current) {
      virtualScrollLeftRef.current = el.scrollLeft;
      manualPauseUntilRef.current = now + INTERACTION_RESUME_DELAY_MS;
    }
  };

  const handleGlideBy = (delta: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;

    if (glideAnimationRef.current !== null) {
      cancelAnimationFrame(glideAnimationRef.current);
      glideAnimationRef.current = null;
    }

    const startLeft = el.scrollLeft;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const targetLeft = Math.max(0, Math.min(maxScroll, startLeft + delta));
    const distance = targetLeft - startLeft;
    if (Math.abs(distance) < 1) return;

    const startTime = performance.now();
    const duration = 360;
    manualPauseUntilRef.current = startTime + INTERACTION_RESUME_DELAY_MS;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startLeft + distance * eased;

      lastProgrammaticTargetRef.current = next;
      lastProgrammaticTimeRef.current = now;
      el.scrollLeft = next;
      virtualScrollLeftRef.current = next;

      if (progress < 1) {
        glideAnimationRef.current = requestAnimationFrame(step);
      } else {
        glideAnimationRef.current = null;
        manualPauseUntilRef.current = performance.now() + INTERACTION_RESUME_DELAY_MS;
      }
    };

    glideAnimationRef.current = requestAnimationFrame(step);
  };

  const handleOpenProfile = (seller: Seller) => {
    if (onViewProfile) {
      onViewProfile(seller);
    } else {
      onVisitSeller(seller);
    }
  };

  return (
    <section id="sellers" className="py-10 sm:py-12 bg-[#f5f9f9] border-b border-slate-100">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#008080]">
              Verified Merchant Network
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1 font-display">
              Featured Sellers
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Top merchant profiles maintaining verified credentials and direct marketplace inventory
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            {canScroll && (
              <div className="flex items-center gap-1.5 mr-1">
                <button
                  type="button"
                  onClick={() => handleGlideBy(-374)}
                  aria-label="Scroll sellers left"
                  className="w-8 h-8 rounded-lg bg-white hover:bg-[#008080] text-[#008080] hover:text-white border border-teal-200/80 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleGlideBy(374)}
                  aria-label="Scroll sellers right"
                  className="w-8 h-8 rounded-lg bg-white hover:bg-[#008080] text-[#008080] hover:text-white border border-teal-200/80 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onBrowseAllSellers}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#008080] hover:text-white bg-white hover:bg-[#008080] rounded-lg transition-colors border border-teal-200/80 cursor-pointer"
            >
              <span>View All Sellers</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sellers Single-Row Horizontal Track or Empty State */}
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading verified sellers...</div>
        ) : sellersList.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-slate-200/80">
            <Store className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-700">No Approved Sellers Yet</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Newly registered merchant accounts will appear here once approved by the administrator.
            </p>
          </div>
        ) : (
          <div
            ref={scrollContainerRef}
            data-testid="featured-sellers-track"
            onMouseDown={handleMouseDown}
            onClickCapture={handleClickCapture}
            onWheel={handleWheel}
            onScroll={handleScroll}
            onMouseEnter={() => {
              isHoveringRef.current = true;
            }}
            onMouseLeave={() => {
              isHoveringRef.current = false;
            }}
            onTouchStart={() => {
              isHoveringRef.current = true;
              manualPauseUntilRef.current = performance.now() + INTERACTION_RESUME_DELAY_MS;
            }}
            onTouchEnd={() => {
              isHoveringRef.current = false;
              manualPauseUntilRef.current = performance.now() + INTERACTION_RESUME_DELAY_MS;
            }}
            className={`flex flex-nowrap overflow-x-auto overflow-y-hidden gap-6 pb-4 pt-1 px-1 no-scrollbar select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              scrollBehavior: 'auto',
            }}
          >
            {sellersList.map((seller: Seller) => (
              <div key={seller.id} className="w-[300px] sm:w-[340px] lg:w-[350px] shrink-0">
                <SellerProfileCard
                  seller={seller}
                  onViewProfile={handleOpenProfile}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
