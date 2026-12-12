/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';

interface InfoHintProps {
  text: string;
  title?: string;
  ariaLabel?: string;
  accentColor?: string;
  fullWidthMobile?: boolean;
}

export const InfoHint: React.FC<InfoHintProps> = ({
  text,
  title,
  ariaLabel = 'Informasi tambahan',
  accentColor = '#9333EA',
  fullWidthMobile = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={`${fullWidthMobile ? 'static sm:relative' : 'relative'} inline-flex items-center shrink-0`}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={popoverId}
        title={ariaLabel}
        className="w-8 h-8 rounded-[2px] flex items-center justify-center border border-transparent hover:border-[#D8CEC1] dark:hover:border-[#38261C] hover:bg-[#EFE8DD]/70 dark:hover:bg-[#261A13] transition-colors cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9333EA]"
        style={{ color: accentColor }}
      >
        <Info className="w-4 h-4" />
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={title || ariaLabel}
          className={
            fullWidthMobile
              ? 'absolute left-0 right-0 top-full mt-2 z-40 w-full max-w-[calc(100vw-2.5rem)] sm:left-0 sm:right-auto sm:w-72 p-3.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] shadow-xl text-xs sm:text-sm text-[#4E4339] dark:text-[#D2BFA9] leading-relaxed animate-in fade-in duration-150'
              : 'absolute left-0 top-full mt-2 z-40 w-72 max-w-[calc(100vw-2.5rem)] p-3.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38261C] bg-[#FFFDF9] dark:bg-[#1C130E] shadow-xl text-xs sm:text-sm text-[#4E4339] dark:text-[#D2BFA9] leading-relaxed animate-in fade-in duration-150'
          }
        >
          {title && (
            <div className="font-bold text-[#2B241E] dark:text-[#EDE3D8] mb-1">
              {title}
            </div>
          )}
          <p>{text}</p>
        </div>
      )}
    </div>
  );
};
