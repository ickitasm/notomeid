/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Image as ImageIcon,
  FileText,
  Upload,
  X,
  Loader2,
  ArrowLeft,
  BarChart2,
  Plus,
  Trash2,
  Check,
  Layers,
  Music,
  Play,
  Pause,
  Search,
  Youtube,
  MessageSquareOff,
  HeartOff,
  RefreshCw,
} from 'lucide-react';
import {
  NoteBackgroundId,
  SocialModerationStatus,
  SocialMusicTrack,
  SocialNoteTag,
  SocialPollData,
  SocialPostType,
  SocialProfile,
} from '../../types';
import {
  compressFeedPhotoToWebP,
  formatBytesCompact,
  validateImageFile,
} from '../../lib/imageCompression';
import {
  EXCLUSIVE_NOTE_BACKGROUNDS,
  STANDARD_NOTE_BACKGROUNDS,
  composeNotomediaContent,
  getNoteBackgroundOption,
  hasRichContentText,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import { getNotoplayItemById } from '../../lib/notoplayCatalog';
import {
  buildYoutubeNoCookieEmbedUrl,
  checkImageWithNsfwJs,
  checkTextModeration,
  extractYoutubeVideoId,
} from '../../lib/notomediaModeration';
import { NoteRichEditor } from './NoteRichEditor';
import {
  MentionAutocompleteDropdown,
  MentionMatchCandidate,
  applyMentionSelection,
  detectMentionAtCaret,
  filterMentionProfiles,
} from './MentionAutocompleteDropdown';

interface SelectedComposerPhoto {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
}

interface PostComposerViewProps {
  isDark?: boolean;
  profiles?: SocialProfile[];
  unlockedItems?: string[];
  equippedNoteTheme?: string | null;
  onCancel: () => void;
  onCreatePost: (input: {
    postType: SocialPostType;
    content: string;
    noteTag?: SocialNoteTag;
    imageFile?: File | null;
    imageFiles?: File[];
    youtubeVideoId?: string | null;
    musicTrack?: SocialMusicTrack | null;
    moderationStatus?: SocialModerationStatus;
  }) => Promise<{ success: boolean; error?: string }>;
}

const NOTE_TAGS: SocialNoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];
const MAX_NOTE_PLAIN_CHARS = 1500;
const MAX_MORE_CHARS = 800;
const MAX_MEDIA_PHOTOS = 3;
const MUSIC_RECOMMENDATION_SEEDS = [
  'indie pop',
  'acoustic chill',
  'lofi beats',
  'indonesian pop',
  'r&b soul',
  'jazz cafe',
  'night drive',
  'folk indie',
  'synth pop',
  'bedroom pop',
  'dream pop',
  'bossa nova',
  'piano instrumental',
  'alt pop',
  'neo soul',
  'city pop',
];

function shuffleTracksFisherYates(tracks: SocialMusicTrack[]): SocialMusicTrack[] {
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const PostComposerView: React.FC<PostComposerViewProps> = ({
  isDark = false,
  profiles = [],
  unlockedItems = [],
  equippedNoteTheme = null,
  onCancel,
  onCreatePost,
}) => {
  const defaultNoteBg = React.useMemo<NoteBackgroundId>(() => {
    if (equippedNoteTheme && unlockedItems.includes(equippedNoteTheme)) {
      const catItem = getNotoplayItemById(equippedNoteTheme);
      if (catItem?.noteBackgroundId) return catItem.noteBackgroundId;
    }
    return 'default';
  }, [equippedNoteTheme, unlockedItems]);

  const unlockedExclusiveBackgrounds = React.useMemo(
    () =>
      EXCLUSIVE_NOTE_BACKGROUNDS.filter(
        (opt) => opt.exclusiveItemId && unlockedItems.includes(opt.exclusiveItemId)
      ),
    [unlockedItems]
  );

  const [postType, setPostType] = useState<SocialPostType>('photo');
  const [noteHtml, setNoteHtml] = useState('');
  const [moreText, setMoreText] = useState('');
  const [noteTag, setNoteTag] = useState<SocialNoteTag>('Catatan');
  const [noteBackground, setNoteBackground] = useState<NoteBackgroundId>(defaultNoteBg);

  const [selectedPhotos, setSelectedPhotos] = useState<SelectedComposerPhoto[]>([]);
  const [compressingPreview, setCompressingPreview] = useState(false);
  const [checkingImageSafety, setCheckingImageSafety] = useState(false);

  // Mutually exclusive YouTube Video Embed state (Media tab)
  const [youtubeModeOpen, setYoutubeModeOpen] = useState(false);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');

  // @username mention autocomplete state for MORE textarea
  const [moreMentionCandidate, setMoreMentionCandidate] =
    useState<MentionMatchCandidate | null>(null);
  const [moreMentionIndex, setMoreMentionIndex] = useState(0);
  const moreTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Optional Poll state (off by default for both Media & Note)
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Optional External Music state via iTunes Search API
  const [musicEnabled, setMusicEnabled] = useState(false);
  const [musicPanelOpen, setMusicPanelOpen] = useState(false);
  const [musicQuery, setMusicQuery] = useState('');
  const [musicResults, setMusicResults] = useState<SocialMusicTrack[]>([]);
  const [musicSearching, setMusicSearching] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<SocialMusicTrack | null>(null);
  const [previewingUrl, setPreviewingUrl] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const musicFetchSeqRef = useRef(0);
  const lastSeedRef = useRef<string | null>(null);
  const backupMusicPoolRef = useRef<SocialMusicTrack[]>([]);
  const lastRecommendationFetchAtRef = useRef(0);

  // Optional Interaction Locks (both Media & Note)
  const [commentsDisabled, setCommentsDisabled] = useState(false);
  const [likesDisabled, setLikesDisabled] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedPhotosRef = useRef<SelectedComposerPhoto[]>([]);

  const stopPreviewAudio = () => {
    const audio = previewAudioRef.current;
    if (audio) {
      audio.pause();
      audio.onended = null;
      audio.onerror = null;
      previewAudioRef.current = null;
    }
    setPreviewingUrl(null);
  };

  useEffect(() => {
    selectedPhotosRef.current = selectedPhotos;
  }, [selectedPhotos]);

  useEffect(() => {
    return () => {
      selectedPhotosRef.current.forEach((p) => {
        URL.revokeObjectURL(p.previewUrl);
      });
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const moreMentionMatches = React.useMemo(() => {
    if (!moreMentionCandidate || profiles.length === 0) return [];
    return filterMentionProfiles(profiles, moreMentionCandidate.query, 5);
  }, [moreMentionCandidate, profiles]);

  useEffect(() => {
    setMoreMentionIndex(0);
  }, [moreMentionCandidate?.query]);

  const updateMoreMentionFromCaret = (textValue: string, caretPos: number | null) => {
    if (caretPos === null || caretPos === undefined) {
      setMoreMentionCandidate(null);
      return;
    }
    setMoreMentionCandidate(detectMentionAtCaret(textValue, caretPos));
  };

  const handleSelectMoreMention = (profile: SocialProfile) => {
    if (!moreMentionCandidate) return;
    const { nextText, nextCaretIndex } = applyMentionSelection(
      moreText,
      moreMentionCandidate,
      profile.username
    );
    const bounded = nextText.slice(0, MAX_MORE_CHARS);
    setMoreText(bounded);
    setMoreMentionCandidate(null);
    window.requestAnimationFrame(() => {
      const el = moreTextareaRef.current;
      if (!el) return;
      el.focus();
      const safeCaret = Math.min(nextCaretIndex, bounded.length);
      el.setSelectionRange(safeCaret, safeCaret);
    });
  };

  const extractedYoutubeId = React.useMemo(
    () => extractYoutubeVideoId(youtubeUrlInput),
    [youtubeUrlInput]
  );
  const youtubeEmbedPreviewUrl = React.useMemo(
    () => buildYoutubeNoCookieEmbedUrl(extractedYoutubeId),
    [extractedYoutubeId]
  );
  const hasActiveYoutube = youtubeModeOpen || Boolean(extractedYoutubeId);

  const handleOpenYoutubeMode = () => {
    if (selectedPhotos.length > 0 || compressingPreview) return;
    setYoutubeModeOpen(true);
    setError(null);
  };

  const handleClearYoutube = () => {
    setYoutubeUrlInput('');
    setYoutubeModeOpen(false);
    setError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (hasActiveYoutube) {
      setError('Tautan YouTube sedang aktif. Hapus tautan YouTube terlebih dahulu untuk memilih foto.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const pickedFiles = Array.from(e.target.files || []);
    if (pickedFiles.length === 0) return;

    const remainingSlots = MAX_MEDIA_PHOTOS - selectedPhotos.length;
    if (remainingSlots <= 0) {
      setError(`Maksimal ${MAX_MEDIA_PHOTOS} foto per postingan.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const overflowed = pickedFiles.length > remainingSlots;
    const candidates = pickedFiles.slice(0, remainingSlots);

    for (const file of candidates) {
      const validationError = validateImageFile(file);
      if (validationError) {
        setError(validationError);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    setError(
      overflowed
        ? `Maksimal ${MAX_MEDIA_PHOTOS} foto per postingan. Hanya ${remainingSlots} foto pertama yang ditambahkan.`
        : null
    );
    setCheckingImageSafety(true);
    setCompressingPreview(true);
    try {
      const processed: SelectedComposerPhoto[] = [];
      for (let i = 0; i < candidates.length; i += 1) {
        const file = candidates[i];
        const safetyResult = await checkImageWithNsfwJs(file);
        if (!safetyResult.allowed) {
          processed.forEach((p) => URL.revokeObjectURL(p.previewUrl));
          setError(
            safetyResult.reason ||
              'Foto terdeteksi mengandung konten sensitif/tidak senonoh dan dibatalkan otomatis.'
          );
          return;
        }
        const result = await compressFeedPhotoToWebP(file, 1080, 0.8);
        processed.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: result.previewUrl,
          width: result.width,
          height: result.height,
          sizeBytes: result.sizeBytes,
          mimeType: result.mimeType,
        });
      }
      setSelectedPhotos((prev) => [...prev, ...processed].slice(0, MAX_MEDIA_PHOTOS));
    } catch (err: any) {
      setError(err?.message || 'Gagal memproses pratinjau gambar.');
    } finally {
      setCheckingImageSafety(false);
      setCompressingPreview(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    setSelectedPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== photoId);
    });
    setError(null);
  };

  const handleClearImages = () => {
    setSelectedPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddPollOption = () => {
    if (pollOptions.length >= 4) return;
    setPollOptions((prev) => [...prev, '']);
  };

  const handleRemovePollOption = (index: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handlePollOptionChange = (index: number, nextValue: string) => {
    setPollOptions((prev) => prev.map((opt, idx) => (idx === index ? nextValue : opt)));
  };

  const handleTogglePreview = (trackPreviewUrl: string) => {
    if (!trackPreviewUrl) return;
    if (previewingUrl === trackPreviewUrl) {
      stopPreviewAudio();
      return;
    }

    stopPreviewAudio();
    const audio = new Audio(trackPreviewUrl);
    audio.volume = 0.85;
    audio.onended = () => {
      setPreviewingUrl((curr) => (curr === trackPreviewUrl ? null : curr));
    };
    audio.onerror = () => {
      setPreviewingUrl((curr) => (curr === trackPreviewUrl ? null : curr));
      setMusicError('Pratinjau audio tidak dapat diputar untuk lagu ini.');
    };
    previewAudioRef.current = audio;
    setPreviewingUrl(trackPreviewUrl);
    audio.play().catch(() => {
      setPreviewingUrl(null);
      setMusicError('Browser memblokir pemutaran pratinjau audio.');
    });
  };

  const fetchItunesTracks = async (term: string, limit = 8): Promise<SocialMusicTrack[]> => {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&limit=${limit}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    const rawResults = Array.isArray(data?.results) ? data.results : [];
    return rawResults
      .map((item: Record<string, unknown>) => {
        const title = typeof item.trackName === 'string' ? item.trackName.trim() : '';
        const artist = typeof item.artistName === 'string' ? item.artistName.trim() : '';
        const previewUrl = typeof item.previewUrl === 'string' ? item.previewUrl.trim() : '';
        const rawArt =
          typeof item.artworkUrl100 === 'string'
            ? item.artworkUrl100
            : typeof item.artworkUrl60 === 'string'
            ? item.artworkUrl60
            : '';
        const artworkUrl = rawArt.replace('100x100bb', '200x200bb');
        const trackViewUrl =
          typeof item.trackViewUrl === 'string' ? item.trackViewUrl.trim() : '';

        if (!title || !artist || !previewUrl) return null;
        return {
          title,
          artist,
          artworkUrl,
          previewUrl,
          trackViewUrl,
        };
      })
      .filter((item: SocialMusicTrack | null): item is SocialMusicTrack => item !== null);
  };

  const loadRecommendedItunesTracks = async () => {
    const now = Date.now();
    if (
      now - lastRecommendationFetchAtRef.current < 3000 &&
      backupMusicPoolRef.current.length > 0
    ) {
      const reshuffledBackup = shuffleTracksFisherYates(backupMusicPoolRef.current);
      const nextEight = reshuffledBackup.slice(0, 8);
      backupMusicPoolRef.current = reshuffledBackup.slice(8);
      setMusicResults(nextEight);
      setMusicError(null);
      setMusicSearching(false);
      return;
    }

    const seq = ++musicFetchSeqRef.current;
    const candidateSeeds = MUSIC_RECOMMENDATION_SEEDS.filter(
      (seed) => seed !== lastSeedRef.current
    );
    const pool = candidateSeeds.length > 0 ? candidateSeeds : MUSIC_RECOMMENDATION_SEEDS;
    const randomSeed = pool[Math.floor(Math.random() * pool.length)] || 'indie pop';
    lastSeedRef.current = randomSeed;

    setMusicSearching(true);
    setMusicError(null);
    try {
      const mapped = await fetchItunesTracks(randomSeed, 25);
      if (musicFetchSeqRef.current !== seq) return;
      const shuffled = shuffleTracksFisherYates(mapped);
      const displayed = shuffled.slice(0, 8);
      backupMusicPoolRef.current = shuffled.slice(8);
      lastRecommendationFetchAtRef.current = Date.now();
      setMusicResults(displayed);
      if (displayed.length === 0) {
        setMusicError('Belum ada rekomendasi lagu yang tersedia saat ini.');
      }
    } catch {
      if (musicFetchSeqRef.current !== seq) return;
      setMusicError('Gagal memuat rekomendasi lagu dari iTunes. Periksa koneksi internet Anda.');
    } finally {
      if (musicFetchSeqRef.current === seq) {
        setMusicSearching(false);
      }
    }
  };

  const handleSearchItunes = async () => {
    const cleanQuery = musicQuery.trim();
    if (!cleanQuery) {
      setMusicError('Ketik judul lagu atau nama artis terlebih dahulu.');
      return;
    }

    const seq = ++musicFetchSeqRef.current;
    setMusicSearching(true);
    setMusicError(null);
    stopPreviewAudio();
    try {
      const mapped = await fetchItunesTracks(cleanQuery, 8);
      if (musicFetchSeqRef.current !== seq) return;
      setMusicResults(mapped);
      if (mapped.length === 0) {
        setMusicError('Tidak ada lagu dengan pratinjau yang cocok. Coba kata kunci lain.');
      }
    } catch {
      if (musicFetchSeqRef.current !== seq) return;
      setMusicError('Gagal mencari lagu dari iTunes. Periksa koneksi internet Anda.');
    } finally {
      if (musicFetchSeqRef.current === seq) {
        setMusicSearching(false);
      }
    }
  };

  const handleToggleMusicOption = () => {
    if (musicEnabled) {
      musicFetchSeqRef.current += 1;
      stopPreviewAudio();
      setMusicEnabled(false);
      setMusicPanelOpen(false);
      setSelectedTrack(null);
      setMusicResults([]);
      setMusicQuery('');
      setMusicError(null);
      setMusicSearching(false);
    } else {
      setMusicEnabled(true);
      setMusicPanelOpen(true);
      void loadRecommendedItunesTracks();
    }
  };

  const handleSelectTrack = (track: SocialMusicTrack) => {
    stopPreviewAudio();
    setSelectedTrack(track);
    setMusicPanelOpen(false);
    setMusicError(null);
  };

  const handleRemoveSelectedTrack = () => {
    stopPreviewAudio();
    setSelectedTrack(null);
    setMusicPanelOpen(true);
    setMusicError(null);
    if (musicResults.length === 0) {
      void loadRecommendedItunesTracks();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || compressingPreview || checkingImageSafety) return;

    if (postType === 'photo') {
      if (youtubeModeOpen && selectedPhotos.length === 0) {
        if (!youtubeUrlInput.trim()) {
          setError('Masukkan tautan YouTube terlebih dahulu atau batalkan untuk memilih foto.');
          return;
        }
        if (!extractedYoutubeId) {
          setError(
            'Tautan YouTube tidak valid. Gunakan tautan youtube.com/watch?v=..., youtu.be/..., atau youtube.com/shorts/...'
          );
          return;
        }
      } else if (selectedPhotos.length === 0 && !extractedYoutubeId) {
        setError('Pilih minimal 1 foto atau masukkan tautan YouTube untuk postingan Media.');
        return;
      }
    }

    if (postType === 'note') {
      if (!hasRichContentText(noteHtml)) {
        setError('Tulis isi catatan terlebih dahulu sebelum menerbitkan.');
        return;
      }
      if (stripNotomediaHtmlToPlainText(noteHtml).length > MAX_NOTE_PLAIN_CHARS) {
        setError(`Isi catatan melebihi batas ${MAX_NOTE_PLAIN_CHARS} karakter.`);
        return;
      }
    }

    let resolvedPoll: SocialPollData | null = null;
    if (pollEnabled) {
      const cleanQuestion = pollQuestion.trim();
      const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!cleanQuestion || cleanOptions.length < 2) {
        setError('Lengkapi pertanyaan dan minimal 2 pilihan jawaban polling.');
        return;
      }
      resolvedPoll = {
        question: cleanQuestion.slice(0, 200),
        options: cleanOptions.slice(0, 4),
      };
    }

    // Layer 1 Client Text Gatekeeper
    const textToValidate = [
      postType === 'note' ? stripNotomediaHtmlToPlainText(noteHtml) : moreText,
      resolvedPoll?.question || '',
      ...(resolvedPoll?.options || []),
    ]
      .filter(Boolean)
      .join(' ');
    const textModeration = checkTextModeration(textToValidate);
    if (!textModeration.allowed) {
      setError(
        textModeration.reason ||
          'Teks mengandung kata-kata atau tautan yang tidak diizinkan.'
      );
      return;
    }

    const composedContent = composeNotomediaContent({
      postType,
      body: noteHtml,
      moreText: postType === 'photo' ? moreText : '',
      poll: resolvedPoll,
      noteBackground,
      commentsDisabled,
      likesDisabled,
    });

    const uploadFiles =
      postType === 'photo' && !hasActiveYoutube ? selectedPhotos.map((p) => p.file) : [];
    const submitYoutubeId =
      postType === 'photo' && uploadFiles.length === 0 ? extractedYoutubeId : null;

    stopPreviewAudio();
    setSubmitting(true);
    setError(null);
    const res = await onCreatePost({
      postType,
      content: composedContent,
      noteTag,
      imageFile: uploadFiles[0] ?? null,
      imageFiles: uploadFiles,
      youtubeVideoId: submitYoutubeId,
      musicTrack: selectedTrack,
      moderationStatus: 'pending',
    });
    setSubmitting(false);

    if (res.success) {
      selectedPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      onCancel();
    } else {
      setError(res.error || 'Gagal menerbitkan postingan.');
    }
  };

  const labelClass = `block text-xs font-semibold uppercase tracking-wider ${
    isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
  }`;

  return (
    <div className="notomedia-portal font-sans pb-28">
      {/* Dedicated Top Bar: Back Button + Clean "Buat Media" Title */}
      <div
        className={`border-b px-4 sm:px-5 py-3 flex items-center gap-3 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (submitting) return;
            stopPreviewAudio();
            onCancel();
          }}
          disabled={submitting}
          aria-label="Kembali"
          title="Kembali"
          className={`w-10 h-10 -ml-1.5 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            isDark
              ? 'text-[#F5F5F5] hover:bg-[#1E1E1E]'
              : 'text-[#2B241E] hover:bg-[#F4ECE3]'
          }`}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1
          className={`text-base sm:text-lg font-bold tracking-tight ${
            isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
          }`}
        >
          Buat Media
        </h1>
      </div>

      {/* Full-Page Form inside Centered Column */}
      <form onSubmit={handleSubmit} className="px-4 sm:px-5 py-5 space-y-5">
        {/* Segmented Mode Selector: Media | Note */}
        <div
          className={`grid grid-cols-2 gap-1 p-1 rounded-[2px] border ${
            isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setPostType('photo');
              setError(null);
            }}
            className={`min-h-[44px] px-3 rounded-[2px] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              postType === 'photo'
                ? isDark
                  ? 'bg-[#121212] text-[#C85A32] border border-[#C85A32]/50'
                  : 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Media</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPostType('note');
              setError(null);
            }}
            className={`min-h-[44px] px-3 rounded-[2px] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              postType === 'note'
                ? isDark
                  ? 'bg-[#121212] text-[#C85A32] border border-[#C85A32]/50'
                  : 'bg-[#FFFDF9] text-[#C85A32] border border-[#C85A32]/40'
                : isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#6F645A] hover:text-[#2B241E]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Note</span>
          </button>
        </div>

        {/* Media Uploader: 1–3 Carousel Photos OR Mutually Exclusive Public YouTube Link */}
        {postType === 'photo' && (
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Mutually Exclusive Media Source Switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={compressingPreview || checkingImageSafety || hasActiveYoutube}
                className={`min-h-[44px] px-3 py-2 rounded-[2px] border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                  hasActiveYoutube
                    ? isDark
                      ? 'border-[#222222] bg-[#0A0A0A] text-[#555555] cursor-not-allowed opacity-60'
                      : 'border-[#E2D8CA] bg-[#F4ECE3]/60 text-[#A19588] cursor-not-allowed opacity-60'
                    : selectedPhotos.length > 0
                    ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32] cursor-pointer'
                    : isDark
                    ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32] cursor-pointer'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32] cursor-pointer'
                }`}
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>Unggah Foto (1–3)</span>
              </button>

              <button
                type="button"
                onClick={handleOpenYoutubeMode}
                disabled={compressingPreview || checkingImageSafety || selectedPhotos.length > 0}
                className={`min-h-[44px] px-3 py-2 rounded-[2px] border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                  selectedPhotos.length > 0
                    ? isDark
                      ? 'border-[#222222] bg-[#0A0A0A] text-[#555555] cursor-not-allowed opacity-60'
                      : 'border-[#E2D8CA] bg-[#F4ECE3]/60 text-[#A19588] cursor-not-allowed opacity-60'
                    : hasActiveYoutube
                    ? 'border-[#C85A32] bg-[#C85A32]/12 text-[#C85A32] cursor-pointer'
                    : isDark
                    ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32] cursor-pointer'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32] cursor-pointer'
                }`}
              >
                <Youtube className="w-4 h-4 shrink-0 text-[#C85A32]" />
                <span>Tautan YouTube</span>
              </button>
            </div>

            {selectedPhotos.length > 0 ? (
              <div
                className={`rounded-[2px] border overflow-hidden ${
                  isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                }`}
              >
                <div
                  className={`p-2.5 grid gap-2.5 ${
                    selectedPhotos.length === 1
                      ? 'grid-cols-1'
                      : selectedPhotos.length === 2
                      ? 'grid-cols-2'
                      : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {selectedPhotos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className={`relative rounded-[2px] border overflow-hidden ${
                        isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
                      }`}
                    >
                      <img
                        src={photo.previewUrl}
                        alt={`Pratinjau foto ${idx + 1}`}
                        className={`w-full block ${
                          selectedPhotos.length === 1
                            ? 'max-h-80 object-contain mx-auto'
                            : 'aspect-square object-cover'
                        }`}
                      />

                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-white text-[10px] font-bold tabular-nums">
                        {idx + 1}/{selectedPhotos.length}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(photo.id)}
                        aria-label={`Hapus foto ${idx + 1}`}
                        title={`Hapus foto ${idx + 1}`}
                        className="absolute top-2 right-2 w-8 h-8 rounded-[2px] bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer touch-manipulation"
                      >
                        <X className="w-4 h-4" />
                      </button>

                      <div
                        className={`px-2 py-1 border-t text-[10px] tabular-nums truncate ${
                          isDark
                            ? 'border-[#262626] bg-[#121212] text-[#A8A8A8]'
                            : 'border-[#EAE2D8] bg-[#FFFDF9] text-[#6F645A]'
                        }`}
                      >
                        {photo.mimeType === 'image/jpeg' ? 'JPEG' : 'WebP'} {photo.width}×{photo.height} ·{' '}
                        {formatBytesCompact(photo.sizeBytes)}
                      </div>
                    </div>
                  ))}
                </div>

                {(compressingPreview || checkingImageSafety) && (
                  <div
                    className={`px-3 py-2 border-t flex items-center gap-2 text-xs ${
                      isDark
                        ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8]'
                        : 'border-[#EAE2D8] bg-[#FAF7F2] text-[#6F645A]'
                    }`}
                  >
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
                    <span>
                      {checkingImageSafety
                        ? 'Memeriksa keamanan & mengompresi foto tambahan...'
                        : 'Mengompresi foto tambahan...'}
                    </span>
                  </div>
                )}

                <div
                  className={`px-3 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                    isDark
                      ? 'border-[#262626] bg-[#121212] text-[#A8A8A8]'
                      : 'border-[#EAE2D8] bg-[#FFFDF9] text-[#6F645A]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                    <Layers className="w-3.5 h-3.5 text-[#C85A32]" />
                    <span>
                      {selectedPhotos.length}/{MAX_MEDIA_PHOTOS} foto siap diunggah
                    </span>
                  </span>
                  <div className="flex items-center gap-3">
                    {selectedPhotos.length < MAX_MEDIA_PHOTOS && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={compressingPreview || checkingImageSafety}
                        className="text-[#C85A32] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Foto</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleClearImages}
                      className={`font-medium cursor-pointer ${
                        isDark
                          ? 'text-[#A8A8A8] hover:text-rose-400'
                          : 'text-[#7B6F63] hover:text-rose-600'
                      }`}
                    >
                      Hapus Semua
                    </button>
                  </div>
                </div>
              </div>
            ) : hasActiveYoutube ? (
              <div
                className={`rounded-[2px] border p-4 space-y-3 ${
                  isDark ? 'border-[#262626] bg-[#000000]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="notomedia-youtube-url"
                    className={`text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                    }`}
                  >
                    <Youtube className="w-3.5 h-3.5 text-[#C85A32]" />
                    <span>YOUTUBE LINK</span>
                  </label>

                  <button
                    type="button"
                    onClick={handleClearYoutube}
                    aria-label="Hapus tautan YouTube"
                    title="Hapus tautan YouTube"
                    className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[2px] transition-colors cursor-pointer ${
                      isDark
                        ? 'text-[#A8A8A8] hover:text-rose-400 hover:bg-[#1A1A1A]'
                        : 'text-[#7B6F63] hover:text-rose-600 hover:bg-[#EFE8DD]'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <input
                  id="notomedia-youtube-url"
                  type="url"
                  value={youtubeUrlInput}
                  onChange={(e) => {
                    setYoutubeUrlInput(e.target.value);
                    setError(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                  className={`w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                    isDark
                      ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5] placeholder-[#A8A8A8]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                  }`}
                />

                {youtubeUrlInput.trim() && !extractedYoutubeId && (
                  <p className={`text-xs font-medium ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                    ID video YouTube 11-karakter belum terdeteksi dari tautan tersebut.
                  </p>
                )}

                {youtubeEmbedPreviewUrl && (
                  <div className="space-y-1.5">
                    <div
                      className={`w-full aspect-video rounded-[2px] overflow-hidden border ${
                        isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-black'
                      }`}
                    >
                      <iframe
                        src={youtubeEmbedPreviewUrl}
                        title="Pratinjau Video YouTube"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        className="w-full h-full border-0"
                      />
                    </div>
                    <p
                      className={`text-[11px] tabular-nums ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                      }`}
                    >
                      Pratinjau aktif · ID Video:{' '}
                      <span className="font-semibold text-[#C85A32]">{extractedYoutubeId}</span>
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={compressingPreview || checkingImageSafety}
                className={`w-full py-10 px-4 rounded-[2px] border border-dashed text-center flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isDark
                    ? 'border-[#333333] hover:border-[#C85A32] bg-[#121212] hover:bg-[#1A1A1A]'
                    : 'border-[#CBBFAE] hover:border-[#C85A32] bg-[#FFFDF9] hover:bg-[#F5EFE6]'
                }`}
              >
                {compressingPreview || checkingImageSafety ? (
                  <>
                    <Loader2 className="w-6 h-6 text-[#C85A32] animate-spin" />
                    <span
                      className={`text-sm font-medium ${
                        isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                      }`}
                    >
                      {checkingImageSafety
                        ? 'Memeriksa keamanan foto & mengompresi (maks. 1080px)...'
                        : 'Mengompresi gambar (maks. 1080px)...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-[#C85A32]" />
                    <span
                      className={`text-sm font-semibold ${
                        isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                      }`}
                    >
                      Pilih 1–3 Foto dari Perangkat
                    </span>
                    <span className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                      Otomatis disaring keamanan &amp; dikompresi WebP/JPEG (maks. 1080px)
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* LABELS Selector */}
        <div className="space-y-1.5">
          <label className={labelClass}>LABELS</label>
          <div className="flex flex-wrap gap-2">
            {NOTE_TAGS.map((tag) => {
              const active = noteTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNoteTag(tag)}
                  className={`min-h-[38px] px-3 rounded-[2px] border text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#C85A32]'
                      : isDark
                      ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E]'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        {/* Note Background Color Selector + Live Rich Text Editor (Note Mode) */}
        {postType === 'note' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={labelClass}>WARNA LATAR</span>
                <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}>
                  {getNoteBackgroundOption(noteBackground)?.label || 'Default'}
                </span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {STANDARD_NOTE_BACKGROUNDS.map((opt) => {
                  const active = noteBackground === opt.id;
                  const swatchBgClass =
                    opt.id === 'default'
                      ? isDark
                        ? 'bg-[#121212]'
                        : 'bg-[#FFFDF9]'
                      : opt.bgClass;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNoteBackground(opt.id)}
                      aria-label={`Warna latar ${opt.label}${opt.kind === 'gradient' ? ' (Gradasi)' : ''}`}
                      aria-pressed={active}
                      title={opt.label}
                      className={`group relative h-11 rounded-[2px] border flex items-center justify-center transition-all cursor-pointer touch-manipulation ${swatchBgClass} ${
                        active
                          ? 'border-[#C85A32] ring-2 ring-[#C85A32]/40'
                          : isDark
                          ? 'border-[#262626] hover:border-[#C85A32]/70'
                          : 'border-[#D9CEBF] hover:border-[#C85A32]/70'
                      }`}
                    >
                      {opt.id === 'default' && !active ? (
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider ${
                            isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                          }`}
                        >
                          Polos
                        </span>
                      ) : active ? (
                        <Check
                          className={`w-4 h-4 stroke-[2.5] ${
                            opt.id === 'default' && isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                          }`}
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {unlockedExclusiveBackgrounds.length > 0 && (
                <div className="pt-1.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#C85A32]">
                      Note Pallete Notoplay
                    </span>
                    <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}>
                      {unlockedExclusiveBackgrounds.length}/{EXCLUSIVE_NOTE_BACKGROUNDS.length} terbuka
                    </span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {unlockedExclusiveBackgrounds.map((opt) => {
                      const active = noteBackground === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNoteBackground(opt.id)}
                          aria-label={`Note Pallete ${opt.label}`}
                          aria-pressed={active}
                          title={`${opt.label} (Notoplay)`}
                          className={`relative h-11 rounded-[2px] border flex items-center justify-center transition-all cursor-pointer touch-manipulation ${opt.bgClass} ${
                            active
                              ? 'border-[#C85A32] ring-2 ring-[#C85A32]/40'
                              : isDark
                              ? 'border-[#262626] hover:border-[#C85A32]/70'
                              : 'border-[#D9CEBF] hover:border-[#C85A32]/70'
                          }`}
                        >
                          {active && (
                            <Check
                              className={`w-4 h-4 stroke-[2.5] ${
                                opt.isDarkSurface ? 'text-[#FAF7F2]' : 'text-[#2B241E]'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="notomedia-note-editor" className={labelClass}>
                ISI CATATAN
              </label>
              <NoteRichEditor
                value={noteHtml}
                onChange={setNoteHtml}
                isDark={isDark}
                noteBackground={noteBackground}
                maxPlainLength={MAX_NOTE_PLAIN_CHARS}
                profiles={profiles}
              />
            </div>
          </>
        )}

        {/* MORE Input (Media Mode Only — Hidden in Note Mode, supports @username mentions) */}
        {postType === 'photo' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="notomedia-post-more" className={labelClass}>
                MORE
              </label>
              <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
                {moreText.length}/{MAX_MORE_CHARS}
              </span>
            </div>
            <div className="relative">
              <textarea
                ref={moreTextareaRef}
                id="notomedia-post-more"
                value={moreText}
                onChange={(e) => {
                  const nextVal = e.target.value.slice(0, MAX_MORE_CHARS);
                  setMoreText(nextVal);
                  updateMoreMentionFromCaret(nextVal, e.target.selectionStart);
                }}
                onClick={(e) =>
                  updateMoreMentionFromCaret(moreText, e.currentTarget.selectionStart)
                }
                onKeyUp={(e) => {
                  if (['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
                    return;
                  }
                  updateMoreMentionFromCaret(moreText, e.currentTarget.selectionStart);
                }}
                onKeyDown={(e) => {
                  if (moreMentionMatches.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setMoreMentionIndex((prev) => (prev + 1) % moreMentionMatches.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setMoreMentionIndex((prev) =>
                      prev - 1 < 0 ? moreMentionMatches.length - 1 : prev - 1
                    );
                  } else if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    const picked = moreMentionMatches[moreMentionIndex] || moreMentionMatches[0];
                    if (picked) handleSelectMoreMention(picked);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setMoreMentionCandidate(null);
                  }
                }}
                onBlur={() => {
                  window.setTimeout(() => setMoreMentionCandidate(null), 150);
                }}
                maxLength={MAX_MORE_CHARS}
                rows={3}
                placeholder="Ceritakan konteks singkat di balik foto ini (ketik @ untuk mention pengguna)..."
                className={`w-full px-3.5 py-3 rounded-[2px] border text-[15px] leading-relaxed focus:outline-hidden focus:border-[#C85A32] resize-y ${
                  isDark
                    ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5] placeholder-[#A8A8A8]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                }`}
              />
              <MentionAutocompleteDropdown
                profiles={moreMentionMatches}
                activeIndex={moreMentionIndex}
                isDark={isDark}
                placement="below"
                onSelect={handleSelectMoreMention}
              />
            </div>
          </div>
        )}

        {/* Unified 4-Option Interactive Controls Panel (Polling, Musik, Nonaktifkan Komentar, Nonaktifkan Like) */}
        <div
          className={`rounded-[2px] border overflow-hidden divide-y ${
            isDark
              ? 'border-[#262626] bg-[#000000] divide-[#262626]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] divide-[#EAE2D8]'
          }`}
        >
          {/* 1. Polling */}
          <div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <BarChart2 className="w-4 h-4 text-[#C85A32] shrink-0" />
                <span
                  className={`text-sm font-semibold truncate ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                >
                  Polling
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={pollEnabled}
                aria-label="Polling"
                onClick={() => {
                  setPollEnabled((prev) => !prev);
                  setError(null);
                }}
                className={`relative inline-flex items-center w-14 h-8 p-1 rounded-[2px] border transition-colors shrink-0 cursor-pointer ${
                  pollEnabled
                    ? 'bg-[#C85A32] border-[#A84824]'
                    : isDark
                    ? 'bg-[#161311] border-[#3D352E]'
                    : 'bg-[#EAE2D7] border-[#C9BEB0]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-[2px] border border-black/15 transition-transform duration-150 ${
                    isDark ? 'bg-[#EDE3D8]' : 'bg-[#FFFDF9]'
                  } ${pollEnabled ? 'translate-x-6' : 'translate-x-0'}`}
                />
              </button>
            </div>

            {pollEnabled && (
              <div
                className={`px-4 py-4 border-t space-y-3.5 ${
                  isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#EAE2D8] bg-[#FAF7F2]/60'
                }`}
              >
                <div className="space-y-1.5">
                  <label htmlFor="notomedia-poll-question" className={labelClass}>
                    Pertanyaan Polling
                  </label>
                  <input
                    id="notomedia-poll-question"
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    maxLength={200}
                    placeholder="Tulis pertanyaan jajak pendapat..."
                    className={`w-full min-h-[42px] px-3.5 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                      isDark
                        ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                        : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                    }`}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={labelClass}>Pilihan Jawaban ({pollOptions.length}/4)</span>
                  </div>

                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                        maxLength={80}
                        placeholder={`Pilihan ${idx + 1}`}
                        aria-label={`Pilihan polling ${idx + 1}`}
                        className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                          isDark
                            ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                            : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                        }`}
                      />

                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePollOption(idx)}
                          aria-label={`Hapus pilihan ${idx + 1}`}
                          title="Hapus pilihan"
                          className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                            isDark
                              ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-rose-400 hover:border-rose-900'
                              : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#7B6F63] hover:text-rose-600 hover:border-rose-300'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}

                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      onClick={handleAddPollOption}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isDark
                          ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                          : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5 text-[#C85A32]" />
                      <span>Tambah Pilihan</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Musik */}
          <div>
            <div className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Music className="w-4 h-4 text-[#C85A32] shrink-0" />
                <span
                  className={`text-sm font-semibold truncate ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                >
                  Musik
                </span>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={musicEnabled}
                aria-label="Musik"
                onClick={handleToggleMusicOption}
                className={`relative inline-flex items-center w-14 h-8 p-1 rounded-[2px] border transition-colors shrink-0 cursor-pointer ${
                  musicEnabled
                    ? 'bg-[#C85A32] border-[#A84824]'
                    : isDark
                    ? 'bg-[#161311] border-[#3D352E]'
                    : 'bg-[#EAE2D7] border-[#C9BEB0]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-[2px] border border-black/15 transition-transform duration-150 ${
                    isDark ? 'bg-[#EDE3D8]' : 'bg-[#FFFDF9]'
                  } ${musicEnabled ? 'translate-x-6' : 'translate-x-0'}`}
                />
              </button>
            </div>

            {musicEnabled && selectedTrack && (
              <div
                className={`px-4 py-3 border-t flex items-center gap-3 ${
                  isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#EAE2D8] bg-[#FFFDF9]'
                }`}
              >
                {selectedTrack.artworkUrl ? (
                  <img
                    src={selectedTrack.artworkUrl}
                    alt={selectedTrack.title}
                    referrerPolicy="no-referrer"
                    className={`w-11 h-11 rounded-[2px] object-cover border shrink-0 ${
                      isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                    }`}
                  />
                ) : (
                  <div
                    className={`w-11 h-11 rounded-[2px] border flex items-center justify-center shrink-0 ${
                      isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                    }`}
                  >
                    <Music className="w-5 h-5 text-[#C85A32]" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-semibold truncate ${
                      isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                    }`}
                  >
                    {selectedTrack.title}
                  </p>
                  <p className={`text-xs truncate ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                    {selectedTrack.artist}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMusicPanelOpen((prev) => {
                      if (prev) stopPreviewAudio();
                      return !prev;
                    });
                  }}
                  className={`min-h-[36px] px-2.5 py-1 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    isDark
                      ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                  }`}
                >
                  {musicPanelOpen ? 'Tutup' : 'Ganti'}
                </button>

                <button
                  type="button"
                  onClick={() => handleTogglePreview(selectedTrack.previewUrl)}
                  aria-label={
                    previewingUrl === selectedTrack.previewUrl
                      ? `Jeda pratinjau ${selectedTrack.title}`
                      : `Putar pratinjau ${selectedTrack.title}`
                  }
                  className={`min-w-[38px] min-h-[38px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    previewingUrl === selectedTrack.previewUrl
                      ? 'border-[#C85A32] bg-[#C85A32] text-white'
                      : isDark
                      ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                  }`}
                >
                  {previewingUrl === selectedTrack.previewUrl ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleRemoveSelectedTrack}
                  aria-label="Hapus lagu terpilih"
                  title="Hapus lagu"
                  className={`min-w-[38px] min-h-[38px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    isDark
                      ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-rose-400 hover:border-rose-900'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#7B6F63] hover:text-rose-600 hover:border-rose-300'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {musicEnabled && musicPanelOpen && (
              <div
                className={`px-4 py-4 border-t space-y-3 ${
                  isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#EAE2D8] bg-[#FAF7F2]/60'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                      }`}
                    />
                    <input
                      type="text"
                      value={musicQuery}
                      onChange={(e) => setMusicQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSearchItunes();
                        }
                      }}
                      placeholder="Cari judul lagu atau nama artis..."
                      aria-label="Cari lagu di iTunes"
                      className={`w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                        isDark
                          ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                          : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSearchItunes()}
                    disabled={musicSearching}
                    className="min-h-[40px] px-4 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {musicSearching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Cari</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopPreviewAudio();
                      void loadRecommendedItunesTracks();
                    }}
                    disabled={musicSearching}
                    aria-label="Acak Ulang rekomendasi lagu"
                    title="Acak Ulang"
                    className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                        : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32]'
                    }`}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${musicSearching ? 'animate-spin text-[#C85A32]' : ''}`}
                    />
                  </button>
                </div>

                {musicError && (
                  <p className={`text-xs ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                    {musicError}
                  </p>
                )}

                {musicSearching && musicResults.length === 0 && (
                  <div
                    className={`py-4 flex items-center justify-center gap-2 text-xs ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                    }`}
                  >
                    <Loader2 className="w-4 h-4 animate-spin text-[#C85A32]" />
                    <span>Memuat rekomendasi lagu...</span>
                  </div>
                )}

                {musicResults.length > 0 && (
                  <div
                    className={`divide-y rounded-[2px] border max-h-48 overflow-y-auto ${
                      isDark
                        ? 'divide-[#262626] border-[#262626] bg-[#000000]'
                        : 'divide-[#EAE2D8] border-[#D9CEBF] bg-[#FFFDF9]'
                    }`}
                  >
                    {musicResults.map((track, idx) => {
                      const isPreviewing = previewingUrl === track.previewUrl;
                      const isPicked = selectedTrack?.previewUrl === track.previewUrl;
                      return (
                        <div
                          key={`${track.previewUrl}-${idx}`}
                          className="p-2.5 flex items-center gap-2.5"
                        >
                          {track.artworkUrl ? (
                            <img
                              src={track.artworkUrl}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className={`w-10 h-10 rounded-[2px] object-cover border shrink-0 ${
                                isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                              }`}
                            />
                          ) : (
                            <div
                              className={`w-10 h-10 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                              }`}
                            >
                              <Music className="w-4 h-4 text-[#C85A32]" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs sm:text-sm font-semibold truncate ${
                                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                              }`}
                            >
                              {track.title}
                            </p>
                            <p
                              className={`text-[11px] truncate ${
                                isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                              }`}
                            >
                              {track.artist}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleTogglePreview(track.previewUrl)}
                            aria-label={isPreviewing ? `Jeda ${track.title}` : `Putar ${track.title}`}
                            title={isPreviewing ? 'Jeda pratinjau' : 'Putar pratinjau'}
                            className={`min-w-[36px] min-h-[36px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                              isPreviewing
                                ? 'border-[#C85A32] bg-[#C85A32] text-white'
                                : isDark
                                ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                            }`}
                          >
                            {isPreviewing ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectTrack(track)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-[2px] text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                              isPicked
                                ? 'bg-[#5B7A58] text-white'
                                : 'bg-[#C85A32] hover:bg-[#B24E29] text-white'
                            }`}
                          >
                            {isPicked ? 'Dipilih' : 'Pilih'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Nonaktifkan Komentar */}
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <MessageSquareOff className="w-4 h-4 text-[#C85A32] shrink-0" />
              <span
                className={`text-sm font-semibold truncate ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                Nonaktifkan Komentar
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={commentsDisabled}
              aria-label="Nonaktifkan Komentar"
              onClick={() => setCommentsDisabled((prev) => !prev)}
              className={`relative inline-flex items-center w-14 h-8 p-1 rounded-[2px] border transition-colors shrink-0 cursor-pointer ${
                commentsDisabled
                  ? 'bg-[#C85A32] border-[#A84824]'
                  : isDark
                  ? 'bg-[#161311] border-[#3D352E]'
                  : 'bg-[#EAE2D7] border-[#C9BEB0]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-[2px] border border-black/15 transition-transform duration-150 ${
                  isDark ? 'bg-[#EDE3D8]' : 'bg-[#FFFDF9]'
                } ${commentsDisabled ? 'translate-x-6' : 'translate-x-0'}`}
              />
            </button>
          </div>

          {/* 4. Nonaktifkan Like */}
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <HeartOff className="w-4 h-4 text-[#C85A32] shrink-0" />
              <span
                className={`text-sm font-semibold truncate ${
                  isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                }`}
              >
                Nonaktifkan Like
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={likesDisabled}
              aria-label="Nonaktifkan Like"
              onClick={() => setLikesDisabled((prev) => !prev)}
              className={`relative inline-flex items-center w-14 h-8 p-1 rounded-[2px] border transition-colors shrink-0 cursor-pointer ${
                likesDisabled
                  ? 'bg-[#C85A32] border-[#A84824]'
                  : isDark
                  ? 'bg-[#161311] border-[#3D352E]'
                  : 'bg-[#EAE2D7] border-[#C9BEB0]'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-[2px] border border-black/15 transition-transform duration-150 ${
                  isDark ? 'bg-[#EDE3D8]' : 'bg-[#FFFDF9]'
                } ${likesDisabled ? 'translate-x-6' : 'translate-x-0'}`}
              />
            </button>
          </div>
        </div>

        {error && (
          <div
            className={`p-3 rounded-[2px] border text-xs font-medium ${
              isDark
                ? 'border-rose-900/50 bg-rose-950/40 text-rose-300'
                : 'border-rose-300 bg-rose-50 text-rose-700'
            }`}
          >
            {error}
          </div>
        )}

        {/* Bottom Form Actions (Following Natural Reading Flow) */}
        <div
          className={`pt-4 border-t flex items-center justify-end gap-2.5 ${
            isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (submitting) return;
              stopPreviewAudio();
              onCancel();
            }}
            disabled={submitting}
            className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-medium transition-colors cursor-pointer ${
              isDark
                ? 'border-[#262626] text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1E1E1E]'
                : 'border-[#D8CEC1] text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#F4ECE3]'
            }`}
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting || compressingPreview || checkingImageSafety}
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Menerbitkan...' : 'Terbitkan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
