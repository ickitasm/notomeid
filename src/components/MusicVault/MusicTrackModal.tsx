/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Pin,
  Disc3,
  Link2,
  Sparkles,
  ExternalLink,
  Youtube,
  Star,
  Quote,
  BookHeart,
  Trash2,
  Loader2,
  Check,
  AlertCircle,
  ImageDown,
} from 'lucide-react';
import { MusicTrack } from '../../types';
import { translations, Language } from '../../lib/translations';
import {
  extractSpotifyTrackId,
  normalizeSpotifyTrackUrl,
  normalizeSpotifyTrackUri,
  buildSpotifyEmbedUrl,
  buildYouTubeSearchUrl,
  fetchSpotifyOEmbed,
  formatDurationMs,
  parseDurationInputToMs,
  mergeUniqueCaseInsensitive,
} from '../../lib/musicUtils';

interface MusicTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Omit<MusicTrack, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onAutoSaveCover?: (id: string, coverUrl: string) => void;
  onRequestDelete?: (track: MusicTrack) => void;
  initialTrack?: MusicTrack | null;
  language: Language;
}

const PRESET_MOODS = [
  'Nostalgia',
  'Chill',
  'Fokus',
  'Galau',
  'Semangat',
  'Late Night',
  'Romantis',
  'Melankolis',
];

export const MusicTrackModal: React.FC<MusicTrackModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onAutoSaveCover,
  onRequestDelete,
  initialTrack,
  language,
}) => {
  const t = translations[language].music;

  const [spotifyInput, setSpotifyInput] = useState('');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [durationText, setDurationText] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [playlistsText, setPlaylistsText] = useState('');
  const [genresText, setGenresText] = useState('');
  const [moodTags, setMoodTags] = useState<string[]>([]);
  const [moodInput, setMoodInput] = useState('');
  const [rating, setRating] = useState<number>(0);
  const [favoriteLyric, setFavoriteLyric] = useState('');
  const [memoryNotes, setMemoryNotes] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  const [isFetchingOembed, setIsFetchingOembed] = useState(false);
  const [oembedStatus, setOembedStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [coverImgError, setCoverImgError] = useState(false);

  const autoFetchedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      autoFetchedIdRef.current = null;
      setOembedStatus(null);
      return;
    }

    setCoverImgError(false);
    setOembedStatus(null);

    if (initialTrack) {
      setSpotifyInput(initialTrack.spotifyUrl || initialTrack.trackUri || '');
      setTitle(initialTrack.title || '');
      setArtist(initialTrack.artist || '');
      setAlbum(initialTrack.album || '');
      setReleaseDate(initialTrack.releaseDate || '');
      setDurationText(
        (initialTrack.durationMs ?? 0) > 0 ? formatDurationMs(initialTrack.durationMs) : ''
      );
      setCoverUrl(initialTrack.coverUrl || '');
      setPlaylistsText((initialTrack.playlists || []).join(', '));
      setGenresText((initialTrack.genres || []).join(', '));
      setMoodTags(initialTrack.moodTags || []);
      setMoodInput('');
      setRating(Number(initialTrack.rating || 0));
      setFavoriteLyric(initialTrack.favoriteLyric || '');
      setMemoryNotes(initialTrack.memoryNotes || '');
      setIsPinned(Boolean(initialTrack.isPinned));

      // Auto-fetch cover via Spotify oEmbed once when opening an existing track without cover art
      const spotifyRef = initialTrack.spotifyUrl || initialTrack.trackUri || '';
      const trackId = extractSpotifyTrackId(spotifyRef);
      if (
        !initialTrack.coverUrl &&
        spotifyRef &&
        trackId &&
        autoFetchedIdRef.current !== initialTrack.id
      ) {
        autoFetchedIdRef.current = initialTrack.id;
        let cancelled = false;
        setIsFetchingOembed(true);
        fetchSpotifyOEmbed(spotifyRef)
          .then((info) => {
            if (cancelled || !info) return;
            if (info.thumbnailUrl) {
              setCoverUrl(info.thumbnailUrl);
              setCoverImgError(false);
              onAutoSaveCover?.(initialTrack.id, info.thumbnailUrl);
            }
            if (!initialTrack.title && info.title) {
              setTitle(info.title);
            }
          })
          .catch(() => {
            // Silently keep visual fallback if offline or blocked
          })
          .finally(() => {
            if (!cancelled) setIsFetchingOembed(false);
          });

        return () => {
          cancelled = true;
        };
      }
    } else {
      setSpotifyInput('');
      setTitle('');
      setArtist('');
      setAlbum('');
      setReleaseDate('');
      setDurationText('');
      setCoverUrl('');
      setPlaylistsText('');
      setGenresText('');
      setMoodTags([]);
      setMoodInput('');
      setRating(0);
      setFavoriteLyric('');
      setMemoryNotes('');
      setIsPinned(false);
    }
  }, [isOpen, initialTrack, onAutoSaveCover]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const embedUrl = buildSpotifyEmbedUrl(spotifyInput || initialTrack?.trackUri);
  const normalizedSpotifyUrl = normalizeSpotifyTrackUrl(
    spotifyInput || initialTrack?.trackUri
  );
  const youtubeSearchUrl = buildYouTubeSearchUrl(title, artist);

  const handleFetchSpotifyInfo = async () => {
    const trackId = extractSpotifyTrackId(spotifyInput);
    if (!trackId) {
      setOembedStatus({ type: 'error', message: t.oembedInvalidUrl });
      return;
    }

    setIsFetchingOembed(true);
    setOembedStatus(null);
    try {
      const info = await fetchSpotifyOEmbed(spotifyInput);
      if (info) {
        if (info.title && (!title.trim() || !initialTrack)) {
          setTitle(info.title);
        } else if (!title.trim() && info.title) {
          setTitle(info.title);
        }
        if (info.authorName && !artist.trim()) {
          setArtist(info.authorName);
        }
        if (info.thumbnailUrl) {
          setCoverUrl(info.thumbnailUrl);
          setCoverImgError(false);
          if (initialTrack && !initialTrack.coverUrl) {
            onAutoSaveCover?.(initialTrack.id, info.thumbnailUrl);
          }
        }
        setOembedStatus({ type: 'success', message: t.oembedSuccess });
      } else {
        setOembedStatus({ type: 'error', message: t.oembedError });
      }
    } catch {
      setOembedStatus({ type: 'error', message: t.oembedError });
    } finally {
      setIsFetchingOembed(false);
    }
  };

  const toggleMoodTag = (tag: string) => {
    const lower = tag.toLowerCase();
    const exists = moodTags.some((m) => m.toLowerCase() === lower);
    if (exists) {
      setMoodTags(moodTags.filter((m) => m.toLowerCase() !== lower));
    } else {
      setMoodTags([...moodTags, tag]);
    }
  };

  const addCustomMood = (raw: string) => {
    const cleaned = raw.replace(/,/g, '').trim();
    if (!cleaned) return;
    setMoodTags((prev) => mergeUniqueCaseInsensitive(prev, [cleaned]));
    setMoodInput('');
  };

  const handleMoodKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addCustomMood(moodInput);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const parsedPlaylists = mergeUniqueCaseInsensitive(
      [],
      playlistsText
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
    );
    const parsedGenres = mergeUniqueCaseInsensitive(
      [],
      genresText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
    );

    const pendingMood = moodInput.replace(/,/g, '').trim();
    const finalMoods = pendingMood
      ? mergeUniqueCaseInsensitive(moodTags, [pendingMood])
      : moodTags;

    const resolvedUri =
      normalizeSpotifyTrackUri(spotifyInput) || initialTrack?.trackUri || '';
    const resolvedUrl =
      normalizeSpotifyTrackUrl(spotifyInput || resolvedUri) ||
      initialTrack?.spotifyUrl ||
      '';

    onSave({
      trackUri: resolvedUri,
      title: title.trim(),
      artist: artist.trim() || 'Unknown Artist',
      album: album.trim(),
      releaseDate: releaseDate.trim(),
      durationMs: parseDurationInputToMs(durationText),
      coverUrl: coverUrl.trim(),
      spotifyUrl: resolvedUrl,
      playlists: parsedPlaylists,
      genres: parsedGenres,
      moodTags: finalMoods,
      rating: Math.max(0, Math.min(10, Number(rating) || 0)),
      favoriteLyric: favoriteLyric.trim(),
      memoryNotes: memoryNotes.trim(),
      isPinned,
      addedAt: initialTrack?.addedAt || new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col bg-[#FFFDF9] dark:bg-[#1C1815] rounded-t-3xl sm:rounded-2xl border border-[#E5DDD2] dark:border-[#38312B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Drag Handle */}
        <div className="sm:hidden w-12 h-1.5 rounded-full bg-[#D9CEBF] dark:bg-[#38312B] mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#EAE2D8] dark:border-[#2E2823] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E5DDD2] dark:border-[#38312B] flex items-center justify-center shrink-0">
              {coverUrl && !coverImgError ? (
                <img
                  src={coverUrl}
                  alt={title || 'Cover'}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 className="w-5 h-5 text-[#C85A32]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-bold text-[#2B241E] dark:text-[#EFE9E2] truncate">
                {initialTrack ? t.modalTitleEdit : t.modalTitleAdd}
              </h2>
              {title && (
                <p className="text-xs text-[#7B6F63] dark:text-[#9F9184] truncate">
                  {title}
                  {artist ? ` · ${artist}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsPinned((v) => !v)}
              title={isPinned ? t.unpinTooltip : t.pinTooltip}
              aria-label={isPinned ? t.unpinTooltip : t.pinTooltip}
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                isPinned
                  ? 'bg-[#C85A32]/15 border-[#C85A32]/40 text-[#C85A32]'
                  : 'border-[#E0D7CB] dark:border-[#38312B] text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2]'
              }`}
            >
              <Pin className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.cancelBtn}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#8F8275] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Spotify Link + oEmbed Fetch */}
          <div className="p-4 rounded-2xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E5DDD2] dark:border-[#2E2823] space-y-3">
            <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA]">
              {t.spotifyLinkLabel}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-[#8F8275] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={spotifyInput}
                  onChange={(e) => setSpotifyInput(e.target.value)}
                  placeholder={t.spotifyLinkPlaceholder}
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#FFFDF9] dark:bg-[#1C1815] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
                />
              </div>
              <button
                type="button"
                onClick={handleFetchSpotifyInfo}
                disabled={isFetchingOembed}
                className="min-h-[44px] px-4 rounded-xl bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
              >
                {isFetchingOembed ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.fetchingOembed}</span>
                  </>
                ) : (
                  <>
                    <ImageDown className="w-4 h-4" />
                    <span>{coverUrl ? t.fetchSpotifyBtn : t.fetchCoverBtn}</span>
                  </>
                )}
              </button>
            </div>

            {oembedStatus && (
              <div
                className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${
                  oembedStatus.type === 'success'
                    ? 'bg-[#5B7A58]/15 border-[#5B7A58]/35 text-[#3F5C3D] dark:text-[#A4C6A0]'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                {oembedStatus.type === 'success' ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{oembedStatus.message}</span>
              </div>
            )}

            {/* Spotify Embed Player + Anti-Takedown YouTube Backup */}
            {embedUrl && (
              <div className="pt-1">
                <iframe
                  src={embedUrl}
                  width="100%"
                  height="152"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  title={title ? `Spotify player: ${title}` : 'Spotify Player'}
                  className="rounded-xl border border-[#E5DDD2] dark:border-[#352F2B] bg-[#FFFDF9] dark:bg-[#1C1815]"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={youtubeSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <Youtube className="w-4 h-4" />
                <span>{t.youtubeBackupBtn}</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>

              {normalizedSpotifyUrl && (
                <a
                  href={normalizedSpotifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] hover:bg-[#EFE8DD] dark:hover:bg-[#25201C] text-[#2B241E] dark:text-[#EFE9E2] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Disc3 className="w-4 h-4 text-[#5B7A58]" />
                  <span>{t.openSpotifyBtn}</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </a>
              )}
            </div>
          </div>

          {/* Core Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                {t.titleLabel} *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.titlePlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                {t.artistLabel} *
              </label>
              <input
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder={t.artistPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                {t.albumLabel}
              </label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder={t.albumPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                  {t.releaseDateLabel}
                </label>
                <input
                  type="text"
                  value={releaseDate}
                  onChange={(e) => setReleaseDate(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm font-mono text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                  {t.durationLabel}
                </label>
                <input
                  type="text"
                  value={durationText}
                  onChange={(e) => setDurationText(e.target.value)}
                  placeholder="4:03"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm font-mono text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
                />
              </div>
            </div>
          </div>

          {/* Playlists & Genres */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                {t.playlistsLabel}
              </label>
              <input
                type="text"
                value={playlistsText}
                onChange={(e) => setPlaylistsText(e.target.value)}
                placeholder={t.playlistsPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                {t.genresLabel}
              </label>
              <input
                type="text"
                value={genresText}
                onChange={(e) => setGenresText(e.target.value)}
                placeholder={t.genresPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
              />
            </div>
          </div>

          {/* Mood Tags + Personal Rating */}
          <div className="p-4 rounded-2xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E5DDD2] dark:border-[#2E2823] space-y-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-2">
                <Sparkles className="w-3.5 h-3.5 text-[#C85A32]" />
                <span>{t.moodTagsLabel}</span>
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {PRESET_MOODS.map((preset) => {
                  const active = moodTags.some(
                    (m) => m.toLowerCase() === preset.toLowerCase()
                  );
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => toggleMoodTag(preset)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#C85A32] border-[#C85A32] text-white'
                          : 'bg-[#FFFDF9] dark:bg-[#1C1815] border-[#E0D7CB] dark:border-[#38312B] text-[#594E44] dark:text-[#C5B8AA] hover:border-[#C85A32]/50'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
                {moodTags
                  .filter(
                    (m) =>
                      !PRESET_MOODS.some((p) => p.toLowerCase() === m.toLowerCase())
                  )
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleMoodTag(custom)}
                      className="min-h-[34px] px-3 py-1 rounded-xl text-xs font-medium bg-[#C85A32] border border-[#C85A32] text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{custom}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>
              <input
                type="text"
                value={moodInput}
                onChange={(e) => setMoodInput(e.target.value)}
                onKeyDown={handleMoodKeyDown}
                onBlur={() => addCustomMood(moodInput)}
                placeholder={t.moodCustomPlaceholder}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#FFFDF9] dark:bg-[#1C1815] border border-[#E0D7CB] dark:border-[#38312B] text-xs sm:text-sm text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA]">
                  <Star className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t.ratingLabel}</span>
                </label>
                <span className="font-mono text-sm font-bold text-[#C85A32] tabular-nums">
                  {rating > 0 ? `${rating.toFixed(1)} / 10` : t.unrated}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="flex-1 accent-[#C85A32] cursor-pointer"
                />
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.5"
                  value={rating}
                  onChange={(e) =>
                    setRating(Math.max(0, Math.min(10, Number(e.target.value) || 0)))
                  }
                  className="w-20 min-h-[40px] px-2.5 rounded-xl bg-[#FFFDF9] dark:bg-[#1C1815] border border-[#E0D7CB] dark:border-[#38312B] text-sm font-mono text-center text-[#2B241E] dark:text-[#EFE9E2] tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Personal Journal: Favorite Lyric & Memory Lore */}
          <div className="space-y-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                <Quote className="w-3.5 h-3.5 text-[#C85A32]" />
                <span>{t.favoriteLyricLabel}</span>
              </label>
              <textarea
                rows={2}
                value={favoriteLyric}
                onChange={(e) => setFavoriteLyric(e.target.value)}
                placeholder={t.favoriteLyricPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm italic text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40 resize-y"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#594E44] dark:text-[#C5B8AA] mb-1.5">
                <BookHeart className="w-3.5 h-3.5 text-[#C85A32]" />
                <span>{t.memoryNotesLabel}</span>
              </label>
              <textarea
                rows={4}
                value={memoryNotes}
                onChange={(e) => setMemoryNotes(e.target.value)}
                placeholder={t.memoryNotesPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#14110F] border border-[#E0D7CB] dark:border-[#38312B] text-sm text-[#2B241E] dark:text-[#EFE9E2] leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-[#C85A32]/40 resize-y"
              />
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none min-h-[40px]">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="w-4 h-4 rounded accent-[#C85A32]"
              />
              <span className="text-xs sm:text-sm font-medium text-[#594E44] dark:text-[#C5B8AA]">
                {t.pinTrackLabel}
              </span>
            </label>
          </div>

          {/* Sticky-style Modal Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#EAE2D8] dark:border-[#2E2823]">
            <div>
              {initialTrack && onRequestDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestDelete(initialTrack);
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.deleteTrackBtn}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-[#7B6F63] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#F4ECE3] dark:hover:bg-[#25201C] transition-colors cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#C85A32] hover:bg-[#B24E29] active:scale-95 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
              >
                {t.saveTrackBtn}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
