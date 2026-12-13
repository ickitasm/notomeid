/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  Square,
  RotateCcw,
  AlertCircle,
  MapPin,
  Check,
  Flame,
  Gauge,
} from 'lucide-react';
import {
  DailyNutritionLog,
  RoutePoint,
  SportActivity,
  SportActivitySource,
  SportType,
  ThemeMode,
} from '../../types';
import { CloudSyncResult } from '../../hooks/useStorage';
import {
  SPORT_META,
  SPORT_TYPE_LIST,
  appendFilteredRoutePoint,
  computeAvgPaceMinPerKm,
  estimateSportCalories,
  formatDistanceKm,
  formatDurationClock,
  formatPaceMinPerKm,
  resolveLatestUserWeightKg,
  DEFAULT_FALLBACK_WEIGHT_KG,
} from '../../lib/sportUtils';
import { SportRouteMap } from './SportRouteMap';

export type RecorderEntryMode = 'gps' | 'manual';

interface SportActivityPageProps {
  onBack: () => void;
  onSave: (
    data: Omit<SportActivity, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<CloudSyncResult<SportActivity> | void> | void;
  initialActivity?: SportActivity | null;
  initialMode: RecorderEntryMode;
  nutritionLogs: DailyNutritionLog[];
  theme: ThemeMode;
}

function getTodayDateString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function getCurrentTimeString(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const SportActivityPage: React.FC<SportActivityPageProps> = ({
  onBack,
  onSave,
  initialActivity,
  initialMode,
  nutritionLogs,
  theme,
}) => {
  const isEditing = Boolean(initialActivity);
  const entryMode: RecorderEntryMode = isEditing ? 'manual' : initialMode;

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

  // Form fields (used by Manual, Edit, and GPS Review)
  const [sportType, setSportType] = useState<SportType>(
    initialActivity?.sportType ?? 'run'
  );
  const [title, setTitle] = useState<string>(initialActivity?.title ?? '');
  const [activityDate, setActivityDate] = useState<string>(
    initialActivity?.activityDate ?? getTodayDateString()
  );
  const [startTime, setStartTime] = useState<string>(
    initialActivity?.startTime ?? getCurrentTimeString()
  );
  const [hoursInput, setHoursInput] = useState<number>(() =>
    initialActivity ? Math.floor(initialActivity.durationSeconds / 3600) : 0
  );
  const [minutesInput, setMinutesInput] = useState<number>(() =>
    initialActivity ? Math.floor((initialActivity.durationSeconds % 3600) / 60) : 30
  );
  const [secondsInput, setSecondsInput] = useState<number>(() =>
    initialActivity ? initialActivity.durationSeconds % 60 : 0
  );
  const [distanceInput, setDistanceInput] = useState<string>(() =>
    initialActivity ? String(initialActivity.distanceKm) : '3.00'
  );
  const [notes, setNotes] = useState<string>(initialActivity?.notes ?? '');
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>(
    initialActivity?.routePoints ?? []
  );
  const [source, setSource] = useState<SportActivitySource>(
    initialActivity?.source ?? (entryMode === 'gps' ? 'gps' : 'manual')
  );

  // Live GPS Recorder state
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'recording' | 'paused' | 'review'>('idle');
  const [gpsElapsedSeconds, setGpsElapsedSeconds] = useState<number>(0);
  const [gpsDistanceMeters, setGpsDistanceMeters] = useState<number>(0);
  const [gpsPoints, setGpsPoints] = useState<RoutePoint[]>([]);
  const [gpsCurrentPace, setGpsCurrentPace] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [confirmLeaveGps, setConfirmLeaveGps] = useState<boolean>(false);

  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastSampleRef = useRef<{ point: RoutePoint; timestampMs: number } | null>(null);
  const gpsPointsRef = useRef<RoutePoint[]>([]);
  gpsPointsRef.current = gpsPoints;

  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const stopGpsWatch = () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopGpsWatch();
      stopTimer();
    };
  }, []);

  const startGpsWatch = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Perangkat atau peramban Anda tidak mendukung pelacakan GPS Geolocation.');
      return false;
    }

    setGpsError(null);
    stopGpsWatch();

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const accuracy = Number.isFinite(position.coords.accuracy)
          ? Math.round(position.coords.accuracy)
          : null;
        setGpsAccuracyMeters(accuracy);

        const candidate: RoutePoint = [lat, lng];
        const prevSample = lastSampleRef.current;
        const result = appendFilteredRoutePoint(gpsPointsRef.current, candidate, 5);

        if (result.points.length > gpsPointsRef.current.length) {
          gpsPointsRef.current = result.points;
          setGpsPoints(result.points);

          if (result.addedMeters > 0) {
            setGpsDistanceMeters((prev) => prev + result.addedMeters);

            if (position.coords.speed && position.coords.speed > 0.4) {
              const paceMinKm = 1000 / position.coords.speed / 60;
              setGpsCurrentPace(Math.round(paceMinKm * 100) / 100);
            } else if (prevSample && position.timestamp > prevSample.timestampMs) {
              const dtSec = (position.timestamp - prevSample.timestampMs) / 1000;
              const segPace = computeAvgPaceMinPerKm(result.addedMeters / 1000, dtSec);
              if (segPace && segPace < 35) {
                setGpsCurrentPace(segPace);
              }
            }
          }
          lastSampleRef.current = { point: candidate, timestampMs: position.timestamp || Date.now() };
        } else if (!prevSample) {
          lastSampleRef.current = { point: candidate, timestampMs: position.timestamp || Date.now() };
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan peramban untuk merekam rute GPS.'
          );
          stopGpsWatch();
          stopTimer();
          setGpsStatus((prev) => (prev === 'recording' ? 'paused' : prev));
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('Sinyal GPS belum tersedia. Pastikan GPS perangkat dalam keadaan aktif.');
        } else if (err.code === err.TIMEOUT) {
          setGpsError('Waktu pencarian sinyal GPS habis. Mencoba menangkap lokasi ulang...');
        } else {
          setGpsError(err.message || 'Gagal membaca sinyal GPS.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2500,
        timeout: 15000,
      }
    );
    return true;
  };

  const startTimer = () => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setGpsElapsedSeconds((prev) => prev + 1);
    }, 1000);
  };

  const handleGpsStart = () => {
    setConfirmLeaveGps(false);
    setActivityDate(getTodayDateString());
    setStartTime(getCurrentTimeString());
    setGpsElapsedSeconds(0);
    setGpsDistanceMeters(0);
    setGpsPoints([]);
    gpsPointsRef.current = [];
    lastSampleRef.current = null;
    setGpsCurrentPace(null);
    setGpsAccuracyMeters(null);
    const ok = startGpsWatch();
    if (ok) {
      startTimer();
      setGpsStatus('recording');
    }
  };

  const handleGpsPause = () => {
    stopGpsWatch();
    stopTimer();
    setGpsStatus('paused');
  };

  const handleGpsResume = () => {
    const ok = startGpsWatch();
    if (ok) {
      startTimer();
      setGpsStatus('recording');
    }
  };

  const handleGpsFinish = () => {
    stopGpsWatch();
    stopTimer();
    setConfirmLeaveGps(false);
    const totalKm = Math.round((gpsDistanceMeters / 1000) * 1000) / 1000;
    const hrs = Math.floor(gpsElapsedSeconds / 3600);
    const mins = Math.floor((gpsElapsedSeconds % 3600) / 60);
    const secs = gpsElapsedSeconds % 60;

    setHoursInput(hrs);
    setMinutesInput(mins);
    setSecondsInput(secs);
    setDistanceInput(totalKm.toFixed(2));
    setRoutePoints(gpsPointsRef.current);
    setSource('gps');
    if (!title.trim()) {
      setTitle(SPORT_META[sportType].defaultTitle);
    }
    setGpsStatus('review');
  };

  const handleGpsDiscard = () => {
    stopGpsWatch();
    stopTimer();
    setConfirmLeaveGps(false);
    setGpsStatus('idle');
    setGpsElapsedSeconds(0);
    setGpsDistanceMeters(0);
    setGpsPoints([]);
    gpsPointsRef.current = [];
    setGpsCurrentPace(null);
    setGpsError(null);
  };

  const handleSportTypeSelect = (nextType: SportType) => {
    setSportType(nextType);
    if (!isEditing && nextType === 'workout' && entryMode === 'manual') {
      setDistanceInput('0');
    } else if (
      !isEditing &&
      nextType !== 'workout' &&
      entryMode === 'manual' &&
      (distanceInput === '0' || distanceInput === '')
    ) {
      setDistanceInput('3.00');
    }
  };

  const isLockedInGps = gpsStatus === 'recording' || gpsStatus === 'paused';

  const handleBackPress = () => {
    if (isSaving) return;
    if (isLockedInGps) {
      setConfirmLeaveGps(true);
      return;
    }
    onBack();
  };

  const handleConfirmLeaveAndDiscard = () => {
    stopGpsWatch();
    stopTimer();
    onBack();
  };

  const totalFormDurationSeconds =
    Math.max(0, Number(hoursInput) || 0) * 3600 +
    Math.max(0, Number(minutesInput) || 0) * 60 +
    Math.max(0, Number(secondsInput) || 0);

  const numericFormDistanceKm = Math.max(
    0,
    Math.round((Number.parseFloat(distanceInput.replace(',', '.')) || 0) * 1000) / 1000
  );

  const previewPace = computeAvgPaceMinPerKm(numericFormDistanceKm, totalFormDurationSeconds);
  const previewCalories = estimateSportCalories(
    sportType,
    totalFormDurationSeconds,
    resolvedWeightKg
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError(null);

    if (totalFormDurationSeconds <= 0) {
      setFormError('Durasi aktivitas harus lebih dari 0 detik.');
      return;
    }

    const finalTitle = title.trim() || SPORT_META[sportType].defaultTitle;
    const finalDistanceKm =
      sportType === 'workout' && numericFormDistanceKm <= 0 ? 0 : numericFormDistanceKm;
    const finalPace = computeAvgPaceMinPerKm(finalDistanceKm, totalFormDurationSeconds);
    const finalCalories = estimateSportCalories(
      sportType,
      totalFormDurationSeconds,
      resolvedWeightKg
    );

    setIsSaving(true);
    try {
      const res = await onSave({
        sportType,
        title: finalTitle,
        activityDate,
        startTime: startTime || '06:00',
        durationSeconds: totalFormDurationSeconds,
        distanceKm: finalDistanceKm,
        avgPaceMinPerKm: finalPace,
        caloriesBurned: finalCalories,
        notes: notes.trim() || undefined,
        routePoints: finalDistanceKm === 0 && sportType === 'workout' ? [] : routePoints,
        source: isEditing ? initialActivity!.source : source,
      });

      if (res && typeof res === 'object' && 'success' in res && !res.success) {
        setFormError(res.error || 'Gagal menyimpan aktivitas olahraga.');
        return;
      }

      onBack();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan aktivitas.');
    } finally {
      setIsSaving(false);
    }
  };

  const liveDistanceKm = Math.round((gpsDistanceMeters / 1000) * 100) / 100;
  const liveCalories = estimateSportCalories(sportType, gpsElapsedSeconds, resolvedWeightKg);
  const liveAvgPace = computeAvgPaceMinPerKm(gpsDistanceMeters / 1000, gpsElapsedSeconds);
  const displayedLivePace = gpsCurrentPace ?? liveAvgPace;

  const pageTitle = isEditing
    ? 'Edit Sesi Olahraga'
    : entryMode === 'gps'
    ? gpsStatus === 'review'
      ? 'Tinjau Hasil GPS'
      : 'Rekam GPS'
    : 'Input Manual';

  return (
    <div className="sport-module font-sans space-y-6 sm:space-y-8 pb-28 md:pb-16 animate-fade-in">
      {/* Top Bar: Kembali Button (Top-Left) + Page Title */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#D8CEC1] dark:border-[#38312B]">
        <button
          type="button"
          disabled={isSaving}
          onClick={handleBackPress}
          className="min-h-[46px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-base font-semibold text-[#2B241E] dark:text-[#EFE9E2] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Kembali</span>
        </button>

        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] text-right truncate">
          {pageTitle}
        </h1>
      </div>

      {/* Confirmation Banner if user taps Kembali during active GPS tracking */}
      {confirmLeaveGps && (
        <div className="p-4 sm:p-5 rounded-[2px] border border-[#C85A32]/50 bg-[#C85A32]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
              Rekaman GPS masih aktif
            </div>
            <p className="text-sm sm:text-base text-[#594E44] dark:text-[#C5B8AA]">
              Kembali sekarang akan membatalkan rekaman rute GPS saat ini. Tekan Selesai jika ingin menyimpannya.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmLeaveGps(false)}
              className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm sm:text-base font-semibold cursor-pointer"
            >
              Lanjut Rekam
            </button>
            <button
              type="button"
              onClick={handleConfirmLeaveAndDiscard}
              className="min-h-[44px] px-4 py-2 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-sm sm:text-base font-semibold cursor-pointer"
            >
              Batalkan & Kembali
            </button>
          </div>
        </div>
      )}

      {/* LIVE GPS RECORDING FULL-PAGE WORKSPACE */}
      {!isEditing && entryMode === 'gps' && gpsStatus !== 'review' ? (
        <div className="space-y-6">
          {/* Sport Type Picker */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2.5">
              Jenis Olahraga
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SPORT_TYPE_LIST.map((item) => {
                const active = sportType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isLockedInGps}
                    onClick={() => handleSportTypeSelect(item.id)}
                    className={`min-h-[48px] px-4 py-2.5 rounded-[2px] border text-base font-semibold transition-colors cursor-pointer disabled:opacity-70 ${
                      active
                        ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32]'
                        : 'border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Telemetry Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="p-4 sm:p-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Durasi</div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1.5 text-[#2B241E] dark:text-[#EFE9E2]">
                {formatDurationClock(gpsElapsedSeconds)}
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Jarak</div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1.5 text-[#2B241E] dark:text-[#EFE9E2]">
                {liveDistanceKm.toFixed(2)}{' '}
                <span className="text-base font-medium text-[#7B6F63] dark:text-[#9F9184]">km</span>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Pace</div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1.5 text-[#2B241E] dark:text-[#EFE9E2]">
                {formatPaceMinPerKm(displayedLivePace, sportType, liveDistanceKm)}
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">Kalori</div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums mt-1.5 text-[#C85A32]">
                {liveCalories}{' '}
                <span className="text-base font-medium text-[#7B6F63] dark:text-[#9F9184]">kcal</span>
              </div>
            </div>
          </div>

          {/* Live Map Preview */}
          <div className="space-y-3">
            {gpsPoints.length > 0 ? (
              <SportRouteMap
                points={gpsPoints}
                theme={theme}
                interactive
                isLiveRecording
                heightClass="h-72 sm:h-96"
              />
            ) : (
              <div className="h-64 sm:h-80 rounded-[2px] border border-dashed border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] flex flex-col items-center justify-center px-6 text-center">
                <MapPin className="w-10 h-10 text-[#C85A32] mb-3" />
                <p className="text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                  {gpsStatus === 'recording'
                    ? 'Menunggu kunci sinyal GPS...'
                    : 'Siap merekam rute GPS secara langsung'}
                </p>
                <p className="text-sm sm:text-base text-[#7B6F63] dark:text-[#9F9184] mt-1.5 max-w-md">
                  Koordinat disaring otomatis dengan jarak minimal 5 meter agar hemat penyimpanan.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#7B6F63] dark:text-[#9F9184] tabular-nums">
              <span>{gpsPoints.length} titik rute terekam · filter jarak ≥ 5 m</span>
              {gpsAccuracyMeters !== null && (
                <span>Akurasi GPS: ±{gpsAccuracyMeters} m</span>
              )}
            </div>
          </div>

          {gpsError && (
            <div className="p-4 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm sm:text-base flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{gpsError}</span>
            </div>
          )}

          {/* GPS Action Controls */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#EAE2D8] dark:border-[#2E2823]">
            {gpsStatus === 'idle' && (
              <button
                type="button"
                onClick={handleGpsStart}
                className="flex-1 min-h-[52px] px-6 py-3 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
              >
                <Play className="w-5 h-5" />
                <span>Mulai Rekam</span>
              </button>
            )}

            {gpsStatus === 'recording' && (
              <>
                <button
                  type="button"
                  onClick={handleGpsPause}
                  className="flex-1 min-h-[52px] px-5 py-3 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Pause className="w-5 h-5" />
                  <span>Jeda</span>
                </button>
                <button
                  type="button"
                  onClick={handleGpsFinish}
                  className="flex-1 min-h-[52px] px-5 py-3 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Square className="w-5 h-5" />
                  <span>Selesai</span>
                </button>
              </>
            )}

            {gpsStatus === 'paused' && (
              <>
                <button
                  type="button"
                  onClick={handleGpsResume}
                  className="flex-1 min-h-[52px] px-5 py-3 rounded-[2px] bg-[#5B7A58] hover:bg-[#4B6848] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-5 h-5" />
                  <span>Lanjut</span>
                </button>
                <button
                  type="button"
                  onClick={handleGpsFinish}
                  className="flex-1 min-h-[52px] px-5 py-3 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Square className="w-5 h-5" />
                  <span>Selesai</span>
                </button>
                <button
                  type="button"
                  onClick={handleGpsDiscard}
                  title="Ulangi perekaman"
                  aria-label="Ulangi perekaman"
                  className="min-h-[52px] min-w-[52px] px-4 py-3 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] text-[#7B6F63] hover:text-rose-600 cursor-pointer flex items-center justify-center"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        /* MANUAL / GPS-REVIEW / EDIT FULL-PAGE FORM */
        <form
          onSubmit={handleSubmit}
          className="rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-7 space-y-6"
        >
          {/* GPS Review Banner */}
          {!isEditing && entryMode === 'gps' && gpsStatus === 'review' && (
            <div className="p-4 rounded-[2px] border border-[#5B7A58]/40 bg-[#5B7A58]/10 text-sm sm:text-base flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="font-medium text-[#2B241E] dark:text-[#EFE9E2]">
                Rekaman GPS selesai ({routePoints.length} titik rute). Tinjau detail sebelum menyimpan.
              </span>
              <button
                type="button"
                onClick={handleGpsDiscard}
                className="text-sm sm:text-base font-semibold text-[#C85A32] hover:underline shrink-0 cursor-pointer self-start sm:self-auto"
              >
                Rekam Ulang
              </button>
            </div>
          )}

          {/* Route Preview Map (when route points exist) */}
          {routePoints.length >= 2 && (
            <SportRouteMap
              points={routePoints}
              theme={theme}
              interactive
              heightClass="h-60 sm:h-72"
            />
          )}

          {/* Sport Type Grid */}
          <div>
            <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2.5">
              Jenis Olahraga
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {SPORT_TYPE_LIST.map((item) => {
                const active = sportType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSportTypeSelect(item.id)}
                    className={`min-h-[48px] px-4 py-2.5 rounded-[2px] border text-base font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32]'
                        : 'border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title */}
          <div>
            <label
              htmlFor="sport-title-input"
              className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2"
            >
              Judul Sesi
            </label>
            <input
              id="sport-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Contoh: ${SPORT_META[sportType].defaultTitle} Pagi`}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base sm:text-lg text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:border-[#C85A32]"
            />
          </div>

          {/* Date & Start Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sport-date-input"
                className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2"
              >
                Tanggal
              </label>
              <input
                id="sport-date-input"
                type="date"
                required
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base text-[#2B241E] dark:text-[#EFE9E2] tabular-nums focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>
            <div>
              <label
                htmlFor="sport-time-input"
                className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2"
              >
                Jam Mulai
              </label>
              <input
                id="sport-time-input"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base text-[#2B241E] dark:text-[#EFE9E2] tabular-nums focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>
          </div>

          {/* Duration (hh : mm : ss) & Distance (km) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-7">
              <label className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                Durasi (Jam : Menit : Detik)
              </label>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    aria-label="Jam"
                    value={hoursInput}
                    onChange={(e) =>
                      setHoursInput(Math.max(0, parseInt(e.target.value, 10) || 0))
                    }
                    className="w-full min-h-[48px] px-3 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] tabular-nums text-base sm:text-lg font-semibold text-center text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:border-[#C85A32]"
                  />
                  <div className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] text-center mt-1">
                    jam
                  </div>
                </div>
                <div>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    aria-label="Menit"
                    value={minutesInput}
                    onChange={(e) =>
                      setMinutesInput(
                        Math.min(59, Math.max(0, parseInt(e.target.value, 10) || 0))
                      )
                    }
                    className="w-full min-h-[48px] px-3 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] tabular-nums text-base sm:text-lg font-semibold text-center text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:border-[#C85A32]"
                  />
                  <div className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] text-center mt-1">
                    menit
                  </div>
                </div>
                <div>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    aria-label="Detik"
                    value={secondsInput}
                    onChange={(e) =>
                      setSecondsInput(
                        Math.min(59, Math.max(0, parseInt(e.target.value, 10) || 0))
                      )
                    }
                    className="w-full min-h-[48px] px-3 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] tabular-nums text-base sm:text-lg font-semibold text-center text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:border-[#C85A32]"
                  />
                  <div className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] text-center mt-1">
                    detik
                  </div>
                </div>
              </div>
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="sport-distance-input"
                className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2"
              >
                Jarak (km)
              </label>
              <input
                id="sport-distance-input"
                type="number"
                min={0}
                step="0.01"
                value={distanceInput}
                onChange={(e) => setDistanceInput(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] tabular-nums text-base sm:text-lg font-semibold text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:border-[#C85A32]"
              />
              <div className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] mt-1">
                {sportType === 'workout'
                  ? 'Isi 0 km untuk latihan di tempat.'
                  : 'Contoh: 5.25'}
              </div>
            </div>
          </div>

          {/* Computed Pace & Calorie Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 sm:p-5 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
            <div className="flex items-center gap-3">
              <Gauge className="w-5 h-5 text-[#C85A32] shrink-0" />
              <div>
                <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                  Pace Rata-Rata
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums text-[#2B241E] dark:text-[#EFE9E2] mt-0.5">
                  {formatPaceMinPerKm(previewPace, sportType, numericFormDistanceKm)}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Flame className="w-5 h-5 text-[#C85A32] shrink-0" />
              <div>
                <div className="text-sm font-medium text-[#7B6F63] dark:text-[#9F9184]">
                  Estimasi Kalori
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums text-[#C85A32] mt-0.5">
                  {previewCalories} kcal
                </div>
                <div className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184]">
                  Basis berat:{' '}
                  {hasNutritionWeight
                    ? `${resolvedWeightKg} kg (Nutrisi)`
                    : `${DEFAULT_FALLBACK_WEIGHT_KG} kg (standar)`}
                </div>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="sport-notes-input"
              className="block text-sm sm:text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2"
            >
              Catatan Sesi (Opsional)
            </label>
            <textarea
              id="sport-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Cuaca, kondisi badan, sepatu yang dipakai, atau catatan target..."
              className="w-full px-4 py-3 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-base leading-relaxed text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:border-[#C85A32]"
            />
          </div>

          {formError && (
            <div className="p-4 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm sm:text-base flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-4 border-t border-[#EAE2D8] dark:border-[#2E2823]">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleBackPress}
              className="min-h-[48px] px-5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] text-base font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[48px] px-6 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Check className="w-5 h-5" />
              <span>
                {isSaving
                  ? 'Menyimpan...'
                  : isEditing
                  ? 'Simpan Perubahan'
                  : `Simpan (${formatDistanceKm(numericFormDistanceKm)})`}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
