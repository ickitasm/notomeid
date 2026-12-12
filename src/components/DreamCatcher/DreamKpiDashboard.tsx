/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { MoonStar, Sparkles, AlertCircle, RefreshCw, BarChart3, Star } from 'lucide-react';
import { DreamLog } from '../../types';
import { translations, Language } from '../../lib/translations';

interface DreamKpiDashboardProps {
  dreams: DreamLog[];
  language: Language;
}

export const DreamKpiDashboard: React.FC<DreamKpiDashboardProps> = ({
  dreams,
  language,
}) => {
  const t = translations[language].dreams;

  const total = dreams.length;

  // Compute Lucidity Metrics
  const lucidOnlyCount = useMemo(
    () => dreams.filter((d) => d.lucidityLevel === 'lucid').length,
    [dreams]
  );
  const semiCount = useMemo(
    () => dreams.filter((d) => d.lucidityLevel === 'semi').length,
    [dreams]
  );
  const biasaCount = useMemo(
    () => dreams.filter((d) => d.lucidityLevel === 'biasa').length,
    [dreams]
  );
  const lucidAwareCount = lucidOnlyCount + semiCount;
  const lucidityRate = total > 0 ? Math.round((lucidAwareCount / total) * 100) : 0;

  // Compute Nightmare Metrics
  const nightmareCount = useMemo(
    () => dreams.filter((d) => d.isNightmare).length,
    [dreams]
  );
  const nightmareRate = total > 0 ? Math.round((nightmareCount / total) * 100) : 0;

  // Compute Recurring Count
  const recurringCount = useMemo(
    () => dreams.filter((d) => d.isRecurring).length,
    [dreams]
  );

  // Compute Lucidity Distribution & Average Rating
  const lucidityStats = useMemo(() => {
    const lucidPct = total > 0 ? Math.round((lucidOnlyCount / total) * 100) : 0;
    const semiPct = total > 0 ? Math.round((semiCount / total) * 100) : 0;
    const biasaPct = total > 0 ? Math.max(0, 100 - lucidPct - semiPct) : 0;

    const rated = dreams.filter((d) => Number(d.rating) > 0);
    const avgRating =
      rated.length > 0
        ? (rated.reduce((sum, d) => sum + Number(d.rating || 0), 0) / rated.length).toFixed(1)
        : '—';

    return { lucidPct, semiPct, biasaPct, avgRating };
  }, [dreams, total, lucidOnlyCount, semiCount]);

  // Compute 7-Day Trend (from past 6 days + today)
  const weeklyTrend = useMemo(() => {
    const today = new Date();
    const days: { dateStr: string; label: string; count: number; hasLucid: boolean }[] = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const dayLabel = d.toLocaleDateString('id-ID', {
        weekday: 'narrow',
      });

      const dayDreams = dreams.filter((item) => {
        const effectiveDate = item.dreamDate || item.createdAt.slice(0, 10);
        return effectiveDate === dateStr;
      });
      const hasLucid = dayDreams.some(
        (item) => item.lucidityLevel === 'lucid' || item.lucidityLevel === 'semi'
      );

      days.push({
        dateStr,
        label: dayLabel,
        count: dayDreams.length,
        hasLucid,
      });
    }

    const maxCount = Math.max(...days.map((d) => d.count), 1);
    return { days, maxCount };
  }, [dreams]);

  return (
    <div className="space-y-4">
      {/* Top 4 KPI Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Dreams */}
        <div className="p-4 rounded-[2px] border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs">
          <div className="flex items-center justify-between text-[#8F8275] mb-1">
            <span className="text-xs font-medium">{t.kpiTotalDreams}</span>
            <MoonStar className="w-4 h-4 text-[#6366F1]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] tabular-nums">
              {total}
            </span>
            <span className="text-xs text-[#8F8275]">catatan</span>
          </div>
        </div>

        {/* Lucidity Rate */}
        <div className="p-4 rounded-[2px] border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs">
          <div className="flex items-center justify-between text-[#8F8275] mb-1">
            <span className="text-xs font-medium">{t.kpiLucidityRate}</span>
            <Sparkles className="w-4 h-4 text-[#6366F1]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-[#6366F1] tabular-nums">
              {lucidityRate}%
            </span>
            <span className="text-xs text-[#8F8275] tabular-nums">({lucidAwareCount} sadar)</span>
          </div>
        </div>

        {/* Nightmare Rate */}
        <div className="p-4 rounded-[2px] border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs">
          <div className="flex items-center justify-between text-[#8F8275] mb-1">
            <span className="text-xs font-medium">{t.kpiNightmareRate}</span>
            <AlertCircle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {nightmareRate}%
            </span>
            <span className="text-xs text-[#8F8275] tabular-nums">({nightmareCount} kali)</span>
          </div>
        </div>

        {/* Recurring Dreams */}
        <div className="p-4 rounded-[2px] border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs">
          <div className="flex items-center justify-between text-[#8F8275] mb-1">
            <span className="text-xs font-medium">{t.kpiRecurringCount}</span>
            <RefreshCw className="w-4 h-4 text-sky-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
              {recurringCount}
            </span>
            <span className="text-xs text-[#8F8275]">pola terulang</span>
          </div>
        </div>
      </div>

      {/* Dual Analytics Row: Lucidity Proportions & Weekly Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Lucidity Ratio Bar */}
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-[2px] border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#6366F1]" />
                <span>{t.kpiLucidityDistribution}</span>
              </span>
              <span className="text-xs font-mono text-[#8F8275] flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span>Rata-rata Rating: {lucidityStats.avgRating}</span>
              </span>
            </div>

            {/* Proportional Segment Bar */}
            <div className="h-4 w-full rounded-none bg-[#EAE2D8] dark:bg-[#28221D] overflow-hidden flex shadow-inner">
              {lucidityStats.lucidPct > 0 && (
                <div
                  style={{ width: `${lucidityStats.lucidPct}%` }}
                  className="bg-[#6366F1] h-full transition-all"
                  title={`${t.lucidityLucid}: ${lucidityStats.lucidPct}%`}
                />
              )}
              {lucidityStats.semiPct > 0 && (
                <div
                  style={{ width: `${lucidityStats.semiPct}%` }}
                  className="bg-sky-500 h-full transition-all"
                  title={`${t.luciditySemi}: ${lucidityStats.semiPct}%`}
                />
              )}
              {lucidityStats.biasaPct > 0 && (
                <div
                  style={{ width: `${lucidityStats.biasaPct}%` }}
                  className="bg-[#A09384] h-full transition-all"
                  title={`${t.lucidityBiasa}: ${lucidityStats.biasaPct}%`}
                />
              )}
            </div>
          </div>

          {/* Lucidity Legend Strip */}
          <div className="grid grid-cols-3 gap-2 pt-4 mt-2 border-t border-[#EAE2D8] dark:border-[#2E2823] text-xs">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-none bg-[#6366F1] shrink-0" />
              <div>
                <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2] tabular-nums">
                  {lucidityStats.lucidPct}% ({lucidOnlyCount})
                </div>
                <div className="text-xs text-[#8F8275] truncate">{t.lucidityLucid}</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-none bg-sky-500 shrink-0" />
              <div>
                <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2] tabular-nums">
                  {lucidityStats.semiPct}% ({semiCount})
                </div>
                <div className="text-xs text-[#8F8275] truncate">{t.luciditySemi}</div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-none bg-[#A09384] shrink-0" />
              <div>
                <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2] tabular-nums">
                  {lucidityStats.biasaPct}% ({biasaCount})
                </div>
                <div className="text-xs text-[#8F8275] truncate">{t.lucidityBiasa}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Weekly 7-Day Trend Strip */}
        <div className="lg:col-span-5 p-4 sm:p-5 rounded-[2px] border border-[#E5DDD2] dark:border-[#2D2722] bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#6366F1]" />
              <span>{t.kpiWeeklyTrend}</span>
            </span>
            <span className="text-xs font-mono text-[#8F8275]">7 Hari</span>
          </div>

          {/* Bar Chart Visual */}
          <div className="grid grid-cols-7 gap-2 items-end h-24 pt-4">
            {weeklyTrend.days.map((day) => {
              const heightPct = Math.max((day.count / weeklyTrend.maxCount) * 100, 10);
              return (
                <div key={day.dateStr} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-xs font-mono tabular-nums text-[#8F8275]">
                    {day.count > 0 ? day.count : ''}
                  </span>
                  <div
                    style={{ height: `${day.count > 0 ? heightPct : 6}%` }}
                    className={`w-full max-w-[28px] rounded-none transition-all ${
                      day.count > 0
                        ? day.hasLucid
                          ? 'bg-[#6366F1]'
                          : 'bg-[#818CF8]'
                        : 'bg-[#EAE2D8] dark:bg-[#28221D]'
                    }`}
                    title={`${day.dateStr}: ${day.count} mimpi`}
                  />
                  <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="text-xs text-[#8F8275] pt-2 border-t border-[#EAE2D8] dark:border-[#2E2823] mt-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-none bg-[#6366F1]" />
              <span>Lucid / Semi</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-none bg-[#818CF8]" />
              <span>Mimpi Biasa</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
