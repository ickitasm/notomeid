/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { MoonStar, Star, Sparkles, AlertCircle, RefreshCw, Eye } from 'lucide-react';
import { DreamLog, DreamLucidityLevel } from '../../types';
import { translations, Language } from '../../lib/translations';
import { CloudSyncResult } from '../../hooks/useStorage';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

interface DreamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dream: Omit<DreamLog, 'id' | 'createdAt' | 'updatedAt'>) => Promise<CloudSyncResult<DreamLog> | void> | void;
  initialDream?: DreamLog | null;
  language: Language;
}

export const DreamModal: React.FC<DreamModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialDream,
  language,
}) => {
  const t = translations[language].dreams;

  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [dreamDate, setDreamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rating, setRating] = useState<number | string>(0);
  const [clarityLevel, setClarityLevel] = useState<number>(4);
  const [lucidityLevel, setLucidityLevel] = useState<DreamLucidityLevel>('biasa');
  const [isRecurring, setIsRecurring] = useState(false);
  const [isNightmare, setIsNightmare] = useState(false);
  const [tagsInput, setTagsInput] = useState('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setIsSaving(false);
    setSaveError(null);
    if (initialDream) {
      setTitle(initialDream.title || '');
      setStory(initialDream.story || '');
      setDreamDate(initialDream.dreamDate || '');
      setRating(typeof initialDream.rating === 'number' ? initialDream.rating : 0);
      setClarityLevel(initialDream.clarityLevel || 3);
      setLucidityLevel(initialDream.lucidityLevel || 'biasa');
      setIsRecurring(Boolean(initialDream.isRecurring));
      setIsNightmare(Boolean(initialDream.isNightmare));
      setTagsInput((initialDream.tags || []).join(', '));
      setPrivateNotes(initialDream.privateNotes || '');
    } else {
      setTitle('');
      setStory('');
      setDreamDate(new Date().toISOString().slice(0, 10));
      setRating(0);
      setClarityLevel(4);
      setLucidityLevel('biasa');
      setIsRecurring(false);
      setIsNightmare(false);
      setTagsInput('');
      setPrivateNotes('');
    }
  }, [initialDream, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!title.trim() && !story.trim()) || isSaving) return;

    const parsedTags = tagsInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const parsedRating =
      rating === '' ? 0 : Math.min(10, Math.max(0, Number(rating)));

    setSaveError(null);
    setIsSaving(true);
    try {
      const result = await onSave({
        title: title.trim() || 'Mimpi Tanpa Judul',
        story: story.trim(),
        dreamDate: dreamDate.trim() || undefined,
        rating: Number.isFinite(parsedRating) ? parsedRating : 0,
        clarityLevel: Math.min(5, Math.max(1, clarityLevel)),
        lucidityLevel,
        isRecurring,
        isNightmare,
        tags: parsedTags,
        privateNotes: privateNotes.trim() || undefined,
      });

      if (result && typeof result === 'object' && 'success' in result && result.success === false) {
        setSaveError(result.error || 'Gagal menyimpan catatan mimpi ke cloud.');
        return;
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const lucidityOptions: {
    id: DreamLucidityLevel;
    label: string;
    desc: string;
  }[] = [
    { id: 'biasa', label: t.lucidityBiasa, desc: 'Alur alami' },
    { id: 'semi', label: t.luciditySemi, desc: 'Sadar sebagian' },
    { id: 'lucid', label: t.lucidityLucid, desc: 'Sadar penuh' },
  ];

  return (
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      onSubmit={handleSubmit}
      maxWidthClass="md:max-w-2xl"
      title={initialDream ? t.modalTitleEdit : t.modalTitleAdd}
      icon={
        <div className="w-8 h-8 rounded-[2px] bg-[#6366F1]/15 text-[#6366F1] flex items-center justify-center">
          <MoonStar className="w-4 h-4" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[2px] text-xs sm:text-sm font-medium text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {t.modalCancel}
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 py-2 rounded-[2px] text-xs sm:text-sm font-semibold bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-60 text-white shadow-xs active:scale-95 transition-all cursor-pointer"
          >
            {isSaving ? 'Menyimpan...' : t.modalSave}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-sm">
        {saveError && (
          <div className="p-3 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 flex items-start gap-2.5 text-xs sm:text-sm">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-semibold">Gagal menyimpan ke cloud</div>
              <div className="mt-0.5 break-words opacity-90">{saveError}</div>
            </div>
          </div>
        )}

        {/* Dream Title */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
            {t.modalDreamTitle} <span className="text-[#6366F1]">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t.modalDreamTitlePlaceholder}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30 font-medium"
          />
        </div>

        {/* Dream Date (nullable) & Rating (0-10) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184]">
                {t.modalDate}
              </label>
              {dreamDate && (
                <button
                  type="button"
                  onClick={() => setDreamDate('')}
                  className="text-xs font-medium text-[#8F8275] hover:text-[#6366F1] cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>
            <input
              type="date"
              value={dreamDate}
              onChange={(e) => setDreamDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
              {t.modalRating}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="10"
                step="0.5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] font-mono focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30"
              />
              <Star className="w-5 h-5 text-amber-500 fill-amber-500 shrink-0" />
            </div>
          </div>
        </div>

        {/* Dream Story */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
            {t.modalStory} <span className="text-[#6366F1]">*</span>
          </label>
          <textarea
            rows={4}
            required
            value={story}
            onChange={(e) => setStory(e.target.value)}
            placeholder={t.modalStoryPlaceholder}
            className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30 leading-relaxed font-sans"
          />
        </div>

        {/* Clarity (1-5) & Lucidity Level ('biasa' | 'semi' | 'lucid') */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#332C26] bg-[#FAF7F2]/60 dark:bg-[#14110F]/60">
          {/* Visual Clarity */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#6366F1]" />
                <span>{t.modalClarity}</span>
              </span>
              <span className="text-xs font-mono font-bold text-[#6366F1] tabular-nums">
                {clarityLevel} / 5
              </span>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setClarityLevel(star)}
                  className="p-1 text-amber-500 hover:scale-110 transition-transform cursor-pointer"
                  aria-label={`${star} bintang kejelasan`}
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= clarityLevel
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-[#D0C4B4] dark:text-[#453D35]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Lucidity Level */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#6366F1]" />
                <span>{t.modalLucidity}</span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {lucidityOptions.map((opt) => {
                const isSelected = lucidityLevel === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLucidityLevel(opt.id)}
                    className={`min-h-[44px] px-2 py-1.5 rounded-[2px] border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#6366F1] bg-[#6366F1]/15 text-[#6366F1] font-semibold ring-1 ring-[#6366F1]/40'
                        : 'border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#6F645A] dark:text-[#A89C90] hover:bg-[#F4ECE3] dark:hover:bg-[#201B17]'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight">{opt.label}</div>
                    <div className="text-[10px] opacity-75 leading-tight mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Checkboxes: Recurring & Nightmare */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="min-h-[44px] flex items-center gap-2.5 p-2.5 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] cursor-pointer hover:border-[#6366F1]/50 transition-colors">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="rounded-[2px] text-[#6366F1] focus:ring-[#6366F1] w-4 h-4"
            />
            <RefreshCw className={`w-4 h-4 ${isRecurring ? 'text-[#6366F1]' : 'text-[#7B6F63]'}`} />
            <span className="text-xs sm:text-sm font-medium text-[#2B241E] dark:text-[#EFE9E2] select-none">
              {t.modalIsRecurring}
            </span>
          </label>

          <label className="min-h-[44px] flex items-center gap-2.5 p-2.5 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] cursor-pointer hover:border-rose-500/50 transition-colors">
            <input
              type="checkbox"
              checked={isNightmare}
              onChange={(e) => setIsNightmare(e.target.checked)}
              className="rounded-[2px] text-rose-600 focus:ring-rose-500 w-4 h-4"
            />
            <AlertCircle className={`w-4 h-4 ${isNightmare ? 'text-rose-600' : 'text-[#7B6F63]'}`} />
            <span className="text-xs sm:text-sm font-medium text-[#2B241E] dark:text-[#EFE9E2] select-none">
              {t.modalIsNightmare}
            </span>
          </label>
        </div>

        {/* Tags */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
            {t.modalTags}
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="Terbang, Laut, Surealis, Lucid"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30"
          />
        </div>

        {/* Private Notes */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
            {t.modalPrivateNotes}
          </label>
          <textarea
            rows={2}
            value={privateNotes}
            onChange={(e) => setPrivateNotes(e.target.value)}
            placeholder={t.modalPrivateNotesPlaceholder}
            className="w-full px-3.5 py-2 rounded-[2px] border border-[#DED4C7] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#14110F] text-[#2B241E] dark:text-[#EFE9E2] placeholder-[#A09384] focus:outline-hidden focus:ring-2 focus:ring-[#6366F1]/30 font-sans"
          />
        </div>
      </div>
    </AdaptiveModalShell>
  );
};
