/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface AdaptiveModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  maxWidthClass?: string;
  closeLabel?: string;
  onSubmit?: (e: React.FormEvent) => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const AdaptiveModalShell: React.FC<AdaptiveModalShellProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  headerActions,
  maxWidthClass = 'md:max-w-2xl',
  closeLabel = 'Close',
  onSubmit,
  footer,
  children,
}) => {
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const updateViewportHeight = () => {
      const vv = window.visualViewport;
      const height = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty(
        '--adaptive-sheet-height',
        `${Math.round(height)}px`
      );
    };

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    updateViewportHeight();
    window.visualViewport?.addEventListener('resize', updateViewportHeight);
    window.visualViewport?.addEventListener('scroll', updateViewportHeight);
    window.addEventListener('resize', updateViewportHeight);
    document.addEventListener('keydown', handleEsc);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.visualViewport?.removeEventListener('resize', updateViewportHeight);
      window.visualViewport?.removeEventListener('scroll', updateViewportHeight);
      window.removeEventListener('resize', updateViewportHeight);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const contentLayout = (
    <>
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">{children}</div>
      {footer && (
        <div className="shrink-0 border-t border-[#EAE2D8] dark:border-[#2E2823] bg-[#FFFDF9] dark:bg-[#1C1815] px-4 sm:px-6 py-3.5 sm:py-4 safe-area-pb">
          {footer}
        </div>
      )}
    </>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 md:flex md:items-center md:justify-center md:p-6 md:bg-black/60 md:backdrop-blur-xs"
    >
      {/* Adaptive Sheet: Full-screen on Mobile (<768px), Centered Rectangular Dialog on Tablet/Desktop (>=768px) */}
      <div
        className={`relative w-full h-[var(--adaptive-sheet-height,100dvh)] md:h-auto ${maxWidthClass} md:max-h-[90vh] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#2D2823] dark:text-[#EAE3DA] md:rounded-[2px] md:border md:border-[#D8CEC1] dark:md:border-[#3D352E] md:shadow-2xl flex flex-col overflow-hidden transition-colors`}
      >
        {/* Sticky Top Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#EAE2D8] dark:border-[#2E2823] bg-[#FFFDF9] dark:bg-[#1C1815] safe-area-pt">
          <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#D8CEC1] dark:hover:border-[#38312B] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body + Sticky Action Footer */}
        {onSubmit ? (
          <form onSubmit={onSubmit} className="flex-1 flex flex-col min-h-0">
            {contentLayout}
          </form>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">{contentLayout}</div>
        )}
      </div>
    </div>
  );
};
