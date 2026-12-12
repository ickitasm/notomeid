/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Disc3,
  Plus,
  Upload,
  Search,
  Pin,
  Star,
  Quote,
  Youtube,
  Trash2,
  FileJson,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  ListMusic,
  Users,
  Music,
  ChevronDown,
  BarChart3,
  FolderSync,
} from 'lucide-react';
import { MusicTrack } from '../../types';
import { translations, Language } from '../../lib/translations';
import {
  parseExportifyCsvFile,
  MusicBatchImportSummary,
  ParsedExportifyFileResult,
  formatDurationMs,
  buildYouTubeSearchUrl,
  exportTracksToJson,
  exportTracksToCsv,
} from '../../lib/musicUtils';
import { MusicTrackModal } from './MusicTrackModal';
import { ConfirmDeleteModal } from '../Common/ConfirmDeleteModal';
import { FloatingActionCluster } from '../Common/FloatingActionCluster';
import { KpiSummaryDialog } from '../Common/KpiSummaryDialog';

interface MusicVaultViewProps {
  tracks: MusicTrack[];
  onAddTrack: (track: Omit<MusicTrack, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateTrack: (id: string, updates: Partial<MusicTrack>) => void;
  onDeleteTrack: (id: string) => void;
  onTogglePin: (id: string) => void;
  onImportBatch: (files: ParsedExportifyFileResult[]) => MusicBatchImportSummary;
  language: Language;
}

const PAGE_SIZE = 48;

interface TrackCoverProps {
  track: MusicTrack;
  noCoverLabel: string;
}

const TrackCoverArt: React.FC<TrackCoverProps> = ({ track, noCoverLabel }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [track.coverUrl]);

  if (track.coverUrl && !hasError) {
    return (
      <img
        src={track.coverUrl}
        alt={track.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-16 h-16 sm:w-18 sm:h-18 rounded-[2px] object-cover shrink-0 border border-[#E5DDD2] dark:border-[#352F2B]"
      />
    );
  }

  return (
    <div
      aria-label={noCoverLabel}
      className="w-16 h-16 sm:w-18 sm:h-18 rounded-[2px] shrink-0 border border-[#E5DDD2] dark:border-[#352F2B] bg-gradient-to-br from-[#C85A32]/15 via-[#FAF7F2] to-[#D9822B]/20 dark:from-[#C85A32]/25 dark:via-[#221D19] dark:to-[#161311] flex items-center justify-center relative overflow-hidden"
    >
      <div className="w-10 h-10 rounded-[2px] border border-[#C85A32]/30 flex items-center justify-center bg-[#FFFDF9]/70 dark:bg-[#1C1815]/80">
        <Disc3 className="w-5 h-5 text-[#C85A32]" />
      </div>
    </div>
  );
};

export const MusicVaultView: React.FC<MusicVaultViewProps> = ({
  tracks,
  onAddTrack,
  onUpdateTrack,
  onDeleteTrack,
  onTogglePin,
  onImportBatch,
  language,
}) => {
  const t = translations[language].music;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState('ALL');
  const [selectedMood, setSelectedMood] = useState('ALL');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'pinned_latest' | 'rating_desc' | 'title_asc'>(
    'pinned_latest'
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<MusicTrack | null>(null);
  const [trackToDelete, setTrackToDelete] = useState<MusicTrack | null>(null);

  const [importSummary, setImportSummary] = useState<MusicBatchImportSummary | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isKpiOpen, setIsKpiOpen] = useState(false);
  const [isBackupMenuOpen, setIsBackupMenuOpen] = useState(false);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const backupMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isBackupMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (backupMenuRef.current && !backupMenuRef.current.contains(e.target as Node)) {
        setIsBackupMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsBackupMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isBackupMenuOpen]);

  // Reset pagination whenever filters/search/sort change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedPlaylist, selectedMood, pinnedOnly, sortBy]);

  // Derived filter options and KPI counts
  const { allPlaylists, allMoods, totalArtists, pinnedCount } = useMemo(() => {
    const playlistMap = new Map<string, string>();
    const moodMap = new Map<string, string>();
    const artistSet = new Set<string>();
    let pinned = 0;

    for (const track of tracks) {
      if (track.isPinned) pinned++;

      if (track.artist) {
        track.artist
          .split(',')
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean)
          .forEach((a) => artistSet.add(a));
      }

      for (const pl of track.playlists || []) {
        const clean = pl.trim();
        if (clean && !playlistMap.has(clean.toLowerCase())) {
          playlistMap.set(clean.toLowerCase(), clean);
        }
      }

      for (const mood of track.moodTags || []) {
        const clean = mood.trim();
        if (clean && !moodMap.has(clean.toLowerCase())) {
          moodMap.set(clean.toLowerCase(), clean);
        }
      }
    }

    return {
      allPlaylists: Array.from(playlistMap.values()).sort((a, b) => a.localeCompare(b)),
      allMoods: Array.from(moodMap.values()).sort((a, b) => a.localeCompare(b)),
      totalArtists: artistSet.size,
      pinnedCount: pinned,
    };
  }, [tracks]);

  // Filtered and sorted tracks
  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = tracks.filter((track) => {
      if (pinnedOnly && !track.isPinned) return false;

      if (selectedPlaylist !== 'ALL') {
        const matchPlaylist = (track.playlists || []).some(
          (pl) => pl.trim().toLowerCase() === selectedPlaylist.toLowerCase()
        );
        if (!matchPlaylist) return false;
      }

      if (selectedMood !== 'ALL') {
        const matchMood = (track.moodTags || []).some(
          (m) => m.trim().toLowerCase() === selectedMood.toLowerCase()
        );
        if (!matchMood) return false;
      }

      if (q) {
        const haystack = [
          track.title,
          track.artist,
          track.album,
          track.favoriteLyric,
          track.memoryNotes,
          ...(track.playlists || []),
          ...(track.genres || []),
          ...(track.moodTags || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'rating_desc') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      if (sortBy === 'title_asc') {
        return a.title.localeCompare(b.title);
      }
      // pinned_latest
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    return sorted;
  }, [tracks, searchQuery, selectedPlaylist, selectedMood, pinnedOnly, sortBy]);

  const displayedTracks = useMemo(
    () => filteredTracks.slice(0, visibleCount),
    [filteredTracks, visibleCount]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedPlaylist !== 'ALL' ||
    selectedMood !== 'ALL' ||
    pinnedOnly;

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedPlaylist('ALL');
    setSelectedMood('ALL');
    setPinnedOnly(false);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setIsImporting(true);
    try {
      const files = Array.from(fileList);
      const parsedResults = await Promise.all(
        files.map(async (file) => {
          const text = await file.text();
          return parseExportifyCsvFile(file.name, text);
        })
      );
      const summary = onImportBatch(parsedResults);
      setImportSummary(summary);
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleDownloadBackup = (format: 'json' | 'csv') => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      const content = exportTracksToJson(tracks);
      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `music_vault_backup_${dateStamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      const content = exportTracksToCsv(tracks);
      const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `music_vault_backup_${dateStamp}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleOpenAdd = () => {
    setEditingTrack(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (track: MusicTrack) => {
    setEditingTrack(track);
    setIsModalOpen(true);
  };

  const handleSaveModal = (
    data: Omit<MusicTrack, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    if (editingTrack) {
      onUpdateTrack(editingTrack.id, data);
    } else {
      onAddTrack(data);
    }
  };

  const handleAutoSaveCover = (id: string, coverUrl: string) => {
    onUpdateTrack(id, { coverUrl });
  };

  return (
    <div className="space-y-6 pb-36 md:pb-24 animate-fade-in">
      {isModalOpen ? (
        <MusicTrackModal
          key={editingTrack ? editingTrack.id : 'new-track'}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingTrack(null);
          }}
          onSave={handleSaveModal}
          onAutoSaveCover={handleAutoSaveCover}
          onRequestDelete={(track) => setTrackToDelete(track)}
          initialTrack={editingTrack}
          language={language}
        />
      ) : (
        <>
          {/* Hidden Multi-CSV Input */}
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            multiple
            onChange={handleCsvUpload}
            className="hidden"
          />

      {/* Dismissible Exportify Multi-CSV Import Summary */}
      {importSummary && (
        <div className="p-4 rounded-[2px] border border-[#5B7A58]/40 bg-[#5B7A58]/10 dark:bg-[#5B7A58]/15 flex items-start justify-between gap-3 animate-fade-in">
          <div className="flex items-start gap-3 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-[#5B7A58] shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="text-sm font-bold text-[#2B241E] dark:text-[#EFE9E2]">
                {t.importSummaryTitle}
              </div>
              <p className="text-xs sm:text-sm text-[#594E44] dark:text-[#C5B8AA] tabular-nums">
                {importSummary.addedCount === 0 &&
                importSummary.mergedCount === 0 &&
                importSummary.skippedFiles.length === importSummary.filesProcessed
                  ? t.importNoValidRows
                  : t.importSummaryText
                      .replace('{files}', String(importSummary.filesProcessed))
                      .replace('{added}', String(importSummary.addedCount))
                      .replace('{merged}', String(importSummary.mergedCount))
                      .replace('{skipped}', String(importSummary.skippedFiles.length))}
              </p>
              {importSummary.skippedFiles.length > 0 && (
                <div className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300 pt-0.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span className="break-words">
                    {t.importSkippedNote}{' '}
                    {importSummary.skippedFiles.map((f) => f.fileName).join(', ')}
                  </span>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setImportSummary(null)}
            aria-label={t.importClose}
            className="p-1.5 rounded-[2px] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter, Instant Search & Consolidated Import/Backup Menu (3 Full-Width Rows) */}
      <div className="p-4 sm:p-4.5 rounded-[2px] bg-[#FFFDF9] dark:bg-[#1C1815] border border-[#E4DCDB] dark:border-[#352F2B] space-y-3">
        {/* Row 1: Full-Width Search Bar */}
        <div className="relative w-full">
          <Search className="w-4.5 h-4.5 text-[#8F8275] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full h-12 min-h-[48px] pl-11 pr-10 rounded-[2px] bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Row 2: Playlist, Mood & Sort Selectors (Full-Width 3-Col Grid) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full">
          {/* Playlist Filter */}
          <div>
            <select
              value={selectedPlaylist}
              onChange={(e) => setSelectedPlaylist(e.target.value)}
              aria-label={t.allPlaylists}
              className="w-full h-11 min-h-[44px] px-3.5 rounded-[2px] bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40 cursor-pointer"
            >
              <option value="ALL">{t.allPlaylists}</option>
              {allPlaylists.map((pl) => (
                <option key={pl} value={pl}>
                  {pl}
                </option>
              ))}
            </select>
          </div>

          {/* Mood Filter */}
          <div>
            <select
              value={selectedMood}
              onChange={(e) => setSelectedMood(e.target.value)}
              aria-label={t.allMoods}
              className="w-full h-11 min-h-[44px] px-3.5 rounded-[2px] bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40 cursor-pointer"
            >
              <option value="ALL">{t.allMoods}</option>
              {allMoods.map((mood) => (
                <option key={mood} value={mood}>
                  {mood}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Selector */}
          <div>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as 'pinned_latest' | 'rating_desc' | 'title_asc'
                )
              }
              aria-label="Urutkan lagu"
              className="w-full h-11 min-h-[44px] px-3.5 rounded-[2px] bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm sm:text-base text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40 cursor-pointer"
            >
              <option value="pinned_latest">{t.sortPinnedLatest}</option>
              <option value="rating_desc">{t.sortRatingDesc}</option>
              <option value="title_asc">{t.sortTitleAsc}</option>
            </select>
          </div>
        </div>

        {/* Row 3: Full-Width Impor / Cadangan (flex-1, wider) + Terpin Saja */}
        <div className="flex items-center gap-2.5 w-full">
          <div ref={backupMenuRef} className="relative flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setIsBackupMenuOpen((v) => !v)}
              aria-expanded={isBackupMenuOpen}
              aria-haspopup="menu"
              className="w-full h-11 min-h-[44px] px-4 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] inline-flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <FolderSync className="w-4 h-4 text-[#C85A32] shrink-0" />
                <span className="truncate">{t.importBackupMenuBtn}</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#7B6F63] shrink-0 transition-transform duration-150 ${
                  isBackupMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isBackupMenuOpen && (
              <div
                role="menu"
                className="absolute left-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-[2px] border border-[#E4DCDB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] p-1.5 shadow-2xl z-40 space-y-1 animate-in fade-in duration-150"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsBackupMenuOpen(false);
                    csvInputRef.current?.click();
                  }}
                  disabled={isImporting}
                  className="w-full min-h-[42px] px-3 py-2 rounded-[2px] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <span>{t.importCsvBtn}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsBackupMenuOpen(false);
                    handleDownloadBackup('json');
                  }}
                  disabled={tracks.length === 0}
                  className="w-full min-h-[42px] px-3 py-2 rounded-[2px] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] disabled:opacity-45 text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-[#8C6D4F] shrink-0" />
                  <span>{t.exportJsonBtn}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsBackupMenuOpen(false);
                    handleDownloadBackup('csv');
                  }}
                  disabled={tracks.length === 0}
                  className="w-full min-h-[42px] px-3 py-2 rounded-[2px] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] disabled:opacity-45 text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#5B7A58] shrink-0" />
                  <span>{t.exportCsvBtn}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setPinnedOnly((v) => !v)}
            className={`shrink-0 h-11 min-h-[44px] px-4 py-2 rounded-[2px] text-sm font-semibold border inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              pinnedOnly
                ? 'bg-[#C85A32] border-[#C85A32] text-white'
                : 'bg-[#FAF7F2] dark:bg-[#14110F] border-[#E0D7CB] dark:border-[#38312B] text-[#594E44] dark:text-[#C5B8AA] hover:border-[#C85A32]/40'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
            <span>{t.pinnedOnly}</span>
          </button>
        </div>

        {(hasActiveFilters || filteredTracks.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-h-[36px] px-3 py-1.5 rounded-[2px] text-xs font-semibold text-[#C85A32] hover:bg-[#C85A32]/10 transition-colors cursor-pointer"
              >
                {t.resetFilters}
              </button>
            ) : (
              <span />
            )}

            {filteredTracks.length > 0 && (
              <div className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] tabular-nums">
                {t.showingCount
                  .replace('{shown}', String(displayedTracks.length))
                  .replace('{total}', String(filteredTracks.length))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Empty States or Responsive Track Grid */}
      {tracks.length === 0 ? (
        <div className="py-14 sm:py-16 px-6 rounded-[2px] border border-dashed border-[#D9CEBF] dark:border-[#352F2B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60 text-center">
          <Disc3 className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#C85A32] mb-4" />
          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
              {t.noTracksTitle}
            </h3>
            <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              {t.noTracksDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="h-11 px-6 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-sm md:text-base font-semibold text-[#2B241E] dark:text-[#EFE9E2] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#C85A32]" />
              <span>{t.importCsvBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="h-11 px-6 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm md:text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addTrackBtn}</span>
            </button>
          </div>
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="py-14 sm:py-16 px-6 rounded-[2px] border border-dashed border-[#D9CEBF] dark:border-[#352F2B] bg-[#FFFDF9]/60 dark:bg-[#1C1815]/60 text-center">
          <Disc3 className="w-14 h-14 sm:w-16 sm:h-16 mx-auto text-[#8F8275] mb-4" />
          <h3 className="text-xl md:text-2xl font-bold text-[#2B241E] dark:text-[#EFE9E2]">
            {t.noFilterResults}
          </h3>
          <p className="text-sm md:text-base text-[#7B6F63] dark:text-[#9F9184] mt-2 max-w-md mx-auto leading-relaxed">
            {t.noFilterResultsDesc}
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-6 h-11 px-6 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm md:text-base font-semibold inline-flex items-center justify-center cursor-pointer"
          >
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {displayedTracks.map((track) => {
              const ytUrl = buildYouTubeSearchUrl(track.title, track.artist);
              const year = track.releaseDate ? track.releaseDate.slice(0, 4) : '';
              const durationStr =
                (track.durationMs ?? 0) > 0 ? formatDurationMs(track.durationMs) : '';

              return (
                <article
                  key={track.id}
                  onClick={() => handleOpenEdit(track)}
                  className={`group flex flex-col justify-between p-4 rounded-[2px] bg-[#FFFDF9] dark:bg-[#1C1815] border transition-all cursor-pointer hover:shadow-md ${
                    track.isPinned
                      ? 'border-[#C85A32]/45 dark:border-[#C85A32]/45 ring-1 ring-[#C85A32]/15'
                      : 'border-[#E4DCDB] dark:border-[#352F2B] hover:border-[#C85A32]/40'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row: Cover Art + Title/Artist + Pin */}
                    <div className="flex items-start gap-3">
                      <TrackCoverArt track={track} noCoverLabel={t.noCoverLabel} />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <h3 className="text-sm sm:text-base font-bold text-[#2B241E] dark:text-[#EFE9E2] leading-snug line-clamp-2 group-hover:text-[#C85A32] transition-colors">
                            {track.title}
                          </h3>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onTogglePin(track.id);
                            }}
                            title={track.isPinned ? t.unpinTooltip : t.pinTooltip}
                            aria-label={track.isPinned ? t.unpinTooltip : t.pinTooltip}
                            className={`p-1.5 rounded-[2px] transition-colors shrink-0 cursor-pointer ${
                              track.isPinned
                                ? 'text-[#C85A32] bg-[#C85A32]/10'
                                : 'text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#FAF7F2] dark:hover:bg-[#25201C]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA] truncate mt-0.5">
                          {track.artist}
                        </p>

                        <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate mt-1 tabular-nums">
                          {[track.album, year, durationStr]
                            .filter(Boolean)
                            .join(' · ') || t.durationMissing}
                        </p>
                      </div>
                    </div>

                    {/* Favorite Lyric Excerpt */}
                    {track.favoriteLyric && (
                      <div className="px-3 py-2 rounded-[2px] bg-[#FAF7F2] dark:bg-[#14110F] border-l-2 border-[#C85A32]/60 text-xs sm:text-sm italic text-[#594E44] dark:text-[#C5B8AA] line-clamp-2 flex items-start gap-1.5">
                        <Quote className="w-3.5 h-3.5 text-[#C85A32] shrink-0 mt-0.5" />
                        <span>{track.favoriteLyric}</span>
                      </div>
                    )}

                    {/* Memory Note Preview */}
                    {track.memoryNotes && (
                      <p className="text-xs sm:text-sm text-[#7B6F63] dark:text-[#9F9184] line-clamp-2 leading-relaxed">
                        {track.memoryNotes}
                      </p>
                    )}

                    {/* Playlists & Mood Tags */}
                    {(track.playlists.length > 0 || track.moodTags.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {track.playlists.slice(0, 2).map((pl) => (
                          <span
                            key={pl}
                            className="px-2 py-0.5 rounded-[2px] text-xs font-medium bg-[#EFE8DD]/80 dark:bg-[#2A231D] text-[#594E44] dark:text-[#C5B8AA] max-w-[140px] truncate"
                          >
                            {pl}
                          </span>
                        ))}
                        {track.playlists.length > 2 && (
                          <span className="px-2 py-0.5 rounded-[2px] text-xs font-mono bg-[#EFE8DD]/80 dark:bg-[#2A231D] text-[#7B6F63] dark:text-[#9F9184]">
                            +{track.playlists.length - 2}
                          </span>
                        )}
                        {track.moodTags.slice(0, 2).map((mood) => (
                          <span
                            key={mood}
                            className="px-2 py-0.5 rounded-[2px] text-xs font-semibold bg-[#C85A32]/10 text-[#C85A32]"
                          >
                            #{mood}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="flex items-center justify-between gap-2 pt-3 mt-3 border-t border-[#EAE2D8] dark:border-[#2E2823]">
                    <div className="flex items-center gap-1 text-xs font-mono font-semibold text-[#594E44] dark:text-[#C5B8AA] tabular-nums">
                      <Star
                        className={`w-3.5 h-3.5 ${
                          track.rating > 0
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-[#B5A99D]'
                        }`}
                      />
                      <span>
                        {track.rating > 0 ? track.rating.toFixed(1) : '—'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <a
                        href={ytUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title={t.youtubeBackupBtn}
                        aria-label={t.youtubeBackupBtn}
                        className="min-w-[34px] min-h-[34px] px-2 rounded-[2px] text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center transition-colors"
                      >
                        <Youtube className="w-4 h-4" />
                      </a>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTrackToDelete(track);
                        }}
                        title={t.deleteTrackBtn}
                        aria-label={t.deleteTrackBtn}
                        className="min-w-[34px] min-h-[34px] px-2 rounded-[2px] text-[#8F8275] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination Footer ("Muat Lebih Banyak" per 48 tracks) */}
          {visibleCount < filteredTracks.length && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="min-h-[44px] px-6 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] text-xs sm:text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] inline-flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4 text-[#C85A32]" />
                <span>
                  {t.loadMoreBtn} (+
                  {Math.min(PAGE_SIZE, filteredTracks.length - visibleCount)})
                </span>
              </button>
              <span className="text-xs font-mono text-[#7B6F63] dark:text-[#9F9184] tabular-nums">
                {t.showingCount
                  .replace('{shown}', String(displayedTracks.length))
                  .replace('{total}', String(filteredTracks.length))}
              </span>
            </div>
          )}
        </>
      )}

          {/* Bottom-Right Dual FAB Stack */}
          <FloatingActionCluster
            primaryLabel={t.addTrackBtn}
            primaryIcon={<Disc3 className="w-6 h-6" />}
            onPrimaryClick={handleOpenAdd}
            primaryAccentClass="bg-[#C85A32] hover:bg-[#B24E29]"
            kpiLabel={t.kpiBtnLabel}
            onKpiClick={() => setIsKpiOpen(true)}
          />
        </>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(trackToDelete)}
        onClose={() => setTrackToDelete(null)}
        onConfirm={() => {
          if (trackToDelete) {
            onDeleteTrack(trackToDelete.id);
          }
        }}
        title={t.deleteConfirmTitle}
        itemName={
          trackToDelete
            ? `${trackToDelete.title} — ${trackToDelete.artist}`
            : undefined
        }
        description={t.deleteConfirmDesc}
        language={language}
      />

      {/* Minimalist KPI Summary Dialog */}
      <KpiSummaryDialog
        isOpen={isKpiOpen}
        onClose={() => setIsKpiOpen(false)}
        title={t.kpiTitle}
        icon={<BarChart3 className="w-4.5 h-4.5 text-[#C85A32]" />}
        maxWidthClass="max-w-xl"
        closeLabel={t.cancelBtn}
      >
        <div className="grid grid-cols-2 gap-3.5">
          <div className="p-4 rounded-[2px] bg-[#FAF7F2] dark:bg-[#221D19] border border-[#E4DCDB] dark:border-[#352F2B]">
            <div className="flex items-center justify-between text-xs text-[#7B6F63] dark:text-[#9F9184] mb-1">
              <span>{t.kpiTotalTracks}</span>
              <Music className="w-4 h-4 text-[#C85A32]" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] font-mono tabular-nums">
              {tracks.length}
            </div>
          </div>

          <div className="p-4 rounded-[2px] bg-[#FAF7F2] dark:bg-[#221D19] border border-[#E4DCDB] dark:border-[#352F2B]">
            <div className="flex items-center justify-between text-xs text-[#7B6F63] dark:text-[#9F9184] mb-1">
              <span>{t.kpiTotalArtists}</span>
              <Users className="w-4 h-4 text-[#8C6D4F]" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] font-mono tabular-nums">
              {totalArtists}
            </div>
          </div>

          <div className="p-4 rounded-[2px] bg-[#FAF7F2] dark:bg-[#221D19] border border-[#E4DCDB] dark:border-[#352F2B]">
            <div className="flex items-center justify-between text-xs text-[#7B6F63] dark:text-[#9F9184] mb-1">
              <span>{t.kpiTotalPlaylists}</span>
              <ListMusic className="w-4 h-4 text-[#5B7A58]" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#5B7A58] font-mono tabular-nums">
              {allPlaylists.length}
            </div>
          </div>

          <div className="p-4 rounded-[2px] bg-[#FAF7F2] dark:bg-[#221D19] border border-[#E4DCDB] dark:border-[#352F2B]">
            <div className="flex items-center justify-between text-xs text-[#7B6F63] dark:text-[#9F9184] mb-1">
              <span>{t.kpiPinnedTracks}</span>
              <Pin className="w-4 h-4 text-[#C85A32]" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-[#C85A32] font-mono tabular-nums">
              {pinnedCount}
            </div>
          </div>
        </div>
      </KpiSummaryDialog>
    </div>
  );
};
