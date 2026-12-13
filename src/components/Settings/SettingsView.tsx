/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Download,
  Upload,
  RotateCcw,
  Check,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Utensils,
  Database,
  LayoutGrid,
  BookOpen,
  Calendar,
  Film,
  HeartPulse,
  MoonStar,
  Disc3,
  Lock,
  Info,
  AlertCircle,
  PlayCircle,
  Activity,
} from 'lucide-react';
import { UserPreferences, ThemeMode, ModuleId } from '../../types';
import { translations } from '../../lib/translations';
import { ALL_MODULE_IDS, DEFAULT_ENABLED_MODULES, CloudSyncResult } from '../../hooks/useStorage';
import { MassiveResetModal } from './MassiveResetModal';
import { DatabaseBarnCard } from './DatabaseBarnCard';

const SETTINGS_MODULES_SPOTLIGHT_KEY = 'notomee_settings_modules_spotlight_seen_v1';

export interface SettingsViewProps {
  onBack: () => void;
  previousTabName?: string;
  preferences: UserPreferences;
  onUpdatePreferences: (updates: Partial<UserPreferences>) => void;
  onExportData: () => Promise<CloudSyncResult | void> | CloudSyncResult | void;
  onImportData: (jsonStr: string) => Promise<CloudSyncResult | boolean> | CloudSyncResult | boolean;
  onClearAllData: () => void;
  isPrimaryAdmin?: boolean;
  onReplayTutorial?: () => void;
}

interface SectionInfoButtonProps {
  label: string;
  text: string;
}

const SectionInfoButton: React.FC<SectionInfoButtonProps> = ({ label, text }) => {
  const [isPinned, setIsPinned] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [coords, setCoords] = useState<{ left: number; width: number; placeTop: boolean }>({
    left: 0,
    width: 280,
    placeTop: false,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isOpen = isPinned || isHovered;

  const updatePosition = useCallback(() => {
    if (!buttonRef.current || typeof window === 'undefined') return;
    const rect = buttonRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popWidth = Math.min(288, Math.max(220, vw - 32));
    const idealLeft = rect.left + rect.width / 2 - popWidth / 2;
    const clampedViewportLeft = Math.max(16, Math.min(idealLeft, vw - popWidth - 16));
    const relativeLeft = clampedViewportLeft - rect.left;
    const placeTop = rect.bottom + 140 > vh && rect.top > 150;

    setCoords({
      left: relativeLeft,
      width: popWidth,
      placeTop,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPinned(false);
        setIsHovered(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPinned(false);
        setIsHovered(false);
      }
    };

    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePosition]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center shrink-0"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') {
          updatePosition();
          setIsHovered(true);
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          setIsHovered(false);
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          updatePosition();
          setIsPinned((prev) => !prev);
        }}
        aria-label={`Informasi ${label}`}
        aria-expanded={isOpen}
        className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors cursor-pointer touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#C85A32]/50 ${
          isOpen
            ? 'border-[#C85A32] bg-[#C85A32] text-white'
            : 'border-[#D8CEC1] dark:border-[#443B33] bg-[#FAF7F2] dark:bg-[#25201C] text-[#7B6F63] dark:text-[#A89C90] hover:border-[#C85A32]/60 hover:text-[#C85A32]'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {isOpen && (
        <div
          role="tooltip"
          style={{ left: `${coords.left}px`, width: `${coords.width}px` }}
          className={`absolute z-50 p-3 rounded-lg border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xl text-xs sm:text-sm font-normal text-[#4B4138] dark:text-[#D5C9BC] leading-relaxed pointer-events-auto animate-in fade-in duration-150 ${
            coords.placeTop ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          {text}
        </div>
      )}
    </div>
  );
};

const MODULE_META: {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'notes', label: 'Catatan', icon: BookOpen },
  { id: 'calendar', label: 'Kalender', icon: Calendar },
  { id: 'media', label: 'Film', icon: Film },
  { id: 'nutrition', label: 'Nutrisi', icon: Utensils },
  { id: 'pet', label: 'Hewan', icon: HeartPulse },
  { id: 'dream', label: 'Mimpi', icon: MoonStar },
  { id: 'music', label: 'Musik', icon: Disc3 },
  { id: 'sport', label: 'Olahraga', icon: Activity },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  previousTabName,
  preferences,
  onUpdatePreferences,
  onExportData,
  onImportData,
  onClearAllData,
  isPrimaryAdmin = false,
  onReplayTutorial,
}) => {
  const [calorieGoal, setCalorieGoal] = useState<number>(preferences?.defaultCalorieGoal ?? 2100);
  const [sugarLimit, setSugarLimit] = useState<number>(preferences?.defaultSugarLimit ?? 36);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<'success' | 'error'>('success');
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isMassiveResetOpen, setIsMassiveResetOpen] = useState(false);
  const [storageStatsRefreshSignal, setStorageStatsRefreshSignal] = useState(0);
  const [showModuleSpotlight, setShowModuleSpotlight] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(SETTINGS_MODULES_SPOTLIGHT_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [spotlightRect, setSpotlightRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    right: number;
    bottom: number;
  } | null>(null);
  const [spotlightViewport, setSpotlightViewport] = useState<{ vw: number; vh: number }>({
    vw: typeof window !== 'undefined' ? window.innerWidth : 390,
    vh: typeof window !== 'undefined' ? window.innerHeight : 844,
  });
  const [spotlightCardSize, setSpotlightCardSize] = useState<{ w: number; h: number }>({
    w: 340,
    h: 196,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusTimerRef = useRef<number | null>(null);
  const modulesSectionRef = useRef<HTMLDivElement>(null);
  const spotlightCardRef = useRef<HTMLDivElement>(null);

  const handleDismissModuleSpotlight = useCallback(() => {
    try {
      window.localStorage.setItem(SETTINGS_MODULES_SPOTLIGHT_KEY, '1');
    } catch {
      // Ignore storage write errors
    }
    setShowModuleSpotlight(false);
  }, []);

  const measureModulesSection = useCallback(() => {
    if (!showModuleSpotlight || typeof window === 'undefined') {
      setSpotlightRect(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setSpotlightViewport((prev) => (prev.vw === vw && prev.vh === vh ? prev : { vw, vh }));

    const el = modulesSectionRef.current;
    if (!el) {
      setSpotlightRect(null);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      setSpotlightRect(null);
      return;
    }

    const pad = 6;
    const left = Math.max(4, r.left - pad);
    const top = Math.max(4, r.top - pad);
    const right = Math.min(vw - 4, r.right + pad);
    const bottom = Math.min(vh - 4, r.bottom + pad);

    setSpotlightRect({
      top,
      left,
      right,
      bottom,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    });
  }, [showModuleSpotlight]);

  useEffect(() => {
    if (!showModuleSpotlight) return;
    const el = modulesSectionRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.top < 72 || rect.bottom > vh - 72) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismissModuleSpotlight();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showModuleSpotlight, handleDismissModuleSpotlight]);

  useLayoutEffect(() => {
    if (!showModuleSpotlight) {
      setSpotlightRect(null);
      return;
    }

    measureModulesSection();
    const raf1 = window.requestAnimationFrame(measureModulesSection);
    const t1 = window.setTimeout(measureModulesSection, 120);
    const t2 = window.setTimeout(measureModulesSection, 380);

    let observer: ResizeObserver | null = null;
    if (modulesSectionRef.current && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureModulesSection);
      observer.observe(modulesSectionRef.current);
    }

    window.addEventListener('resize', measureModulesSection, { passive: true });
    window.addEventListener('scroll', measureModulesSection, { passive: true, capture: true });

    return () => {
      window.cancelAnimationFrame(raf1);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      window.removeEventListener('resize', measureModulesSection);
      window.removeEventListener('scroll', measureModulesSection, { capture: true });
    };
  }, [showModuleSpotlight, measureModulesSection]);

  useLayoutEffect(() => {
    if (!showModuleSpotlight || !spotlightCardRef.current) return;
    const rect = spotlightCardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setSpotlightCardSize((prev) =>
        Math.abs(prev.w - rect.width) < 2 && Math.abs(prev.h - rect.height) < 2
          ? prev
          : { w: rect.width, h: rect.height }
      );
    }
  }, [showModuleSpotlight, spotlightRect, spotlightViewport.vw, spotlightViewport.vh]);

  const showInlineStatus = useCallback((type: 'success' | 'error', msg: string, durationMs = 3500) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    setStatusType(type);
    setStatusMessage(msg);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      statusTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const t = translations.id.settings;

  const enabledModules: ModuleId[] =
    Array.isArray(preferences?.enabledModules) && preferences.enabledModules.length > 0
      ? preferences.enabledModules
      : DEFAULT_ENABLED_MODULES;

  const handleToggleModule = (moduleId: ModuleId) => {
    const isCurrentlyEnabled = enabledModules.includes(moduleId);
    if (isCurrentlyEnabled) {
      if (enabledModules.length <= 1) {
        return; // Lock at least 1 active module
      }
      const next = enabledModules.filter((id) => id !== moduleId);
      onUpdatePreferences({ enabledModules: next });
    } else {
      const nextSet = new Set([...enabledModules, moduleId]);
      const ordered = ALL_MODULE_IDS.filter((id) => nextSet.has(id));
      onUpdatePreferences({ enabledModules: ordered });
    }
  };

  const handleSaveGoals = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdatePreferences({
      defaultCalorieGoal: Number(calorieGoal) || 2100,
      defaultSugarLimit: Number(sugarLimit) || 36,
    });
    showInlineStatus('success', 'Target nutrisi berhasil diperbarui.', 2500);
  };

  const handleExportClick = async () => {
    if (isExporting || isImporting) return;
    setIsExporting(true);
    try {
      const result = await onExportData();
      if (result && typeof result === 'object' && 'success' in result && !result.success) {
        showInlineStatus('error', result.error || 'Gagal membuat file cadangan JSON.', 5500);
      } else {
        showInlineStatus('success', 'File cadangan JSON berhasil dibuat dan diunduh.', 3500);
        setStorageStatsRefreshSignal((prev) => prev + 1);
      }
    } catch (err) {
      showInlineStatus(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat file cadangan JSON.',
        5500
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isImporting || isExporting) return;

    setIsImporting(true);
    const reader = new FileReader();
    reader.onerror = () => {
      setIsImporting(false);
      showInlineStatus('error', 'Gagal membaca file cadangan JSON dari perangkat.', 5000);
    };
    reader.onload = async (event) => {
      try {
        const content = String(event.target?.result ?? '');
        const result = await onImportData(content);
        const succeeded = typeof result === 'boolean' ? result : Boolean(result?.success);
        if (succeeded) {
          showInlineStatus('success', 'Cadangan Notomee berhasil dipulihkan!', 4000);
          setStorageStatsRefreshSignal((prev) => prev + 1);
        } else {
          const errDetail =
            typeof result === 'object' && result?.error
              ? result.error
              : 'Format file cadangan JSON tidak valid.';
          showInlineStatus('error', errDetail, 6500);
        }
      } catch (err) {
        showInlineStatus(
          'error',
          err instanceof Error ? err.message : 'Gagal memulihkan data dari file JSON.',
          6500
        );
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsText(file);
  };

  const allThemes: {
    id: ThemeMode;
    name: string;
    sub: string;
    bg: string;
    accent: string;
  }[] = [
    {
      id: 'light',
      name: 'Warm Paper',
      sub: 'Krem Arsip Hangat',
      bg: '#FAF7F2',
      accent: '#C85A32',
    },
    {
      id: 'dark-coffee',
      name: 'Dark Coffee',
      sub: 'Cokelat Kopi Hangat',
      bg: '#120C09',
      accent: '#B88352',
    },
    {
      id: 'christmas',
      name: 'Christmas Eve',
      sub: 'Pinus Natal & Salju',
      bg: '#071911',
      accent: '#DC2626',
    },
  ];

  return (
    <div className="max-w-6xl w-full mx-auto pb-36 md:pb-24 space-y-5 animate-in fade-in duration-200">
      {/* Status Feedback Toast */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-[2px] border text-sm flex items-center gap-2.5 ${
            statusType === 'error'
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200'
              : 'border-[#5B7A58]/45 bg-[#5B7A58]/15 text-[#324C30] dark:text-[#92C48E]'
          }`}
        >
          {statusType === 'error' ? (
            <AlertCircle className="w-4.5 h-4.5 shrink-0 text-rose-600 dark:text-rose-400" />
          ) : (
            <CheckCircle2 className="w-4.5 h-4.5 shrink-0 text-[#5B7A58]" />
          )}
          <span className="font-medium break-words">{statusMessage}</span>
        </div>
      )}

      {/* Section 1: 3-Theme Selector */}
      <div className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
            <Sparkles className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
            <span>{t.themeLabel}</span>
            <SectionInfoButton
              label={t.themeLabel}
              text="Pilih palet tampilan aplikasi antara Warm Paper, Dark Coffee, atau Christmas Eve yang otomatis tersinkronisasi di semua perangkat."
            />
          </div>
          <span className="text-xs text-[#7B6F63] font-mono font-semibold shrink-0">
            {preferences.theme === 'dark-coffee'
              ? 'Dark Coffee'
              : preferences.theme === 'christmas'
              ? 'Christmas Eve'
              : 'Warm Paper'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {allThemes.map((th) => {
            const isSelected = preferences.theme === th.id;
            return (
              <button
                key={th.id}
                type="button"
                onClick={() => onUpdatePreferences({ theme: th.id })}
                className={`p-3 rounded-[2px] border text-left transition-all active:scale-[0.98] touch-manipulation cursor-pointer flex items-center justify-between gap-2.5 ${
                  isSelected
                    ? 'border-[#C85A32] bg-[#C85A32]/10 font-bold'
                    : 'border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#201B17]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-5 h-5 rounded-[2px] border border-black/25 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: th.bg }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[1px]"
                      style={{ backgroundColor: th.accent }}
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                      {th.name}
                    </div>
                    <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate">
                      {th.sub}
                    </div>
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[#C85A32] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: Pengaturan Modul, Cadangan & Pengaturan Umum Lainnya */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Pengaturan Modul */}
          <div
            ref={modulesSectionRef}
            className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                <LayoutGrid className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
                <span>{t.modulesTitle}</span>
                <SectionInfoButton
                  label={t.modulesTitle}
                  text={t.modulesDesc}
                />
              </div>
              <span className="text-xs font-mono font-semibold text-[#7B6F63] dark:text-[#9F9184] shrink-0">
                {enabledModules.length}/{ALL_MODULE_IDS.length} aktif
              </span>
            </div>

            <div className="divide-y divide-[#EAE2D8] dark:divide-[#2E2823] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#221D19]">
              {MODULE_META.map((mod) => {
                const Icon = mod.icon;
                const isEnabled = enabledModules.includes(mod.id);
                const isLockedLast = isEnabled && enabledModules.length <= 1;

                return (
                  <div
                    key={mod.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-[2px] border flex items-center justify-center shrink-0 ${
                          isEnabled
                            ? 'border-[#C85A32]/40 bg-[#C85A32]/10 text-[#C85A32]'
                            : 'border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311] text-[#8F8275]'
                        }`}
                      >
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <span className="text-sm sm:text-base font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                        {mod.label}
                      </span>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      aria-label={`Aktifkan modul ${mod.label}`}
                      disabled={isLockedLast}
                      onClick={() => handleToggleModule(mod.id)}
                      title={isLockedLast ? t.modulesMinLocked : mod.label}
                      className={`relative inline-flex items-center w-14 h-8 p-1 rounded-[2px] border transition-colors shrink-0 ${
                        isLockedLast
                          ? 'cursor-not-allowed opacity-70 bg-[#C85A32] border-[#A84824]'
                          : isEnabled
                          ? 'cursor-pointer bg-[#C85A32] border-[#A84824]'
                          : 'cursor-pointer bg-[#EAE2D7] dark:bg-[#161311] border-[#C9BEB0] dark:border-[#3D352E]'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-[2px] bg-[#FFFDF9] dark:bg-[#EDE3D8] border border-black/15 flex items-center justify-center transition-transform duration-150 ${
                          isEnabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      >
                        {isLockedLast && <Lock className="w-3 h-3 text-[#C85A32]" />}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cadangan & Pemulihan Data + Database */}
          <div className="space-y-4 p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
            <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
              <Database className="w-4.5 h-4.5 text-[#8C6D4F] shrink-0" />
              <span>{t.localBackupTitle}</span>
              <SectionInfoButton
                label={t.localBackupTitle}
                text={t.localBackupDesc}
              />
            </div>

            {/* Real-Time Database Card directly above Unduh & Pulihkan Data */}
            <DatabaseBarnCard
              theme={preferences.theme}
              refreshSignal={storageStatsRefreshSignal}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExportClick}
                disabled={isExporting || isImporting}
                className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
              >
                {isExporting ? (
                  <RefreshCw className="w-4 h-4 text-[#8C6D4F] animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-[#8C6D4F]" />
                )}
                <span>{isExporting ? 'Mengunduh...' : t.downloadBackup}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isExporting || isImporting}
                className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
              >
                {isImporting ? (
                  <RefreshCw className="w-4 h-4 text-[#8C6D4F] animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 text-[#8C6D4F]" />
                )}
                <span>{isImporting ? 'Memulihkan...' : t.restoreFile}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Right Utility Stack: Nutrition Targets, Tutorial Replay, Wipe Data */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          {/* Nutritional Baseline Targets */}
          <form
            onSubmit={handleSaveGoals}
            className="space-y-4 p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]"
          >
            <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
              <Utensils className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
              <span>{t.nutritionalBaseline}</span>
              <SectionInfoButton
                label={t.nutritionalBaseline}
                text="Tetapkan target kalori dan batas gula harian standar sebagai patokan grafik serta ringkasan KPI pada modul Nutrisi."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                  {t.dailyCalorieTarget}
                </label>
                <input
                  type="number"
                  min="1000"
                  max="5000"
                  step="50"
                  value={calorieGoal}
                  onChange={(e) => setCalorieGoal(parseInt(e.target.value, 10) || 2100)}
                  className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#1C1815] font-mono tabular-nums text-base text-[#2B241E] dark:text-[#EFE9E2]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                  {t.dailySugarLimit}
                </label>
                <input
                  type="number"
                  min="10"
                  max="120"
                  step="1"
                  value={sugarLimit}
                  onChange={(e) => setSugarLimit(parseInt(e.target.value, 10) || 36)}
                  className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#1C1815] font-mono tabular-nums text-base text-[#2B241E] dark:text-[#EFE9E2]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[44px] py-2.5 px-5 rounded-[2px] border border-[#72573D] bg-[#8C6D4F] text-white text-sm font-semibold hover:bg-[#785C42] active:scale-[0.98] transition-all touch-manipulation cursor-pointer"
            >
              {t.saveBaselines}
            </button>
          </form>

          {/* Reka Ulang Tutorial (Regular Users Only) */}
          {!isPrimaryAdmin && onReplayTutorial && (
            <div className="space-y-3 p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                <PlayCircle className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
                <span>Tutorial Interaktif</span>
                <SectionInfoButton
                  label="Tutorial Interaktif"
                  text="Putar kembali panduan spotlight interaktif untuk mengenal tombol utama di Notomee dan Notomedia dari awal."
                />
              </div>
              <p className="text-xs sm:text-sm text-[#6F645A] dark:text-[#A89C90] leading-relaxed">
                Putar ulang panduan pengenalan antarmuka Notomee dan portal sosial Notomedia kapan saja.
              </p>
              <button
                type="button"
                onClick={onReplayTutorial}
                className="min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#A84824] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold transition-all active:scale-[0.98] touch-manipulation cursor-pointer"
              >
                <PlayCircle className="w-4 h-4 shrink-0" />
                <span>Reka Ulang Tutorial</span>
              </button>
            </div>
          )}

          {/* Reset / Wipe All Data */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 rounded-[2px] border border-rose-300 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-rose-700 dark:text-rose-400">
                {t.clearData}
              </span>
              <SectionInfoButton
                label={t.clearData}
                text="Menghapus seluruh catatan, kalender, media, nutrisi, hewan, mimpi, arsip musik, dan sesi olahraga hingga kosong bersih tanpa memulihkan data contoh."
              />
            </div>
            <button
              type="button"
              onClick={() => setIsMassiveResetOpen(true)}
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-[2px] border border-rose-400 dark:border-rose-800 text-rose-600 dark:text-rose-400 bg-white dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 active:scale-95 transition-all touch-manipulation cursor-pointer shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.clearData}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Wipe-Only Massive Reset Modal */}
      <MassiveResetModal
        isOpen={isMassiveResetOpen}
        onClose={() => setIsMassiveResetOpen(false)}
        onExecuteReset={() => {
          onClearAllData();
          setStorageStatsRefreshSignal((prev) => prev + 1);
          showInlineStatus('success', 'Seluruh data berhasil dihapus hingga kosong bersih.', 3000);
        }}
      />

      {/* 1-Time Settings Modules Spotlight */}
      {showModuleSpotlight && (() => {
        const { vw, vh } = spotlightViewport;
        const cardWidth = Math.min(368, Math.max(260, vw - 32));
        const estimatedCardHeight = spotlightCardSize.h || 196;

        let cardLeft = Math.round((vw - cardWidth) / 2);
        let cardTop = Math.round((vh - estimatedCardHeight) / 2);

        if (spotlightRect && spotlightRect.width > 0 && spotlightRect.height > 0) {
          const gap = 14;
          const safeMargin = 16;
          const canPlaceRight =
            vw >= 960 && vw - spotlightRect.right >= cardWidth + gap + safeMargin;

          if (canPlaceRight) {
            cardLeft = Math.round(spotlightRect.right + gap);
            cardTop = Math.max(
              safeMargin,
              Math.min(Math.round(spotlightRect.top), vh - estimatedCardHeight - safeMargin)
            );
          } else {
            const idealLeft = spotlightRect.left + spotlightRect.width / 2 - cardWidth / 2;
            cardLeft = Math.round(
              Math.max(safeMargin, Math.min(idealLeft, vw - cardWidth - safeMargin))
            );
            const spaceAbove = spotlightRect.top - safeMargin;
            const spaceBelow = vh - spotlightRect.bottom - safeMargin;
            const placeAbove = spaceAbove >= estimatedCardHeight + gap || spaceAbove > spaceBelow;
            cardTop = placeAbove
              ? Math.round(spotlightRect.top - gap - estimatedCardHeight)
              : Math.round(spotlightRect.bottom + gap);
            cardTop = Math.max(12, Math.min(cardTop, vh - estimatedCardHeight - 12));
          }
        }

        const themeTokens = (() => {
          switch (preferences.theme) {
            case 'dark-coffee':
              return {
                ringColor: '#F97316',
                cardCls: 'bg-[#1C1815] text-[#EFE9E2] border-[#3D352E]',
                mutedCls: 'text-[#B4A79A]',
                badgeCls: 'bg-[#F97316]/15 text-[#FB923C] border-[#F97316]/35',
              };
            case 'christmas':
              return {
                ringColor: '#F97316',
                cardCls: 'bg-[#0E231B] text-[#F4FAF6] border-[#1F4A38]',
                mutedCls: 'text-[#B5D8C7]',
                badgeCls: 'bg-[#F97316]/20 text-[#FDBA74] border-[#F97316]/40',
              };
            default:
              return {
                ringColor: '#C85A32',
                cardCls: 'bg-[#FFFDF9] text-[#2B241E] border-[#D8CEC1]',
                mutedCls: 'text-[#594E44]',
                badgeCls: 'bg-[#C85A32]/12 text-[#C85A32] border-[#C85A32]/30',
              };
          }
        })();

        const blockOutside = (e: React.MouseEvent | React.TouchEvent) => {
          e.preventDefault();
          e.stopPropagation();
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-modules-spotlight-title"
            className="fixed inset-0 z-[90] pointer-events-none select-none"
          >
            {spotlightRect && spotlightRect.width > 0 && spotlightRect.height > 0 ? (
              <>
                <div
                  aria-hidden="true"
                  onClick={blockOutside}
                  onMouseDown={blockOutside}
                  className="fixed left-0 right-0 top-0 pointer-events-auto bg-transparent"
                  style={{ height: `${Math.max(0, spotlightRect.top)}px` }}
                />
                <div
                  aria-hidden="true"
                  onClick={blockOutside}
                  onMouseDown={blockOutside}
                  className="fixed left-0 right-0 bottom-0 pointer-events-auto bg-transparent"
                  style={{ top: `${Math.min(vh, spotlightRect.bottom)}px` }}
                />
                <div
                  aria-hidden="true"
                  onClick={blockOutside}
                  onMouseDown={blockOutside}
                  className="fixed left-0 pointer-events-auto bg-transparent"
                  style={{
                    top: `${Math.max(0, spotlightRect.top)}px`,
                    height: `${Math.max(0, spotlightRect.height)}px`,
                    width: `${Math.max(0, spotlightRect.left)}px`,
                  }}
                />
                <div
                  aria-hidden="true"
                  onClick={blockOutside}
                  onMouseDown={blockOutside}
                  className="fixed right-0 pointer-events-auto bg-transparent"
                  style={{
                    top: `${Math.max(0, spotlightRect.top)}px`,
                    height: `${Math.max(0, spotlightRect.height)}px`,
                    left: `${Math.min(vw, spotlightRect.right)}px`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="fixed left-0 top-0 pointer-events-none transition-[transform,width,height] duration-150 ease-out motion-reduce:transition-none"
                  style={{
                    transform: `translate3d(${spotlightRect.left}px, ${spotlightRect.top}px, 0)`,
                    width: `${spotlightRect.width}px`,
                    height: `${spotlightRect.height}px`,
                    borderRadius: '4px',
                    boxShadow: '0 0 0 9999px rgba(10, 7, 5, 0.78)',
                    border: `2px solid ${themeTokens.ringColor}`,
                  }}
                />
              </>
            ) : (
              <div
                aria-hidden="true"
                onClick={blockOutside}
                onMouseDown={blockOutside}
                className="fixed inset-0 pointer-events-auto"
                style={{ backgroundColor: 'rgba(10, 7, 5, 0.78)' }}
              />
            )}

            <div
              ref={spotlightCardRef}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: `${cardWidth}px`,
                left: `${cardLeft}px`,
                top: `${cardTop}px`,
              }}
              className={`fixed z-[95] pointer-events-auto max-w-[calc(100vw-2rem)] rounded-[4px] border p-4 shadow-2xl space-y-3 transition-[left,top,opacity] duration-150 ease-out motion-reduce:transition-none ${themeTokens.cardCls}`}
            >
              <div className="space-y-1">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-[2px] border text-[11px] font-mono font-bold ${themeTokens.badgeCls}`}
                >
                  Pengaturan Modul
                </span>
                <h3
                  id="settings-modules-spotlight-title"
                  className="text-base font-bold tracking-tight leading-snug"
                >
                  Sesuaikan Navigasi &amp; Modul Tambahan
                </h3>
              </div>

              <p className={`text-xs sm:text-sm leading-relaxed ${themeTokens.mutedCls}`}>
                Atur modul mana saja yang tampil di bilah navigasi. Anda juga bisa mengaktifkan modul tambahan seperti Mimpi, Musik, dan Olahraga sesuai kebutuhan di bagian ini.
              </p>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={handleDismissModuleSpotlight}
                  className="min-h-[42px] px-4 py-2 rounded-[2px] border border-[#A84824] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-bold flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer touch-manipulation"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Mengerti</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Uniform Circular Back FAB in Bottom-Right */}
      <div className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] right-4 md:bottom-6 md:right-6 z-40 pointer-events-none">
        <button
          type="button"
          onClick={onBack}
          aria-label={`Kembali ke ${previousTabName || 'Catatan'}`}
          title={`Kembali ke ${previousTabName || 'Catatan'}`}
          className="pointer-events-auto w-14 h-14 rounded-full bg-[#C85A32] hover:bg-[#B24E29] text-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border border-black/25 dark:border-white/20 touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C85A32]"
        >
          <ArrowLeft className="w-6 h-6" />
          <span className="sr-only">Kembali ke {previousTabName || 'Catatan'}</span>
        </button>
      </div>
    </div>
  );
};
