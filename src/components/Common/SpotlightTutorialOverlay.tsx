/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { ArrowRight, Check } from 'lucide-react';

export interface TutorialBulletItem {
  label: string;
  text: string;
}

export interface SpotlightTutorialStep {
  id: string;
  targetId: string;
  stepNumberLabel: string;
  title: string;
  description: string;
  bullets?: TutorialBulletItem[];
  allowTargetClick?: boolean;
  isLastStep?: boolean;
  nextLabel?: string;
  autoScroll?: boolean;
  padding?: number;
  borderRadius?: number;
}

export type TutorialThemeVariant =
  | 'light'
  | 'dark-coffee'
  | 'christmas'
  | 'notomedia-light'
  | 'notomedia-dark';

interface SpotlightTutorialOverlayProps {
  isOpen: boolean;
  step: SpotlightTutorialStep | null;
  themeVariant: TutorialThemeVariant;
  onNext: () => void;
  onSkip: () => void;
  onDisableForever: () => void;
}

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

function findVisibleTargetElement(targetId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(targetId)
      : targetId.replace(/["\\]/g, '\\$&');
  const selectors = [
    `[data-tutorial-target="${escaped}"]`,
    `[data-spotlight="${escaped}"]`,
    `#${escaped}`,
  ];
  for (const selector of selectors) {
    const candidates = document.querySelectorAll(selector);
    for (const node of Array.from(candidates)) {
      if (!(node instanceof HTMLElement)) continue;
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return node;
      }
    }
  }
  return null;
}

export const SpotlightTutorialOverlay: React.FC<SpotlightTutorialOverlayProps> = ({
  isOpen,
  step,
  themeVariant,
  onNext,
  onSkip,
  onDisableForever,
}) => {
  const [targetRect, setTargetRect] = useState<BoxRect | null>(null);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>({
    vw: typeof window !== 'undefined' ? window.innerWidth : 390,
    vh: typeof window !== 'undefined' ? window.innerHeight : 844,
  });
  const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 340, h: 220 });
  const cardRef = useRef<HTMLDivElement>(null);

  const measureTarget = useCallback(() => {
    if (!isOpen || !step || typeof window === 'undefined') {
      setTargetRect(null);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport((prev) => (prev.vw === vw && prev.vh === vh ? prev : { vw, vh }));

    const el = findVisibleTargetElement(step.targetId);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    const pad = step.padding ?? 6;
    const left = Math.max(2, r.left - pad);
    const top = Math.max(2, r.top - pad);
    const right = Math.min(vw - 2, r.right + pad);
    const bottom = Math.min(vh - 2, r.bottom + pad);

    setTargetRect({
      top,
      left,
      right,
      bottom,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    });
  }, [isOpen, step]);

  useLayoutEffect(() => {
    if (!isOpen || !step) {
      setTargetRect(null);
      return;
    }

    const el = findVisibleTargetElement(step.targetId);
    if (el) {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const needsScroll = step.autoScroll || r.top < 72 || r.bottom > vh - 72;
      if (needsScroll) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    measureTarget();

    const raf1 = window.requestAnimationFrame(() => {
      measureTarget();
    });
    const t1 = window.setTimeout(measureTarget, 70);
    const t2 = window.setTimeout(measureTarget, 200);
    const t3 = window.setTimeout(measureTarget, 420);
    const t4 = window.setTimeout(measureTarget, 650);

    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measureTarget());
      observer.observe(el);
    }

    window.addEventListener('resize', measureTarget, { passive: true });
    window.addEventListener('scroll', measureTarget, { passive: true, capture: true });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      observer?.disconnect();
      window.removeEventListener('resize', measureTarget);
      window.removeEventListener('scroll', measureTarget, { capture: true });
    };
  }, [isOpen, step, measureTarget]);

  useLayoutEffect(() => {
    if (!isOpen || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setCardSize((prev) =>
        Math.abs(prev.w - rect.width) < 2 && Math.abs(prev.h - rect.height) < 2
          ? prev
          : { w: rect.width, h: rect.height }
      );
    }
  }, [isOpen, step, targetRect, viewport.vw, viewport.vh]);

  if (!isOpen || !step) return null;

  const { vw, vh } = viewport;
  const maxCardWidth = Math.min(368, Math.max(260, vw - 32));
  const cardWidth = Math.min(maxCardWidth, vw - 32);
  const estimatedCardHeight = cardSize.h || 220;

  // Smart positioning:
  // - If target is a tall left sidebar on tablet/desktop, place cleanly to its right
  // - Otherwise place ABOVE target when target sits in lower half, BELOW when in upper half
  let cardLeft = Math.round((vw - cardWidth) / 2);
  let cardTop = Math.round((vh - estimatedCardHeight) / 2);

  if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
    const gap = 14;
    const safeMargin = 16;
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const targetCenterY = targetRect.top + targetRect.height / 2;

    const isTallLeftSidebar =
      vw >= 768 &&
      targetRect.height >= vh * 0.35 &&
      targetRect.left < vw * 0.35 &&
      vw - targetRect.right >= cardWidth + gap + safeMargin;

    const canPlaceRightCard =
      vw >= 960 &&
      targetRect.height >= vh * 0.35 &&
      vw - targetRect.right >= cardWidth + gap + safeMargin;

    if (isTallLeftSidebar || canPlaceRightCard) {
      cardLeft = Math.round(targetRect.right + gap);
      cardTop = Math.max(
        safeMargin,
        Math.min(Math.round(targetRect.top + 16), vh - estimatedCardHeight - safeMargin)
      );
    } else {
      const idealLeft = targetCenterX - cardWidth / 2;
      cardLeft = Math.round(
        Math.max(safeMargin, Math.min(idealLeft, vw - cardWidth - safeMargin))
      );

      const preferAbove = targetCenterY > vh * 0.5;
      const spaceAbove = targetRect.top - safeMargin;
      const spaceBelow = vh - targetRect.bottom - safeMargin;

      let placeAbove = preferAbove;
      if (placeAbove && spaceAbove < estimatedCardHeight + gap && spaceBelow >= estimatedCardHeight + gap) {
        placeAbove = false;
      } else if (!placeAbove && spaceBelow < estimatedCardHeight + gap && spaceAbove >= estimatedCardHeight + gap) {
        placeAbove = true;
      } else if (
        spaceAbove < estimatedCardHeight + gap &&
        spaceBelow < estimatedCardHeight + gap
      ) {
        placeAbove = spaceAbove > spaceBelow;
      }

      if (placeAbove) {
        cardTop = Math.round(targetRect.top - gap - estimatedCardHeight);
      } else {
        cardTop = Math.round(targetRect.bottom + gap);
      }

      cardTop = Math.max(12, Math.min(cardTop, vh - estimatedCardHeight - 12));
    }
  }

  // Theme tokens matching active theme without backdrop-blur
  const themeTokens = (() => {
    switch (themeVariant) {
      case 'dark-coffee':
        return {
          ringColor: '#F97316',
          cardCls: 'bg-[#1C1815] text-[#EFE9E2] border-[#3D352E]',
          mutedCls: 'text-[#B4A79A]',
          badgeCls: 'bg-[#F97316]/15 text-[#FB923C] border-[#F97316]/35',
          primaryBtnCls: 'bg-[#C85A32] hover:bg-[#B24E29] text-white border-[#A84824]',
          secondaryBtnCls:
            'border-[#3D352E] bg-[#25201C] text-[#D5C9BC] hover:bg-[#2F2823]',
          bulletBoxCls: 'bg-[#25201C] border-[#38312B]',
          bulletLabelCls: 'text-[#FB923C]',
          disableLinkCls: 'text-[#9F9184] hover:text-[#EFE9E2]',
        };
      case 'christmas':
        return {
          ringColor: '#F97316',
          cardCls: 'bg-[#0E231B] text-[#F4FAF6] border-[#1F4A38]',
          mutedCls: 'text-[#B5D8C7]',
          badgeCls: 'bg-[#F97316]/20 text-[#FDBA74] border-[#F97316]/40',
          primaryBtnCls: 'bg-[#C85A32] hover:bg-[#B24E29] text-white border-[#A84824]',
          secondaryBtnCls:
            'border-[#1F4A38] bg-[#122D23] text-[#D8EFE3] hover:bg-[#183B2E]',
          bulletBoxCls: 'bg-[#122D23] border-[#1F4A38]',
          bulletLabelCls: 'text-[#FDBA74]',
          disableLinkCls: 'text-[#8CC4A8] hover:text-[#F4FAF6]',
        };
      case 'notomedia-dark':
        return {
          ringColor: '#C85A32',
          cardCls: 'bg-[#121212] text-[#F5F5F5] border-[#262626]',
          mutedCls: 'text-[#B8B8B8]',
          badgeCls: 'bg-[#C85A32]/20 text-[#FDBA74] border-[#C85A32]/40',
          primaryBtnCls: 'bg-[#C85A32] hover:bg-[#B24E29] text-white border-[#A84824]',
          secondaryBtnCls:
            'border-[#262626] bg-[#1C1C1C] text-[#D4D4D4] hover:bg-[#262626]',
          bulletBoxCls: 'bg-[#181818] border-[#262626]',
          bulletLabelCls: 'text-[#FB923C]',
          disableLinkCls: 'text-[#A8A8A8] hover:text-[#F5F5F5]',
        };
      default:
        return {
          ringColor: '#C85A32',
          cardCls: 'bg-[#FFFDF9] text-[#2B241E] border-[#D8CEC1]',
          mutedCls: 'text-[#594E44]',
          badgeCls: 'bg-[#C85A32]/12 text-[#C85A32] border-[#C85A32]/30',
          primaryBtnCls: 'bg-[#C85A32] hover:bg-[#B24E29] text-white border-[#A84824]',
          secondaryBtnCls:
            'border-[#D8CEC1] bg-[#FAF7F2] text-[#594E44] hover:bg-[#EFE8DD]',
          bulletBoxCls: 'bg-[#FAF7F2] border-[#E0D7CB]',
          bulletLabelCls: 'text-[#C85A32]',
          disableLinkCls: 'text-[#7B6F63] hover:text-[#2B241E]',
        };
    }
  })();

  const stopInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const holeRadius = step.borderRadius ?? 6;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-tutorial-title"
      data-tutorial-overlay="true"
      className="fixed inset-0 z-[90] pointer-events-none select-none"
    >
      {/* 1. Interaction-Lock Shields (Lock all clicks outside cutout hole; optionally lock hole too) */}
      {targetRect && targetRect.width > 0 && targetRect.height > 0 ? (
        <>
          {/* Top shield */}
          <div
            aria-hidden="true"
            onClick={stopInteraction}
            onMouseDown={stopInteraction}
            className="fixed left-0 right-0 top-0 pointer-events-auto bg-transparent"
            style={{ height: `${Math.max(0, targetRect.top)}px` }}
          />
          {/* Bottom shield */}
          <div
            aria-hidden="true"
            onClick={stopInteraction}
            onMouseDown={stopInteraction}
            className="fixed left-0 right-0 bottom-0 pointer-events-auto bg-transparent"
            style={{ top: `${Math.min(vh, targetRect.bottom)}px` }}
          />
          {/* Left shield */}
          <div
            aria-hidden="true"
            onClick={stopInteraction}
            onMouseDown={stopInteraction}
            className="fixed left-0 pointer-events-auto bg-transparent"
            style={{
              top: `${Math.max(0, targetRect.top)}px`,
              height: `${Math.max(0, targetRect.height)}px`,
              width: `${Math.max(0, targetRect.left)}px`,
            }}
          />
          {/* Right shield */}
          <div
            aria-hidden="true"
            onClick={stopInteraction}
            onMouseDown={stopInteraction}
            className="fixed right-0 pointer-events-auto bg-transparent"
            style={{
              top: `${Math.max(0, targetRect.top)}px`,
              height: `${Math.max(0, targetRect.height)}px`,
              left: `${Math.min(vw, targetRect.right)}px`,
            }}
          />

          {/* Transparent click-lock inside cutout hole when step is informational only */}
          {!step.allowTargetClick && (
            <div
              aria-hidden="true"
              onClick={stopInteraction}
              onMouseDown={stopInteraction}
              className="fixed pointer-events-auto bg-transparent"
              style={{
                top: `${targetRect.top}px`,
                left: `${targetRect.left}px`,
                width: `${targetRect.width}px`,
                height: `${targetRect.height}px`,
              }}
            />
          )}
        </>
      ) : (
        /* Full-screen fallback shield + backdrop when no target rect is mounted yet */
        <div
          aria-hidden="true"
          onClick={stopInteraction}
          onMouseDown={stopInteraction}
          className="fixed inset-0 pointer-events-auto"
          style={{ backgroundColor: 'rgba(10, 7, 5, 0.78)' }}
        />
      )}

      {/* 2. Single Floating Cutout Frame (No backdrop-blur, 60fps box-shadow cutout) */}
      {targetRect && targetRect.width > 0 && targetRect.height > 0 && (
        <div
          aria-hidden="true"
          className="fixed left-0 top-0 pointer-events-none transition-[transform,width,height] duration-150 ease-out motion-reduce:transition-none"
          style={{
            transform: `translate3d(${targetRect.left}px, ${targetRect.top}px, 0)`,
            width: `${targetRect.width}px`,
            height: `${targetRect.height}px`,
            borderRadius: `${holeRadius}px`,
            boxShadow: '0 0 0 9999px rgba(10, 7, 5, 0.78)',
            border: `2px solid ${themeTokens.ringColor}`,
          }}
        />
      )}

      {/* 3. Explanation Card */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: `${cardWidth}px`,
          left: `${cardLeft}px`,
          top: `${cardTop}px`,
        }}
        className={`fixed z-[95] pointer-events-auto max-w-[calc(100vw-2rem)] rounded-[4px] border p-4 shadow-2xl space-y-3 transition-[left,top,opacity] duration-150 ease-out motion-reduce:transition-none ${themeTokens.cardCls}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-[2px] border text-[11px] font-mono font-bold tabular-nums ${themeTokens.badgeCls}`}
            >
              Langkah {step.stepNumberLabel}
            </span>
            <h3
              id="spotlight-tutorial-title"
              className="text-base font-bold tracking-tight leading-snug"
            >
              {step.title}
            </h3>
          </div>
        </div>

        <p className={`text-xs sm:text-sm leading-relaxed ${themeTokens.mutedCls}`}>
          {step.description}
        </p>

        {step.bullets && step.bullets.length > 0 && (
          <div className={`p-2.5 rounded-[2px] border space-y-1.5 text-xs leading-snug ${themeTokens.bulletBoxCls}`}>
            {step.bullets.map((item) => (
              <div key={item.label}>
                <span className={`font-bold ${themeTokens.bulletLabelCls}`}>{item.label}: </span>
                <span className={themeTokens.mutedCls}>{item.text}</span>
              </div>
            ))}
          </div>
        )}

        <div className="pt-1 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className={`min-h-[40px] px-3 py-2 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${themeTokens.secondaryBtnCls}`}
          >
            Lewati
          </button>

          <button
            type="button"
            onClick={onNext}
            className={`min-h-[40px] px-4 py-2 rounded-[2px] border text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap touch-manipulation ${themeTokens.primaryBtnCls}`}
          >
            <span>{step.nextLabel || (step.isLastStep ? 'Selesai' : 'Lanjut')}</span>
            {step.isLastStep ? (
              <Check className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
        </div>

        <div className="pt-0.5 flex justify-end">
          <button
            type="button"
            onClick={onDisableForever}
            className={`text-[11px] font-medium underline underline-offset-2 transition-colors cursor-pointer py-1 touch-manipulation ${themeTokens.disableLinkCls}`}
          >
            Jangan tampilkan lagi
          </button>
        </div>
      </div>
    </div>
  );
};
