/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Film, Tv, Star, AlertCircle } from 'lucide-react';
import { MediaItem, MediaType, MediaStatus } from '../../types';
import { CloudSyncResult } from '../../hooks/useStorage';
import { FullPageFormShell } from '../Common/FullPageFormShell';

interface MediaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: Omit<MediaItem, 'id' | 'updatedAt'>) => Promise<CloudSyncResult<MediaItem> | void> | void;
  initialItem?: MediaItem | null;
}

const AVAILABLE_GENRES = [
  'Sci-Fi', 'Drama', 'Thriller', 'Action', 'Comedy', 'Adventure',
  'Crime', 'Mystery', 'Animation', 'Horror', 'Documentary', 'Fantasy'
];

function toRatingDigits(ratingVal?: number): string {
  if (typeof ratingVal !== 'number' || Number.isNaN(ratingVal)) return '85';
  const clamped = Math.min(10, Math.max(0, ratingVal));
  return String(Math.round(clamped * 10));
}

export const MediaModal: React.FC<MediaModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialItem,
}) => {
  const [title, setTitle] = useState(initialItem?.title || '');
  const [type, setType] = useState<MediaType>(initialItem?.type || 'series');
  const [status, setStatus] = useState<MediaStatus>(initialItem?.status || 'watching');
  const [ratingDigits, setRatingDigits] = useState<string>(toRatingDigits(initialItem?.rating ?? 8.5));
  const [releaseDate, setReleaseDate] = useState(initialItem?.releaseDate || '');
  const [scheduledWatchDate, setScheduledWatchDate] = useState(initialItem?.scheduledWatchDate || '');
  const [posterUrl, setPosterUrl] = useState(initialItem?.posterUrl || '');
  const [notes, setNotes] = useState(initialItem?.notes || '');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(initialItem?.genres || ['Sci-Fi', 'Drama']);

  // Series details
  const [totalSeasons, setTotalSeasons] = useState<number | string>(initialItem?.seriesDetails?.totalSeasons ?? 1);
  const [totalEpisodes, setTotalEpisodes] = useState<number | string>(initialItem?.seriesDetails?.totalEpisodes ?? 10);
  const [currentSeason, setCurrentSeason] = useState<number | string>(initialItem?.seriesDetails?.currentSeason ?? 1);
  const [currentEpisode, setCurrentEpisode] = useState<number | string>(initialItem?.seriesDetails?.currentEpisode ?? 1);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setIsSaving(false);
    setSaveError(null);
    if (initialItem) {
      setTitle(initialItem.title || '');
      setType(initialItem.type || 'series');
      setStatus(initialItem.status || 'watching');
      setRatingDigits(toRatingDigits(typeof initialItem.rating === 'number' ? initialItem.rating : 8.5));
      setReleaseDate(initialItem.releaseDate || '');
      setScheduledWatchDate(initialItem.scheduledWatchDate || '');
      setPosterUrl(initialItem.posterUrl || '');
      setNotes(initialItem.notes || '');
      setSelectedGenres(initialItem.genres && initialItem.genres.length > 0 ? initialItem.genres : ['Sci-Fi', 'Drama']);
      setTotalSeasons(initialItem.seriesDetails?.totalSeasons ?? 1);
      setTotalEpisodes(initialItem.seriesDetails?.totalEpisodes ?? 10);
      setCurrentSeason(initialItem.seriesDetails?.currentSeason ?? 1);
      setCurrentEpisode(initialItem.seriesDetails?.currentEpisode ?? 1);
    } else {
      setTitle('');
      setType('series');
      setStatus('watching');
      setRatingDigits('85');
      setReleaseDate('');
      setScheduledWatchDate('');
      setPosterUrl('');
      setNotes('');
      setSelectedGenres(['Sci-Fi', 'Drama']);
      setTotalSeasons(1);
      setTotalEpisodes(10);
      setCurrentSeason(1);
      setCurrentEpisode(1);
    }
  }, [initialItem, isOpen]);

  if (!isOpen) return null;

  const handleRatingChange = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      setRatingDigits('');
      return;
    }

    // Handle pasted decimal (e.g. "8.5" or "8,5")
    if (/^\d{1,2}[.,]\d+$/.test(trimmed)) {
      const normalized = parseFloat(trimmed.replace(',', '.'));
      if (!Number.isNaN(normalized)) {
        const clampedTen = Math.min(10, Math.max(0, normalized));
        setRatingDigits(String(Math.round(clampedTen * 10)));
        return;
      }
    }

    // Always divide live by 10 from typed digits (85 -> 8.5, 80 -> 8.0, 100 -> 10.0)
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (!digitsOnly) {
      setRatingDigits('');
      return;
    }
    const parsedInt = parseInt(digitsOnly, 10);
    const clampedInt = Math.min(100, Math.max(0, parsedInt));
    setRatingDigits(String(clampedInt));
  };

  const numericRating =
    ratingDigits === '' ? 0 : Math.min(10, Math.max(0, Number(ratingDigits) / 10));

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSaving) return;

    const parsedRating = ratingDigits === '' ? 0 : Math.min(10, Math.max(0, Number(ratingDigits) / 10));
    const parsedTotalSeasons = totalSeasons === '' ? 1 : Math.max(1, Number(totalSeasons));
    const parsedTotalEpisodes = totalEpisodes === '' ? 1 : Math.max(1, Number(totalEpisodes));
    const parsedCurrentSeason = currentSeason === '' ? 1 : Math.max(1, Number(currentSeason));
    const parsedCurrentEpisode = currentEpisode === '' ? 0 : Math.max(0, Number(currentEpisode));

    setSaveError(null);
    setIsSaving(true);
    try {
      const result = await onSave({
        title: title.trim(),
        type,
        status,
        rating: Number.isNaN(parsedRating) ? 8.5 : Number(parsedRating.toFixed(1)),
        releaseDate: releaseDate.trim() || undefined,
        scheduledWatchDate: scheduledWatchDate.trim() || undefined,
        posterUrl: posterUrl.trim() || undefined,
        genres: selectedGenres,
        notes: notes.trim() || undefined,
        seriesDetails:
          type === 'series'
            ? {
                totalSeasons: Number.isNaN(parsedTotalSeasons) ? 1 : parsedTotalSeasons,
                totalEpisodes: Number.isNaN(parsedTotalEpisodes) ? 1 : parsedTotalEpisodes,
                currentSeason: Number.isNaN(parsedCurrentSeason) ? 1 : parsedCurrentSeason,
                currentEpisode: Number.isNaN(parsedCurrentEpisode) ? 0 : parsedCurrentEpisode,
              }
            : undefined,
      });

      if (result && typeof result === 'object' && 'success' in result && result.success === false) {
        setSaveError(result.error || 'Gagal menyimpan data ke cloud.');
        return;
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <FullPageFormShell
      title={initialItem ? 'Edit Entri Media' : 'Tambah Film atau Serial TV'}
      subtitle="Pantau progres episode, tanggal rilis, dan jadwal menonton."
      icon={
        <div className="w-9 h-9 rounded-[2px] bg-[#C85A32]/15 text-[#C85A32] flex items-center justify-center">
          {type === 'series' ? <Tv className="w-4.5 h-4.5" /> : <Film className="w-4.5 h-4.5" />}
        </div>
      }
      onBack={() => {
        if (!isSaving) onClose();
      }}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-sm font-medium hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] disabled:opacity-50 transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] text-white text-sm font-semibold hover:bg-[#B34B25] disabled:opacity-60 active:scale-95 transition-all cursor-pointer"
          >
            {isSaving ? 'Menyimpan...' : initialItem ? 'Perbarui Entri' : 'Simpan ke Koleksi'}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        {saveError && (
          <div className="p-3 rounded-[2px] border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 flex items-start gap-2.5 text-xs sm:text-sm">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-semibold">Gagal menyimpan ke cloud</div>
              <div className="mt-0.5 break-words opacity-90">{saveError}</div>
            </div>
          </div>
        )}

        {/* Type Selector */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Tipe Media
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setType('series')}
              className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-[2px] border text-sm font-medium transition-colors cursor-pointer ${
                type === 'series'
                  ? 'border-[#C85A32] bg-[#C85A32]/10 text-[#C85A32] font-semibold'
                  : 'border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
              }`}
            >
              <Tv className="w-4 h-4" />
              <span>Serial TV & Episode</span>
            </button>
            <button
              type="button"
              onClick={() => setType('movie')}
              className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-[2px] border text-sm font-medium transition-colors cursor-pointer ${
                type === 'movie'
                  ? 'border-[#C85A32] bg-[#C85A32]/10 text-[#C85A32] font-semibold'
                  : 'border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Film Lepas</span>
            </button>
          </div>
        </div>

        {/* Title */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Judul <span className="text-[#C85A32]">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C85A32]"
          />
        </div>

        {/* Status & Live Auto-Decimal Rating */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Status Tontonan
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as MediaStatus)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C85A32]"
            >
              <option value="watching">Sedang Ditonton</option>
              <option value="watchlist">Daftar Tonton</option>
              <option value="completed">Selesai</option>
              <option value="dropped">Ditunda / Berhenti</option>
            </select>
          </div>

          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Rating (0 - 10)
            </label>
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label="Rating (ketik 0-100, otomatis dibagi 10)"
                value={ratingDigits}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => handleRatingChange(e.target.value)}
                placeholder="85"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono tabular-nums text-sm focus:outline-hidden focus:border-[#C85A32]"
              />
              <div className="min-h-[44px] px-3 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] inline-flex items-center gap-1.5 font-mono tabular-nums text-sm font-bold text-amber-600 dark:text-amber-400 shrink-0 whitespace-nowrap">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
                <span>{numericRating.toFixed(1)}</span>
              </div>
            </div>
            <p className="mt-1 text-xs text-[#7B6F63] dark:text-[#9F9184]">
              Ketik angka 0–100 (misal 85 → 8.5, 80 → 8.0, 100 → 10.0)
            </p>
          </div>
        </div>

        {/* Series Specifics */}
        {type === 'series' && (
          <div className="p-3.5 sm:p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#14110F] space-y-3">
            <div className="font-bold text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA]">
              Progres Episode
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <span className="text-xs text-[#7B6F63]">Musim Saat Ini</span>
                <input
                  type="number"
                  min="1"
                  value={currentSeason}
                  onChange={(e) => setCurrentSeason(e.target.value)}
                  className="w-full mt-1 min-h-[44px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <span className="text-xs text-[#7B6F63]">Episode Saat Ini</span>
                <input
                  type="number"
                  min="0"
                  value={currentEpisode}
                  onChange={(e) => setCurrentEpisode(e.target.value)}
                  className="w-full mt-1 min-h-[44px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <span className="text-xs text-[#7B6F63]">Total Musim</span>
                <input
                  type="number"
                  min="1"
                  value={totalSeasons}
                  onChange={(e) => setTotalSeasons(e.target.value)}
                  className="w-full mt-1 min-h-[44px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <span className="text-xs text-[#7B6F63]">Total Episode</span>
                <input
                  type="number"
                  min="1"
                  value={totalEpisodes}
                  onChange={(e) => setTotalEpisodes(e.target.value)}
                  className="w-full mt-1 min-h-[44px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Tanggal Rilis
            </label>
            <input
              type="date"
              value={releaseDate}
              onChange={(e) => setReleaseDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono text-sm focus:outline-hidden focus:border-[#C85A32]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Jadwal Nonton
            </label>
            <input
              type="date"
              value={scheduledWatchDate}
              onChange={(e) => setScheduledWatchDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono text-sm focus:outline-hidden focus:border-[#C85A32]"
            />
          </div>
        </div>

        {/* Genres */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Genre
          </label>
          <div className="flex flex-wrap gap-1.5">
            {AVAILABLE_GENRES.map((g) => {
              const isSelected = selectedGenres.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleGenre(g)}
                  className={`min-h-[38px] px-3 py-1 rounded-[2px] text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#C85A32] text-white'
                      : 'border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-[#594E44] dark:text-[#C5B8AA] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C]'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>

        {/* Poster Image URL */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            URL Gambar Poster (opsional)
          </label>
          <input
            type="url"
            value={posterUrl}
            onChange={(e) => setPosterUrl(e.target.value)}
            placeholder="https://..."
            className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C85A32]"
          />
        </div>

        {/* Personal Notes */}
        <div>
          <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
            Kesan & Catatan Pribadi
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C85A32]"
          />
        </div>
      </div>
    </FullPageFormShell>
  );
};
