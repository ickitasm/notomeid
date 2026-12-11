/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';

export interface StatusEmblemBadgeProps {
  variant: 'verified' | 'admin';
  size?: 'xs' | 'sm';
  forceWarmPaper?: boolean;
  forceDark?: boolean;
}

interface PopoverCoords {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'bottom' | 'top';
}

const POPOVER_WIDTH = 256;

export const StatusEmblemBadge: React.FC<StatusEmblemBadgeProps> = ({
  variant,
  size = 'xs',
  forceWarmPaper = false,
  forceDark = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const isAdmin = variant === 'admin';
  const title = isAdmin ? 'Primary Admin' : 'Akun Google Terverifikasi';
  const description = isAdmin
    ? 'Memiliki akses penuh pengelolaan anggota, whitelist, dan pengaturan sistem.'
    : 'Anggota resmi terdaftar dengan autentikasi Google Identity.';

  const computePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;

    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, vw - 24);
    const centerX = rect.left + rect.width / 2;

    const left = Math.max(12, Math.min(centerX - width / 2, vw - width - 12));
    const arrowLeft = Math.max(10, Math.min(centerX - left - 5, width - 20));

    // Flip above if near bottom edge of viewport
    const preferTop = rect.bottom + 110 > vh && rect.top > 120;
    const top = preferTop ? rect.top - 8 : rect.bottom + 8;

    setCoords({
      top,
      left,
      arrowLeft,
      placement: preferTop ? 'top' : 'bottom',
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    computePosition();

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (buttonRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleReposition = () => {
      computePosition();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, computePosition]);

  const iconSizeClass = size === 'sm' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const btnPaddingClass = size === 'sm' ? 'w-7 h-7' : 'w-5 h-5';

  const surfaceClasses = forceDark
    ? 'bg-[#121212] text-[#F5F5F5] border-[#262626]'
    : forceWarmPaper
    ? 'bg-[#FFFDF9] text-[#2B241E] border-[#D8CEC1]'
    : 'bg-[#FFFDF9] dark:bg-[#1C1815] text-[#2B241E] dark:text-[#EFE9E2] border-[#D8CEC1] dark:border-[#3D352E]';

  const bodyTextClasses = forceDark
    ? 'text-[#A8A8A8]'
    : forceWarmPaper
    ? 'text-[#594E44]'
    : 'text-[#594E44] dark:text-[#C5B8AA]';

  const arrowSurfaceClasses = forceDark
    ? 'bg-[#121212] border-[#262626]'
    : forceWarmPaper
    ? 'bg-[#FFFDF9] border-[#D8CEC1]'
    : 'bg-[#FFFDF9] dark:bg-[#1C1815] border-[#D8CEC1] dark:border-[#3D352E]';

  return (
    <span className="relative inline-flex items-center shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-label={isAdmin ? 'Status Primary Admin' : 'Status Anggota Terverifikasi'}
        aria-expanded={isOpen}
        title={title}
        className={`${btnPaddingClass} inline-flex items-center justify-center rounded-[2px] transition-colors cursor-pointer touch-manipulation ${
          isAdmin
            ? isOpen
              ? 'bg-[#C85A32]/20 text-[#C85A32] ring-1 ring-[#C85A32]/50'
              : 'text-[#C85A32] hover:bg-[#C85A32]/15'
            : isOpen
            ? 'bg-[#10B981]/20 text-[#10B981] ring-1 ring-[#10B981]/50'
            : 'text-[#10B981] hover:bg-[#10B981]/15'
        }`}
      >
        {isAdmin ? (
          <ShieldCheck className={iconSizeClass} />
        ) : (
          <CheckCircle2 className={iconSizeClass} />
        )}
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-status-emblem-popover="true"
            role="status"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: Math.min(POPOVER_WIDTH, window.innerWidth - 24),
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className={`z-[90] rounded-[2px] border p-3 shadow-xl text-xs leading-relaxed animate-in fade-in duration-150 ${surfaceClasses}`}
          >
            {/* Pointer Arrow */}
            <span
              aria-hidden="true"
              style={{ left: coords.arrowLeft }}
              className={`absolute w-2.5 h-2.5 rotate-45 ${arrowSurfaceClasses} ${
                coords.placement === 'bottom'
                  ? '-top-[6px] border-l border-t'
                  : '-bottom-[6px] border-r border-b'
              }`}
            />

            <div className="relative flex items-center gap-1.5 font-bold">
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#C85A32] shrink-0" />
                  <span>{title}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span>{title}</span>
                </>
              )}
            </div>
            <p className={`relative mt-1 ${bodyTextClasses}`}>{description}</p>
          </div>,
          document.body
        )}
    </span>
  );
};
