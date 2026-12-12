/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface PortalTransitionOverlayProps {
  isOpen: boolean;
  originRect: DOMRect | null;
  onComplete: () => void;
}

type TransitionPhase = 'idle' | 'init' | 'stage1' | 'stage2' | 'stage3';

interface TransitionMetrics {
  startDx: number;
  startDy: number;
  endDx: number;
  endDy: number;
}

const EASE_OUT_EXPO = 'cubic-bezier(0.22, 1, 0.36, 1)';

function computeMetrics(
  originRect: DOMRect | null,
  notomediaWidth: number
): TransitionMetrics {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const centerX = vw / 2;
  const centerY = vh / 2;

  const hasVisibleOrigin = Boolean(
    originRect && originRect.width > 0 && originRect.height > 0
  );

  const startCenterX = hasVisibleOrigin
    ? originRect!.left + originRect!.width / 2
    : centerX;
  const startCenterY = hasVisibleOrigin
    ? originRect!.top + originRect!.height / 2
    : centerY;

  const leftPad = vw < 640 ? 16 : 24;
  const endCenterX = leftPad + notomediaWidth / 2;
  const endCenterY = 32; // Vertically centered inside h-16 (64px) Notomedia header

  return {
    startDx: Math.round(startCenterX - centerX),
    startDy: Math.round(startCenterY - centerY),
    endDx: Math.round(endCenterX - centerX),
    endDy: Math.round(endCenterY - centerY),
  };
}

export const PortalTransitionOverlay: React.FC<PortalTransitionOverlayProps> = ({
  isOpen,
  originRect,
  onComplete,
}) => {
  const [phase, setPhase] = useState<TransitionPhase>('idle');
  const [metrics, setMetrics] = useState<TransitionMetrics>(() =>
    computeMetrics(originRect, typeof window !== 'undefined' && window.innerWidth < 640 ? 140 : 162)
  );

  const notomediaRef = useRef<HTMLDivElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useLayoutEffect(() => {
    if (!isOpen) {
      setPhase('idle');
      return;
    }

    const fallbackWidth =
      typeof window !== 'undefined' && window.innerWidth < 640 ? 140 : 162;
    const measuredWidth = notomediaRef.current?.offsetWidth || fallbackWidth;
    setMetrics(computeMetrics(originRect, measuredWidth));
    setPhase('init');
  }, [isOpen, originRect]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let timerStage2 = 0;
    let timerStage3 = 0;
    let timerComplete = 0;

    raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;
      raf2 = window.requestAnimationFrame(() => {
        if (cancelled) return;

        // Re-measure Notomedia slot width before Stage 3 begins
        if (notomediaRef.current && notomediaRef.current.offsetWidth > 0) {
          setMetrics(computeMetrics(originRect, notomediaRef.current.offsetWidth));
        }

        // Tahap 1 (0–350ms): Gerak dari pojok kiri atas ke pusat layar + skala 1.4
        setPhase('stage1');

        // Tahap 2 (350–750ms): Cross-morph Notomee -> Notomedia di tengah layar
        timerStage2 = window.setTimeout(() => {
          if (!cancelled) setPhase('stage2');
        }, 350);

        // Tahap 3 (750–1100ms): Gerak logo Notomedia ke slot pojok kiri atas dengan skala 1.0
        timerStage3 = window.setTimeout(() => {
          if (!cancelled) setPhase('stage3');
        }, 750);

        // Selesai (1100ms): Lepas overlay dan mount/refresh Notomedia
        timerComplete = window.setTimeout(() => {
          if (!cancelled) {
            onCompleteRef.current();
          }
        }, 1100);
      });
    });

    return () => {
      cancelled = true;
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (timerStage2) window.clearTimeout(timerStage2);
      if (timerStage3) window.clearTimeout(timerStage3);
      if (timerComplete) window.clearTimeout(timerComplete);
    };
  }, [isOpen, originRect]);

  if (!isOpen) return null;

  const isStage1OrLater = phase === 'stage1' || phase === 'stage2' || phase === 'stage3';
  const isMorphed = phase === 'stage2' || phase === 'stage3';
  const isReturningToSlot = phase === 'stage3';

  let translateX = metrics.startDx;
  let translateY = metrics.startDy;
  let scale = 1;

  if (phase === 'stage1' || phase === 'stage2') {
    translateX = 0;
    translateY = 0;
    scale = 1.4;
  } else if (phase === 'stage3') {
    translateX = metrics.endDx;
    translateY = metrics.endDy;
    scale = 1;
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[150] pointer-events-auto overflow-hidden select-none"
    >
      {/* Dimmed backdrop layer (GPU opacity only — zero backdrop-blur) */}
      <div
        className="absolute inset-0 bg-[#120C09]/60"
        style={{
          backgroundColor: 'rgba(18, 12, 9, 0.6)',
          opacity: isStage1OrLater ? 1 : 0,
          transition: `opacity 240ms ${EASE_OUT_EXPO}`,
          willChange: 'opacity',
        }}
      />

      {/* Screen-center anchor for GPU transform-only logo travel */}
      <div className="fixed left-1/2 top-1/2 w-0 h-0 pointer-events-none">
        <div
          style={{
            transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale})`,
            transition:
              phase === 'init' || phase === 'idle'
                ? 'none'
                : `transform ${isReturningToSlot ? 350 : 350}ms ${EASE_OUT_EXPO}`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
        >
          {/* Centering wrapper so (0,0) places the logo dead-center on screen */}
          <div
            className="relative inline-flex items-center justify-center whitespace-nowrap"
            style={{ transform: 'translate3d(-50%, -50%, 0)' }}
          >
            {/* Layer 1: Notomee Brand (Visible in Stage 1, fades/morphs out in Stage 2) */}
            <div
              className="absolute inset-0 flex items-center justify-center gap-2.5 sm:gap-3"
              style={{
                opacity: isMorphed ? 0 : 1,
                transform: isMorphed
                  ? 'translate3d(0, -6px, 0) scale(0.92)'
                  : 'translate3d(0, 0, 0) scale(1)',
                transition:
                  phase === 'init' || phase === 'idle'
                    ? 'none'
                    : `opacity 360ms ${EASE_OUT_EXPO}, transform 360ms ${EASE_OUT_EXPO}`,
                willChange: 'transform, opacity',
              }}
            >
              <div
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-[2px] flex items-center justify-center font-bold text-base sm:text-lg shrink-0 border"
                style={{
                  backgroundColor: '#C85A32',
                  borderColor: '#A84824',
                  color: '#FFFFFF',
                  transform: isMorphed ? 'scale(0.88) rotate(-6deg)' : 'scale(1) rotate(0deg)',
                  transition: `transform 360ms ${EASE_OUT_EXPO}`,
                  willChange: 'transform',
                }}
              >
                <span className="leading-none -translate-y-px">N</span>
              </div>
              <span
                className="text-xl sm:text-2xl font-bold tracking-tight leading-none"
                style={{
                  color: '#F5F5F5',
                  letterSpacing: '-0.02em',
                }}
              >
                Notomee
              </span>
            </div>

            {/* Layer 2: Notomedia Brand (Cross-morphs in during Stage 2, moves to slot in Stage 3) */}
            <div
              ref={notomediaRef}
              className="relative inline-flex items-center gap-2.5 sm:gap-3"
              style={{
                opacity: isMorphed ? 1 : 0,
                transform: isMorphed
                  ? 'translate3d(0, 0, 0) scale(1)'
                  : 'translate3d(0, 6px, 0) scale(0.92)',
                transition:
                  phase === 'init' || phase === 'idle'
                    ? 'none'
                    : `opacity 380ms ${EASE_OUT_EXPO}, transform 380ms ${EASE_OUT_EXPO}`,
                willChange: 'transform, opacity',
              }}
            >
              <div
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-[2px] flex items-center justify-center font-bold text-base sm:text-lg shrink-0 border"
                style={{
                  backgroundColor: '#C85A32',
                  borderColor: '#A84824',
                  color: '#FFFFFF',
                  transform: isMorphed ? 'scale(1) rotate(0deg)' : 'scale(0.88) rotate(6deg)',
                  transition: `transform 380ms ${EASE_OUT_EXPO}`,
                  willChange: 'transform',
                }}
              >
                <span className="leading-none -translate-y-px">N</span>
              </div>
              <span
                className="text-xl sm:text-2xl font-bold tracking-tight leading-none"
                style={{
                  color: '#F5F5F5',
                  letterSpacing: '-0.02em',
                }}
              >
                Notomedia
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
