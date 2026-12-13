/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Activity,
  BarChart3,
  ChevronDown,
  Edit2,
  FileCode2,
  Flame,
  Gauge,
  Map as MapIcon,
  Navigation as GpsIcon,
  PenLine,
  Plus,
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
  computeWeeklySportSummary,
  formatDistanceKm,
  formatDurationCompact,
  formatIndonesianShortDate,
  formatPaceMinPerKm,
  resolveLatestUserWeightKg,
  DEFAULT_FALLBACK_WEIGHT_KG,
} from '../../lib/sportUtils';
import { SportRouteMap } from './SportRouteMap';
import { RecorderEntryMode, SportActivityModal } from './SportActivityModal';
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

const SOURCE_LABELS: Record<SportActivity['source'], string> = {
  gps: 'GPS Langsung',
  manual: 'Input Manual',
  gpx: 'Impor GPX',
};

export const SportTrackerView: React.FC<SportTrackerViewProps> = ({
  activities,
  nutritionLogs,
  theme,
  onAddActivity,
  onUpdateActivity,
  onDeleteActivity,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SportType>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalInitialMode, setModalInitialMode] = useState<RecorderEntryMode>('gps');
  const [editingActivity, setEditingActivity] = useState<SportActivity | null>(null);
  const [activityToDelete, setActivityToDelete] = useState<SportActivity | null>(null);
  const [inspectingActivity, setInspectingActivity] = useState<SportActivity | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  const weeklySummary = useMemo(
    () => computeWeeklySportSummary(activities),
    [activities]
  );

  const personalBests = useMemo(
    () => computeSportPersonalBests(activities),
    [activities]
  );

  const resolvedWeightKg = useMemo(
    () => resolveLatestUserWeightKg(nutritionLogs),
    [nutritionLogs]
  );

  const hasNutritionWeight = useMemo(
    () =>
      nutritionLogs.some(
        (log) =>
          typeof log.weightKg === 'number' &&
          Number.isFinite(log.weightKg) &&
          log.weightKg > 0
      ),
    [nutritionLogs]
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

  const openRecorder = (mode: RecorderEntryMode) => {
    setEditingActivity(null);
    setModalInitialMode(mode);
    setIsModalOpen(true);
  };

  const openEdit = (act: SportActivity) => {
    setEditingActivity(act);
    setModalInitialMode('manual');
    setIsModalOpen(true);
  };

  const handleSaveModal = async (
    data: Omit<SportActivity, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    if (editingActivity) {
      return onUpdateActivity(editingActivity.id, data);
    }
    return onAddActivity(data);
  };

  const shouldShowMapPreview = (act: SportActivity): boolean => {
    if (act.sportType === 'workout' && act.distanceKm <= 0) return false;
    return act.routePoints.length >= 2;
  };

  return (
    <div className="space-y-6 pb-36 md:pb-24 animate-fade-in">
      {/* Top Action Strip: 3 Quick Modes */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#D8CEC1] dark:border-[#38312B]">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#8F8275]">
            Log Aktivitas Fisik & Rute
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2B241E] dark:text-[#EFE9E2]">
            Olahraga
          </h1>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:items-center gap-2">
          <button
            type="button"
            onClick={() => openRecorder('gps')}
            className="min-h-[42px] px-3 sm:px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <GpsIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">Rekam GPS</span>
          </button>
          <button
            type="button"
            onClick={() => openRecorder('manual')}
            className="min-h-[42px] px-3 sm:px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <PenLine className="w-4 h-4 text-[#C85A32] shrink-0" />
            <span className="truncate">Input Manual</span>
          </button>
          <button
            type="button"
            onClick={() => openRecorder('gpx')}
            className="min-h-[42px] px-3 sm:px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileCode2 className="w-4 h-4 text-[#C85A32] shrink-0" />
            <span className="truncate">Impor .GPX</span>
          </button>
        </div>
      </div>

      {/* Weekly Dashboard & Personal Best Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Weekly Summary Card */}
        <div className="lg:col-span-7 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAE2D8] dark:border-[#2E2823]">
            <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
              <Activity className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
              <span>Ringkasan Minggu Ini</span>
            </div>
            <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] tabular-nums">
              {formatIndonesianShortDate(weeklySummary.startDate)} –{' '}
              {formatIndonesianShortDate(weeklySummary.endDate)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275]">Total Jarak</div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 text-[#2B241E] dark:text-[#EFE9E2]">
                {weeklySummary.totalDistanceKm.toFixed(2)}
                <span className="text-xs font-normal text-[#7B6F63] ml-1">km</span>
              </div>
            </div>

            <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275]">Total Waktu</div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 text-[#2B241E] dark:text-[#EFE9E2]">
                {formatDurationCompact(weeklySummary.totalDurationSeconds)}
              </div>
            </div>

            <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275]">Jumlah Sesi</div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 text-[#2B241E] dark:text-[#EFE9E2]">
                {weeklySummary.sessionCount}
                <span className="text-xs font-normal text-[#7B6F63] ml-1">sesi</span>
              </div>
            </div>

            <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275]">Estimasi Kalori</div>
              <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1 text-[#C85A32]">
                {weeklySummary.totalCalories}
                <span className="text-xs font-normal text-[#7B6F63] ml-1">kcal</span>
              </div>
            </div>
          </div>

          <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] flex flex-wrap items-center justify-between gap-2">
            <span>
              Kalori dihitung menggunakan berat badan{' '}
              <strong className="font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                {resolvedWeightKg} kg
              </strong>{' '}
              {hasNutritionWeight
                ? '(data berat terbaru di Nutrisi).'
                : `(standar ${DEFAULT_FALLBACK_WEIGHT_KG} kg, belum ada catatan berat di Nutrisi).`}
            </span>
          </div>
        </div>

        {/* Personal Best Card */}
        <div className="lg:col-span-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAE2D8] dark:border-[#2E2823]">
            <div className="flex items-center gap-2 font-bold text-base text-[#2B241E] dark:text-[#EFE9E2]">
              <Trophy className="w-4.5 h-4.5 text-[#C4933F] shrink-0" />
              <span>Personal Best</span>
            </div>
            <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
              Sepanjang Waktu
            </span>
          </div>

          <div className="divide-y divide-[#EAE2D8] dark:divide-[#2E2823]">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono uppercase text-[#8F8275]">Jarak Terjauh</div>
                <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {personalBests.longestDistance
                    ? `${personalBests.longestDistance.title} · ${formatIndonesianShortDate(
                        personalBests.longestDistance.activityDate
                      )}`
                    : 'Belum ada aktivitas berjarak'}
                </div>
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2] shrink-0">
                {personalBests.longestDistance
                  ? formatDistanceKm(personalBests.longestDistance.distanceKm)
                  : '—'}
              </div>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono uppercase text-[#8F8275]">Pace Tercepat</div>
                <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {personalBests.fastestPace
                    ? `${personalBests.fastestPace.title} · ${formatIndonesianShortDate(
                        personalBests.fastestPace.activityDate
                      )}`
                    : 'Belum ada pace tercatat'}
                </div>
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#C85A32] shrink-0">
                {personalBests.fastestPace
                  ? formatPaceMinPerKm(
                      personalBests.fastestPace.avgPaceMinPerKm,
                      personalBests.fastestPace.sportType,
                      personalBests.fastestPace.distanceKm
                    )
                  : '—'}
              </div>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono uppercase text-[#8F8275]">Durasi Terlama</div>
                <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {personalBests.longestDuration
                    ? `${personalBests.longestDuration.title} · ${formatIndonesianShortDate(
                        personalBests.longestDuration.activityDate
                      )}`
                    : 'Belum ada durasi tercatat'}
                </div>
              </div>
              <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2] shrink-0">
                {personalBests.longestDuration
                  ? formatDurationCompact(personalBests.longestDuration.durationSeconds)
                  : '—'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Toolbar: Flush Search & Sport Type Dropdown */}
      <div className="rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#25201C] overflow-hidden shadow-xs">
        <div className="relative border-b border-[#E0D7CB] dark:border-[#38312B]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-[#8F8275] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul aktivitas, catatan, atau tanggal (YYYY-MM-DD)..."
            className="w-full h-12 pl-11 pr-4 py-2.5 border-0 bg-transparent text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden"
          />
        </div>

        <div className="relative">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | SportType)}
            aria-label="Filter jenis olahraga"
            className="w-full h-12 pl-4 pr-10 py-2.5 border-0 bg-transparent text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] appearance-none cursor-pointer focus:outline-hidden"
          >
            <option value="all">Semua Jenis Olahraga</option>
            {SPORT_TYPE_LIST.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-[#8F8275] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Activity History List */}
      {filteredActivities.length === 0 ? (
        <div className="text-center py-14 sm:py-16 px-6 rounded-[2px] border border-dashed border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60">
          <Activity className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#C85A32] mb-4" />
          <h2 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
            {searchQuery || typeFilter !== 'all'
              ? 'Tidak ada sesi olahraga yang cocok'
              : 'Belum Ada Aktivitas Olahraga'}
          </h2>
          <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
            {searchQuery || typeFilter !== 'all'
              ? 'Coba ubah kata kunci pencarian atau pilih filter jenis olahraga lain.'
              : 'Mulai rekam lari atau jalan kaki langsung via GPS, catat latihan manual, atau impor file .gpx Anda.'}
          </p>
          {searchQuery || typeFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('all');
              }}
              className="mt-6 h-11 px-6 rounded-[2px] text-sm font-semibold bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] hover:bg-[#E5DDD2] transition-colors inline-flex items-center justify-center cursor-pointer"
            >
              Reset Filter
            </button>
          ) : (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => openRecorder('gps')}
                className="h-11 px-5 rounded-[2px] text-sm font-semibold bg-[#C85A32] text-white hover:bg-[#B24E29] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <GpsIcon className="w-4 h-4" />
                <span>Rekam GPS Langsung</span>
              </button>
              <button
                type="button"
                onClick={() => openRecorder('manual')}
                className="h-11 px-5 rounded-[2px] text-sm font-semibold border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] hover:bg-[#F3ECE4] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <PenLine className="w-4 h-4 text-[#C85A32]" />
                <span>Input Manual</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {filteredActivities.map((act) => {
            const showMap = shouldShowMapPreview(act);
            const meta = SPORT_META[act.sportType];

            return (
              <article
                key={act.id}
                className="rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3">
                  {/* Editorial Metadata Line (Zero-pill discipline) */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] flex flex-wrap items-center gap-1.5">
                        <span className="font-bold uppercase tracking-wider text-[#C85A32]">
                          {meta.label}
                        </span>
                        <span>·</span>
                        <span>{SOURCE_LABELS[act.source]}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {formatIndonesianShortDate(act.activityDate)} · {act.startTime}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2] mt-1 leading-snug break-words">
                        {act.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {showMap && (
                        <button
                          type="button"
                          onClick={() => setInspectingActivity(act)}
                          title="Lihat peta rute penuh"
                          aria-label="Lihat peta rute penuh"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] cursor-pointer transition-colors"
                        >
                          <MapIcon className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(act)}
                        title="Edit aktivitas"
                        aria-label="Edit aktivitas"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-[#C85A32] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] cursor-pointer transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivityToDelete(act)}
                        title="Hapus aktivitas"
                        aria-label="Hapus aktivitas"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[2px] text-[#7B6F63] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* 4 Tabular Metrics */}
                  <div className="grid grid-cols-4 gap-2 py-2.5 px-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-[#8F8275]">Jarak</div>
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums truncate">
                        {act.distanceKm > 0 ? `${act.distanceKm.toFixed(2)} km` : '0 km'}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-[#8F8275]">Durasi</div>
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums truncate">
                        {formatDurationCompact(act.durationSeconds)}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-[#8F8275]">Pace</div>
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums truncate">
                        {formatPaceMinPerKm(act.avgPaceMinPerKm, act.sportType, act.distanceKm)}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[10px] font-mono uppercase text-[#8F8275]">Kalori</div>
                      <div className="text-sm sm:text-base font-bold font-mono tabular-nums truncate text-[#C85A32]">
                        {act.caloriesBurned} kcal
                      </div>
                    </div>
                  </div>

                  {act.notes && (
                    <p className="text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] leading-relaxed line-clamp-2">
                      {act.notes}
                    </p>
                  )}
                </div>

                {/* Mini Route Map Preview (Hidden for 0 km Workout sessions) */}
                {showMap && (
                  <button
                    type="button"
                    onClick={() => setInspectingActivity(act)}
                    className="block w-full text-left cursor-pointer group focus-visible:outline-hidden"
                    title="Ketuk untuk memperbesar peta rute"
                  >
                    <SportRouteMap
                      points={act.routePoints}
                      theme={theme}
                      interactive={false}
                      heightClass="h-44"
                      className="group-hover:border-[#C85A32]/70 transition-colors"
                    />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Action Cluster: Speed Dial (GPS / Manual / GPX) + All-Time KPI */}
      <FloatingActionCluster
        primaryLabel="Catat Olahraga"
        primaryIcon={<Plus className="w-6 h-6" />}
        primaryAccentClass="bg-[#C85A32] hover:bg-[#B24E29]"
        kpiLabel="Lihat Statistik Olahraga"
        onKpiClick={() => setIsKpiOpen(true)}
        speedDialOptions={[
          {
            id: 'gps',
            label: 'Rekam GPS Langsung',
            icon: <GpsIcon className="w-5 h-5" />,
            onClick: () => openRecorder('gps'),
          },
          {
            id: 'manual',
            label: 'Input Manual',
            icon: <PenLine className="w-5 h-5" />,
            onClick: () => openRecorder('manual'),
          },
          {
            id: 'gpx',
            label: 'Impor File .GPX',
            icon: <FileCode2 className="w-5 h-5" />,
            onClick: () => openRecorder('gpx'),
          },
        ]}
      />

      {/* Recorder / Editor Modal */}
      {isModalOpen && (
        <SportActivityModal
          key={editingActivity ? editingActivity.id : `new-${modalInitialMode}`}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingActivity(null);
          }}
          onSave={handleSaveModal}
          initialActivity={editingActivity}
          initialMode={modalInitialMode}
          nutritionLogs={nutritionLogs}
          theme={theme}
        />
      )}

      {/* Interactive Route Detail Inspection Modal */}
      {inspectingActivity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Rute ${inspectingActivity.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-fade-in"
          onClick={() => setInspectingActivity(null)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] flex flex-wrap items-center gap-1.5">
                  <span className="font-bold uppercase text-[#C85A32]">
                    {SPORT_META[inspectingActivity.sportType].label}
                  </span>
                  <span>·</span>
                  <span>{SOURCE_LABELS[inspectingActivity.source]}</span>
                  <span>·</span>
                  <span className="tabular-nums">
                    {formatIndonesianShortDate(inspectingActivity.activityDate)} ·{' '}
                    {inspectingActivity.startTime}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] mt-1">
                  {inspectingActivity.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectingActivity(null)}
                aria-label="Tutup detail rute"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#D8CEC1] dark:hover:border-[#38312B] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <SportRouteMap
              points={inspectingActivity.routePoints}
              theme={theme}
              interactive
              heightClass="h-72 sm:h-96"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-[11px] font-mono uppercase text-[#8F8275]">Jarak</div>
                <div className="text-lg font-bold font-mono tabular-nums">
                  {formatDistanceKm(inspectingActivity.distanceKm)}
                </div>
              </div>
              <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-[11px] font-mono uppercase text-[#8F8275]">Durasi</div>
                <div className="text-lg font-bold font-mono tabular-nums">
                  {formatDurationCompact(inspectingActivity.durationSeconds)}
                </div>
              </div>
              <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-[11px] font-mono uppercase text-[#8F8275]">Pace</div>
                <div className="text-lg font-bold font-mono tabular-nums">
                  {formatPaceMinPerKm(
                    inspectingActivity.avgPaceMinPerKm,
                    inspectingActivity.sportType,
                    inspectingActivity.distanceKm
                  )}
                </div>
              </div>
              <div className="p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="text-[11px] font-mono uppercase text-[#8F8275]">Kalori</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#C85A32]">
                  {inspectingActivity.caloriesBurned} kcal
                </div>
              </div>
            </div>

            {inspectingActivity.notes && (
              <p className="text-sm text-[#594E44] dark:text-[#C5B8AA] leading-relaxed p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                {inspectingActivity.notes}
              </p>
            )}

            <div className="text-xs font-mono text-[#8F8275] tabular-nums">
              {inspectingActivity.routePoints.length} titik koordinat rute tersimpan (Start hijau · Finish gelap)
            </div>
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
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#C85A32]" />}
        maxWidthClass="max-w-2xl"
        closeLabel="Tutup"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275]">Total Sesi</div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                {allTimeStats.totalSessions}
              </div>
            </div>
            <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275]">Total Jarak</div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                {allTimeStats.totalDistanceKm.toFixed(1)} km
              </div>
            </div>
            <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275] flex items-center gap-1">
                <Timer className="w-3 h-3" />
                <span>Total Waktu</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1">
                {formatDurationCompact(allTimeStats.totalDurationSeconds)}
              </div>
            </div>
            <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
              <div className="text-[11px] font-mono uppercase text-[#8F8275] flex items-center gap-1">
                <Flame className="w-3 h-3 text-[#C85A32]" />
                <span>Total Kalori</span>
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums mt-1 text-[#C85A32]">
                {allTimeStats.totalCalories}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] space-y-2.5">
            <div className="text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-[#C85A32]" />
              <span>Distribusi Jenis Olahraga</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SPORT_TYPE_LIST.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]"
                >
                  <div className="text-xs text-[#7B6F63] dark:text-[#9F9184]">{item.label}</div>
                  <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    {allTimeStats.countByType[item.id] || 0}{' '}
                    <span className="text-xs font-normal text-[#8F8275]">sesi</span>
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
