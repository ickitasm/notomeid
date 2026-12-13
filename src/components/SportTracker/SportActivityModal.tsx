/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Play,
  Pause,
  Square,
  RotateCcw,
  Upload,
  Navigation as GpsIcon,
  PenLine,
  FileCode2,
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
  parseGpxContent,
  resolveLatestUserWeightKg,
  DEFAULT_FALLBACK_WEIGHT_KG,
} from '../../lib/sportUtils';
import { SportRouteMap } from './SportRouteMap';

export type RecorderEntryMode = 'gps' | 'manual' | 'gpx';

interface SportActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<SportActivity, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<CloudSyncResult<SportActivity> | void> | void;
  initialActivity?: SportActivity | null;
  initialMode?: RecorderEntryMode;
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

export const SportActivityModal: React.FC<SportActivityModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialActivity,
  initialMode = 'gps',
  nutritionLogs,
  theme,
}) => {
  const isEditing = Boolean(initialActivity);

  const [entryMode, setEntryMode] = useState<RecorderEntryMode>(() =>
    initialActivity ? 'manual' : initialMode
  );

  // Latest user weight from Nutrition (or fallback 65 kg)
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

  // Common Form Fields (used by Manual, GPX, Edit, and GPS Review)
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
    initialActivity?.source ?? (initialMode === 'gpx' ? 'gpx' : initialMode === 'gps' ? 'gps' : 'manual')
  );

  // Live GPS Recorder State
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'recording' | 'paused' | 'review'>('idle');
  const [gpsElapsedSeconds, setGpsElapsedSeconds] = useState<number>(0);
  const [gpsDistanceMeters, setGpsDistanceMeters] = useState<number>(0);
  const [gpsPoints, setGpsPoints] = useState<RoutePoint[]>([]);
  const [gpsCurrentPace, setGpsCurrentPace] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastSampleRef = useRef<{ point: RoutePoint; timestampMs: number } | null>(null);
  const gpsPointsRef = useRef<RoutePoint[]>([]);
  gpsPointsRef.current = gpsPoints;

  // GPX Import State
  const [gpxFileName, setGpxFileName] = useState<string | null>(null);
  const [gpxRawPointsCount, setGpxRawPointsCount] = useState<number>(0);
  const [gpxError, setGpxError] = useState<string | null>(null);
  const gpxInputRef = useRef<HTMLInputElement>(null);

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

  // Cleanup geolocation watch & timer on unmount / close
  useEffect(() => {
    return () => {
      stopGpsWatch();
      stopTimer();
    };
  }, []);

  // ESC to close (unless actively recording live GPS, to avoid accidental route loss)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && gpsStatus !== 'recording' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, gpsStatus, isSaving, onClose]);

  if (!isOpen) return null;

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

            // Instant segment pace estimation (or fallback to speed if browser reports it)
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
    setGpsStatus('idle');
    setGpsElapsedSeconds(0);
    setGpsDistanceMeters(0);
    setGpsPoints([]);
    gpsPointsRef.current = [];
    setGpsCurrentPace(null);
    setGpsError(null);
  };

  const handleSwitchMode = (nextMode: RecorderEntryMode) => {
    if (gpsStatus === 'recording' || gpsStatus === 'paused') return;
    setFormError(null);
    setGpxError(null);
    setEntryMode(nextMode);
    setGpsStatus('idle');
    if (nextMode === 'manual') {
      setSource('manual');
      if (sportType === 'workout') {
        setDistanceInput('0');
      }
    } else if (nextMode === 'gpx') {
      setSource('gpx');
    } else {
      setSource('gps');
    }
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

  const handleGpxFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setGpxError(null);
    setFormError(null);
    const reader = new FileReader();
    reader.onerror = () => {
      setGpxError('Gagal membaca file .gpx dari perangkat Anda.');
    };
    reader.onload = (evt) => {
      try {
        const xmlText = String(evt.target?.result ?? '');
        const parsed = parseGpxContent(xmlText, file.name);
        setGpxFileName(file.name);
        setGpxRawPointsCount(parsed.rawPointCount);
        setTitle(parsed.title);
        setActivityDate(parsed.activityDate);
        setStartTime(parsed.startTime);
        setHoursInput(Math.floor(parsed.durationSeconds / 3600));
        setMinutesInput(Math.floor((parsed.durationSeconds % 3600) / 60));
        setSecondsInput(parsed.durationSeconds % 60);
        setDistanceInput(parsed.distanceKm.toFixed(2));
        setRoutePoints(parsed.routePoints);
        setSource('gpx');
      } catch (err) {
        setGpxError(
          err instanceof Error ? err.message : 'File .gpx gagal diproses.'
        );
      }
    };
    reader.readAsText(file);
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

    if (entryMode === 'gpx' && !isEditing && routePoints.length === 0) {
      setFormError('Silakan pilih dan muat file .gpx yang valid terlebih dahulu.');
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

      onClose();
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

  const isLockedInGps = gpsStatus === 'recording' || gpsStatus === 'paused';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Sesi Olahraga' : 'Catat Sesi Olahraga'}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={() => {
        if (!isLockedInGps && !isSaving) onClose();
      }}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#2B241E] dark:text-[#EFE9E2] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#EAE2D8] dark:border-[#2E2823] bg-[#FFFDF9] dark:bg-[#1C1815]">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#8F8275]">
              {isEditing ? 'Sunting Arsip Aktivitas' : 'Pencatatan Olahraga'}
            </div>
            <h2 className="text-lg sm:text-xl font-bold leading-snug">
              {isEditing ? 'Edit Sesi Olahraga' : 'Catat Aktivitas Baru'}
            </h2>
          </div>

          <button
            type="button"
            disabled={isLockedInGps || isSaving}
            onClick={onClose}
            aria-label="Tutup modal"
            title={
              isLockedInGps
                ? 'Hentikan atau selesaikan rekaman GPS terlebih dahulu'
                : 'Tutup'
            }
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[2px] border border-transparent hover:border-[#D8CEC1] dark:hover:border-[#38312B] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher (Create Mode Only) */}
        {!isEditing && (
          <div className="grid grid-cols-3 border-b border-[#E0D7CB] dark:border-[#38312B] divide-x divide-[#E0D7CB] dark:divide-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
            <button
              type="button"
              disabled={isLockedInGps || gpsStatus === 'review'}
              onClick={() => handleSwitchMode('gps')}
              className={`min-h-[46px] px-2 sm:px-3 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                entryMode === 'gps'
                  ? 'bg-[#FFFDF9] dark:bg-[#25201C] text-[#C85A32]'
                  : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#201B17]'
              }`}
            >
              <GpsIcon className="w-4 h-4 shrink-0" />
              <span className="truncate">Rekam GPS</span>
            </button>

            <button
              type="button"
              disabled={isLockedInGps || gpsStatus === 'review'}
              onClick={() => handleSwitchMode('manual')}
              className={`min-h-[46px] px-2 sm:px-3 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                entryMode === 'manual'
                  ? 'bg-[#FFFDF9] dark:bg-[#25201C] text-[#C85A32]'
                  : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#201B17]'
              }`}
            >
              <PenLine className="w-4 h-4 shrink-0" />
              <span className="truncate">Input Manual</span>
            </button>

            <button
              type="button"
              disabled={isLockedInGps || gpsStatus === 'review'}
              onClick={() => handleSwitchMode('gpx')}
              className={`min-h-[46px] px-2 sm:px-3 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                entryMode === 'gpx'
                  ? 'bg-[#FFFDF9] dark:bg-[#25201C] text-[#C85A32]'
                  : 'text-[#6F645A] dark:text-[#A89C90] hover:bg-[#EFE8DD] dark:hover:bg-[#201B17]'
              }`}
            >
              <FileCode2 className="w-4 h-4 shrink-0" />
              <span className="truncate">Impor .GPX</span>
            </button>
          </div>
        )}

        <div className="p-4 sm:p-6 space-y-5">
          {/* LIVE GPS RECORDING WORKSPACE */}
          {!isEditing && entryMode === 'gps' && gpsStatus !== 'review' ? (
            <div className="space-y-4">
              {/* Sport Type Picker (locked during active tracking) */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-2">
                  Jenis Olahraga
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SPORT_TYPE_LIST.map((item) => {
                    const active = sportType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isLockedInGps}
                        onClick={() => handleSportTypeSelect(item.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-semibold transition-colors cursor-pointer disabled:opacity-70 ${
                          active
                            ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32]'
                            : 'border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Telemetry Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
                  <div className="text-[11px] font-mono uppercase text-[#8F8275]">Durasi</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-0.5">
                    {formatDurationClock(gpsElapsedSeconds)}
                  </div>
                </div>

                <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
                  <div className="text-[11px] font-mono uppercase text-[#8F8275]">Jarak</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-0.5">
                    {liveDistanceKm.toFixed(2)} <span className="text-xs font-normal">km</span>
                  </div>
                </div>

                <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
                  <div className="text-[11px] font-mono uppercase text-[#8F8275]">Pace</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-0.5">
                    {formatPaceMinPerKm(displayedLivePace, sportType, liveDistanceKm)}
                  </div>
                </div>

                <div className="p-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
                  <div className="text-[11px] font-mono uppercase text-[#8F8275]">Kalori</div>
                  <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums mt-0.5">
                    {liveCalories} <span className="text-xs font-normal">kcal</span>
                  </div>
                </div>
              </div>

              {/* Live Map Preview */}
              <div className="space-y-2">
                {gpsPoints.length > 0 ? (
                  <SportRouteMap
                    points={gpsPoints}
                    theme={theme}
                    interactive
                    isLiveRecording
                    heightClass="h-56 sm:h-64"
                  />
                ) : (
                  <div className="h-44 rounded-[2px] border border-dashed border-[#D8CEC1] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311] flex flex-col items-center justify-center px-4 text-center">
                    <MapPin className="w-7 h-7 text-[#C85A32] mb-2" />
                    <p className="text-sm font-semibold">
                      {gpsStatus === 'recording'
                        ? 'Menunggu kunci sinyal GPS...'
                        : 'Siap merekam rute GPS secara langsung'}
                    </p>
                    <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] mt-1">
                      Koordinat disaring otomatis dengan jarak minimal 5 meter agar hemat penyimpanan.
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] tabular-nums">
                  <span>
                    {gpsPoints.length} titik rute terekam · filter jarak ≥ 5 m
                  </span>
                  {gpsAccuracyMeters !== null && (
                    <span>Akurasi GPS: ±{gpsAccuracyMeters} m</span>
                  )}
                </div>
              </div>

              {gpsError && (
                <div className="p-3 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs sm:text-sm flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{gpsError}</span>
                </div>
              )}

              {/* GPS Action Controls */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#EAE2D8] dark:border-[#2E2823]">
                {gpsStatus === 'idle' && (
                  <button
                    type="button"
                    onClick={handleGpsStart}
                    className="flex-1 min-h-[46px] px-5 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>Mulai Rekam</span>
                  </button>
                )}

                {gpsStatus === 'recording' && (
                  <>
                    <button
                      type="button"
                      onClick={handleGpsPause}
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#EFE8DD] dark:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Pause className="w-4 h-4" />
                      <span>Jeda</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGpsFinish}
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4" />
                      <span>Selesai</span>
                    </button>
                  </>
                )}

                {gpsStatus === 'paused' && (
                  <>
                    <button
                      type="button"
                      onClick={handleGpsResume}
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-[2px] bg-[#5B7A58] hover:bg-[#4B6848] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      <span>Lanjut</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGpsFinish}
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4" />
                      <span>Selesai</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleGpsDiscard}
                      title="Ulangi perekaman"
                      className="min-h-[46px] px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] text-[#7B6F63] hover:text-rose-600 cursor-pointer flex items-center justify-center"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            /* MANUAL / GPX / GPS-REVIEW / EDIT FORM */
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* GPX Upload Box when in GPX mode (Create only) */}
              {!isEditing && entryMode === 'gpx' && (
                <div className="space-y-3">
                  <div className="p-4 rounded-[2px] border border-dashed border-[#C85A32]/50 bg-[#FAF7F2] dark:bg-[#161311] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                        {gpxFileName ? gpxFileName : 'Pilih file rute .gpx'}
                      </div>
                      <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] mt-0.5">
                        {gpxFileName
                          ? `${gpxRawPointsCount} titik asli diringkas menjadi ${routePoints.length} titik (≥ 5 m)`
                          : 'Membaca <trkpt> dan <time> langsung di peramban untuk jarak, durasi, dan peta.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => gpxInputRef.current?.click()}
                      className="min-h-[42px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{gpxFileName ? 'Ganti File .GPX' : 'Pilih File .GPX'}</span>
                    </button>
                    <input
                      ref={gpxInputRef}
                      type="file"
                      accept=".gpx,application/gpx+xml,text/xml,application/xml"
                      onChange={handleGpxFileSelect}
                      className="hidden"
                    />
                  </div>

                  {gpxError && (
                    <div className="p-3 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs sm:text-sm flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{gpxError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* GPS Review Banner */}
              {!isEditing && entryMode === 'gps' && gpsStatus === 'review' && (
                <div className="p-3 rounded-[2px] border border-[#5B7A58]/40 bg-[#5B7A58]/10 text-xs sm:text-sm flex items-center justify-between gap-2">
                  <span className="font-medium">
                    Rekaman GPS selesai ({routePoints.length} titik rute). Tinjau detail sebelum menyimpan.
                  </span>
                  <button
                    type="button"
                    onClick={handleGpsDiscard}
                    className="text-xs font-semibold text-[#C85A32] hover:underline shrink-0 cursor-pointer"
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
                  heightClass="h-48 sm:h-56"
                />
              )}

              {/* Sport Type Grid */}
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                  Jenis Olahraga
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SPORT_TYPE_LIST.map((item) => {
                    const active = sportType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSportTypeSelect(item.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32]'
                            : 'border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4]'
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
                  className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
                >
                  Judul Sesi
                </label>
                <input
                  id="sport-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`Contoh: ${SPORT_META[sportType].defaultTitle} Pagi`}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm sm:text-base"
                />
              </div>

              {/* Date & Start Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="sport-date-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
                  >
                    Tanggal
                  </label>
                  <input
                    id="sport-date-input"
                    type="date"
                    required
                    value={activityDate}
                    onChange={(e) => setActivityDate(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sport-time-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
                  >
                    Jam Mulai
                  </label>
                  <input
                    id="sport-time-input"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono text-sm"
                  />
                </div>
              </div>

              {/* Duration (hh : mm : ss) & Distance (km) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                    Durasi (Jam : Menit : Detik)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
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
                        className="w-full min-h-[42px] px-2.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-sm text-center"
                      />
                      <div className="text-[10px] font-mono text-[#8F8275] text-center mt-0.5">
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
                        className="w-full min-h-[42px] px-2.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-sm text-center"
                      />
                      <div className="text-[10px] font-mono text-[#8F8275] text-center mt-0.5">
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
                        className="w-full min-h-[42px] px-2.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-sm text-center"
                      />
                      <div className="text-[10px] font-mono text-[#8F8275] text-center mt-0.5">
                        detik
                      </div>
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-5">
                  <label
                    htmlFor="sport-distance-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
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
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-sm sm:text-base"
                  />
                  <div className="text-[11px] text-[#8F8275] mt-1">
                    {sportType === 'workout'
                      ? 'Isi 0 km untuk latihan di tempat.'
                      : 'Contoh: 5.25'}
                  </div>
                </div>
              </div>

              {/* Computed Pace & Calorie Strip */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-[2px] border border-[#EAE2D8] dark:border-[#2E2823] bg-[#FAF7F2] dark:bg-[#161311]">
                <div className="flex items-center gap-2.5">
                  <Gauge className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <div>
                    <div className="text-[11px] font-mono uppercase text-[#8F8275]">
                      Pace Rata-Rata
                    </div>
                    <div className="text-sm sm:text-base font-bold font-mono tabular-nums">
                      {formatPaceMinPerKm(previewPace, sportType, numericFormDistanceKm)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <Flame className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <div>
                    <div className="text-[11px] font-mono uppercase text-[#8F8275]">
                      Estimasi Kalori
                    </div>
                    <div className="text-sm sm:text-base font-bold font-mono tabular-nums">
                      {previewCalories} kcal
                    </div>
                    <div className="text-[10px] text-[#8F8275]">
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
                  className="block text-xs font-mono uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5"
                >
                  Catatan Sesi (Opsional)
                </label>
                <textarea
                  id="sport-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Cuaca, kondisi badan, sepatu yang dipakai, atau catatan target..."
                  className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm leading-relaxed"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs sm:text-sm flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EAE2D8] dark:border-[#2E2823]">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] text-sm font-semibold text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Check className="w-4 h-4" />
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
      </div>
    </div>
  );
};
