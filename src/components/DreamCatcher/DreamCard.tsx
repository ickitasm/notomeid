/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Star, RefreshCw, AlertCircle, Edit3, Trash2, Sparkles, MoonStar, ChevronDown, ChevronUp } from 'lucide-react';
import { DreamLog, DreamLucidityLevel } from '../../types';
import { translations, Language } from '../../lib/translations';

interface DreamCardProps {
  dream: DreamLog;
  onEdit: (dream: DreamLog) => void;
  onDelete: (dream: DreamLog) => void;
  language: Language;
}

const LUCIDITY_CONFIG: Record<
  DreamLucidityLevel,
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  biasa: {
    label: 'Biasa',
    icon: MoonStar,
    color: 'text-[#6F645A] dark:text-[#A89C90] bg-[#EFE8DD]/70 dark:bg-[#28221D] border-[#DED4C7] dark:border-[#3A332C]',
  },
  semi: {
    label: 'Semi-Lucid',
    icon: Sparkles,
    color: 'text-sky-600 dark:text-sky-300 bg-sky-500/10 border-sky-300 dark:border-sky-900/50',
  },
  lucid: {
    label: 'Lucid',
    icon: Sparkles,
    color: 'text-[#6366F1] dark:text-indigo-300 bg-[#6366F1]/10 border-[#6366F1]/40 dark:border-[#6366F1]/40',
  },
};

export const DreamCard: React.FC<DreamCardProps> = ({
  dream,
  onEdit,
  onDelete,
  language,
}) => {
  const t = translations[language].dreams;
  const [showPrivateNotes, setShowPrivateNotes] = useState(false);

  const lucidityInfo = LUCIDITY_CONFIG[dream.lucidityLevel] || LUCIDITY_CONFIG.biasa;
  const LucidityIcon = lucidityInfo.icon;

  const formattedDate = dream.dreamDate
    ? new Date(`${dream.dreamDate}T00:00:00`).toLocaleDateString('id-ID', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Tanggal belum dicatat';

  return (
    <div
      className={`group relative flex flex-col justify-between p-6 sm:p-7 rounded-[2px] border transition-all duration-200 bg-[#FFFDF9] dark:bg-[#1C1815] shadow-xs ${
        dream.isNightmare
          ? 'border-rose-300/70 dark:border-rose-900/50'
          : dream.lucidityLevel === 'lucid'
          ? 'border-[#6366F1]/40 dark:border-[#6366F1]/30'
          : 'border-[#E5DDD2] dark:border-[#2D2722] hover:border-[#D0C4B4] dark:hover:border-[#3E3630]'
      }`}
    >
      <div>
        {/* Top Header Strip */}
        <div className="flex items-center justify-between gap-2.5 mb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Lucidity Badge */}
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[2px] border text-xs font-semibold ${lucidityInfo.color}`}
            >
              <LucidityIcon className="w-3.5 h-3.5" />
              <span>{lucidityInfo.label}</span>
            </span>

            {/* Recurring Tag */}
            {dream.isRecurring && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[2px] border border-sky-300 dark:border-sky-900/50 bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-semibold">
                <RefreshCw className="w-3 h-3" />
                <span>{t.recurringBadge}</span>
              </span>
            )}

            {/* Nightmare Tag */}
            {dream.isNightmare && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[2px] border border-rose-300 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                <AlertCircle className="w-3 h-3" />
                <span>{t.nightmareBadge}</span>
              </span>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(dream)}
              className="p-2 rounded-[2px] text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
              title="Edit"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(dream)}
              className="p-2 rounded-[2px] text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              title="Hapus"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Date and Rating */}
        <div className="text-xs font-mono text-[#8F8275] mb-2.5 flex items-center justify-between gap-2">
          <span className="tabular-nums">{formattedDate}</span>
          {dream.rating > 0 && (
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
              <span>{dream.rating}/10</span>
            </span>
          )}
        </div>

        {/* Dream Title */}
        <h4 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] leading-snug tracking-tight mb-2.5">
          {dream.title}
        </h4>

        {/* Dream Narrative */}
        <p className="text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] leading-relaxed whitespace-pre-line font-sans line-clamp-5">
          {dream.story}
        </p>

        {/* Tags metadata strip */}
        {dream.tags && dream.tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3.5 border-t border-[#EAE2D8]/80 dark:border-[#28221D]">
            {dream.tags.map((tag, idx) => (
              <span
                key={`${tag}-${idx}`}
                className="text-xs text-[#7B6F63] dark:text-[#9F9184] font-medium"
              >
                #{tag}
                {idx < dream.tags.length - 1 && <span className="text-[#A09384] ml-2">·</span>}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Footer Metrics: Lucidity & Clarity */}
      <div className="mt-4 pt-3 border-t border-[#EAE2D8] dark:border-[#2E2823] space-y-2">
        <div className="flex items-center justify-between text-xs">
          {/* Lucidity Level */}
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#6366F1]" />
            <span className="text-[#7B6F63] dark:text-[#9F9184] font-medium">Kesadaran:</span>
            <span className="font-mono font-bold text-[#6366F1]">
              {lucidityInfo.label}
            </span>
          </div>

          {/* Clarity Stars */}
          <div className="flex items-center gap-1" title={`${dream.clarityLevel}/5 Kejernihan Visual`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-3.5 h-3.5 ${
                  star <= dream.clarityLevel
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-[#D0C4B4] dark:text-[#453D35]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Private Notes Toggle */}
        {dream.privateNotes && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowPrivateNotes((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#6366F1] hover:text-[#4F46E5] transition-colors cursor-pointer"
            >
              <span>Catatan Pribadi</span>
              {showPrivateNotes ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showPrivateNotes && (
              <p className="mt-1.5 text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] bg-[#FAF7F2] dark:bg-[#14110F] p-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#332C26] leading-relaxed italic">
                "{dream.privateNotes}"
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
