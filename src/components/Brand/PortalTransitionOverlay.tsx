/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface PortalTransitionOverlayProps {
  isOpen: boolean;
  originRect?: DOMRect | null;
  onBeforeFadeOut?: () => void;
  onComplete: () => void;
}

type ClawPhase =
  | 'idle'
  | 'init'
  | 'overlay-in'
  | 'drop-e'
  | 'grab-e'
  | 'lift-e'
  | 'prep-dia'
  | 'drop-dia'
  | 'land-dia'
  | 'retract-claw'
  | 'fade-out';

interface ClawMetrics {
  eCenterX: number;
  eCenterY: number;
  diaCenterX: number;
  diaCenterY: number;
  offscreenY: number;
  eLiftOffset: number;
  diaLiftOffset: number;
}

const DEFAULT_METRICS: ClawMetrics = {
  eCenterX: 148,
  eCenterY: 32,
  diaCenterX: 158,
  diaCenterY: 32,
  offscreenY: -72,
  eLiftOffset: -104,
  diaLiftOffset: -104,
};

const EASE_OUT_EXPO = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_IN_CUBIC = 'cubic-bezier(0.55, 0.055, 0.675, 0.19)';

export const PortalTransitionOverlay: React.FC<PortalTransitionOverlayProps> = ({
  isOpen,
  onBeforeFadeOut,
  onComplete,
}) => {
  const [phase, setPhase] = useState<ClawPhase>('idle');
  const [metrics, setMetrics] = useState<ClawMetrics>(DEFAULT_METRICS);

  const eMeasureRef = useRef<HTMLSpanElement>(null);
  const diaMeasureRef = useRef<HTMLSpanElement>(null);
  const onBeforeFadeOutRef = useRef(onBeforeFadeOut);
  const onCompleteRef = useRef(onComplete);
  onBeforeFadeOutRef.current = onBeforeFadeOut;
  onCompleteRef.current = onComplete;

  useLayoutEffect(() => {
    if (!isOpen) {
      setPhase('idle');
      return;
    }

    const eEl = eMeasureRef.current;
    const diaEl = diaMeasureRef.current;
    if (eEl && diaEl) {
      const eRect = eEl.getBoundingClientRect();
      const diaRect = diaEl.getBoundingClientRect();
      const offscreenY = -72;
      const eCenterY = Math.round(eRect.top + eRect.height / 2);
      const diaCenterY = Math.round(diaRect.top + diaRect.height / 2);

      setMetrics({
        eCenterX: Math.round(eRect.left + eRect.width / 2),
        eCenterY,
        diaCenterX: Math.round(diaRect.left + diaRect.width / 2),
        diaCenterY,
        offscreenY,
        eLiftOffset: offscreenY - eCenterY,
        diaLiftOffset: offscreenY - diaCenterY,
      });
    }

    setPhase('init');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const timers: number[] = [];
    const rafs: number[] = [];

    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    // Re-measure once painted, then fade overlay in (0–150ms) and run claw sequence
    const raf1 = window.requestAnimationFrame(() => {
      if (cancelled) return;

      const eEl = eMeasureRef.current;
      const diaEl = diaMeasureRef.current;
      if (eEl && diaEl) {
        const eRect = eEl.getBoundingClientRect();
        const diaRect = diaEl.getBoundingClientRect();
        const offscreenY = -72;
        const eCenterY = Math.round(eRect.top + eRect.height / 2);
        const diaCenterY = Math.round(diaRect.top + diaRect.height / 2);

        setMetrics({
          eCenterX: Math.round(eRect.left + eRect.width / 2),
          eCenterY,
          diaCenterX: Math.round(diaRect.left + diaRect.width / 2),
          diaCenterY,
          offscreenY,
          eLiftOffset: offscreenY - eCenterY,
          diaLiftOffset: offscreenY - diaCenterY,
        });
      }

      setPhase('overlay-in');

      // 150–400ms: Tahap 1 — Capit turun terbuka ke huruf "e"
      schedule(150, () => setPhase('drop-e'));

      // 400–500ms: Capit menutup menjepit huruf "e"
      schedule(400, () => setPhase('grab-e'));

      // 500–810ms: Tahap 2 — Capit naik ke luar atas layar membawa "e"
      schedule(500, () => setPhase('lift-e'));

      // 810–845ms: Posisikan capit di atas slot "dia" saat masih di luar atas layar
      schedule(810, () => setPhase('prep-dia'));

      // 850–1110ms: Tahap 3 — Capit turun membawa "dia" tepat ke sebelah "Notome"
      schedule(845, () => {
        const rafPrep = window.requestAnimationFrame(() => {
          if (!cancelled) setPhase('drop-dia');
        });
        rafs.push(rafPrep);
      });

      // 1110–1250ms: Micro-bounce "dia" saat mendarat + capit membuka
      schedule(1110, () => setPhase('land-dia'));

      // 1250–1500ms: Capit naik kembali keluar layar
      schedule(1250, () => setPhase('retract-claw'));

      // 1300ms: Mount & refresh Notomedia di balik tirai putih, lalu overlay fade-out 200ms
      schedule(1300, () => {
        onBeforeFadeOutRef.current?.();
        setPhase('fade-out');
      });

      // 1500ms: Selesai & lepas overlay
      schedule(1500, () => {
        onCompleteRef.current();
      });
    });
    rafs.push(raf1);

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      rafs.forEach((id) => window.cancelAnimationFrame(id));
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Overlay opacity (0–150ms fade in, 1300–1500ms 200ms fade out)
  const overlayOpacity =
    phase === 'idle' || phase === 'init' || phase === 'fade-out' ? 0 : 1;
  const overlayTransition =
    phase === 'fade-out'
      ? 'opacity 200ms ease-out'
      : `opacity 130ms ${EASE_OUT_EXPO}`;

  // Claw position & transition
  let clawX = metrics.eCenterX;
  let clawY = metrics.offscreenY;
  let clawTransition = 'none';

  switch (phase) {
    case 'init':
    case 'overlay-in':
      clawX = metrics.eCenterX;
      clawY = metrics.offscreenY;
      clawTransition = 'none';
      break;
    case 'drop-e':
      clawX = metrics.eCenterX;
      clawY = metrics.eCenterY;
      clawTransition = `transform 250ms ${EASE_OUT_EXPO}`;
      break;
    case 'grab-e':
      clawX = metrics.eCenterX;
      clawY = metrics.eCenterY;
      clawTransition = `transform 100ms ${EASE_OUT_EXPO}`;
      break;
    case 'lift-e':
      clawX = metrics.eCenterX;
      clawY = metrics.offscreenY;
      clawTransition = `transform 300ms ${EASE_IN_CUBIC}`;
      break;
    case 'prep-dia':
      clawX = metrics.diaCenterX;
      clawY = metrics.offscreenY;
      clawTransition = 'none';
      break;
    case 'drop-dia':
      clawX = metrics.diaCenterX;
      clawY = metrics.diaCenterY;
      clawTransition = `transform 260ms ${EASE_OUT_EXPO}`;
      break;
    case 'land-dia':
      clawX = metrics.diaCenterX;
      clawY = metrics.diaCenterY;
      clawTransition = `transform 120ms ${EASE_OUT_EXPO}`;
      break;
    case 'retract-claw':
    case 'fade-out':
      clawX = metrics.diaCenterX;
      clawY = metrics.offscreenY;
      clawTransition = `transform 180ms ${EASE_IN_CUBIC}`;
      break;
    default:
      break;
  }

  // Claw jaw angles (CSS transform rotation only)
  let leftJawDeg = 28;
  let rightJawDeg = -28;
  if (phase === 'grab-e' || phase === 'lift-e') {
    leftJawDeg = -6;
    rightJawDeg = 6;
  } else if (phase === 'prep-dia' || phase === 'drop-dia') {
    leftJawDeg = 10;
    rightJawDeg = -10;
  }

  // Letter "e" transform & opacity
  const isELifted =
    phase === 'lift-e' ||
    phase === 'prep-dia' ||
    phase === 'drop-dia' ||
    phase === 'land-dia' ||
    phase === 'retract-claw' ||
    phase === 'fade-out';
  const eTranslateY = isELifted ? metrics.eLiftOffset : 0;
  const eOpacity =
    phase === 'prep-dia' ||
    phase === 'drop-dia' ||
    phase === 'land-dia' ||
    phase === 'retract-claw' ||
    phase === 'fade-out'
      ? 0
      : 1;
  const eTransition =
    phase === 'lift-e' ? `transform 300ms ${EASE_IN_CUBIC}` : 'none';

  // Suffix "dia" transform & opacity
  const isDiaVisible =
    phase === 'prep-dia' ||
    phase === 'drop-dia' ||
    phase === 'land-dia' ||
    phase === 'retract-claw' ||
    phase === 'fade-out';
  const isDiaLanded =
    phase === 'drop-dia' ||
    phase === 'land-dia' ||
    phase === 'retract-claw' ||
    phase === 'fade-out';
  const diaTranslateY = isDiaLanded ? 0 : metrics.diaLiftOffset;
  const diaTransition =
    phase === 'drop-dia' ? `transform 260ms ${EASE_OUT_EXPO}` : 'none';
  const shouldBounceDia =
    phase === 'land-dia' || phase === 'retract-claw' || phase === 'fade-out';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-50 overflow-hidden select-none pointer-events-auto"
      style={{
        backgroundColor: '#FFFFFF',
        opacity: overlayOpacity,
        transition: overlayTransition,
        willChange: 'opacity',
      }}
    >
      {/* Top-Left Brand Slot matching application header */}
      <div className="w-full px-4 sm:px-6 h-16 flex items-center">
        <div
          className="inline-flex items-center gap-2.5 sm:gap-3"
          style={{ color: '#2B241E' }}
        >
          {/* Notomee Terracotta Emblem */}
          <div
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-[2px] flex items-center justify-center font-bold text-base sm:text-lg shrink-0 border"
            style={{
              backgroundColor: '#C85A32',
              borderColor: '#A84824',
              color: '#FFFFFF',
            }}
          >
            <span className="leading-none -translate-y-px">N</span>
          </div>

          {/* Wordmark: Static "Notome" + Movable "e" -> "dia" */}
          <div
            className="inline-flex items-baseline text-xl sm:text-2xl font-bold tracking-tight leading-none"
            style={{
              color: '#2B241E',
              letterSpacing: '-0.02em',
            }}
          >
            <span className="inline-block">Notome</span>
            <span className="relative inline-block">
              {/* Static invisible anchors for accurate pixel coordinates */}
              <span
                ref={diaMeasureRef}
                className="invisible inline-block pointer-events-none"
              >
                dia
              </span>
              <span
                ref={eMeasureRef}
                className="invisible inline-block absolute left-0 top-0 pointer-events-none"
              >
                e
              </span>

              {/* Animated original "e" */}
              <span
                className="inline-block absolute left-0 top-0"
                style={{
                  color: '#2B241E',
                  opacity: eOpacity,
                  transform: `translate3d(0, ${eTranslateY}px, 0)`,
                  transition: eTransition,
                  willChange: 'transform, opacity',
                }}
              >
                e
              </span>

              {/* Animated replacement "dia" */}
              <span
                className="inline-block absolute left-0 top-0"
                style={{
                  color: '#2B241E',
                  opacity: isDiaVisible ? 1 : 0,
                  transform: `translate3d(0, ${diaTranslateY}px, 0)`,
                  transition: diaTransition,
                  willChange: 'transform, opacity',
                }}
              >
                <span className={shouldBounceDia ? 'inline-block claw-dia-bounce' : 'inline-block'}>
                  dia
                </span>
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Minimalist Inline SVG Arcade Claw */}
      <div
        className="fixed left-0 top-0 pointer-events-none"
        style={{
          transform: `translate3d(${clawX - 36}px, ${clawY - 58}px, 0)`,
          transition: clawTransition,
          willChange: 'transform',
        }}
      >
        <svg
          width="72"
          height="76"
          viewBox="0 0 72 76"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ overflow: 'visible' }}
        >
          {/* Vertical cable extending off top of viewport */}
          <line
            x1="36"
            y1="-1400"
            x2="36"
            y2="16"
            stroke="#574C43"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <rect
            x="31"
            y="13"
            width="10"
            height="6"
            rx="1.5"
            fill="#8C6D4F"
            stroke="#2B241E"
            strokeWidth="1.5"
          />

          {/* Claw head / gantry hub */}
          <rect
            x="21"
            y="19"
            width="30"
            height="14"
            rx="3"
            fill="#C85A32"
            stroke="#2B241E"
            strokeWidth="2"
          />
          <circle cx="36" cy="26" r="2.5" fill="#FFFFFF" />
          <rect x="24" y="33" width="24" height="5" rx="1.5" fill="#2B241E" />

          {/* Left Claw Jaw */}
          <g
            style={{
              transform: `rotate(${leftJawDeg}deg)`,
              transformOrigin: '27px 36px',
              transformBox: 'view-box',
              transition: `transform 110ms ${EASE_OUT_EXPO}`,
              willChange: 'transform',
            }}
          >
            <path
              d="M 27 36 L 14 49 L 23 63"
              stroke="#2B241E"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="62" r="2.2" fill="#C85A32" />
          </g>

          {/* Right Claw Jaw */}
          <g
            style={{
              transform: `rotate(${rightJawDeg}deg)`,
              transformOrigin: '45px 36px',
              transformBox: 'view-box',
              transition: `transform 110ms ${EASE_OUT_EXPO}`,
              willChange: 'transform',
            }}
          >
            <path
              d="M 45 36 L 58 49 L 49 63"
              stroke="#2B241E"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="48" cy="62" r="2.2" fill="#C85A32" />
          </g>
        </svg>
      </div>
    </div>
  );
};
