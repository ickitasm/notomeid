/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, useId } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { ThemeMode } from '../../types';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

const TOTAL_QUOTA_MB = 500;
const TOTAL_QUOTA_BYTES = TOTAL_QUOTA_MB * 1024 * 1024;

export interface DatabaseStorageStats {
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  usedPercent: number;
  updatedAt: Date;
}

interface DatabaseBarnCardProps {
  theme: ThemeMode;
  refreshSignal?: number;
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseStorageRpcResponse(raw: unknown): DatabaseStorageStats | null {
  const row = Array.isArray(raw) ? raw[0] : raw;

  if (typeof row === 'number' && Number.isFinite(row)) {
    const usedBytes = Math.max(0, row);
    const remainingBytes = Math.max(0, TOTAL_QUOTA_BYTES - usedBytes);
    const usedPercent = Math.min(100, Math.max(0, (usedBytes / TOTAL_QUOTA_BYTES) * 100));
    return {
      usedBytes,
      quotaBytes: TOTAL_QUOTA_BYTES,
      remainingBytes,
      usedPercent,
      updatedAt: new Date(),
    };
  }

  if (!row || typeof row !== 'object') {
    return null;
  }

  const obj = row as Record<string, unknown>;

  const bytesCandidate =
    toFiniteNumber(obj.used_bytes) ??
    toFiniteNumber(obj.total_bytes) ??
    toFiniteNumber(obj.database_size_bytes) ??
    toFiniteNumber(obj.db_size_bytes) ??
    toFiniteNumber(obj.size_bytes) ??
    toFiniteNumber(obj.bytes_used);

  const mbCandidate =
    toFiniteNumber(obj.used_mb) ??
    toFiniteNumber(obj.total_mb) ??
    toFiniteNumber(obj.database_size_mb) ??
    toFiniteNumber(obj.db_size_mb) ??
    toFiniteNumber(obj.size_mb) ??
    toFiniteNumber(obj.used_megabytes);

  const quotaBytesCandidate =
    toFiniteNumber(obj.quota_bytes) ??
    toFiniteNumber(obj.limit_bytes) ??
    toFiniteNumber(obj.max_bytes) ??
    toFiniteNumber(obj.total_quota_bytes);

  const quotaMbCandidate =
    toFiniteNumber(obj.quota_mb) ??
    toFiniteNumber(obj.limit_mb) ??
    toFiniteNumber(obj.max_mb) ??
    toFiniteNumber(obj.total_quota_mb);

  const quotaBytes =
    quotaBytesCandidate !== null && quotaBytesCandidate > 0
      ? quotaBytesCandidate
      : quotaMbCandidate !== null && quotaMbCandidate > 0
      ? quotaMbCandidate * 1024 * 1024
      : TOTAL_QUOTA_BYTES;

  let usedBytes: number | null = null;
  if (bytesCandidate !== null && bytesCandidate >= 0) {
    usedBytes = bytesCandidate;
  } else if (mbCandidate !== null && mbCandidate >= 0) {
    usedBytes = mbCandidate * 1024 * 1024;
  }

  if (usedBytes === null) {
    const pctCandidate =
      toFiniteNumber(obj.used_percent) ??
      toFiniteNumber(obj.usage_percent) ??
      toFiniteNumber(obj.percent_used) ??
      toFiniteNumber(obj.percentage);
    if (pctCandidate !== null && pctCandidate >= 0) {
      usedBytes = (Math.min(100, pctCandidate) / 100) * quotaBytes;
    }
  }

  if (usedBytes === null) {
    return null;
  }

  const remainingBytesCandidate =
    toFiniteNumber(obj.available_bytes) ??
    toFiniteNumber(obj.remaining_bytes) ??
    toFiniteNumber(obj.free_bytes);

  const remainingMbCandidate =
    toFiniteNumber(obj.available_mb) ??
    toFiniteNumber(obj.remaining_mb) ??
    toFiniteNumber(obj.free_mb);

  const remainingBytes =
    remainingBytesCandidate !== null && remainingBytesCandidate >= 0
      ? remainingBytesCandidate
      : remainingMbCandidate !== null && remainingMbCandidate >= 0
      ? remainingMbCandidate * 1024 * 1024
      : Math.max(0, quotaBytes - usedBytes);

  const usedPercent =
    quotaBytes > 0 ? Math.min(100, Math.max(0, (usedBytes / quotaBytes) * 100)) : 0;

  return {
    usedBytes,
    quotaBytes,
    remainingBytes,
    usedPercent,
    updatedAt: new Date(),
  };
}

function formatStorageSize(bytes: number): string {
  const safeBytes = Math.max(0, bytes);
  if (safeBytes < 1024 * 1024) {
    const kb = safeBytes / 1024;
    return `${kb.toFixed(1).replace('.', ',')} KB`;
  }
  const mb = safeBytes / (1024 * 1024);
  return `${mb.toFixed(2).replace('.', ',')} MB`;
}

function formatPercentLabel(pct: number): string {
  if (pct > 0 && pct < 0.01) return '< 0,01%';
  if (pct < 10) return `${pct.toFixed(2).replace('.', ',')}%`;
  return `${pct.toFixed(1).replace('.', ',')}%`;
}

function getBarnSvgPalette(theme: ThemeMode, usedPercent: number) {
  const isCritical = usedPercent >= 90;
  const isWarning = usedPercent >= 75 && usedPercent < 90;

  if (theme === 'christmas') {
    return {
      roofFill: '#153428',
      roofTrim: '#24523F',
      chamberBg: '#071911',
      wallStroke: '#6EE7B7',
      tierLine: 'rgba(110, 231, 183, 0.28)',
      plinthFill: '#1B4233',
      tickStroke: '#B7E4C7',
      fillPrimary: isCritical ? '#EF4444' : isWarning ? '#FBBF24' : '#10B981',
      fillCrest: isCritical ? '#FCA5A5' : isWarning ? '#FDE68A' : '#6EE7B7',
      barColorClass: isCritical
        ? 'bg-rose-500'
        : isWarning
        ? 'bg-amber-400'
        : 'bg-emerald-400',
    };
  }

  if (theme === 'dark-coffee') {
    return {
      roofFill: '#261A13',
      roofTrim: '#38261C',
      chamberBg: '#120C09',
      wallStroke: '#8C684C',
      tierLine: 'rgba(184, 131, 82, 0.28)',
      plinthFill: '#38261C',
      tickStroke: '#A89582',
      fillPrimary: isCritical ? '#EF4444' : isWarning ? '#D97706' : '#B88352',
      fillCrest: isCritical ? '#FCA5A5' : isWarning ? '#FBBF24' : '#DFB284',
      barColorClass: isCritical
        ? 'bg-rose-500'
        : isWarning
        ? 'bg-amber-500'
        : 'bg-[#B88352]',
    };
  }

  return {
    roofFill: '#EAE0D2',
    roofTrim: '#C9BEB0',
    chamberBg: '#F4ECE3',
    wallStroke: '#4B4138',
    tierLine: 'rgba(75, 65, 56, 0.22)',
    plinthFill: '#C9BEB0',
    tickStroke: '#8F8275',
    fillPrimary: isCritical ? '#DC2626' : isWarning ? '#D97706' : '#C85A32',
    fillCrest: isCritical ? '#F87171' : isWarning ? '#F59E0B' : '#E07A52',
    barColorClass: isCritical
      ? 'bg-rose-600'
      : isWarning
      ? 'bg-amber-600'
      : 'bg-[#C85A32]',
  };
}

export const DatabaseBarnCard: React.FC<DatabaseBarnCardProps> = ({
  theme,
  refreshSignal = 0,
}) => {
  const [stats, setStats] = useState<DatabaseStorageStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const clipId = useId().replace(/:/g, '');

  const fetchStats = useCallback(async (manual = false) => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoading(false);
      setIsRefreshing(false);
      setErrorMsg('Mode lokal aktif. Hubungkan Supabase Cloud untuk memantau lumbung database.');
      return;
    }

    if (!hasLoadedOnceRef.current) {
      setIsLoading(true);
    } else if (manual) {
      setIsRefreshing(true);
    }

    try {
      const { data, error } = await supabase.rpc('get_database_storage_stats');
      if (error) {
        setErrorMsg(error.message);
      } else {
        const parsed = parseStorageRpcResponse(data);
        if (parsed) {
          setStats(parsed);
          setErrorMsg(null);
        } else {
          setErrorMsg('Format statistik kapasitas database belum sesuai.');
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat kapasitas lumbung database.'
      );
    } finally {
      hasLoadedOnceRef.current = true;
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Fetch on open and whenever export/import/reset bumps refreshSignal
  useEffect(() => {
    void fetchStats(false);
  }, [fetchStats, refreshSignal]);

  // Real-time subscription on public schema changes + tab visibility resume
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client) return;

    const scheduleRefresh = () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void fetchStats(false);
      }, 900);
    };

    const channel = client
      .channel('notomee-database-barn-stats')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public' },
        () => {
          scheduleRefresh();
        }
      )
      .subscribe();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchStats(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      void client.removeChannel(channel);
    };
  }, [fetchStats]);

  const usedPercent = stats?.usedPercent ?? 0;
  const visualFillRatio =
    stats && stats.usedBytes > 0
      ? Math.max(0.035, Math.min(1, usedPercent / 100))
      : 0;

  // Interior silo chamber height: y from 42 to 116 (total 74 units)
  const chamberTopY = 42;
  const chamberHeight = 74;
  const fillHeight = Number((chamberHeight * visualFillRatio).toFixed(2));
  const fillY = Number((chamberTopY + chamberHeight - fillHeight).toFixed(2));
  const crestHeight = fillHeight >= 3 ? 3 : fillHeight;

  const palette = getBarnSvgPalette(theme, usedPercent);
  const quotaLabel = stats ? `${Math.round(stats.quotaBytes / (1024 * 1024))} MB` : `${TOTAL_QUOTA_MB} MB`;

  return (
    <div className="p-3.5 sm:p-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#161311]">
      <div className="flex items-stretch gap-4 sm:gap-5">
        {/* Tiered Editorial Database Barn SVG */}
        <div className="shrink-0 flex flex-col items-center justify-center">
          <svg
            viewBox="0 0 112 128"
            className="w-20 h-24 sm:w-24 sm:h-28 select-none"
            role="img"
            aria-label={`Ilustrasi Lumbung Database terisi ${formatPercentLabel(usedPercent)}`}
          >
            <defs>
              <clipPath id={`barn-chamber-${clipId}`}>
                <rect x="23" y="42" width="66" height="74" />
              </clipPath>
            </defs>

            {/* Roof Finial & Gable Barn Roof */}
            <rect
              x="49"
              y="6"
              width="14"
              height="5"
              fill={palette.roofTrim}
              stroke={palette.wallStroke}
              strokeWidth="1.75"
            />
            <polygon
              points="56,11 98,35 14,35"
              fill={palette.roofFill}
              stroke={palette.wallStroke}
              strokeWidth="2"
              strokeLinejoin="miter"
            />
            {/* Roof Gable Inner Truss Accent */}
            <line
              x1="56"
              y1="17"
              x2="56"
              y2="35"
              stroke={palette.tierLine}
              strokeWidth="1.5"
            />
            <rect
              x="12"
              y="35"
              width="88"
              height="6"
              fill={palette.roofTrim}
              stroke={palette.wallStroke}
              strokeWidth="1.75"
            />

            {/* Silo / Barn Chamber Backdrop */}
            <rect
              x="22"
              y="41"
              width="68"
              height="76"
              fill={palette.chamberBg}
            />

            {/* Dynamic Storage Fill Inside Silo */}
            <g clipPath={`url(#barn-chamber-${clipId})`}>
              {fillHeight > 0 && (
                <>
                  <rect
                    x="22"
                    y={fillY}
                    width="68"
                    height={fillHeight}
                    fill={palette.fillPrimary}
                  />
                  <rect
                    x="22"
                    y={fillY}
                    width="68"
                    height={crestHeight}
                    fill={palette.fillCrest}
                  />
                </>
              )}
            </g>

            {/* Tiered Structural Ribs (3 levels inside the barn) */}
            <line
              x1="22"
              y1="66"
              x2="90"
              y2="66"
              stroke={palette.tierLine}
              strokeWidth="1.5"
            />
            <line
              x1="22"
              y1="91"
              x2="90"
              y2="91"
              stroke={palette.tierLine}
              strokeWidth="1.5"
            />

            {/* External Graduation Ticks (75%, 50%, 25%) */}
            <line x1="94" y1="60.5" x2="100" y2="60.5" stroke={palette.tickStroke} strokeWidth="1.5" />
            <line x1="94" y1="79" x2="102" y2="79" stroke={palette.tickStroke} strokeWidth="1.75" />
            <line x1="94" y1="97.5" x2="100" y2="97.5" stroke={palette.tickStroke} strokeWidth="1.5" />

            {/* Crisp Silo Outer Frame & Side Buttresses */}
            <rect
              x="22"
              y="41"
              width="68"
              height="76"
              fill="none"
              stroke={palette.wallStroke}
              strokeWidth="2"
            />
            <rect
              x="16"
              y="52"
              width="6"
              height="65"
              fill={palette.roofFill}
              stroke={palette.wallStroke}
              strokeWidth="1.5"
            />
            <rect
              x="90"
              y="52"
              width="6"
              height="65"
              fill={palette.roofFill}
              stroke={palette.wallStroke}
              strokeWidth="1.5"
            />

            {/* Stepped Foundation Plinth */}
            <rect
              x="12"
              y="117"
              width="88"
              height="6"
              fill={palette.plinthFill}
              stroke={palette.wallStroke}
              strokeWidth="1.75"
            />
          </svg>
        </div>

        {/* Metrics & Quota Breakdown */}
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2] leading-tight">
                Lumbung Database
              </div>
              <div className="text-xs text-[#7B6F63] dark:text-[#9F9184] mt-0.5 font-mono tabular-nums">
                Kapasitas Global · {quotaLabel}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchStats(true)}
              disabled={isLoading || isRefreshing || !isSupabaseConfigured}
              title="Perbarui ukuran database"
              aria-label="Perbarui ukuran database"
              className="w-8 h-8 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] flex items-center justify-center text-[#7B6F63] dark:text-[#A89C90] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading || isRefreshing ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          {isLoading ? (
            <div className="space-y-2 py-1">
              <div className="h-6 w-24 rounded-[2px] bg-[#EAE2D8] dark:bg-[#25201C] animate-pulse" />
              <div className="h-1.5 w-full bg-[#EAE2D8] dark:bg-[#25201C]" />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="h-4 w-20 rounded-[2px] bg-[#EAE2D8] dark:bg-[#25201C] animate-pulse" />
                <div className="h-4 w-20 rounded-[2px] bg-[#EAE2D8] dark:bg-[#25201C] animate-pulse" />
              </div>
            </div>
          ) : errorMsg && !stats ? (
            <div className="flex items-start gap-2 text-xs text-[#7B6F63] dark:text-[#A89C90] py-1">
              <AlertCircle className="w-4 h-4 text-[#C85A32] shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2]">
                    {formatPercentLabel(usedPercent)}
                  </span>
                  <span className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
                    terisi
                  </span>
                </div>

                <div
                  className="w-full h-1.5 bg-[#EAE2D8] dark:bg-[#25201C] overflow-hidden"
                  role="progressbar"
                  aria-valuenow={Math.round(usedPercent)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={`h-full transition-all duration-300 ${palette.barColorClass}`}
                    style={{ width: `${Math.max(stats && stats.usedBytes > 0 ? 2 : 0, Math.min(100, usedPercent))}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E0D7CB] dark:border-[#38312B]">
                <div className="min-w-0">
                  <div className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
                    Terpakai
                  </div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2] truncate">
                    {stats ? formatStorageSize(stats.usedBytes) : '—'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-[#7B6F63] dark:text-[#9F9184]">
                    Tersedia
                  </div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#2B241E] dark:text-[#EFE9E2] truncate">
                    {stats ? formatStorageSize(stats.remainingBytes) : '—'}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
