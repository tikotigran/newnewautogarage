import React, { useEffect, useRef, useState } from 'react';
import { CarFront, ChevronLeft, ChevronRight } from 'lucide-react';
import { wrapCarouselPhotoIndex } from '../../utils/publicShowroomUtils';

interface MobileListingPhotoCarouselProps {
  photos?: string[];
  brand: string;
  model: string;
  listingId: string;
  isCardFailed?: boolean;
  onImageError?: () => void;
}

export const MobileListingPhotoCarousel: React.FC<MobileListingPhotoCarouselProps> = ({
  photos,
  brand,
  model,
  listingId,
  isCardFailed = false,
  onImageError,
}) => {
  const validPhotos = (photos || []).filter(
    (p): p is string => typeof p === 'string' && p.trim().length > 0
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenIndices, setBrokenIndices] = useState<Record<number, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startScrollLeft: number;
    didSwipe: boolean;
    lastSwipeTs: number;
  }>({
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    didSwipe: false,
    lastSwipeTs: 0,
  });

  useEffect(() => {
    setActiveIndex(0);
    setBrokenIndices({});
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
    }
  }, [listingId, validPhotos.length]);

  const allBroken =
    validPhotos.length === 0 ||
    isCardFailed ||
    validPhotos.every((_, idx) => Boolean(brokenIndices[idx]));

  if (allBroken) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
        <CarFront className="w-9 h-9 stroke-[1.5]" />
        <span className="text-xs font-medium text-slate-500">
          {brand} {model}
        </span>
      </div>
    );
  }

  if (validPhotos.length === 1) {
    return (
      <img
        src={validPhotos[0]}
        alt={`${brand} ${model}`}
        referrerPolicy="no-referrer"
        onError={() => {
          setBrokenIndices((prev) => ({ ...prev, 0: true }));
          onImageError?.();
        }}
        className="w-full h-full object-cover"
      />
    );
  }

  const goToSlide = (targetIndex: number) => {
    const safeIndex = Math.max(0, Math.min(validPhotos.length - 1, targetIndex));
    setActiveIndex(safeIndex);
    const el = scrollRef.current;
    if (el && el.clientWidth > 0) {
      el.scrollTo({
        left: safeIndex * el.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth <= 0) return;
    const nextIdx = Math.max(
      0,
      Math.min(validPhotos.length - 1, Math.round(el.scrollLeft / el.clientWidth))
    );
    if (Math.abs(el.scrollLeft - gestureRef.current.startScrollLeft) > 6) {
      gestureRef.current.didSwipe = true;
      gestureRef.current.lastSwipeTs = Date.now();
    }
    if (nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }
  };

  // Up to 7 dots, sliding window if more photos exist
  const maxDots = 7;
  let dotStart = 0;
  let dotEnd = validPhotos.length;
  if (validPhotos.length > maxDots) {
    dotStart = Math.max(0, Math.min(validPhotos.length - maxDots, activeIndex - 3));
    dotEnd = dotStart + maxDots;
  }
  const dotIndices = Array.from(
    { length: dotEnd - dotStart },
    (_, offset) => dotStart + offset
  );

  return (
    <div
      data-testid={`marketplace-card-carousel-${listingId}`}
      className="relative w-full h-full select-none"
      onClick={(e) => {
        if (
          gestureRef.current.didSwipe ||
          Date.now() - gestureRef.current.lastSwipeTs < 280
        ) {
          e.stopPropagation();
          e.preventDefault();
          gestureRef.current.didSwipe = false;
        }
      }}
    >
      <div
        ref={scrollRef}
        data-testid={`marketplace-card-carousel-track-${listingId}`}
        onScroll={handleScroll}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          gestureRef.current.startX = touch.clientX;
          gestureRef.current.startY = touch.clientY;
          gestureRef.current.startScrollLeft = scrollRef.current?.scrollLeft ?? 0;
          gestureRef.current.didSwipe = false;
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          const dx = Math.abs(touch.clientX - gestureRef.current.startX);
          if (dx > 8) {
            gestureRef.current.didSwipe = true;
            gestureRef.current.lastSwipeTs = Date.now();
          }
        }}
        onPointerDown={(e) => {
          gestureRef.current.startX = e.clientX;
          gestureRef.current.startY = e.clientY;
          gestureRef.current.startScrollLeft = scrollRef.current?.scrollLeft ?? 0;
          gestureRef.current.didSwipe = false;
        }}
        onPointerMove={(e) => {
          if (e.buttons === 0 && e.pointerType === 'mouse') return;
          const dx = Math.abs(e.clientX - gestureRef.current.startX);
          if (dx > 8) {
            gestureRef.current.didSwipe = true;
            gestureRef.current.lastSwipeTs = Date.now();
          }
        }}
        className="w-full h-full flex overflow-x-auto snap-x snap-mandatory no-scrollbar touch-pan-x"
      >
        {validPhotos.map((src, idx) => (
          <div
            key={`${listingId}-photo-${idx}`}
            className="w-full h-full shrink-0 snap-center snap-always relative bg-stone-100"
          >
            {!brokenIndices[idx] ? (
              <img
                src={src}
                alt={`${brand} ${model} (${idx + 1}/${validPhotos.length})`}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => {
                  setBrokenIndices((prev) => ({ ...prev, [idx]: true }));
                }}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1.5">
                <CarFront className="w-8 h-8 stroke-[1.5]" />
                <span className="text-[11px] font-medium text-slate-500">
                  {brand} {model}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Left / Right Controls */}
      <button
        type="button"
        data-testid={`marketplace-card-photo-prev-${listingId}`}
        aria-label="Photo précédente"
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          goToSlide(wrapCarouselPhotoIndex(activeIndex, -1, validPhotos.length));
        }}
        className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-slate-950/55 active:bg-slate-950/80 text-white backdrop-blur-xs flex items-center justify-center shadow-sm transition cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <button
        type="button"
        data-testid={`marketplace-card-photo-next-${listingId}`}
        aria-label="Photo suivante"
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          goToSlide(wrapCarouselPhotoIndex(activeIndex, 1, validPhotos.length));
        }}
        className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-slate-950/55 active:bg-slate-950/80 text-white backdrop-blur-xs flex items-center justify-center shadow-sm transition cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Top-right Frame Counter (e.g. 1/3) */}
      <span
        data-testid={`marketplace-card-photo-counter-${listingId}`}
        className="absolute right-2.5 top-2.5 z-10 px-2 py-0.5 rounded-full bg-slate-950/65 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs pointer-events-none"
      >
        {activeIndex + 1}/{validPhotos.length}
      </span>

      {/* Bottom-center Dots */}
      <div
        aria-hidden="true"
        className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-2 py-1 rounded-full bg-slate-950/40 backdrop-blur-xs pointer-events-none"
      >
        {dotIndices.map((dotIdx) => (
          <span
            key={dotIdx}
            className={`rounded-full transition-all ${
              dotIdx === activeIndex
                ? 'w-2 h-1.5 bg-white'
                : 'w-1.5 h-1.5 bg-white/55'
            }`}
          />
        ))}
      </div>
    </div>
  );
};
