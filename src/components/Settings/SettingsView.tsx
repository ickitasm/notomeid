/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Download,
  Upload,
  RotateCcw,
  Check,
  Cloud,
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
  Bell,
  BellOff,
  Send,
  Smartphone,
} from 'lucide-react';
import { UserPreferences, ThemeMode, ModuleId } from '../../types';
import { isSupabaseConfigured, testSupabaseConnection } from '../../lib/supabase';
import { translations } from '../../lib/translations';
import { ALL_MODULE_IDS, CloudSyncResult } from '../../hooks/useStorage';
import { MassiveResetModal } from './MassiveResetModal';
import {
  AllDayRemindHour,
  PushSubscriptionRecord,
  RemindMinutesBefore,
  getCurrentDevicePushSubscription,
  getVapidPublicKey,
  isStandaloneDisplayMode,
  isWebPushSupported,
  sendTestWebPush,
  subscribeDeviceToWebPush,
  unsubscribeDeviceFromWebPush,
  updateDevicePushPreferences,
} from '../../lib/webPush';

export interface SettingsViewProps {
  onBack: () => void;
  previousTabName?: string;
  preferences: UserPreferences;
  onUpdatePreferences: (updates: Partial<UserPreferences>) => void;
  onExportData: () => Promise<CloudSyncResult | void> | CloudSyncResult | void;
  onImportData: (jsonStr: string) => Promise<CloudSyncResult | boolean> | CloudSyncResult | boolean;
  onClearAllData: () => void;
  userId?: string | null;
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
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  previousTabName,
  preferences,
  onUpdatePreferences,
  onExportData,
  onImportData,
  onClearAllData,
  userId,
  isPrimaryAdmin = false,
  onReplayTutorial,
}) => {
  const [calorieGoal, setCalorieGoal] = useState<number>(preferences?.defaultCalorieGoal ?? 2100);
  const [sugarLimit, setSugarLimit] = useState<number>(preferences?.defaultSugarLimit ?? 36);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<'success' | 'error'>('success');
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [activeTab, setActiveTab] = useState<'general' | 'cloud'>('general');
  const [isMassiveResetOpen, setIsMassiveResetOpen] = useState(false);
  const [pushRecord, setPushRecord] = useState<PushSubscriptionRecord | null>(null);
  const [isLoadingPush, setIsLoadingPush] = useState(false);
  const [isSubscribingPush, setIsSubscribingPush] = useState(false);
  const [isUpdatingPushPrefs, setIsUpdatingPushPrefs] = useState(false);
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [isUnsubscribingPush, setIsUnsubscribingPush] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusTimerRef = useRef<number | null>(null);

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

  const refreshPushSubscription = useCallback(async () => {
    if (!userId || !isSupabaseConfigured || !isWebPushSupported()) {
      setPushRecord(null);
      return;
    }
    setIsLoadingPush(true);
    const res = await getCurrentDevicePushSubscription(userId);
    if (res.success) {
      setPushRecord(res.data ?? null);
    }
    setIsLoadingPush(false);
  }, [userId]);

  useEffect(() => {
    void refreshPushSubscription();
  }, [refreshPushSubscription]);

  useEffect(() => {
    if (activeTab === 'cloud') {
      void refreshPushSubscription();
    }
  }, [activeTab, refreshPushSubscription]);

  const t = translations.id.settings;

  const enabledModules: ModuleId[] =
    Array.isArray(preferences?.enabledModules) && preferences.enabledModules.length > 0
      ? preferences.enabledModules
      : ALL_MODULE_IDS;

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

  const handleTestSupabase = async () => {
    setIsTestingSupabase(true);
    const ok = await testSupabaseConnection();
    setIsTestingSupabase(false);
    showInlineStatus(
      ok ? 'success' : 'error',
      ok
        ? 'Koneksi Cloud Notome aktif & responsif.'
        : 'Koneksi database Cloud tidak dapat dihubungi.',
      3500
    );
  };

  const handleEnableWebPush = async () => {
    if (!userId) {
      showInlineStatus('error', 'Masuk dengan akun terverifikasi terlebih dahulu.', 4000);
      return;
    }
    if (isSubscribingPush) return;
    setIsSubscribingPush(true);
    const res = await subscribeDeviceToWebPush(userId);
    setIsSubscribingPush(false);
    if (res.success && res.data) {
      setPushRecord(res.data);
      showInlineStatus('success', 'Notifikasi push layar aktif di perangkat ini.', 3500);
    } else {
      showInlineStatus(
        'error',
        res.error || 'Gagal mengaktifkan notifikasi push di perangkat ini.',
        5500
      );
    }
  };

  const handleTogglePushEnabled = async () => {
    if (!pushRecord || isUpdatingPushPrefs || isUnsubscribingPush) return;
    const prevRecord = pushRecord;
    const nextEnabled = !prevRecord.is_enabled;
    setPushRecord({ ...prevRecord, is_enabled: nextEnabled });
    setIsUpdatingPushPrefs(true);
    const res = await updateDevicePushPreferences(prevRecord.endpoint, {
      is_enabled: nextEnabled,
    });
    setIsUpdatingPushPrefs(false);
    if (res.success && res.data) {
      setPushRecord(res.data);
      showInlineStatus(
        'success',
        nextEnabled
          ? 'Notifikasi perangkat ini diaktifkan.'
          : 'Notifikasi perangkat ini dijeda sementara.',
        3000
      );
    } else {
      setPushRecord(prevRecord);
      showInlineStatus('error', res.error || 'Gagal memperbarui status notifikasi.', 4500);
    }
  };

  const handleChangeRemindMinutes = async (minutes: RemindMinutesBefore) => {
    if (!pushRecord || isUpdatingPushPrefs || isUnsubscribingPush) return;
    const prevRecord = pushRecord;
    setPushRecord({ ...prevRecord, remind_minutes_before: minutes });
    setIsUpdatingPushPrefs(true);
    const res = await updateDevicePushPreferences(prevRecord.endpoint, {
      remind_minutes_before: minutes,
    });
    setIsUpdatingPushPrefs(false);
    if (res.success && res.data) {
      setPushRecord(res.data);
      showInlineStatus('success', 'Waktu pengingat acara ber-jam disimpan.', 2500);
    } else {
      setPushRecord(prevRecord);
      showInlineStatus('error', res.error || 'Gagal menyimpan waktu pengingat.', 4500);
    }
  };

  const handleChangeAllDayHour = async (hour: AllDayRemindHour) => {
    if (!pushRecord || isUpdatingPushPrefs || isUnsubscribingPush) return;
    const prevRecord = pushRecord;
    setPushRecord({ ...prevRecord, all_day_remind_hour: hour });
    setIsUpdatingPushPrefs(true);
    const res = await updateDevicePushPreferences(prevRecord.endpoint, {
      all_day_remind_hour: hour,
    });
    setIsUpdatingPushPrefs(false);
    if (res.success && res.data) {
      setPushRecord(res.data);
      showInlineStatus('success', 'Jam pengingat acara seharian disimpan.', 2500);
    } else {
      setPushRecord(prevRecord);
      showInlineStatus('error', res.error || 'Gagal menyimpan jam pengingat.', 4500);
    }
  };

  const handleSendTestPush = async () => {
    if (!pushRecord || isTestingPush || isUnsubscribingPush) return;
    setIsTestingPush(true);
    const res = await sendTestWebPush(pushRecord.endpoint);
    setIsTestingPush(false);
    if (res.success) {
      showInlineStatus('success', 'Tes notifikasi dikirim ke perangkat ini.', 3500);
    } else {
      showInlineStatus(
        'error',
        res.error || 'Gagal mengirim tes notifikasi dari server.',
        5500
      );
    }
  };

  const handleUnsubscribeWebPush = async () => {
    if (!pushRecord || isUnsubscribingPush || isSubscribingPush) return;
    setIsUnsubscribingPush(true);
    const res = await unsubscribeDeviceFromWebPush();
    setIsUnsubscribingPush(false);
    if (res.success) {
      setPushRecord(null);
      showInlineStatus('success', 'Notifikasi push dinonaktifkan di perangkat ini.', 3500);
    } else {
      showInlineStatus(
        'error',
        res.error || 'Gagal menonaktifkan langganan push perangkat.',
        5000
      );
    }
  };

  const vapidKeyConfigured = Boolean(getVapidPublicKey());
  const webPushSupported = isWebPushSupported();
  const isStandalone = isStandaloneDisplayMode();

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
    <div className="max-w-6xl w-full mx-auto pb-16 space-y-6 animate-in fade-in duration-200">
      {/* Top Navigation & Return Bar */}
      <div className="pb-4 border-b border-[#D8CEC1] dark:border-[#38312B]">
        <button
          type="button"
          onClick={onBack}
          className="w-full flex items-center justify-center gap-2.5 py-3 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] text-[#594E44] dark:text-[#C5B8AA] font-semibold text-base transition-all active:scale-[0.99] cursor-pointer"
        >
          <ArrowLeft className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
          <span>Kembali ke {previousTabName || 'Modul'}</span>
        </button>
      </div>

      {/* Page Title + Info Button */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2B241E] dark:text-[#EFE9E2]">
          {t.title}
        </h1>
        <SectionInfoButton
          label={t.title}
          text="Kelola tema tampilan, modul aktif, target nutrisi harian, cadangan data JSON, serta sinkronisasi cloud pribadi Anda."
        />
      </div>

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

      {/* Tab Segment Controls */}
      <div className="flex border-b border-[#D8CEC1] dark:border-[#38312B] gap-6">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`pb-3 font-semibold text-base transition-colors border-b-2 cursor-pointer ${
            activeTab === 'general'
              ? 'border-[#C85A32] text-[#C85A32]'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          {t.generalTab}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cloud')}
          className={`pb-3 font-semibold text-base transition-colors border-b-2 cursor-pointer flex items-center gap-2 ${
            activeTab === 'cloud'
              ? 'border-[#C85A32] text-[#C85A32]'
              : 'border-transparent text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
          }`}
        >
          <Cloud className="w-4.5 h-4.5" />
          <span>{t.cloudTab}</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'general' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Left Column (Themes, Modules, Nutrition Baselines) */}
          <div className="lg:col-span-7 space-y-5">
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
                <span className="text-xs text-[#7B6F63] uppercase tracking-wider font-mono font-semibold shrink-0">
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

            {/* Section 2: Pengaturan Modul (Modular Switch with 1-word labels) */}
            <div className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-3.5">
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
                  {enabledModules.length}/7 aktif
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

            {/* Section 3: Nutritional Baseline Targets */}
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
          </div>

          {/* Secondary Right Column (Backup & Wipe-Only Reset) */}
          <div className="lg:col-span-5 space-y-5">
            {/* Offline Data Backup & Recovery */}
            <div className="space-y-3.5 p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                <Database className="w-4.5 h-4.5 text-[#8C6D4F] shrink-0" />
                <span>{t.localBackupTitle}</span>
                <SectionInfoButton
                  label={t.localBackupTitle}
                  text={t.localBackupDesc}
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleExportClick}
                  disabled={isExporting || isImporting}
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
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
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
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
                  text="Menghapus seluruh catatan, kalender, media, nutrisi, hewan, mimpi, dan arsip musik hingga kosong bersih tanpa memulihkan data contoh."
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
      ) : (
        /* Cloud Sync & Web Push Tab */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Cloud Sync Status Card */}
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                  {t.cloudStatus}
                </span>
                <SectionInfoButton
                  label={t.cloudStatus}
                  text={isSupabaseConfigured ? t.cloudConnectedDesc : t.cloudOfflineDesc}
                />
              </div>
              <span
                className={`text-xs px-3 py-1 rounded-[2px] border font-mono font-semibold shrink-0 ${
                  isSupabaseConfigured
                    ? 'bg-[#5B7A58]/15 border-[#5B7A58]/40 text-[#5B7A58]'
                    : 'bg-amber-100 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                }`}
              >
                {isSupabaseConfigured ? t.connected : t.offline}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[#6F645A] dark:text-[#A89C90] leading-relaxed">
              {isSupabaseConfigured ? t.cloudConnectedDesc : t.cloudOfflineDesc}
            </p>

            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSupabase}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#25201C] text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] disabled:opacity-50 transition-colors cursor-pointer touch-manipulation"
              >
                <RefreshCw className={`w-4 h-4 ${isTestingSupabase ? 'animate-spin' : ''}`} />
                <span>{t.testConnection}</span>
              </button>
            )}
          </div>

          {/* Web Push Screen Notification Control Card (VAPID) */}
          <div className="lg:col-span-7 p-5 sm:p-6 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
                <span className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2] truncate">
                  Notifikasi Push Layar (VAPID)
                </span>
                <SectionInfoButton
                  label="Notifikasi Push Layar (VAPID)"
                  text="Kirim pengingat acara kalender langsung ke layar perangkat ini meski browser atau tab Notomee sedang ditutup."
                />
              </div>

              {pushRecord ? (
                <span
                  className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[2px] border font-mono font-semibold shrink-0 ${
                    pushRecord.is_enabled
                      ? 'bg-[#5B7A58]/15 border-[#5B7A58]/40 text-[#5B7A58]'
                      : 'bg-amber-100 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {pushRecord.is_enabled ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{pushRecord.is_enabled ? 'Aktif' : 'Dijeda'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#25201C] text-[#7B6F63] dark:text-[#A89C90] font-mono font-semibold shrink-0">
                  <BellOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Belum Aktif</span>
                </span>
              )}
            </div>

            {isLoadingPush ? (
              <div className="flex items-center gap-2.5 py-4 text-sm text-[#7B6F63] dark:text-[#9F9184]">
                <RefreshCw className="w-4 h-4 animate-spin text-[#C85A32] shrink-0" />
                <span>Memeriksa status langganan perangkat ini...</span>
              </div>
            ) : !pushRecord ? (
              <div className="space-y-3.5">
                <p className="text-xs sm:text-sm text-[#6F645A] dark:text-[#A89C90] leading-relaxed">
                  Aktifkan notifikasi layar untuk menerima pengingat agenda kalender langsung di perangkat ini, lengkap dengan pengaturan waktu pengingat khusus perangkat.
                </p>

                {(!isSupabaseConfigured || !userId || !vapidKeyConfigured || !webPushSupported) && (
                  <div className="p-3 rounded-[2px] border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>
                      {!isSupabaseConfigured || !userId
                        ? 'Masuk dengan akun cloud yang terhubung ke Supabase untuk mendaftarkan perangkat.'
                        : !vapidKeyConfigured
                        ? 'Variabel VITE_VAPID_PUBLIC_KEY belum dikonfigurasi pada environment aplikasi.'
                        : 'Browser ini belum mendukung Push Notification API.'}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleEnableWebPush()}
                  disabled={
                    isSubscribingPush ||
                    !isSupabaseConfigured ||
                    !userId ||
                    !vapidKeyConfigured ||
                    !webPushSupported
                  }
                  className="min-h-[44px] w-full sm:w-auto flex items-center justify-center gap-2 py-2.5 px-5 rounded-[2px] border border-[#A84824] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
                >
                  {isSubscribingPush ? (
                    <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Bell className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {isSubscribingPush
                      ? 'Mengaktifkan...'
                      : 'Aktifkan Notifikasi di Perangkat Ini'}
                  </span>
                </button>

                {!isStandalone && (
                  <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] leading-snug">
                    Khusus pengguna iPhone/iPad: buka menu Bagikan lalu pilih Tambah ke Layar Utama (Home Screen) terlebih dahulu agar push aktif.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Active Device & Enable Switch Row */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#25201C]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                        {pushRecord.device_label || 'Perangkat Ini'}
                      </div>
                      <div className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
                        {pushRecord.is_enabled
                          ? 'Pengingat push aktif untuk perangkat ini'
                          : 'Pengingat push dijeda sementara di perangkat ini'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={pushRecord.is_enabled}
                    aria-label="Aktifkan atau jeda notifikasi push perangkat ini"
                    disabled={isUpdatingPushPrefs || isUnsubscribingPush}
                    onClick={() => void handleTogglePushEnabled()}
                    className={`relative inline-flex items-center w-14 h-8 p-1 rounded-[2px] border transition-colors shrink-0 disabled:opacity-60 ${
                      pushRecord.is_enabled
                        ? 'cursor-pointer bg-[#C85A32] border-[#A84824]'
                        : 'cursor-pointer bg-[#EAE2D7] dark:bg-[#161311] border-[#C9BEB0] dark:border-[#3D352E]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-[2px] bg-[#FFFDF9] dark:bg-[#EDE3D8] border border-black/15 transition-transform duration-150 ${
                        pushRecord.is_enabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Per-Device Reminder Timing Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="push-remind-minutes-select"
                      className="block text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
                    >
                      Pengingat Acara Ber-Jam
                    </label>
                    <select
                      id="push-remind-minutes-select"
                      value={pushRecord.remind_minutes_before}
                      disabled={isUpdatingPushPrefs || isUnsubscribingPush}
                      onChange={(e) =>
                        void handleChangeRemindMinutes(
                          Number(e.target.value) as RemindMinutesBefore
                        )
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#25201C] text-sm font-medium text-[#2B241E] dark:text-[#EFE9E2] tabular-nums disabled:opacity-60 cursor-pointer"
                    >
                      <option value={15}>15 menit sebelum acara</option>
                      <option value={30}>30 menit sebelum acara</option>
                      <option value={60}>1 jam sebelum acara</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="push-allday-hour-select"
                      className="block text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
                    >
                      Jam Pengingat Acara Seharian
                    </label>
                    <select
                      id="push-allday-hour-select"
                      value={pushRecord.all_day_remind_hour}
                      disabled={isUpdatingPushPrefs || isUnsubscribingPush}
                      onChange={(e) =>
                        void handleChangeAllDayHour(
                          Number(e.target.value) as AllDayRemindHour
                        )
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#25201C] text-sm font-medium text-[#2B241E] dark:text-[#EFE9E2] font-mono tabular-nums disabled:opacity-60 cursor-pointer"
                    >
                      <option value={6}>06:00 WIB</option>
                      <option value={7}>07:00 WIB</option>
                      <option value={8}>08:00 WIB</option>
                      <option value={9}>09:00 WIB</option>
                    </select>
                  </div>
                </div>

                {/* Device Test & Unsubscribe Actions */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleSendTestPush()}
                    disabled={isTestingPush || isUnsubscribingPush || !pushRecord.is_enabled}
                    title={
                      pushRecord.is_enabled
                        ? 'Kirim notifikasi uji coba ke perangkat ini'
                        : 'Aktifkan sakelar notifikasi terlebih dahulu untuk menguji'
                    }
                    className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#A84824] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
                  >
                    {isTestingPush ? (
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Send className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {isTestingPush ? 'Mengirim Tes...' : 'Kirim Tes Notifikasi'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleUnsubscribeWebPush()}
                    disabled={isUnsubscribingPush || isTestingPush}
                    className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-rose-400 dark:border-rose-800 text-rose-600 dark:text-rose-400 bg-[#FFFDF9] dark:bg-rose-950/30 hover:bg-rose-50 dark:hover:bg-rose-900/40 text-sm font-semibold transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation cursor-pointer whitespace-nowrap"
                  >
                    {isUnsubscribingPush ? (
                      <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <BellOff className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {isUnsubscribingPush
                        ? 'Menonaktifkan...'
                        : 'Nonaktifkan di Perangkat Ini'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Wipe-Only Massive Reset Modal */}
      <MassiveResetModal
        isOpen={isMassiveResetOpen}
        onClose={() => setIsMassiveResetOpen(false)}
        onExecuteReset={() => {
          onClearAllData();
          showInlineStatus('success', 'Seluruh data berhasil dihapus hingga kosong bersih.', 3000);
        }}
      />
    </div>
  );
};
