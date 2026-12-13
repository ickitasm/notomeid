/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { BarChart3, X } from 'lucide-react';

export interface SpeedDialOption {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  accentClass?: string;
}

interface FloatingActionClusterProps {
  primaryLabel: string;
  primaryIcon: React.ReactNode;
  onPrimaryClick?: () => void;
  primaryAccentClass?: string;
  kpiLabel: string;
  kpiIcon?: React.ReactNode;
  onKpiClick: () => void;
  speedDialOptions?: SpeedDialOption[];
  primaryTutorialTarget?: string;
}

export const FloatingActionCluster: React.FC<FloatingActionClusterProps> = ({
  primaryLabel,
  primaryIcon,
  onPrimaryClick,
  primaryAccentClass = 'bg-[#C85A32] hover:bg-[#B24E29]',
  kpiLabel,
  kpiIcon,
  onKpiClick,
  speedDialOptions,
  primaryTutorialTarget,
}) => {
  const [isSpeedDialOpen, setIsSpeedDialOpen] = useState(false);
  const clusterRef = useRef<HTMLDivElement>(null);
  const hasSpeedDial = Boolean(speedDialOptions && speedDialOptions.length > 0);

  useEffect(() => {
    if (!isSpeedDialOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSpeedDialOpen(false);
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      if (clusterRef.current && !clusterRef.current.contains(e.target as Node)) {
        setIsSpeedDialOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isSpeedDialOpen]);

  const handlePrimaryPress = () => {
    if (hasSpeedDial) {
      setIsSpeedDialOpen((prev) => !prev);
    } else if (onPrimaryClick) {
      onPrimaryClick();
    }
  };

  return (
    <>
      {/* Subtle backdrop when Speed Dial is open */}
      {hasSpeedDial && isSpeedDialOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsSpeedDialOpen(false)}
          className="fixed inset-0 z-30 bg-black/25 backdrop-blur-[1px] animate-fade-in"
        />
      )}

      {/* Bottom-Right Vertical FAB Stack (Raised on mobile above bottom nav + safe-area) */}
      <div
        ref={clusterRef}
        className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-3 pointer-events-none"
      >
        {/* Speed Dial Menu Items */}
        {hasSpeedDial && isSpeedDialOpen && speedDialOptions && (
          <div
            role="menu"
            aria-label={primaryLabel}
            className="flex flex-col items-end gap-2.5 mb-0.5 pointer-events-auto animate-in fade-in slide-in-from-bottom-2 duration-150"
          >
            {speedDialOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsSpeedDialOpen(false);
                  option.onClick();
                }}
                className="group flex items-center gap-2.5 cursor-pointer touch-manipulation focus-visible:outline-hidden"
              >
                <span className="px-3.5 py-2 rounded-lg border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] shadow-lg whitespace-nowrap group-hover:border-[#A86438] transition-colors">
                  {option.label}
                </span>
                <span
                  className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg border border-black/20 dark:border-white/15 transition-transform group-hover:scale-105 group-active:scale-95 text-white shrink-0 ${
                    option.accentClass || primaryAccentClass
                  }`}
                >
                  {option.icon}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Secondary Smaller KPI Dialog Trigger FAB */}
        {(!hasSpeedDial || !isSpeedDialOpen) && (
          <button
            type="button"
            onClick={onKpiClick}
            aria-label={kpiLabel}
            title={kpiLabel}
            className="pointer-events-auto w-11 h-11 md:w-12 md:h-12 rounded-full bg-[#FFFDF9] dark:bg-[#241E1A] text-[#594E44] dark:text-[#EFE9E2] border border-[#C9BEB0] dark:border-[#4A4038] shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#C85A32]/50"
          >
            {kpiIcon || <BarChart3 className="w-5 h-5" />}
            <span className="sr-only">{kpiLabel}</span>
          </button>
        )}

        {/* Primary Add Data FAB */}
        <button
          type="button"
          data-tutorial-target={primaryTutorialTarget}
          onClick={handlePrimaryPress}
          aria-label={primaryLabel}
          title={primaryLabel}
          aria-expanded={hasSpeedDial ? isSpeedDialOpen : undefined}
          className={`pointer-events-auto w-14 h-14 rounded-full text-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border border-black/25 dark:border-white/20 group touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C85A32] ${primaryAccentClass}`}
        >
          {hasSpeedDial && isSpeedDialOpen ? (
            <X className="w-6 h-6 transition-transform duration-150" />
          ) : (
            <span className="flex items-center justify-center transition-transform group-hover:scale-105">
              {primaryIcon}
            </span>
          )}
          <span className="sr-only">{primaryLabel}</span>
        </button>
      </div>
    </>
  );
};
