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
  icon,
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
    <div className={`${maxWidthClass} mx-auto space-y-4 sm:space-y-5 animate-in fade-in duration-150`}>
      {/* Top Full-Page Navigation & Title Bar */}
      <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] px-4 py-3 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#161311] text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:border-[#C85A32]/50 transition-colors cursor-pointer shrink-0 whitespace-nowrap touch-manipulation"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{backLabel}</span>
          </button>

          <div className="min-w-0 flex items-center gap-2.5">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
        </div>

        {headerActions && (
          <div className="flex items-center gap-2 shrink-0">{headerActions}</div>
        )}
      </div>

      {onSubmit ? <form onSubmit={onSubmit}>{bodyContent}</form> : bodyContent}
    </div>
  );
};
