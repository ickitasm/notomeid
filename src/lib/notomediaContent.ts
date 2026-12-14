/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  NoteBackgroundId,
  SocialMusicTrack,
  SocialPollData,
  SocialPostType,
} from '../types';

const POLL_BLOCK_REGEX = /\[\[poll:([^\]]+)\]\]/g;
const MORE_BLOCK_REGEX = /\[\[more:([^\]]+)\]\]/g;
const BG_BLOCK_REGEX = /\[\[bg:([^\]]+)\]\]/g;
const MEDIA_BLOCK_REGEX = /\[\[media:([^\]]+)\]\]/g;
const MUSIC_BLOCK_REGEX = /\[\[music:([^\]]+)\]\]/g;
const YOUTUBE_BLOCK_REGEX = /\[\[yt:([A-Za-z0-9_-]{11})\]\]/g;
const POLL_VOTE_REGEX = /^\[\[pollvote:(\d+)\]\]$/;
const NO_COMMENT_TOKEN_REGEX = /\[\[nocomment\]\]/g;
const NO_LIKE_TOKEN_REGEX = /\[\[nolike\]\]/g;

export interface NoteBackgroundOption {
  id: NoteBackgroundId;
  label: string;
  kind: 'default' | 'solid' | 'gradient';
  backgroundCss: string;
  bgClass: string;
  textClass?: string;
  borderClass?: string;
  swatchClass?: string;
  exclusiveItemId?: string;
  isDarkSurface?: boolean;
}

export const NOTE_BACKGROUNDS: NoteBackgroundOption[] = [
  {
    id: 'default',
    label: 'Default',
    kind: 'default',
    backgroundCss: '',
    bgClass: '',
  },
  {
    id: 'sand',
    label: 'Warm Cream',
    kind: 'solid',
    backgroundCss: '#F7EFE2',
    bgClass: 'bg-[#F7EFE2]',
  },
  {
    id: 'sage',
    label: 'Soft Sage',
    kind: 'solid',
    backgroundCss: '#E8F1E8',
    bgClass: 'bg-[#E8F1E8]',
  },
  {
    id: 'mist',
    label: 'Mist Blue',
    kind: 'solid',
    backgroundCss: '#E6EFF7',
    bgClass: 'bg-[#E6EFF7]',
  },
  {
    id: 'rose',
    label: 'Blush Rose',
    kind: 'solid',
    backgroundCss: '#F8E8EA',
    bgClass: 'bg-[#F8E8EA]',
  },
  {
    id: 'sunrise',
    label: 'Sunrise Warm',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #FBF0DF 0%, #F7DFCF 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#FBF0DF_0%,#F7DFCF_100%)]',
  },
  {
    id: 'morning',
    label: 'Morning Mist',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #E8F3F1 0%, #E7EDF9 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#E8F3F1_0%,#E7EDF9_100%)]',
  },
  {
    id: 'dusk',
    label: 'Dusk Lavender',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #EFEAF8 0%, #F8E8EE 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#EFEAF8_0%,#F8E8EE_100%)]',
  },
  // Exclusive Notoplay Note Pallete (11)
  {
    id: 'matcha_latte',
    label: 'Matcha Latte',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #E4F1DA 0%, #F6F2E2 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#E4F1DA_0%,#F6F2E2_100%)]',
    exclusiveItemId: 'theme_matcha_latte',
  },
  {
    id: 'toasted_almond',
    label: 'Toasted Almond',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #F5E6D3 0%, #EAD4B8 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#F5E6D3_0%,#EAD4B8_100%)]',
    exclusiveItemId: 'theme_toasted_almond',
  },
  {
    id: 'paper_kraft',
    label: 'Paper Kraft',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #EBD9C1 0%, #DEC7A6 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#EBD9C1_0%,#DEC7A6_100%)]',
    exclusiveItemId: 'theme_paper_kraft',
  },
  {
    id: 'terracotta_clay',
    label: 'Terracotta Clay',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #F8DDD0 0%, #EFC2AC 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#F8DDD0_0%,#EFC2AC_100%)]',
    exclusiveItemId: 'theme_terracotta_clay',
  },
  {
    id: 'blueberry_milk',
    label: 'Blueberry Milk',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #E2E9FA 0%, #EDE4F8 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#E2E9FA_0%,#EDE4F8_100%)]',
    exclusiveItemId: 'theme_blueberry_milk',
  },
  {
    id: 'honey_butter',
    label: 'Honey Butter',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #FDF0C8 0%, #F7DF9C 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#FDF0C8_0%,#F7DF9C_100%)]',
    exclusiveItemId: 'theme_honey_butter',
  },
  {
    id: 'midnight_espresso',
    label: 'Midnight Espresso',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #241913 0%, #160E0A 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#241913_0%,#160E0A_100%)]',
    exclusiveItemId: 'theme_midnight_espresso',
    isDarkSurface: true,
  },
  {
    id: 'sakura_parchment',
    label: 'Sakura Parchment',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #FCE7EE 0%, #F6E6D8 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#FCE7EE_0%,#F6E6D8_100%)]',
    exclusiveItemId: 'theme_sakura_parchment',
  },
  {
    id: 'retro_blueprint',
    label: 'Retro Blueprint',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #E2EEF9 0%, #D2E4F6 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#E2EEF9_0%,#D2E4F6_100%)]',
    exclusiveItemId: 'theme_retro_blueprint',
  },
  {
    id: 'aurora_silk',
    label: 'Aurora Silk',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #DAF3EE 0%, #E7E5FB 52%, #FCE3EE 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#DAF3EE_0%,#E7E5FB_52%,#FCE3EE_100%)]',
    exclusiveItemId: 'theme_aurora_silk',
  },
  {
    id: 'obsidian_gold_foil',
    label: 'Obsidian Gold Foil',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #171512 0%, #2A2214 55%, #171512 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#171512_0%,#2A2214_55%,#171512_100%)]',
    exclusiveItemId: 'theme_obsidian_gold_foil',
    isDarkSurface: true,
  },
  {
    id: 'winter_frost',
    label: 'Winter Frost',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 52%, #E0F2FE 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#EFF6FF_0%,#DBEAFE_52%,#E0F2FE_100%)]',
    exclusiveItemId: 'note_winter_frost',
    isDarkSurface: false,
  },
  // Tambahan Exclusive Notoplay Note Pallete (10)
  {
    id: 'vanilla_cream',
    label: 'Vanilla Cream',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #FFFDF0 0%, #F9ECC7 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#FFFDF0_0%,#F9ECC7_100%)]',
    textClass: 'text-[#2B241E]',
    borderClass: 'border-[#E6D5A7]',
    swatchClass: 'bg-[linear-gradient(135deg,#FFFDF0_0%,#F9ECC7_100%)]',
    exclusiveItemId: 'theme_vanilla_cream',
    isDarkSurface: false,
  },
  {
    id: 'mint_breeze',
    label: 'Mint Breeze',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #E3F9F1 0%, #D0F2E6 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#E3F9F1_0%,#D0F2E6_100%)]',
    textClass: 'text-[#1E3A2F]',
    borderClass: 'border-[#A7DFC9]',
    swatchClass: 'bg-[linear-gradient(135deg,#E3F9F1_0%,#D0F2E6_100%)]',
    exclusiveItemId: 'theme_mint_breeze',
    isDarkSurface: false,
  },
  {
    id: 'peach_sorbet',
    label: 'Peach Sorbet',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #FFEDE3 0%, #FCD6C7 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#FFEDE3_0%,#FCD6C7_100%)]',
    textClass: 'text-[#3B231D]',
    borderClass: 'border-[#F2B8A4]',
    swatchClass: 'bg-[linear-gradient(135deg,#FFEDE3_0%,#FCD6C7_100%)]',
    exclusiveItemId: 'theme_peach_sorbet',
    isDarkSurface: false,
  },
  {
    id: 'lavender_mist',
    label: 'Lavender Mist',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #F1ECFC 0%, #E5DCF9 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#F1ECFC_0%,#E5DCF9_100%)]',
    textClass: 'text-[#2E2544]',
    borderClass: 'border-[#CBBCEB]',
    swatchClass: 'bg-[linear-gradient(135deg,#F1ECFC_0%,#E5DCF9_100%)]',
    exclusiveItemId: 'theme_lavender_mist',
    isDarkSurface: false,
  },
  {
    id: 'pistachio_gelato',
    label: 'Pistachio Gelato',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #ECF5DE 0%, #DAEAC4 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#ECF5DE_0%,#DAEAC4_100%)]',
    textClass: 'text-[#263518]',
    borderClass: 'border-[#BED69B]',
    swatchClass: 'bg-[linear-gradient(135deg,#ECF5DE_0%,#DAEAC4_100%)]',
    exclusiveItemId: 'theme_pistachio_gelato',
    isDarkSurface: false,
  },
  {
    id: 'caramel_macchiato',
    label: 'Caramel Macchiato',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #F4E1C9 0%, #E5C49E 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#F4E1C9_0%,#E5C49E_100%)]',
    textClass: 'text-[#362214]',
    borderClass: 'border-[#CFA77B]',
    swatchClass: 'bg-[linear-gradient(135deg,#F4E1C9_0%,#E5C49E_100%)]',
    exclusiveItemId: 'theme_caramel_macchiato',
    isDarkSurface: false,
  },
  {
    id: 'sunset_rose',
    label: 'Sunset Rose',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #FFE1E8 0%, #FBC8B5 52%, #F9D99A 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#FFE1E8_0%,#FBC8B5_52%,#F9D99A_100%)]',
    textClass: 'text-[#3B1E26]',
    borderClass: 'border-[#F2AE9D]',
    swatchClass: 'bg-[linear-gradient(135deg,#FFE1E8_0%,#FBC8B5_52%,#F9D99A_100%)]',
    exclusiveItemId: 'theme_sunset_rose',
    isDarkSurface: false,
  },
  {
    id: 'starlight_indigo',
    label: 'Starlight Indigo',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #151B3B 0%, #252E63 52%, #1B204A 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#151B3B_0%,#252E63_52%,#1B204A_100%)]',
    textClass: 'text-[#FAF7F2]',
    borderClass: 'border-[#434F96]',
    swatchClass: 'bg-[linear-gradient(135deg,#151B3B_0%,#252E63_52%,#1B204A_100%)]',
    exclusiveItemId: 'theme_starlight_indigo',
    isDarkSurface: true,
  },
  {
    id: 'velvet_crimson',
    label: 'Velvet Crimson',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #3B0A17 0%, #5C1124 52%, #2B0711 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#3B0A17_0%,#5C1124_52%,#2B0711_100%)]',
    textClass: 'text-[#FAF7F2]',
    borderClass: 'border-[#881337]',
    swatchClass: 'bg-[linear-gradient(135deg,#3B0A17_0%,#5C1124_52%,#2B0711_100%)]',
    exclusiveItemId: 'theme_velvet_crimson',
    isDarkSurface: true,
  },
  {
    id: 'hologram_pearl',
    label: 'Hologram Pearl',
    kind: 'gradient',
    backgroundCss: 'linear-gradient(135deg, #E6FAFF 0%, #F2E8FF 50%, #FFE8F5 100%)',
    bgClass: 'bg-[linear-gradient(135deg,#E6FAFF_0%,#F2E8FF_50%,#FFE8F5_100%)]',
    textClass: 'text-[#242338]',
    borderClass: 'border-[#B8E6F7]',
    swatchClass: 'bg-[linear-gradient(135deg,#E6FAFF_0%,#F2E8FF_50%,#FFE8F5_100%)]',
    exclusiveItemId: 'theme_hologram_pearl',
    isDarkSurface: false,
  },
];

export const STANDARD_NOTE_BACKGROUNDS: NoteBackgroundOption[] = NOTE_BACKGROUNDS.filter(
  (opt) => !opt.exclusiveItemId
);

export const EXCLUSIVE_NOTE_BACKGROUNDS: NoteBackgroundOption[] = NOTE_BACKGROUNDS.filter(
  (opt) => Boolean(opt.exclusiveItemId)
);

const NOTE_BACKGROUND_MAP = new Map<NoteBackgroundId, NoteBackgroundOption>(
  NOTE_BACKGROUNDS.map((opt) => [opt.id, opt])
);

export function normalizeNoteBackgroundId(candidate?: string | null): NoteBackgroundId {
  if (!candidate) return 'default';
  const cleaned = candidate.trim().toLowerCase() as NoteBackgroundId;
  return NOTE_BACKGROUND_MAP.has(cleaned) ? cleaned : 'default';
}

export function getNoteBackgroundOption(
  candidate?: string | null
): NoteBackgroundOption | null {
  const normalized = normalizeNoteBackgroundId(candidate);
  if (normalized === 'default') return null;
  return NOTE_BACKGROUND_MAP.get(normalized) || null;
}

export function isNotomediaBotUsername(username?: string | null): boolean {
  if (typeof username !== 'string') return false;
  const normalized = username.trim().toLowerCase();
  if (!normalized) return false;
  return normalized === 'notobot' || normalized.endsWith('_bot');
}

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'h1',
  'h2',
  'ul',
  'ol',
  'li',
  'blockquote',
  'div',
]);

const DROP_WITH_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
]);

const BLOCK_LEVEL_TAGS = new Set(['p', 'h1', 'h2', 'div', 'blockquote', 'li', 'ul', 'ol']);

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(encoded: string): string | null {
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function isPollVoteContent(raw: string): boolean {
  return POLL_VOTE_REGEX.test(raw.trim());
}

export function parsePollVoteIndex(raw: string): number | null {
  const match = raw.trim().match(POLL_VOTE_REGEX);
  if (!match) return null;
  const idx = Number.parseInt(match[1], 10);
  if (Number.isNaN(idx) || idx < 0 || idx > 3) return null;
  return idx;
}

export function formatPollVoteContent(optionIndex: number): string {
  return `[[pollvote:${optionIndex}]]`;
}

function normalizePoll(candidate: unknown): SocialPollData | undefined {
  if (!candidate || typeof candidate !== 'object') return undefined;
  const record = candidate as Record<string, unknown>;
  const question = typeof record.question === 'string' ? record.question.trim().slice(0, 200) : '';
  const rawOptions = Array.isArray(record.options)
    ? record.options
    : Array.isArray(record.o)
    ? record.o
    : [];
  const rawQ = question || (typeof record.q === 'string' ? record.q.trim().slice(0, 200) : '');

  const options = rawOptions
    .map((item) => (typeof item === 'string' ? item.trim().slice(0, 80) : ''))
    .filter(Boolean)
    .slice(0, 4);

  if (!rawQ || options.length < 2) return undefined;
  return {
    question: rawQ,
    options,
  };
}

function decodePollPayload(payload: string): SocialPollData | undefined {
  const decoded = decodeUtf8Base64(payload);
  if (decoded) {
    try {
      return normalizePoll(JSON.parse(decoded));
    } catch {
      // fall through to raw JSON parse attempt
    }
  }
  try {
    return normalizePoll(JSON.parse(payload));
  } catch {
    return undefined;
  }
}

export function composeNotomediaContent(input: {
  postType: SocialPostType;
  body: string;
  moreText?: string;
  poll?: SocialPollData | null;
  noteBackground?: NoteBackgroundId;
  commentsDisabled?: boolean;
  likesDisabled?: boolean;
}): string {
  const trimmedMore = (input.moreText || '').trim();
  const cleanBody =
    input.postType === 'note'
      ? sanitizeNotomediaRichHtml(input.body)
      : trimmedMore;

  const parts: string[] = [];
  if (cleanBody) {
    parts.push(cleanBody);
  }

  if (input.postType === 'note' && trimmedMore) {
    parts.push(`[[more:${encodeUtf8Base64(trimmedMore)}]]`);
  }

  const validPoll = normalizePoll(input.poll);
  if (validPoll) {
    parts.push(`[[poll:${encodeUtf8Base64(JSON.stringify(validPoll))}]]`);
  }

  const bgId = normalizeNoteBackgroundId(input.noteBackground);
  if (input.postType === 'note' && bgId !== 'default') {
    parts.push(`[[bg:${bgId}]]`);
  }

  if (input.commentsDisabled) {
    parts.push('[[nocomment]]');
  }

  if (input.likesDisabled) {
    parts.push('[[nolike]]');
  }

  return parts.join('\n');
}

export function encodeMediaUrlsMarker(urls: string[]): string {
  const clean = urls.map((u) => u.trim()).filter(Boolean).slice(0, 3);
  if (clean.length === 0) return '';
  return `[[media:${encodeUtf8Base64(JSON.stringify(clean))}]]`;
}

function isSafeHttpsOrHttpUrl(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function normalizeMusicTrack(candidate: unknown): SocialMusicTrack | null {
  if (!candidate) return null;
  let obj: unknown = candidate;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (!trimmed.startsWith('{')) return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;
  const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 140) : '';
  const artist = typeof rec.artist === 'string' ? rec.artist.trim().slice(0, 140) : '';
  const previewUrl = isSafeHttpsOrHttpUrl(rec.previewUrl);
  const artworkUrl = isSafeHttpsOrHttpUrl(rec.artworkUrl);
  const trackViewUrl = isSafeHttpsOrHttpUrl(rec.trackViewUrl);

  if (!title || !artist || !previewUrl) return null;
  return {
    title,
    artist,
    artworkUrl,
    previewUrl,
    trackViewUrl,
  };
}

export function encodeMusicTrackMarker(track: SocialMusicTrack | null | undefined): string {
  const normalized = normalizeMusicTrack(track);
  if (!normalized) return '';
  return `[[music:${encodeUtf8Base64(JSON.stringify(normalized))}]]`;
}

export function encodeYoutubeMarker(videoId: string | null | undefined): string {
  const clean = typeof videoId === 'string' ? videoId.trim() : '';
  if (!/^[A-Za-z0-9_-]{11}$/.test(clean)) return '';
  return `[[yt:${clean}]]`;
}

export function parseNotomediaContent(
  rawContent: string,
  postType: SocialPostType
): {
  bodyContent: string;
  moreText: string;
  poll?: SocialPollData;
  noteBackground: NoteBackgroundId;
  embeddedMediaUrls: string[];
  embeddedMusicTrack: SocialMusicTrack | null;
  embeddedYoutubeVideoId: string | null;
  commentsDisabled: boolean;
  likesDisabled: boolean;
} {
  let working = rawContent || '';
  let poll: SocialPollData | undefined;
  let moreText = '';
  let noteBackground: NoteBackgroundId = 'default';
  let embeddedMediaUrls: string[] = [];
  let embeddedMusicTrack: SocialMusicTrack | null = null;
  let embeddedYoutubeVideoId: string | null = null;
  let commentsDisabled = false;
  let likesDisabled = false;

  working = working.replace(POLL_BLOCK_REGEX, (_full, payload: string) => {
    const parsed = decodePollPayload(payload);
    if (parsed && !poll) {
      poll = parsed;
    }
    return '';
  });

  working = working.replace(MORE_BLOCK_REGEX, (_full, payload: string) => {
    const decoded = decodeUtf8Base64(payload);
    const resolved = decoded !== null ? decoded : payload;
    if (resolved.trim() && !moreText) {
      moreText = resolved.trim();
    }
    return '';
  });

  working = working.replace(BG_BLOCK_REGEX, (_full, payload: string) => {
    const resolved = normalizeNoteBackgroundId(payload);
    if (resolved !== 'default') {
      noteBackground = resolved;
    }
    return '';
  });

  working = working.replace(MEDIA_BLOCK_REGEX, (_full, payload: string) => {
    const decoded = decodeUtf8Base64(payload);
    if (decoded) {
      try {
        const parsed = JSON.parse(decoded);
        if (Array.isArray(parsed)) {
          embeddedMediaUrls = parsed
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 3);
        }
      } catch {
        // ignore invalid media payload
      }
    }
    return '';
  });

  working = working.replace(MUSIC_BLOCK_REGEX, (_full, payload: string) => {
    const decoded = decodeUtf8Base64(payload);
    if (decoded && !embeddedMusicTrack) {
      try {
        embeddedMusicTrack = normalizeMusicTrack(JSON.parse(decoded));
      } catch {
        // ignore invalid music payload
      }
    }
    return '';
  });

  working = working.replace(YOUTUBE_BLOCK_REGEX, (_full, videoId: string) => {
    if (!embeddedYoutubeVideoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      embeddedYoutubeVideoId = videoId;
    }
    return '';
  });

  working = working.replace(NO_COMMENT_TOKEN_REGEX, () => {
    commentsDisabled = true;
    return '';
  });

  working = working.replace(NO_LIKE_TOKEN_REGEX, () => {
    likesDisabled = true;
    return '';
  });

  const bodyContent = working.trim();
  if (postType === 'photo') {
    return {
      bodyContent,
      moreText: '',
      poll,
      noteBackground: 'default',
      embeddedMediaUrls,
      embeddedMusicTrack,
      embeddedYoutubeVideoId,
      commentsDisabled,
      likesDisabled,
    };
  }

  return {
    bodyContent,
    moreText,
    poll,
    noteBackground,
    embeddedMediaUrls,
    embeddedMusicTrack,
    embeddedYoutubeVideoId,
    commentsDisabled,
    likesDisabled,
  };
}

function getSafeTextAlign(el: HTMLElement): 'left' | 'center' | 'right' | null {
  const inlineAlign = el.style?.textAlign?.toLowerCase().trim();
  if (inlineAlign === 'left' || inlineAlign === 'center' || inlineAlign === 'right') {
    return inlineAlign;
  }
  const alignAttr = el.getAttribute('align')?.toLowerCase().trim();
  if (alignAttr === 'left' || alignAttr === 'center' || alignAttr === 'right') {
    return alignAttr;
  }
  return null;
}

function serializeAllowedNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT_TAGS.has(tag)) {
    return '';
  }

  const childrenHtml = Array.from(el.childNodes).map(serializeAllowedNode).join('');

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === 'br') {
    return '<br>';
  }

  let normalizedTag = tag;
  if (tag === 'strong') normalizedTag = 'b';
  if (tag === 'em') normalizedTag = 'i';
  if (tag === 'strike' || tag === 'del') normalizedTag = 's';

  const align = BLOCK_LEVEL_TAGS.has(normalizedTag) ? getSafeTextAlign(el) : null;
  const styleAttr = align ? ` style="text-align:${align}"` : '';

  return `<${normalizedTag}${styleAttr}>${childrenHtml}</${normalizedTag}>`;
}

export function sanitizeNotomediaRichHtml(rawHtml: string): string {
  const trimmed = (rawHtml || '').trim();
  if (!trimmed) return '';

  if (typeof DOMParser === 'undefined') {
    return trimmed.replace(/<[^>]+>/g, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'text/html');
  const sanitized = Array.from(doc.body.childNodes).map(serializeAllowedNode).join('').trim();
  return sanitized;
}

export function stripNotomediaHtmlToPlainText(rawOrHtml: string): string {
  if (!rawOrHtml) return '';

  // Strip any poll/more/background/media/music/youtube/interaction metadata markers first
  const withoutMarkers = rawOrHtml
    .replace(POLL_BLOCK_REGEX, '')
    .replace(BG_BLOCK_REGEX, '')
    .replace(MEDIA_BLOCK_REGEX, '')
    .replace(MUSIC_BLOCK_REGEX, '')
    .replace(YOUTUBE_BLOCK_REGEX, '')
    .replace(NO_COMMENT_TOKEN_REGEX, '')
    .replace(NO_LIKE_TOKEN_REGEX, '')
    .replace(MORE_BLOCK_REGEX, (_full, payload: string) => {
      const decoded = decodeUtf8Base64(payload);
      return decoded ? `\n${decoded}` : '';
    })
    .trim();

  if (!withoutMarkers) return '';

  if (typeof DOMParser === 'undefined') {
    return withoutMarkers.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(withoutMarkers, 'text/html');

  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent || '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (DROP_WITH_CONTENT_TAGS.has(tag)) return;

    if (tag === 'br') {
      parts.push('\n');
      return;
    }

    const isBlock = BLOCK_LEVEL_TAGS.has(tag);
    if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
      parts.push('\n');
    }

    Array.from(el.childNodes).forEach(walk);

    if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
      parts.push('\n');
    }
  };

  Array.from(doc.body.childNodes).forEach(walk);

  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function hasRichContentText(html: string): boolean {
  return stripNotomediaHtmlToPlainText(html).length > 0;
}

export function hasHtmlTags(value: string): boolean {
  return /<[a-z][\s\S]*>/i.test(value);
}

const MENTION_TOKEN_REGEX = /(^|[^a-zA-Z0-9_])@([a-zA-Z0-9_]{3,24})(?![a-zA-Z0-9_])/g;

export type MentionTextPart =
  | { type: 'text'; value: string }
  | { type: 'mention'; username: string; raw: string };

export function extractMentionUsernames(text: string): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const regex = new RegExp(MENTION_TOKEN_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const uname = (match[2] || '').toLowerCase().trim();
    if (uname) found.add(uname);
  }
  return Array.from(found);
}

export function splitTextWithMentions(text: string): MentionTextPart[] {
  if (!text) return [];
  const parts: MentionTextPart[] = [];
  const regex = new RegExp(MENTION_TOKEN_REGEX.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const prefix = match[1] || '';
    const rawUsername = match[2] || '';
    const matchStart = match.index;
    const mentionStart = matchStart + prefix.length;

    if (mentionStart > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, mentionStart) });
    }

    parts.push({
      type: 'mention',
      username: rawUsername.toLowerCase(),
      raw: `@${rawUsername}`,
    });

    lastIndex = matchStart + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return parts;
}
