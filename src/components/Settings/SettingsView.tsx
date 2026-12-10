/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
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
} from 'lucide-react';
import { UserPreferences, ThemeMode, ModuleId } from '../../types';
import { isSupabaseConfigured, testSupabaseConnection } from '../../lib/supabase';
import { translations } from '../../lib/translations';
import { ALL_MODULE_IDS } from '../../hooks/useStorage';
import { MassiveResetModal } from './MassiveResetModal';

export interface SettingsViewProps {
  onBack: () => void;
  previousTabName?: string;
  preferences: UserPreferences;
  onUpdatePreferences: (updates: Partial<UserPreferences>) => void;
  onExportData: () => void;
  onImportData: (jsonStr: string) => boolean;
  onClearAllData: () => void;
}

const MODULE_META: {
  id: ModuleId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'notes', label: 'Catatan & Footnotes', desc: 'Memo, ide, dan catatan kaki', icon: BookOpen },
  { id: 'calendar', label: 'Kalender Utama', desc: 'Agenda terpadu lintas modul', icon: Calendar },
  { id: 'media', label: 'Film & Serial', desc: 'Pelacak tontonan & episode', icon: Film },
  { id: 'nutrition', label: 'Nutrisi & Kalori', desc: 'Asupan makanan, gula, berat badan', icon: Utensils },
  { id: 'pet', label: 'Kesehatan Hewan', desc: 'Profil, vaksin, dan obat peliharaan', icon: HeartPulse },
  { id: 'dream', label: 'Dream Catcher', desc: 'Jurnal mimpi & skor kesadaran', icon: MoonStar },
  { id: 'music', label: 'Music Vault', desc: 'Arsip playlist Exportify & lirik', icon: Disc3 },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  previousTabName,
  preferences,
  onUpdatePreferences,
  onExportData,
  onImportData,
  onClearAllData,
}) => {
  const [calorieGoal, setCalorieGoal] = useState<number>(preferences?.defaultCalorieGoal ?? 2100);
  const [sugarLimit, setSugarLimit] = useState<number>(preferences?.defaultSugarLimit ?? 36);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);
  const [activeTab, setActiveTab] = useState<'general' | 'cloud'>('general');
  const [isMassiveResetOpen, setIsMassiveResetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    setStatusMessage('Target nutrisi berhasil diperbarui.');
    setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = onImportData(content);
      if (success) {
        setStatusMessage('Cadangan Notome berhasil dipulihkan!');
      } else {
        setStatusMessage('Gagal: Format file cadangan JSON tidak valid.');
      }
      setTimeout(() => setStatusMessage(null), 3000);
    };
    reader.readAsText(file);
  };

  const handleTestSupabase = async () => {
    setIsTestingSupabase(true);
    const ok = await testSupabaseConnection();
    setIsTestingSupabase(false);
    setStatusMessage(
      ok
        ? 'Koneksi Cloud Notome aktif & responsif.'
        : 'Koneksi database Cloud tidak dapat dihubungi.'
    );
    setTimeout(() => setStatusMessage(null), 3500);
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
      id: 'dark',
      name: 'Roast Dark',
      sub: 'Kopi Sangrai Gelap',
      bg: '#161311',
      accent: '#D9822B',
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

      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2B241E] dark:text-[#EFE9E2]">
          {t.title}
        </h1>
        <p className="text-sm sm:text-base text-[#7B6F63] dark:text-[#9F9184] mt-1.5 leading-relaxed">
          Kelola tema tampilan, modul aktif, target nutrisi, sinkronisasi cloud, serta cadangan data pribadi Anda.
        </p>
      </div>

      {/* Status Feedback Toast */}
      {statusMessage && (
        <div className="p-3.5 rounded-[2px] border border-[#5B7A58]/45 bg-[#5B7A58]/15 text-[#324C30] dark:text-[#92C48E] text-sm flex items-center gap-2.5">
          <CheckCircle2 className="w-4.5 h-4.5 shrink-0 text-[#5B7A58]" />
          <span className="font-medium">{statusMessage}</span>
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
                  <Sparkles className="w-4.5 h-4.5 text-[#C85A32]" />
                  <span>{t.themeLabel}</span>
                </div>
                <span className="text-xs text-[#7B6F63] uppercase tracking-wider font-mono font-semibold">
                  {preferences.theme}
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

            {/* Section 2: Pengaturan Modul (Modular Switch) */}
            <div className="p-4 sm:p-5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                  <LayoutGrid className="w-4.5 h-4.5 text-[#C85A32]" />
                  <span>{t.modulesTitle}</span>
                </div>
                <span className="text-xs font-mono font-semibold text-[#7B6F63] dark:text-[#9F9184]">
                  {enabledModules.length}/7 aktif
                </span>
              </div>

              <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
                {t.modulesDesc}
              </p>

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
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                            {mod.label}
                          </div>
                          <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate flex items-center gap-1.5">
                            <span>{isLockedLast ? t.modulesMinLocked : mod.desc}</span>
                          </div>
                        </div>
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
                          className={`w-5 h-5 rounded-[2px] bg-white border border-black/15 flex items-center justify-center transition-transform duration-150 ${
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
                <Utensils className="w-4.5 h-4.5 text-[#C85A32]" />
                <span>{t.nutritionalBaseline}</span>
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
                <Database className="w-4.5 h-4.5 text-[#8C6D4F]" />
                <span>{t.localBackupTitle}</span>
              </div>
              <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
                {t.localBackupDesc}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onExportData}
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-sm font-semibold transition-all active:scale-[0.98] touch-manipulation cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-[#8C6D4F]" />
                  <span>{t.downloadBackup}</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-sm font-semibold transition-all active:scale-[0.98] touch-manipulation cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-[#8C6D4F]" />
                  <span>{t.restoreFile}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>

            {/* Reset / Wipe All Data */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 rounded-[2px] border border-rose-300 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20">
              <div className="space-y-1">
                <div className="text-sm font-bold text-rose-700 dark:text-rose-400">
                  {t.clearData}
                </div>
                <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
                  Hapus seluruh catatan, kalender, media, nutrisi, hewan, mimpi, dan arsip musik hingga kosong bersih.
                </div>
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
        /* Cloud Sync Tab */
        <div className="max-w-3xl space-y-4">
          <div className="p-5 sm:p-6 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
                {t.cloudStatus}
              </span>
              <span
                className={`text-xs px-3 py-1 rounded-[2px] border font-mono font-semibold ${
                  isSupabaseConfigured
                    ? 'bg-[#5B7A58]/15 border-[#5B7A58]/40 text-[#5B7A58]'
                    : 'bg-amber-100 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                }`}
              >
                {isSupabaseConfigured ? t.connected : t.offline}
              </span>
            </div>

            <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              {isSupabaseConfigured ? t.cloudConnectedDesc : t.cloudOfflineDesc}
            </p>

            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={handleTestSupabase}
                disabled={isTestingSupabase}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#201B17] text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isTestingSupabase ? 'animate-spin' : ''}`} />
                <span>{t.testConnection}</span>
              </button>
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
          setStatusMessage('Seluruh data berhasil dihapus hingga kosong bersih.');
          setTimeout(() => setStatusMessage(null), 3000);
        }}
      />
    </div>
  );
};
