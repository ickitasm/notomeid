/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';

interface FullPageFormShellProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  backLabel?: string;
  onBack: () => void;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const FullPageFormShell: React.FC<FullPageFormShellProps> = ({
  title,
  subtitle,
  backLabel = 'Kembali',
  onBack,
  headerActions,
  footer,
  onSubmit,
  maxWidthClass = 'max-w-4xl',
  children,
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const bodyContent = (
    <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] overflow-hidden">
      <div className="p-4 sm:p-6 space-y-5">{children}</div>
      {footer && (
        <div className="px-4 sm:px-6 py-4 border-t border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2]/70 dark:bg-[#161311]/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
          {footer}
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`${maxWidthClass} mx-auto space-y-4 sm:space-y-5 pb-36 md:pb-24 animate-in fade-in duration-150`}
    >
      {/* Clean Plain Page Header (No left Back button or icon box) */}
      <div className="pb-3 border-b border-[#D8CEC1] dark:border-[#38312B] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>

        {headerActions && (
          <div className="flex items-center gap-2 shrink-0">{headerActions}</div>
        )}
      </div>

      {onSubmit ? <form onSubmit={onSubmit}>{bodyContent}</form> : bodyContent}

      {/* Uniform Circular Back FAB in Bottom-Right (Same size, shadow & style as + FAB) */}
      <div className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 md:bottom-6 md:right-6 z-40 pointer-events-none">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className="pointer-events-auto w-14 h-14 rounded-full bg-[#C85A32] hover:bg-[#B24E29] text-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border border-black/25 dark:border-white/20 touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C85A32]"
        >
          <ArrowLeft className="w-6 h-6" />
          <span className="sr-only">{backLabel}</span>
        </button>
      </div>
    </div>
  );
};
