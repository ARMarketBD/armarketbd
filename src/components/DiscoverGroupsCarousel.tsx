import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Users, ChevronLeft, ChevronRight, UserPlus, Sparkles, Globe, ArrowRight } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';

export interface UnjoinedGroupItem {
  id: string;
  name: string;
  description?: string;
  members?: number;
  image_url?: string;
  created_at?: string;
  created_by?: string;
  created_by_name?: string;
}

interface DiscoverGroupsCarouselProps {
  groups: UnjoinedGroupItem[];
  onJoinGroup: (groupName: string) => Promise<void> | void;
  onViewGroup: (group: UnjoinedGroupItem) => void;
  loadingGroupName?: string | null;
  onScrolledToEnd?: () => void;
  onSeeAllGroups?: () => void;
}

export const DiscoverGroupsCarousel: React.FC<DiscoverGroupsCarouselProps> = ({
  groups,
  onJoinGroup,
  onViewGroup,
  loadingGroupName,
  onScrolledToEnd,
  onSeeAllGroups,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [isInteracting, setIsInteracting] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // Mouse grab & drag state
  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasMovedRef = useRef(false);

  // Check scroll positions
  const updateScrollButtons = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setCanScrollLeft(scrollLeft > 10);
    const atEnd = scrollLeft + clientWidth >= scrollWidth - 15;
    setCanScrollRight(!atEnd);

    if (atEnd && onScrolledToEnd) {
      onScrolledToEnd();
    }
  }, [onScrolledToEnd]);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (el) {
      el.addEventListener('scroll', updateScrollButtons, { passive: true });
      window.addEventListener('resize', updateScrollButtons);
      return () => {
        el.removeEventListener('scroll', updateScrollButtons);
        window.removeEventListener('resize', updateScrollButtons);
      };
    }
  }, [groups.length, updateScrollButtons]);

  // Automatic Auto-Scrolling Animation
  useEffect(() => {
    if (groups.length <= 1) return;

    const interval = setInterval(() => {
      if (isHovered || isInteracting || isDraggingRef.current) return;
      if (!scrollRef.current) return;

      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      const cardStep = 270; // card width + gap

      // If at end, loop back smoothly to start
      if (scrollLeft + clientWidth >= scrollWidth - 20) {
        scrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
        if (onScrolledToEnd) onScrolledToEnd();
      } else {
        scrollRef.current.scrollBy({ left: cardStep, behavior: 'smooth' });
      }
    }, 3600); // 3.6 second auto-scroll interval

    return () => clearInterval(interval);
  }, [groups.length, isHovered, isInteracting, onScrolledToEnd]);

  // Arrow button navigation
  const handleScroll = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const cardStep = 280;
    const current = scrollRef.current.scrollLeft;
    scrollRef.current.scrollTo({
      left: direction === 'left' ? current - cardStep : current + cardStep,
      behavior: 'smooth',
    });
  };

  // Mouse drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollRef.current) return;
    isDraggingRef.current = true;
    hasMovedRef.current = false;
    startXRef.current = e.pageX - scrollRef.current.offsetLeft;
    scrollLeftRef.current = scrollRef.current.scrollLeft;
    setIsInteracting(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !scrollRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollRef.current.offsetLeft;
    const walk = (x - startXRef.current) * 1.5; // Drag speed multiplier
    if (Math.abs(walk) > 5) {
      hasMovedRef.current = true;
    }
    scrollRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
    setIsInteracting(false);
  };

  // Touch handlers
  const handleTouchStart = () => {
    setIsInteracting(true);
  };

  const handleTouchEnd = () => {
    setTimeout(() => setIsInteracting(false), 1200);
  };

  if (!groups || groups.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Discover Groups"
      className="bg-gradient-to-br from-teal-50/70 via-white to-slate-50/80 rounded-2xl border border-teal-100/80 p-4 sm:p-5 shadow-xs transition-all relative overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        handleMouseUpOrLeave();
      }}
    >
      {/* Subtle background glow */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-[#008080]/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

      {/* Header Row */}
      <div className="flex items-center justify-between gap-3 mb-3.5 relative z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-teal-100/90 text-[#008080] flex items-center justify-center font-bold shadow-2xs border border-teal-200/60">
            <Globe className="w-4 h-4 text-[#008080]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs sm:text-sm font-black text-slate-900 tracking-tight font-display">
                Discover Groups
              </h3>
              <span className="text-[10px] font-bold text-[#008080] bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200/70 tabular-nums">
                {groups.length} Unjoined
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Join active supplier, importer & trade discussions
            </p>
          </div>
        </div>

        {/* Carousel Arrow Controls & See All */}
        <div className="flex items-center gap-1.5">
          {onSeeAllGroups && (
            <button
              type="button"
              onClick={onSeeAllGroups}
              className="text-[11px] font-bold text-[#008080] hover:text-[#006666] inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-teal-50/80 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>See All Groups</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            disabled={!canScrollLeft}
            onClick={() => handleScroll('left')}
            className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#008080] hover:border-[#008080]/40 flex items-center justify-center transition-all disabled:opacity-35 disabled:cursor-not-allowed shadow-2xs cursor-pointer"
            aria-label="Scroll left"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canScrollRight}
            onClick={() => handleScroll('right')}
            className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#008080] hover:border-[#008080]/40 flex items-center justify-center transition-all disabled:opacity-35 disabled:cursor-not-allowed shadow-2xs cursor-pointer"
            aria-label="Scroll right"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Touch Swipeable & Draggable Card Track */}
      <div
        ref={scrollRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex items-stretch gap-3 overflow-x-auto custom-scrollbar scroll-smooth py-1 pb-2 px-0.5 cursor-grab active:cursor-grabbing select-none"
        style={{ scrollSnapType: 'x mandatory' }}
      >
        {groups.map((group) => {
          const isJoining = loadingGroupName === group.name;

          return (
            <div
              key={group.id || group.name}
              onClick={(e) => {
                // Ignore click if user was dragging
                if (hasMovedRef.current) return;
                onViewGroup(group);
              }}
              style={{ scrollSnapAlign: 'start' }}
              className="w-[230px] sm:w-[250px] shrink-0 bg-white rounded-2xl border border-slate-200/90 hover:border-[#008080]/60 p-3.5 shadow-2xs hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer group"
            >
              {/* Card Top: Avatar & Title */}
              <div>
                <div className="flex items-start gap-3 mb-2.5">
                  <div className="w-12 h-12 rounded-xl bg-teal-100 text-[#008080] flex items-center justify-center font-black text-sm shrink-0 overflow-hidden border border-teal-200/60 shadow-2xs group-hover:scale-105 transition-transform">
                    {group.image_url ? (
                      <OptimizedImage
                        src={group.image_url}
                        alt={group.name}
                        sizes="48px"
                        className="w-full h-full object-cover"
                        draggable={false}
                      />
                    ) : (
                      group.name.substring(0, 2).toUpperCase()
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-black text-slate-900 group-hover:text-[#008080] transition-colors line-clamp-1 leading-snug">
                      {group.name}
                    </h4>
                    <p className="text-[10px] text-slate-500 font-semibold flex items-center gap-1 mt-0.5">
                      <Users className="w-3 h-3 text-[#008080]" />
                      <span>{group.members || 1} Members</span>
                    </p>
                  </div>
                </div>

                {/* Description */}
                <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed mb-3">
                  {group.description || 'Active wholesale and trading discussion group.'}
                </p>
              </div>

              {/* Card Footer: Join Button & Quick View hint */}
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-slate-400 group-hover:text-[#008080] transition-colors flex items-center gap-0.5">
                  <span>View Group</span>
                  <ArrowRight className="w-2.5 h-2.5" />
                </span>

                <button
                  type="button"
                  disabled={isJoining}
                  onClick={(e) => {
                    e.stopPropagation();
                    onJoinGroup(group.name);
                  }}
                  className="px-3.5 py-1.5 bg-[#008080] hover:bg-[#006666] active:scale-95 text-white font-bold text-[11px] rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>{isJoining ? 'Joining...' : '+ Join'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
