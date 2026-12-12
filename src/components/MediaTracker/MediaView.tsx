/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Film,
  Tv,
  Search,
  Star,
  Clock,
  Calendar as CalendarIcon,
  ChevronDown,
  Play,
  Edit2,
  Trash2,
  BarChart3,
} from 'lucide-react';
import { MediaItem, MediaType, MediaStatus } from '../../types';
import { MiniCalendar, CalendarHighlight } from '../MiniCalendar';
import { MediaModal } from './MediaModal';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';
import { translations, Language } from '../../lib/translations';
import { CloudSyncResult } from '../../hooks/useStorage';

interface MediaViewProps {
  mediaItems: MediaItem[];
  onAddItem: (item: Omit<MediaItem, 'id' | 'updatedAt'>) => Promise<CloudSyncResult<MediaItem> | void> | void;
  onUpdateItem: (id: string, updates: Partial<MediaItem>) => Promise<CloudSyncResult<MediaItem> | void> | void;
  onDeleteItem: (id: string) => Promise<CloudSyncResult | void> | void;
  onIncrementEpisode: (id: string) => Promise<CloudSyncResult | void> | void;
  onDecrementEpisode?: (id: string) => Promise<CloudSyncResult | void> | void;
  language?: Language;
}

export const MediaView: React.FC<MediaViewProps> = ({
  mediaItems,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onIncrementEpisode,
  onDecrementEpisode,
  language = 'id',
}) => {
  const t = translations[language].media;
  const [selectedType, setSelectedType] = useState<MediaType | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<MediaStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<MediaItem | null>(null);
  const [isKpiOpen, setIsKpiOpen] = useState(false);

  // Quick duration tracker state
  const [durationItem, setDurationItem] = useState<MediaItem | null>(null);
  const [durHours, setDurHours] = useState<number | string>('');
  const [durMinutes, setDurMinutes] = useState<number | string>('');
  const [durSeconds, setDurSeconds] = useState<number | string>('');
  const [isSavingDuration, setIsSavingDuration] = useState(false);

  const handleOpenDuration = (item: MediaItem) => {
    setDurationItem(item);
    setDurHours(item.durationNotes?.hours !== undefined ? item.durationNotes.hours : '');
    setDurMinutes(item.durationNotes?.minutes !== undefined ? item.durationNotes.minutes : '');
    setDurSeconds(item.durationNotes?.seconds !== undefined ? item.durationNotes.seconds : '');
  };

  const handleSaveDuration = async () => {
    if (!durationItem || isSavingDuration) return;
    setIsSavingDuration(true);
    try {
      const h = Math.max(0, parseInt(String(durHours), 10) || 0);
      const m = Math.min(59, Math.max(0, parseInt(String(durMinutes), 10) || 0));
      const s = Math.min(59, Math.max(0, parseInt(String(durSeconds), 10) || 0));
      const res = await onUpdateItem(durationItem.id, {
        durationNotes: (h > 0 || m > 0 || s > 0) ? { hours: h, minutes: m, seconds: s } : undefined,
      });
      if (!res || typeof res !== 'object' || !('success' in res) || res.success !== false) {
        setDurationItem(null);
      }
    } finally {
      setIsSavingDuration(false);
    }
  };

  const handleClearDuration = async () => {
    if (!durationItem || isSavingDuration) return;
    setIsSavingDuration(true);
    try {
      const res = await onUpdateItem(durationItem.id, { durationNotes: undefined });
      if (!res || typeof res !== 'object' || !('success' in res) || res.success !== false) {
        setDurationItem(null);
      }
    } finally {
      setIsSavingDuration(false);
    }
  };

  const formatDuration = (d?: { hours: number; minutes: number; seconds: number }) => {
    if (!d || (d.hours === 0 && d.minutes === 0 && d.seconds === 0)) return null;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.hours)}:${pad(d.minutes)}:${pad(d.seconds)}`;
  };

  // Compute stats
  const stats = useMemo(() => {
    const total = mediaItems.length;
    const watching = mediaItems.filter((m) => m.status === 'watching').length;
    const completed = mediaItems.filter((m) => m.status === 'completed').length;
    const totalEpisodes = mediaItems.reduce((acc, m) => {
      if (m.type === 'series' && m.seriesDetails) {
        return acc + m.seriesDetails.currentEpisode;
      }
      return acc;
    }, 0);
    return { total, watching, completed, totalEpisodes };
  }, [mediaItems]);

  // Mini-calendar highlights
  const calendarHighlights = useMemo(() => {
    const map: Record<string, CalendarHighlight> = {};
    mediaItems.forEach((item) => {
      if (item.scheduledWatchDate) {
        map[item.scheduledWatchDate] = {
          color: '#C85A32',
          label: `Watch: ${item.title}`,
        };
      } else if (item.releaseDate) {
        map[item.releaseDate] = {
          color: '#D9822B',
          label: `Release: ${item.title}`,
        };
      }
    });
    return map;
  }, [mediaItems]);

  // Filtered list
  const filteredItems = useMemo(() => {
    return mediaItems.filter((item) => {
      if (selectedType !== 'all' && item.type !== selectedType) return false;
      if (selectedStatus !== 'all' && item.status !== selectedStatus) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchGenre = item.genres.some((g) => g.toLowerCase().includes(q));
        const matchNotes = item.notes?.toLowerCase().includes(q);
        if (!matchTitle && !matchGenre && !matchNotes) return false;
      }
      return true;
    });
  }, [mediaItems, selectedType, selectedStatus, searchQuery]);

  // Items scheduled for selected calendar date
  const dateScheduledItems = useMemo(() => {
    return mediaItems.filter(
      (m) => m.scheduledWatchDate === selectedDate || m.releaseDate === selectedDate
    );
  }, [mediaItems, selectedDate]);

  const handleEdit = (item: MediaItem) => {
    setEditingItem(item);
    setIsModalOpen(true);
  };

  const handleSaveModal = async (itemData: Omit<MediaItem, 'id' | 'updatedAt'>) => {
    const res = editingItem
      ? await onUpdateItem(editingItem.id, itemData)
      : await onAddItem(itemData);
    if (!res || typeof res !== 'object' || !('success' in res) || res.success !== false) {
      setEditingItem(null);
    }
    return res;
  };

  return (
    <div className="space-y-6 pb-36 md:pb-24">
      {isModalOpen ? (
        <MediaModal
          key={editingItem ? editingItem.id : 'new-media'}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingItem(null);
          }}
          onSave={handleSaveModal}
          initialItem={editingItem}
        />
      ) : (
        <>
          {/* Main Content Area: Full-Width Toolbar + Collapsible Calendar Panel + 1-4 Col Grid */}
          <div className="space-y-6">
            {/* Filter Bar, Search & Collapsible Calendar Trigger */}
            <div className="flex flex-col gap-3 p-3.5 sm:p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                {/* Type tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F4ECE3] dark:bg-[#25201C] rounded-[2px]">
                  {(['all', 'movie', 'series'] as const).map((typeVal) => (
                    <button
                      key={typeVal}
                      type="button"
                      onClick={() => setSelectedType(typeVal)}
                      className={`min-h-[40px] px-3.5 py-1.5 text-sm font-medium rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedType === typeVal
                          ? 'bg-white dark:bg-[#161311] text-[#2B241E] dark:text-[#EFE9E2] shadow-xs font-semibold'
                          : 'text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
                      }`}
                    >
                      {typeVal === 'all' ? t.allTypes : typeVal === 'movie' ? t.moviesOnly : t.showsOnly}
                    </button>
                  ))}
                </div>

                {/* Status tabs */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'watching', 'watchlist', 'completed', 'dropped'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSelectedStatus(s)}
                      className={`min-h-[44px] h-11 px-3.5 py-2 text-sm rounded-[2px] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedStatus === s
                          ? 'border-[#C85A32] bg-[#C85A32]/10 text-[#C85A32] font-semibold'
                          : 'border-transparent text-[#6F645A] dark:text-[#A89C90] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C]'
                      }`}
                    >
                      {s === 'all'
                        ? t.allStatus
                        : s === 'watching'
                        ? t.watchingStatus
                        : s === 'watchlist'
                        ? t.watchlistStatus
                        : s === 'completed'
                        ? t.completedStatus
                        : t.droppedStatus || 'Ditunda'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-2.5">
                {/* Search Input */}
                <div className="relative flex-1 min-w-[200px] sm:max-w-md">
                  <Search className="w-4.5 h-4.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8F8275]" />
                  <input
                    type="text"
                    placeholder={t.searchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-11 sm:h-12 pl-10 pr-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] text-sm sm:text-base focus:outline-hidden focus:border-[#C85A32]"
                  />
                </div>

                {/* Collapsible Mini-Calendar Drawer Toggle */}
                <button
                  type="button"
                  onClick={() => setIsCalendarOpen((prev) => !prev)}
                  aria-expanded={isCalendarOpen}
                  className={`min-h-[44px] h-11 sm:h-12 px-4 py-2 rounded-[2px] border text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    isCalendarOpen
                      ? 'border-[#C85A32] bg-[#C85A32] text-white shadow-xs'
                      : 'border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#25201C] text-[#594E44] dark:text-[#C5B8AA] hover:border-[#C85A32]/60 hover:text-[#C85A32]'
                  }`}
                >
                  <CalendarIcon className="w-4 h-4 shrink-0" />
                  <span>{isCalendarOpen ? t.toggleCalendarHide : t.toggleCalendarShow}</span>
                  {dateScheduledItems.length > 0 && (
                    <span className="font-mono tabular-nums text-xs opacity-85">
                      ({dateScheduledItems.length})
                    </span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 shrink-0 ${
                      isCalendarOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

        {/* Collapsible Mini-Calendar & Up Next Panel Above Grid */}
        {isCalendarOpen && (
          <div className="rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-4 sm:p-6 shadow-xs animate-in fade-in duration-150">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 items-start">
              {/* Mini Calendar */}
              <div className="lg:col-span-4 min-w-0">
                <div className="mb-3">
                  <h3 className="text-base font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                    {t.calendarTitle}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] mt-0.5">
                    {t.calendarSubtitle}
                  </p>
                </div>
                <MiniCalendar
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  highlights={calendarHighlights}
                  variant="media"
                  className="border-0 p-0 bg-transparent"
                />
              </div>

              {/* Selected Date Context */}
              <div className="lg:col-span-4 min-w-0 border-t md:border-t-0 md:border-l border-[#EAE2D8] dark:border-[#2E2823] pt-4 md:pt-0 md:pl-5">
                <div className="flex items-center justify-between text-xs sm:text-sm font-medium mb-3">
                  <span className="text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                    {t.agendaOn} {selectedDate}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#C85A32] font-semibold">
                    {dateScheduledItems.length} {t.planned}
                  </span>
                </div>

                {dateScheduledItems.length === 0 ? (
                  <div className="text-xs sm:text-sm text-[#7B6F63] py-4 italic">
                    {t.noPlanned}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {dateScheduledItems.map((m) => (
                      <div
                        key={m.id}
                        className="p-3 rounded-[2px] bg-[#FAF7F2] dark:bg-[#25201C] border border-[#E9E1D6] dark:border-[#38302A] text-xs sm:text-sm"
                      >
                        <div className="font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
                          {m.title}
                        </div>
                        <div className="flex items-center justify-between mt-1.5 text-xs text-[#7B6F63]">
                          <span>{m.type === 'series' ? 'Episode Serial TV' : 'Sesi Film'}</span>
                          {m.status === 'watching' && (
                            <button
                              type="button"
                              onClick={() => void onIncrementEpisode(m.id)}
                              className="text-[#C85A32] font-semibold hover:underline cursor-pointer"
                            >
                              +1 Ep
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Queue: In Progress Watchlist */}
              <div className="lg:col-span-4 md:col-span-2 min-w-0 border-t lg:border-t-0 lg:border-l border-[#EAE2D8] dark:border-[#2E2823] pt-4 lg:pt-0 lg:pl-5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#7B6F63] mb-3">
                  {t.upNext}
                </h4>
                <div className="space-y-2.5 text-xs sm:text-sm">
                  {mediaItems
                    .filter((m) => m.status === 'watching')
                    .slice(0, 4)
                    .map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-[2px] bg-[#FAF7F2] dark:bg-[#25201C] border border-[#E9E1D6] dark:border-[#38302A]"
                      >
                        <div className="truncate min-w-0">
                          <div className="font-medium truncate text-[#2B241E] dark:text-[#EFE9E2]">
                            {m.title}
                          </div>
                          {m.seriesDetails && (
                            <div className="text-xs font-mono tabular-nums text-[#7B6F63]">
                              S{m.seriesDetails.currentSeason}E{m.seriesDetails.currentEpisode}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void onIncrementEpisode(m.id)}
                          className="min-h-[34px] px-3 py-1 rounded-[2px] bg-[#EFE8DD] dark:bg-[#28221D] hover:bg-[#C85A32] hover:text-white text-xs font-semibold transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                        >
                          {t.watchBtn}
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Cards List: 1 col mobile, 2 cols tablet, 3 cols desktop, 4 cols wide desktop */}
        {mediaItems.length === 0 ? (
          <div className="py-14 sm:py-16 px-6 text-center rounded-[2px] border border-dashed border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]">
            <Film className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#C85A32] mb-4" />
            <h3 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
              Belum Ada Arsip Film & Serial
            </h3>
            <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
              Mulai catat film, serial TV, progres episode, rating pribadi, dan jadwal tontonan Anda di sini.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setIsModalOpen(true);
              }}
              className="mt-6 h-11 px-6 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm md:text-base font-semibold inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              {t.addBtn}
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-14 sm:py-16 px-6 text-center rounded-[2px] border border-dashed border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]">
            <Film className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#8F8275] mb-4" />
            <h3 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
              {t.noResults}
            </h3>
            <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
              {t.noResultsDesc}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedType('all');
                setSelectedStatus('all');
                setSearchQuery('');
              }}
              className="mt-6 h-11 px-6 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#EFE8DD] dark:bg-[#28221D] text-sm md:text-base font-semibold hover:bg-[#E5DDD2] dark:hover:bg-[#201B17] cursor-pointer transition-colors inline-flex items-center justify-center"
            >
              {t.resetFilters}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {filteredItems.map((item) => {
                const isSeries = item.type === 'series' && item.seriesDetails;
                const details = item.seriesDetails;
                const progressPercent =
                  isSeries && details
                    ? Math.round((details.currentEpisode / details.totalEpisodes) * 100)
                    : item.status === 'completed'
                    ? 100
                    : 0;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815] p-5 sm:p-6 transition-all hover:border-[#C85A32]/40 hover:shadow-xs"
                  >
                    <div>
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          {item.type === 'series' ? (
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#C85A32]">
                              <Tv className="w-4 h-4" />
                              Serial TV
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#5B7A58]">
                              <Film className="w-4 h-4" />
                              Film
                            </span>
                          )}
                          <span className="text-[#8F8275] text-xs">·</span>
                          <span className="text-xs font-mono tabular-nums text-[#7B6F63] dark:text-[#9F9184]">
                            {item.releaseDate ? item.releaseDate.slice(0, 4) : 'TBA'}
                          </span>
                        </div>

                        {/* Rating */}
                        <div className="flex items-center gap-1.5 text-sm font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                          <Star className="w-4 h-4 fill-current" />
                          <span>{item.rating.toFixed(1)}</span>
                        </div>
                      </div>

                      {/* Title */}
                      <h3 className="text-lg sm:text-xl font-bold text-[#2B241E] dark:text-[#EFE9E2] mt-2.5 leading-snug">
                        {item.title}
                      </h3>

                      {/* Unboxed Metadata Genres */}
                      <div className="flex items-center flex-wrap gap-2 text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] mt-1.5">
                        {item.genres.map((g, idx) => (
                          <React.Fragment key={g}>
                            <span>{g}</span>
                            {idx < item.genres.length - 1 && <span aria-hidden="true">·</span>}
                          </React.Fragment>
                        ))}
                      </div>

                      {/* Episodic Progress (if TV Series) */}
                      {isSeries && details && (
                        <div className="mt-3.5 p-3.5 sm:p-4 rounded-[2px] bg-[#FAF7F2] dark:bg-[#25201C] border border-[#E9E1D6] dark:border-[#38302A] space-y-2.5">
                          <div className="flex items-center justify-between gap-2 w-full text-xs sm:text-sm">
                            <span className="font-medium text-[#2B241E] dark:text-[#EFE9E2] min-w-0">
                              {t.season} {details.currentSeason} · {t.episode} {details.currentEpisode} {t.of} {details.totalEpisodes}
                            </span>
                            <span className="font-mono tabular-nums text-xs text-[#7B6F63] shrink-0">
                              {progressPercent}%
                            </span>
                          </div>

                          {/* Progress bar */}
                          <div className="w-full h-2 bg-[#E4DCDB] dark:bg-[#38312B] rounded-none overflow-hidden">
                            <div
                              className="h-full bg-[#C85A32] rounded-none transition-all duration-300"
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>

                          <div className="w-full text-xs text-[#7B6F63]">
                            {item.status === 'completed'
                              ? t.finished
                              : `${details.totalEpisodes - details.currentEpisode} ${t.epLeft}`}
                          </div>

                          {/* Quick Step Buttons: [-] and [+1 Episode] */}
                          <div className="flex items-center justify-end gap-2 pt-0.5 w-full">
                            <button
                              type="button"
                              onClick={() => void onDecrementEpisode?.(item.id)}
                              disabled={details.currentEpisode <= 0}
                              className="flex items-center justify-center min-w-[38px] min-h-[38px] rounded-[2px] border border-[#D5CBC0] dark:border-[#403832] bg-white dark:bg-[#1E1916] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] disabled:opacity-30 disabled:pointer-events-none transition-colors active:scale-95 cursor-pointer"
                              title="Kurangi 1 Episode (-1)"
                              aria-label="Kurangi 1 Episode"
                            >
                              <span className="text-base font-bold font-mono leading-none">−</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void onIncrementEpisode(item.id)}
                              disabled={details.currentEpisode >= details.totalEpisodes}
                              className="flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-[2px] bg-[#C85A32] text-white text-xs font-medium hover:bg-[#B34B25] disabled:opacity-40 disabled:pointer-events-none transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
                              title="Tambah 1 Episode (+1)"
                            >
                              <Play className="w-3.5 h-3.5 fill-white shrink-0" />
                              <span>+1 Episode</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Quick Duration Tracker on Card */}
                      <div className="mt-3 pt-2.5 border-t border-[#EAE2D7]/70 dark:border-[#2D2722] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenDuration(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] text-xs font-mono tabular-nums border border-[#E0D7CB] dark:border-[#38312B] bg-[#F7F2EB] dark:bg-[#201A16] text-[#594E44] dark:text-[#C5B8AA] hover:border-[#C85A32] hover:text-[#C85A32] transition-colors cursor-pointer"
                          title="Klik untuk mencatat durasi sekilas (jam, menit, detik)"
                        >
                          <Clock className="w-3.5 h-3.5 text-[#C85A32]" />
                          <span className="font-medium">
                            {formatDuration(item.durationNotes) || '+ Catat Durasi'}
                          </span>
                        </button>
                        {formatDuration(item.durationNotes) && (
                          <span className="text-xs font-mono text-[#8F8275] dark:text-[#7A7067]">
                            {item.durationNotes?.hours ? `${item.durationNotes.hours}j ` : ''}
                            {item.durationNotes?.minutes ? `${item.durationNotes.minutes}m ` : ''}
                            {item.durationNotes?.seconds ? `${item.durationNotes.seconds}d` : ''}
                          </span>
                        )}
                      </div>

                      {/* Movie Status or Notes */}
                      {item.notes && (
                        <p className="mt-2.5 text-sm text-[#6F645A] dark:text-[#A89C90] line-clamp-2 italic leading-relaxed">
                          "{item.notes}"
                        </p>
                      )}

                      {/* Scheduled watch date label */}
                      {item.scheduledWatchDate && (
                        <div className="mt-3.5 flex items-center gap-2 text-xs text-[#C85A32] font-mono tabular-nums">
                          <CalendarIcon className="w-4 h-4" />
                          <span>{t.watchScheduled} {item.scheduledWatchDate}</span>
                        </div>
                      )}
                    </div>

                    {/* Card Actions Bottom */}
                    <div className="flex items-center justify-between pt-3.5 mt-5 border-t border-[#E4DCDB] dark:border-[#352F2B]">
                      {/* Status Tag (Quiet unboxed) */}
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#7B6F63] dark:text-[#9F9184]">
                        {item.status === 'watching'
                          ? t.watchingStatus
                          : item.status === 'watchlist'
                          ? t.watchlistStatus
                          : item.status === 'completed'
                          ? t.completedStatus
                          : 'Ditunda'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          className="p-2 rounded-[2px] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] transition-colors cursor-pointer"
                          title="Edit detail film atau serial"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(item)}
                          className="p-2 rounded-[2px] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[#7B6F63] hover:text-rose-600 transition-colors cursor-pointer"
                          title="Hapus entri"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
          </div>

          {/* Bottom-Right Dual FAB Stack */}
          <FloatingActionCluster
            primaryLabel={t.addBtn}
            primaryIcon={<Film className="w-6 h-6 transition-transform group-hover:rotate-12" />}
            onPrimaryClick={() => {
              setEditingItem(null);
              setIsModalOpen(true);
            }}
            primaryAccentClass="bg-[#C85A32] hover:bg-[#B34B25]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
          />
        </>
      )}

      {/* Centered Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={() => {
          if (itemToDelete) {
            void onDeleteItem(itemToDelete.id);
          }
        }}
        title="Hapus Film / Serial?"
        itemName={itemToDelete?.title}
        description="Entri film/serial ini beserta progres episode dan penilaiannya akan dihapus secara permanen."
        language={language}
      />

      {/* Quick Duration Entry Modal (Standardized AdaptiveModalShell) */}
      <AdaptiveModalShell
        isOpen={Boolean(durationItem)}
        onClose={() => {
          if (!isSavingDuration) setDurationItem(null);
        }}
        title="Catatan Durasi Sekilas"
        subtitle={durationItem?.title}
        icon={
          <div className="w-9 h-9 rounded-[2px] bg-[#C85A32]/15 text-[#C85A32] flex items-center justify-center">
            <Clock className="w-4.5 h-4.5" />
          </div>
        }
        maxWidthClass="md:max-w-lg"
        closeLabel="Tutup"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSaveDuration();
        }}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            {durationItem?.durationNotes && (
              <button
                type="button"
                disabled={isSavingDuration}
                onClick={() => void handleClearDuration()}
                className="min-h-[44px] px-3 py-1.5 rounded-[2px] text-xs sm:text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-50 transition-colors cursor-pointer mr-auto"
              >
                Hapus
              </button>
            )}
            <button
              type="button"
              disabled={isSavingDuration}
              onClick={() => setDurationItem(null)}
              className="min-h-[44px] px-4 py-1.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm font-medium hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] disabled:opacity-50 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSavingDuration}
              className="min-h-[44px] px-5 py-1.5 rounded-[2px] bg-[#C85A32] text-white text-xs sm:text-sm font-semibold hover:bg-[#B34B25] disabled:opacity-60 transition-colors cursor-pointer active:scale-95"
            >
              {isSavingDuration ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
            Catat durasi total atau posisi tonton terakhir Anda (jam, menit, detik).
          </p>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div>
              <label className="block text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                Jam
              </label>
              <input
                type="number"
                min="0"
                max="99"
                aria-label="Jam"
                value={durHours}
                onChange={(e) => setDurHours(e.target.value)}
                className="w-full min-h-[44px] px-2 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-center text-sm font-semibold focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>
            <div>
              <label className="block text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                Menit
              </label>
              <input
                type="number"
                min="0"
                max="59"
                aria-label="Menit"
                value={durMinutes}
                onChange={(e) => setDurMinutes(e.target.value)}
                className="w-full min-h-[44px] px-2 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-center text-sm font-semibold focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>
            <div>
              <label className="block text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] mb-1.5">
                Detik
              </label>
              <input
                type="number"
                min="0"
                max="59"
                aria-label="Detik"
                value={durSeconds}
                onChange={(e) => setDurSeconds(e.target.value)}
                className="w-full min-h-[44px] px-2 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#25201C] font-mono tabular-nums text-center text-sm font-semibold focus:outline-hidden focus:border-[#C85A32]"
              />
            </div>
          </div>
        </div>
      </AdaptiveModalShell>

      {/* Minimalist KPI Summary Dialog */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#C85A32]" />}
        closeLabel="Tutup"
      >
        <div className="grid grid-cols-2 gap-3.5">
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              {t.totalLib}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] font-mono tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              {t.currentlyWatching}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#C85A32] font-mono tabular-nums">
              {stats.watching}
            </div>
          </div>
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              {t.episodesLogged}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#5B7A58] font-mono tabular-nums">
              {stats.totalEpisodes}
            </div>
          </div>
          <div className="p-4 rounded-[2px] border border-[#E4DCDB] dark:border-[#352F2B] bg-[#FAF7F2] dark:bg-[#221D19]">
            <div className="text-xs font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              {t.completed}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] font-mono tabular-nums">
              {stats.completed}
            </div>
          </div>
        </div>
      </KpiSummaryDialog>
    </div>
  );
};
