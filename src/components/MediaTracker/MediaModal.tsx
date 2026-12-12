/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Film, Tv, Star, AlertCircle } from 'lucide-react';
import { MediaItem, MediaType, MediaStatus } from '../../types';
import { CloudSyncResult } from '../../hooks/useStorage';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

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

export const MediaModal: React.FC<MediaModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialItem,
}) => {
  const [title, setTitle] = useState(initialItem?.title || '');
  const [type, setType] = useState<MediaType>(initialItem?.type || 'series');
  const [status, setStatus] = useState<MediaStatus>(initialItem?.status || 'watching');
  const [rating, setRating] = useState<number | string>(initialItem?.rating ?? 8.5);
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

  // Synchronize state when initialItem or isOpen changes
  useEffect(() => {
    setIsSaving(false);
    setSaveError(null);
    if (initialItem) {
      setTitle(initialItem.title || '');
      setType(initialItem.type || 'series');
      setStatus(initialItem.status || 'watching');
      setRating(typeof initialItem.rating === 'number' ? initialItem.rating : 8.5);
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
      setRating(8.5);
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

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isSaving) return;

    const parsedRating = rating === '' ? 8.5 : Math.min(10, Math.max(0, Number(rating)));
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
        rating: isNaN(parsedRating) ? 8.5 : parsedRating,
        releaseDate: releaseDate.trim() || undefined,
        scheduledWatchDate: scheduledWatchDate.trim() || undefined,
        posterUrl: posterUrl.trim() || undefined,
        genres: selectedGenres,
        notes: notes.trim() || undefined,
        seriesDetails:
          type === 'series'
            ? {
                totalSeasons: isNaN(parsedTotalSeasons) ? 1 : parsedTotalSeasons,
                totalEpisodes: isNaN(parsedTotalEpisodes) ? 1 : parsedTotalEpisodes,
                currentSeason: isNaN(parsedCurrentSeason) ? 1 : parsedCurrentSeason,
                currentEpisode: isNaN(parsedCurrentEpisode) ? 0 : parsedCurrentEpisode,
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
    <AdaptiveModalShell
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      onSubmit={handleSubmit}
      maxWidthClass="md:max-w-2xl"
      title={initialItem ? 'Edit Entri Media' : 'Tambah Film atau Serial TV'}
      subtitle="Pantau progres episode, tanggal rilis, dan jadwal menonton."
      icon={
        <div className="w-8 h-8 rounded-[2px] bg-[#C85A32]/15 text-[#C85A32] flex items-center justify-center">
          {type === 'series' ? <Tv className="w-4 h-4" /> : <Film className="w-4 h-4" />}
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-medium hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] disabled:opacity-50 transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] text-white text-xs sm:text-sm font-semibold hover:bg-[#B34B25] disabled:opacity-60 active:scale-95 transition-all cursor-pointer"
          >
            {isSaving ? 'Menyimpan...' : initialItem ? 'Perbarui Entri' : 'Simpan ke Koleksi'}
          </button>
        </div>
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
              className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-[2px] border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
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
              className={`min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-[2px] border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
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

        {/* Status & Rating */}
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
              Rating (1 - 10)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max="10"
                step="0.1"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] font-mono tabular-nums text-sm focus:outline-hidden focus:border-[#C85A32]"
              />
              <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
            </div>
          </div>
        </div>

        {/* Series Specifics */}
        {type === 'series' && (
          <div className="p-3.5 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#14110F] space-y-3">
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
                  className="w-full mt-1 min-h-[40px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <span className="text-xs text-[#7B6F63]">Episode Saat Ini</span>
                <input
                  type="number"
                  min="0"
                  value={currentEpisode}
                  onChange={(e) => setCurrentEpisode(e.target.value)}
                  className="w-full mt-1 min-h-[40px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <span className="text-xs text-[#7B6F63]">Total Musim</span>
                <input
                  type="number"
                  min="1"
                  value={totalSeasons}
                  onChange={(e) => setTotalSeasons(e.target.value)}
                  className="w-full mt-1 min-h-[40px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
              <div>
                <span className="text-xs text-[#7B6F63]">Total Episode</span>
                <input
                  type="number"
                  min="1"
                  value={totalEpisodes}
                  onChange={(e) => setTotalEpisodes(e.target.value)}
                  className="w-full mt-1 min-h-[40px] px-2.5 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] font-mono tabular-nums text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block font-medium mb-1.5 text-[#594E44] dark:text-[#C5B8AA]">
              Tanggal Rilis / Tayang Perdana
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
              Jadwal Nonton (untuk Kalender)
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
                  className={`min-h-[34px] px-3 py-1 rounded-[2px] text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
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
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm focus:outline-hidden focus:border-[#C85A32]"
          />
        </div>
      </div>
    </AdaptiveModalShell>
  );
};
