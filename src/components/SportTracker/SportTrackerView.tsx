/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Flame,
  Gauge,
  Map as MapIcon,
  Navigation as GpsIcon,
  PenLine,
  Plus,
  Route,
  Search,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  DailyNutritionLog,
  SportActivity,
  SportType,
  ThemeMode,
} from '../../types';
import { CloudSyncResult } from '../../hooks/useStorage';
import {
  SPORT_META,
  SPORT_TYPE_LIST,
  computeSportPersonalBests,
  formatDistanceKm,
  formatDurationCompact,
  formatIndonesianShortDate,
  formatPaceMinPerKm,
} from '../../lib/sportUtils';
import { SportRouteMap } from './SportRouteMap';
import { RecorderEntryMode, SportActivityPage } from './SportActivityPage';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';

interface SportTrackerViewProps {
  activities: SportActivity[];
  nutritionLogs: DailyNutritionLog[];
  theme: ThemeMode;
  onAddActivity: (
    data: Omit<SportActivity, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<CloudSyncResult<SportActivity> | void> | void;
  onUpdateActivity: (
    id: string,
    updates: Partial<SportActivity>
  ) => Promise<CloudSyncResult<SportActivity> | void> | void;
  onDeleteActivity: (id: string) => Promise<CloudSyncResult | void> | void;
}

type SportSection = 'records' | 'best';

type ComposerState = {
  mode: RecorderEntryMode;
  activity: SportActivity | null;
} | null;

const SOURCE_LABELS: Record<SportActivity['source'], string> = {
  gps: 'Rekam GPS',
  manual: 'Input Manual',
};

export const SportTrackerView: React.FC<SportTrackerViewProps> = ({
  activities,
  nutritionLogs,
  theme,
  onAddActivity,
  onUpdateActivity,
  onDeleteActivity,
}) => {
  const [activeSection, setActiveSection] = useState<SportSection>('records');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SportType>('all');
  const [composerState, setComposerState] = useState<ComposerState>(null);
  const [activityToDelete, setActivityToDelete] = useState<SportActivity | null>(null);
  const [inspectingActivity, setInspectingActivity] = useState<SportActivity | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  const personalBests = useMemo(
    () => computeSportPersonalBests(activities),
    [activities]
  );

  const allTimeStats = useMemo(() => {
    let totalDistanceKm = 0;
    let totalDurationSeconds = 0;
    let totalCalories = 0;
    const countByType: Record<SportType, number> = {
      run: 0,
      walk: 0,
      ride: 0,
      workout: 0,
    };

    for (const act of activities) {
      totalDistanceKm += Number(act.distanceKm) || 0;
      totalDurationSeconds += Number(act.durationSeconds) || 0;
      totalCalories += Number(act.caloriesBurned) || 0;
      countByType[act.sportType] = (countByType[act.sportType] || 0) + 1;
    }

    return {
      totalSessions: activities.length,
      totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
      totalDurationSeconds,
      totalCalories: Math.round(totalCalories),
      countByType,
    };
  }, [activities]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities
      .filter((act) => {
        if (typeFilter !== 'all' && act.sportType !== typeFilter) return false;
        if (!q) return true;
        const typeLabel = SPORT_META[act.sportType].label.toLowerCase();
        return (
          act.title.toLowerCase().includes(q) ||
          (act.notes?.toLowerCase().includes(q) ?? false) ||
          typeLabel.includes(q) ||
          act.activityDate.includes(q)
        );
      })
      .sort((a, b) => {
        const dateCmp = b.activityDate.localeCompare(a.activityDate);
        if (dateCmp !== 0) return dateCmp;
        const timeCmp = (b.startTime || '').localeCompare(a.startTime || '');
        if (timeCmp !== 0) return timeCmp;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [activities, searchQuery, typeFilter]);

  const toggleSection = () => {
    setActiveSection((prev) => (prev === 'records' ? 'best' : 'records'));
  };

  const openRecorder = (mode: RecorderEntryMode) => {
    setActiveSection('records');
    setComposerState({ mode, activity: null });
  };

  const openEdit = (act: SportActivity) => {
    setComposerState({ mode: 'manual', activity: act });
  };

  const handleSaveComposer = async (
    data: Omit<SportActivity, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    if (composerState?.activity) {
      return onUpdateActivity(composerState.activity.id, data);
    }
    return onAddActivity(data);
  };

  const shouldShowMapPreview = (act: SportActivity): boolean => {
    if (act.sportType === 'workout' && act.distanceKm <= 0) return false;
    return act.routePoints.length >= 2;
  };

  // Full-Page View for Rekam GPS, Input Manual, or Edit
  if (composerState !== null) {
    return (
      <SportActivityPage
        key={composerState.activity ? composerState.activity.id : `new-${composerState.mode}`}
        onBack={() => setComposerState(null)}
        onSave={handleSaveComposer}
        initialActivity={composerState.activity}
        initialMode={composerState.mode}
        nutritionLogs={nutritionLogs}
        theme={theme}
      />
    );
  }

  const bestDetailItems: Array<{
    key: string;
    label: string;
    icon: React.ReactNode;
    activity: SportActivity | null;
    heroValue: string;
    emptyReason: string;
  }> = [
    {
      key: 'longestDistance',
      label: 'Jarak Terjauh',
      icon: <Route className="w-5 h-5 text-[#C85A32]" />,
      activity: personalBests.longestDistance,
      heroValue: personalBests.longestDistance
        ? formatDistanceKm(personalBests.longestDistance.distanceKm)
        : '—',
      emptyReason: 'Belum ada aktivitas dengan jarak lebih dari 0 km.',
    },
    {
      key: 'fastestPace',
      label: 'Pace Tercepat',
      icon: <Gauge className="w-5 h-5 text-[#C85A32]" />,
      activity: personalBests.fastestPace,
      heroValue: personalBests.fastestPace
        ? formatPaceMinPerKm(
            personalBests.fastestPace.avgPaceMinPerKm,
            personalBests.fastestPace.sportType,
            personalBests.fastestPace.distanceKm
          )
        : '—',
      emptyReason: 'Belum ada catatan pace dari aktivitas berjarak.',
    },
    {
      key: 'longestDuration',
      label: 'Durasi Terlama',
      icon: <Timer className="w-5 h-5 text-[#C85A32]" />,
      activity: personalBests.longestDuration,
      heroValue: personalBests.longestDuration
        ? formatDurationCompact(personalBests.longestDuration.durationSeconds)
        : '—',
      emptyReason: 'Belum ada durasi aktivitas yang tercatat.',
    },
    {
      key: 'mostCalories',
      label: 'Kalori Terbanyak',
      icon: <Flame className="w-5 h-5 text-[#C85A32]" />,
      activity: personalBests.mostCalories,
      heroValue: personalBests.mostCalories
        ? `${personalBests.mostCalories.caloriesBurned} kcal`
        : '—',
      emptyReason: 'Belum ada estimasi kalori yang tercatat.',
    },
  ];

  return (
    <div className="sport-module font-sans space-y-6 sm:space-y-8 pb-36 md:pb-24 animate-fade-in">
      {/* Centered Top Navigation Bar: < RECORDS / BEST > */}
      <nav
        aria-label="Navigasi tampilan Olahraga"
        className="flex items-center justify-center gap-4 sm:gap-8 pb-4 border-b border-[#D8CEC1] dark:border-[#38312B]"
      >
        <button
          type="button"
          onClick={toggleSection}
          aria-label={activeSection === 'records' ? 'Pindah ke BEST' : 'Pindah ke RECORDS'}
          title={activeSection === 'records' ? 'Lihat BEST' : 'Lihat RECORDS'}
          className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <h1 className="min-w-[148px] sm:min-w-[180px] text-center text-2xl sm:text-3xl font-bold tracking-wide text-[#2B241E] dark:text-[#EFE9E2] select-none">
          {activeSection === 'records' ? 'RECORDS' : 'BEST'}
        </h1>

        <button
          type="button"
          onClick={toggleSection}
          aria-label={activeSection === 'records' ? 'Pindah ke BEST' : 'Pindah ke RECORDS'}
          title={activeSection === 'records' ? 'Lihat BEST' : 'Lihat RECORDS'}
          className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] cursor-pointer transition-colors"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </nav>

      {/* RECORDS VIEW */}
      {activeSection === 'records' ? (
        <>
          {/* Search Bar & Sport Type Filter */}
          <div className="space-y-4">
            <div className="relative rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#25201C] shadow-xs">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#8F8275] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul sesi, catatan, atau tanggal..."
                className="w-full min-h-[52px] pl-12 pr-12 py-3 border-0 bg-transparent text-base sm:text-lg text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Filter jenis olahraga"
              className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1"
            >
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm sm:text-base font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  typeFilter === 'all'
                    ? 'border-[#C85A32] bg-[#C85A32] text-white'
                    : 'border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D]'
                }`}
              >
                Semua
              </button>
              {SPORT_TYPE_LIST.map((item) => {
                const active = typeFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTypeFilter(item.id)}
                    className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm sm:text-base font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'border-[#C85A32] bg-[#C85A32] text-white'
                        : 'border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Activity History List */}
          {filteredActivities.length === 0 ? (
            <div className="text-center py-16 sm:py-20 px-6 rounded-[2px] border border-dashed border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60">
              <Activity className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#C85A32] mb-4" />
              <h2 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                {searchQuery || typeFilter !== 'all'
                  ? 'Tidak ada sesi olahraga yang cocok'
                  : 'Belum Ada Aktivitas Olahraga'}
              </h2>
              <p className="text-base text-[#7B6F63] dark:text-[#9F9184] mt-2.5 max-w-md mx-auto leading-relaxed">
                {searchQuery || typeFilter !== 'all'
                  ? 'Coba ubah kata kunci pencarian atau pilih filter jenis olahraga lain.'
                  : 'Tekan tombol + di pojok kanan bawah untuk mulai Rekam GPS atau Input Manual.'}
              </p>
              {(searchQuery || typeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                  }}
                  className="mt-6 min-h-[46px] px-6 py-2.5 rounded-[2px] text-base font-semibold bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#E5DDD2] transition-colors inline-flex items-center justify-center cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              {filteredActivities.map((act) => {
                const showMap = shouldShowMapPreview(act);
                const meta = SPORT_META[act.sportType];

                return (
                  <article
                    key={act.id}
                    onClick={() => setInspectingActivity(act)}
                    className="rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:border-[#C85A32]/60 p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-xs cursor-pointer transition-colors"
                  >
                    <div className="space-y-4">
                      {/* Editorial Metadata Line (Zero-pill discipline, DM Sans) */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm text-[#7B6F63] dark:text-[#9F9184] flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-[#C85A32]">{meta.label}</span>
                            <span aria-hidden="true">·</span>
                            <span>{SOURCE_LABELS[act.source]}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatIndonesianShortDate(act.activityDate)} · {act.startTime}
                            </span>
                          </div>
                          <h2 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2] mt-1.5 leading-snug break-words">
                            {act.title}
                          </h2>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {showMap && (
                            <button
                              type="button"
                              onClick={() => setInspectingActivity(act)}
                              title="Lihat detail & peta rute"
                              aria-label="Lihat detail & peta rute"
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] cursor-pointer transition-colors"
                            >
                              <MapIcon className="w-5 h-5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(act)}
                            title="Edit aktivitas"
                            aria-label="Edit aktivitas"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] cursor-pointer transition-colors"
                          >
                            <Edit2 className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setActivityToDelete(act)}
                            title="Hapus aktivitas"
                            aria-label="Hapus aktivitas"
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>
                      </div>

                      {/* 4 Spacious Metrics */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                            Jarak
                          </div>
                          <div className="text-lg sm:text-xl font-bold tabular-nums truncate text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                            {formatDistanceKm(act.distanceKm)}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                            Durasi
                          </div>
                          <div className="text-lg sm:text-xl font-bold tabular-nums truncate text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                            {formatDurationCompact(act.durationSeconds)}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                            Pace
                          </div>
                          <div className="text-lg sm:text-xl font-bold tabular-nums truncate text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                            {formatPaceMinPerKm(act.avgPaceMinPerKm, act.sportType, act.distanceKm)}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                            Kalori
                          </div>
                          <div className="text-lg sm:text-xl font-bold tabular-nums truncate text-[#C85A32] mt-0.5">
                            {act.caloriesBurned} kcal
                          </div>
                        </div>
                      </div>

                      {act.notes && (
                        <p className="text-sm sm:text-base text-[#594E44] dark:text-[#C5B8AA] leading-relaxed line-clamp-2">
                          {act.notes}
                        </p>
                      )}
                    </div>

                    {/* Mini Route Map Preview (Hidden for 0 km Workout sessions) */}
                    {showMap && (
                      <div className="block w-full">
                        <SportRouteMap
                          points={act.routePoints}
                          theme={theme}
                          interactive={false}
                          heightClass="h-48 sm:h-52"
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Floating Action Button (+) in Bottom-Right: Rekam GPS & Input Manual */}
          <FloatingActionCluster
            primaryLabel="Catat Olahraga"
            primaryIcon={<Plus className="w-6 h-6" />}
            primaryAccentClass="bg-[#C85A32] hover:bg-[#B24E29]"
            kpiLabel="Lihat Statistik Olahraga"
            onKpiClick={() => setIsKpiOpen(true)}
            speedDialOptions={[
              {
                id: 'gps',
                label: 'Rekam GPS',
                icon: <GpsIcon className="w-5 h-5" />,
                onClick: () => openRecorder('gps'),
              },
              {
                id: 'manual',
                label: 'Input Manual',
                icon: <PenLine className="w-5 h-5" />,
                onClick: () => openRecorder('manual'),
              },
            ]}
          />
        </>
      ) : (
        /* BEST VIEW: PERSONAL BEST DETAIL PAGE */
        <div className="space-y-6">
          {activities.length === 0 ? (
            <div className="text-center py-16 sm:py-20 px-6 rounded-[2px] border border-dashed border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60">
              <Trophy className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#C4933F] mb-4" />
              <h2 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                Belum Ada Rekor Pribadi
              </h2>
              <p className="text-base text-[#7B6F63] dark:text-[#9F9184] mt-2.5 max-w-md mx-auto leading-relaxed">
                Catat sesi olahraga pertama Anda di halaman RECORDS untuk melihat rincian rekor terbaik sepanjang waktu.
              </p>
              <button
                type="button"
                onClick={() => setActiveSection('records')}
                className="mt-6 min-h-[48px] px-6 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-base font-semibold inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                Kembali ke RECORDS
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              {bestDetailItems.map((item) => {
                const act = item.activity;
                const showMap = act ? shouldShowMapPreview(act) : false;

                return (
                  <section
                    key={item.key}
                    onClick={() => {
                      if (act) setInspectingActivity(act);
                    }}
                    className={`rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-xs ${
                      act ? 'cursor-pointer hover:border-[#C85A32]/60 transition-colors' : ''
                    }`}
                  >
                    <div className="space-y-4">
                      {/* Record Header + Hero Value */}
                      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EAE2D8] dark:border-[#2E2823]">
                        <div className="flex items-center gap-2.5">
                          {item.icon}
                          <h2 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                            {item.label}
                          </h2>
                        </div>
                        <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#C85A32] text-right">
                          {item.heroValue}
                        </div>
                      </div>

                      {act ? (
                        <>
                          <div className="space-y-1.5">
                            <div className="text-sm text-[#7B6F63] dark:text-[#9F9184] flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-[#C85A32]">
                                {SPORT_META[act.sportType].label}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{SOURCE_LABELS[act.source]}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {formatIndonesianShortDate(act.activityDate)} · {act.startTime}
                              </span>
                            </div>
                            <h3 className="text-xl sm:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2] leading-snug break-words">
                              {act.title}
                            </h3>
                          </div>

                          {/* Complete Session Detail Metrics */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                                Jarak
                              </div>
                              <div className="text-base sm:text-lg font-bold tabular-nums truncate text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                                {formatDistanceKm(act.distanceKm)}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                                Durasi
                              </div>
                              <div className="text-base sm:text-lg font-bold tabular-nums truncate text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                                {formatDurationCompact(act.durationSeconds)}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                                Pace
                              </div>
                              <div className="text-base sm:text-lg font-bold tabular-nums truncate text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                                {formatPaceMinPerKm(act.avgPaceMinPerKm, act.sportType, act.distanceKm)}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                                Kalori
                              </div>
                              <div className="text-base sm:text-lg font-bold tabular-nums truncate text-[#C85A32] mt-0.5">
                                {act.caloriesBurned} kcal
                              </div>
                            </div>
                          </div>

                          {act.notes && (
                            <p className="text-sm sm:text-base text-[#594E44] dark:text-[#C5B8AA] leading-relaxed line-clamp-2">
                              {act.notes}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-base text-[#7B6F63] dark:text-[#9F9184] py-4">
                          {item.emptyReason}
                        </p>
                      )}
                    </div>

                    {showMap && act && (
                      <div className="block w-full">
                        <SportRouteMap
                          points={act.routePoints}
                          theme={theme}
                          interactive={false}
                          heightClass="h-44 sm:h-48"
                        />
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Activity & Route Detail Inspection Modal */}
      {inspectingActivity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Aktivitas ${inspectingActivity.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-fade-in"
          onClick={() => setInspectingActivity(null)}
        >
          <div
            className="sport-module font-sans relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-7 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm text-[#7B6F63] dark:text-[#9F9184] flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-[#C85A32]">
                    {SPORT_META[inspectingActivity.sportType].label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{SOURCE_LABELS[inspectingActivity.source]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatIndonesianShortDate(inspectingActivity.activityDate)} ·{' '}
                    {inspectingActivity.startTime}
                  </span>
                </div>
                <h2 className="text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2] mt-1">
                  {inspectingActivity.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectingActivity(null)}
                aria-label="Tutup detail aktivitas"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#D8CEC1] dark:hover:border-[#38312B] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] cursor-pointer shrink-0"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {shouldShowMapPreview(inspectingActivity) && (
              <SportRouteMap
                points={inspectingActivity.routePoints}
                theme={theme}
                interactive
                heightClass="h-72 sm:h-96"
              />
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Jarak</div>
                <div className="text-xl font-bold tabular-nums mt-0.5 text-[#2B241E] dark:text-[#EFE9E2]">
                  {formatDistanceKm(inspectingActivity.distanceKm)}
                </div>
              </div>
              <div className="p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Durasi</div>
                <div className="text-xl font-bold tabular-nums mt-0.5 text-[#2B241E] dark:text-[#EFE9E2]">
                  {formatDurationCompact(inspectingActivity.durationSeconds)}
                </div>
              </div>
              <div className="p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Pace</div>
                <div className="text-xl font-bold tabular-nums mt-0.5 text-[#2B241E] dark:text-[#EFE9E2]">
                  {formatPaceMinPerKm(
                    inspectingActivity.avgPaceMinPerKm,
                    inspectingActivity.sportType,
                    inspectingActivity.distanceKm
                  )}
                </div>
              </div>
              <div className="p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Kalori</div>
                <div className="text-xl font-bold tabular-nums mt-0.5 text-[#C85A32]">
                  {inspectingActivity.caloriesBurned} kcal
                </div>
              </div>
            </div>

            {inspectingActivity.notes && (
              <p className="text-base text-[#594E44] dark:text-[#C5B8AA] leading-relaxed p-4 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                {inspectingActivity.notes}
              </p>
            )}

            {shouldShowMapPreview(inspectingActivity) && (
              <div className="text-sm text-[#7B6F63] dark:text-[#9F9184] tabular-nums">
                {inspectingActivity.routePoints.length} titik koordinat rute tersimpan (Start hijau · Finish gelap)
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(activityToDelete)}
        onClose={() => setActivityToDelete(null)}
        onConfirm={() => {
          if (activityToDelete) {
            void onDeleteActivity(activityToDelete.id);
            setActivityToDelete(null);
          }
        }}
        title="Hapus Sesi Olahraga?"
        itemName={activityToDelete?.title}
        description="Sesi olahraga beserta agenda terkait di Kalender akan dihapus secara permanen."
        confirmText="Hapus Aktivitas"
        cancelText="Batal"
      />

      {/* All-Time Sports KPI Dialog */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title="Statistik Olahraga"
        icon={<BarChart3 className="w-5 h-5 text-[#C85A32]" />}
        maxWidthClass="max-w-2xl"
        closeLabel="Tutup"
      >
        <div className="sport-module font-sans space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                Total Sesi
              </div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1">
                {allTimeStats.totalSessions}
              </div>
            </div>
            <div className="p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                Total Jarak
              </div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1">
                {allTimeStats.totalDistanceKm.toFixed(1)} km
              </div>
            </div>
            <div className="p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] flex items-center gap-1.5">
                <Timer className="w-4 h-4" />
                <span>Total Waktu</span>
              </div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1">
                {formatDurationCompact(allTimeStats.totalDurationSeconds)}
              </div>
            </div>
            <div className="p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184] flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#C85A32]" />
                <span>Total Kalori</span>
              </div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1 text-[#C85A32]">
                {allTimeStats.totalCalories}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-3">
            <div className="text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#C85A32]" />
              <span>Distribusi Jenis Olahraga</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SPORT_TYPE_LIST.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]"
                >
                  <div className="text-sm text-[#7B6F63] dark:text-[#9F9184]">{item.label}</div>
                  <div className="text-xl font-bold tabular-nums mt-1">
                    {allTimeStats.countByType[item.id] || 0}{' '}
                    <span className="text-sm font-normal text-[#8F8275]">sesi</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </KpiSummaryDialog>
    </div>
  );
};
