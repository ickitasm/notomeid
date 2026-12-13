/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, X, Image as ImageIcon, Maximize2 } from 'lucide-react';
import { isSafeImageUrl } from '../../lib/imageCompression';

interface PostMediaCarouselProps {
  mediaUrls: string[];
  altBase: string;
  isDark?: boolean;
}

export const PostMediaCarousel: React.FC<PostMediaCarouselProps> = ({
  mediaUrls,
  altBase,
  isDark = false,
}) => {
  const safeUrls = mediaUrls.filter((u) => isSafeImageUrl(u)).slice(0, 3);
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenIndices, setBrokenIndices] = useState<Record<number, boolean>>({});
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (activeIndex >= safeUrls.length && safeUrls.length > 0) {
      setActiveIndex(safeUrls.length - 1);
    }
  }, [activeIndex, safeUrls.length]);

  const goPrev = useCallback(() => {
    if (safeUrls.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + safeUrls.length) % safeUrls.length);
  }, [safeUrls.length]);

  const goNext = useCallback(() => {
    if (safeUrls.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % safeUrls.length);
  }, [safeUrls.length]);

  // Keyboard navigation inside fullscreen lightbox
  useEffect(() => {
    if (!lightboxOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === 'ArrowRight') {
        goNext();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [goNext, goPrev, lightboxOpen]);

  if (safeUrls.length === 0) {
    return (
      <div
        className={`py-12 px-4 flex flex-col items-center justify-center gap-2 text-sm ${
          isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
        }`}
      >
        <ImageIcon className="w-6 h-6 opacity-60" />
        <span>Gambar tidak dapat dimuat</span>
      </div>
    );
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (safeUrls.length <= 1) return;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (safeUrls.length <= 1 || touchStartXRef.current === null || touchStartYRef.current === null) {
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - touchStartXRef.current;
    const dy = touch.clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const hasMultiple = safeUrls.length > 1;
  const activeUrl = safeUrls[activeIndex] || safeUrls[0];
  const isActiveBroken = Boolean(brokenIndices[activeIndex]);

  return (
    <>
      <div
        className="relative group select-none overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {isActiveBroken ? (
          <div
            className={`py-12 px-4 flex flex-col items-center justify-center gap-2 text-sm ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
            }`}
          >
            <ImageIcon className="w-6 h-6 opacity-60" />
            <span>Gambar tidak dapat dimuat</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={`Lihat foto ${activeIndex + 1} dari ${safeUrls.length} dalam layar penuh`}
            className="w-full block cursor-zoom-in focus:outline-hidden"
          >
            <img
              src={activeUrl}
              alt={`${altBase}${hasMultiple ? ` (${activeIndex + 1}/${safeUrls.length})` : ''}`}
              referrerPolicy="no-referrer"
              className="w-full max-h-[72vh] object-contain mx-auto block"
              loading="lazy"
              decoding="async"
              onError={() =>
                setBrokenIndices((prev) => ({
                  ...prev,
                  [activeIndex]: true,
                }))
              }
            />
          </button>
        )}

        {/* Top-Right Position Counter Badge (e.g., 1/3) */}
        {hasMultiple && (
          <div className="absolute top-3 right-3 px-2 py-0.5 rounded-[2px] bg-black/75 text-white text-xs font-semibold tabular-nums pointer-events-none border border-white/15">
            {activeIndex + 1}/{safeUrls.length}
          </div>
        )}

        {/* Subtle Fullscreen Cue on Hover for Single Photos */}
        {!hasMultiple && !isActiveBroken && (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Perbesar foto"
            className="hidden sm:flex absolute bottom-3 right-3 w-8 h-8 rounded-[2px] bg-black/65 hover:bg-black/85 text-white items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        )}

        {/* Left / Right Navigation Arrows (Desktop + Accessible Tap Buttons) */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Foto sebelumnya"
              className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[2px] bg-black/65 hover:bg-black/85 text-white items-center justify-center transition-all cursor-pointer border border-white/15"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Foto berikutnya"
              className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[2px] bg-black/65 hover:bg-black/85 text-white items-center justify-center transition-all cursor-pointer border border-white/15"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Bottom Dot Strip */}
        {hasMultiple && (
          <div className="flex items-center justify-center gap-1.5 py-2">
            {safeUrls.map((_, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Pilih foto ${idx + 1}`}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={`h-1.5 rounded-[2px] transition-all cursor-pointer ${
                    isCurrent
                      ? 'w-5 bg-[#C85A32]'
                      : isDark
                      ? 'w-2 bg-[#3A3A3A] hover:bg-[#5A5A5A]'
                      : 'w-2 bg-[#CFC4B5] hover:bg-[#A89A88]'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox Preview Modal */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto layar penuh"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setLightboxOpen(false);
            }
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="fixed inset-0 z-[90] bg-black/95 flex flex-col justify-between p-3 sm:p-5 select-none animate-in fade-in duration-150"
        >
          {/* Top Bar: Counter + Close Button */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="text-white/90 text-xs sm:text-sm font-semibold tabular-nums">
              {hasMultiple ? `${activeIndex + 1} / ${safeUrls.length}` : 'Pratinjau Foto'}
            </div>

            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Tutup pratinjau layar penuh"
              className="min-w-[44px] min-h-[44px] rounded-[2px] bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Center Image Stage */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center my-2">
            {hasMultiple && (
              <button
                type="button"
                onClick={goPrev}
                aria-label="Foto sebelumnya"
                className="absolute left-1 sm:left-3 z-10 min-w-[44px] min-h-[44px] rounded-[2px] bg-black/70 hover:bg-black/90 text-white flex items-center justify-center border border-white/15 cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <img
              src={activeUrl}
              alt={`${altBase} layar penuh`}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[80dvh] object-contain"
            />

            {hasMultiple && (
              <button
                type="button"
                onClick={goNext}
                aria-label="Foto berikutnya"
                className="absolute right-1 sm:right-3 z-10 min-w-[44px] min-h-[44px] rounded-[2px] bg-black/70 hover:bg-black/90 text-white flex items-center justify-center border border-white/15 cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Bottom Dots in Lightbox */}
          <div className="h-6 flex items-center justify-center gap-2 shrink-0">
            {hasMultiple &&
              safeUrls.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Buka foto ${idx + 1}`}
                  className={`h-2 rounded-[2px] transition-all cursor-pointer ${
                    idx === activeIndex ? 'w-6 bg-[#C85A32]' : 'w-2 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
          </div>
        </div>
      )}
    </>
  );
};
