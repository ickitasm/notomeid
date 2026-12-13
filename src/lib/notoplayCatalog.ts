/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayDropRates,
  NotoplayGameStats,
  NotoplayGameType,
  NotoplayItemCategory,
  NotoplayOverrideMode,
  NotoplayRarity,
} from '../types';

export const NOTOPLAY_DAILY_QUOTA_PER_GAME = 3;
export const NOTOPLAY_BASE_REWARD_PC = 10;
export const NOTOPLAY_WIN_BONUS_PC = 5;
export const NOTOPLAY_DUPLICATE_REFUND_PC = 10;

export const DEFAULT_NOTOPLAY_DROP_RATES: NotoplayDropRates = {
  common: 60,
  rare: 25,
  epic: 12,
  legendary: 3,
};

export const DEFAULT_NOTOPLAY_CONFIG: NotoplayConfig = {
  wordie_override: 'schedule',
  memory_override: 'schedule',
  math_override: 'schedule',
  gacha_cost_single: 25,
  gacha_cost_multi: 100,
  drop_rates: { ...DEFAULT_NOTOPLAY_DROP_RATES },
};

export function getDefaultNotoplayGameStats(): NotoplayGameStats {
  return {
    wordie_played: 0,
    wordie_won: 0,
    wordie_streak: 0,
    memory_played: 0,
    memory_won: 0,
    memory_best_moves: null,
    math_played: 0,
    math_won: 0,
    math_high_score: 0,
    gacha_spins: 0,
  };
}

export const NOTOPLAY_RARITY_META: Record<
  NotoplayRarity,
  {
    label: string;
    colorHex: string;
    lightBadgeClass: string;
    darkBadgeClass: string;
    capsuleColor: string;
  }
> = {
  common: {
    label: 'Common',
    colorHex: '#78716C',
    lightBadgeClass: 'border-[#D9CEBF] bg-[#F2ECE3] text-[#594E44]',
    darkBadgeClass: 'border-[#333333] bg-[#1A1A1A] text-[#D4D4D4]',
    capsuleColor: '#94A3B8',
  },
  rare: {
    label: 'Rare',
    colorHex: '#059669',
    lightBadgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    darkBadgeClass: 'border-emerald-800/80 bg-emerald-950/60 text-emerald-300',
    capsuleColor: '#10B981',
  },
  epic: {
    label: 'Epic',
    colorHex: '#C85A32',
    lightBadgeClass: 'border-[#C85A32]/50 bg-[#C85A32]/12 text-[#A84824]',
    darkBadgeClass: 'border-[#C85A32]/60 bg-[#C85A32]/20 text-[#F4A286]',
    capsuleColor: '#C85A32',
  },
  legendary: {
    label: 'Legendary',
    colorHex: '#D97706',
    lightBadgeClass: 'border-amber-400 bg-amber-50 text-amber-800',
    darkBadgeClass: 'border-amber-700/80 bg-amber-950/60 text-amber-300',
    capsuleColor: '#F59E0B',
  },
};

export const NOTOPLAY_ITEM_CATALOG: NotoplayCatalogItem[] = [
  // 1. Bingkai Avatar (4)
  {
    id: 'frame_warm_wood',
    name: 'Bingkai Kayu Hangat',
    description: 'Bingkai cokelat kayu klasik di sekeliling foto profil Anda.',
    category: 'frame',
    rarity: 'common',
    accentColor: '#9A5B32',
  },
  {
    id: 'frame_matcha_leaf',
    name: 'Bingkai Daun Matcha',
    description: 'Bingkai hijau zamrud segar dengan aksen sudut botani.',
    category: 'frame',
    rarity: 'rare',
    accentColor: '#10B981',
  },
  {
    id: 'frame_terracotta_double',
    name: 'Bingkai Terakota Lapis',
    description: 'Bingkai khas Notomedia berwarna terakota dengan garis ganda elegan.',
    category: 'frame',
    rarity: 'epic',
    accentColor: '#C85A32',
  },
  {
    id: 'frame_golden_atelier',
    name: 'Bingkai Emas Atelier',
    description: 'Bingkai keemasan eksklusif dengan kilau sudut berkilap.',
    category: 'frame',
    rarity: 'legendary',
    accentColor: '#D97706',
  },

  // 2. Tema Latar Catatan Eksklusif (5)
  {
    id: 'theme_matcha_cream',
    name: 'Matcha Cream',
    description: 'Latar catatan gradasi teh hijau lembut dan krem hangat.',
    category: 'note_theme',
    rarity: 'common',
    accentColor: '#65A30D',
    noteBackgroundId: 'matcha_cream',
  },
  {
    id: 'theme_sky_porcelain',
    name: 'Sky Porcelain',
    description: 'Latar catatan gradasi biru porselen dan lavender pagi.',
    category: 'note_theme',
    rarity: 'common',
    accentColor: '#3B82F6',
    noteBackgroundId: 'sky_porcelain',
  },
  {
    id: 'theme_sakura_latte',
    name: 'Sakura Latte',
    description: 'Latar catatan bernuansa bunga sakura pastel dan susu hangat.',
    category: 'note_theme',
    rarity: 'rare',
    accentColor: '#EC4899',
    noteBackgroundId: 'sakura_latte',
  },
  {
    id: 'theme_terracotta_glow',
    name: 'Terracotta Glow',
    description: 'Latar catatan senja terakota eksklusif Notomedia.',
    category: 'note_theme',
    rarity: 'epic',
    accentColor: '#C85A32',
    noteBackgroundId: 'terracotta_glow',
  },
  {
    id: 'theme_honey_parchment',
    name: 'Honey Parchment',
    description: 'Latar catatan perkamen madu keemasan bernuansa klasik.',
    category: 'note_theme',
    rarity: 'legendary',
    accentColor: '#D97706',
    noteBackgroundId: 'honey_parchment',
  },

  // 3. Lencana Mini (4)
  {
    id: 'badge_espresso_cup',
    name: 'Cangkir Espresso',
    description: 'Lencana mini cangkir kopi hangat di sebelah @username.',
    category: 'mini_badge',
    rarity: 'common',
    accentColor: '#8C5327',
  },
  {
    id: 'badge_clover_luck',
    name: 'Semanggi Cerah',
    description: 'Lencana mini daun semanggi pembawa keberuntungan harian.',
    category: 'mini_badge',
    rarity: 'rare',
    accentColor: '#10B981',
  },
  {
    id: 'badge_terracotta_gem',
    name: 'Permata Terakota',
    description: 'Lencana mini permata geometris bercahaya terakota.',
    category: 'mini_badge',
    rarity: 'epic',
    accentColor: '#C85A32',
  },
  {
    id: 'badge_golden_crown',
    name: 'Mahkota Noto',
    description: 'Lencana mini mahkota emas kebanggaan kolektor Notoplay.',
    category: 'mini_badge',
    rarity: 'legendary',
    accentColor: '#D97706',
  },

  // 4. Virtual Pet Kawaii (4)
  {
    id: 'pet_cat_espresso',
    name: 'Moka si Kucing Espresso',
    description: 'Anak kucing krem berkuping cokelat yang tenang di dalam cangkir kafe.',
    category: 'pet',
    rarity: 'common',
    accentColor: '#9A5B32',
  },
  {
    id: 'pet_dog_croissant',
    name: 'Baguette si Anjing Croissant',
    description: 'Anak anjing roti hangat dengan pipi merona yang setia menemani profilmu.',
    category: 'pet',
    rarity: 'rare',
    accentColor: '#D97706',
  },
  {
    id: 'pet_bunny_matcha',
    name: 'Mochi si Kelinci Matcha',
    description: 'Kelinci bertelinga panjang dengan syal hijau matcha yang menggemaskan.',
    category: 'pet',
    rarity: 'epic',
    accentColor: '#10B981',
  },
  {
    id: 'pet_bear_latte',
    name: 'Karamel si Beruang Latte',
    description: 'Maskot beruang susu karamel bermahkota busa latte emas.',
    category: 'pet',
    rarity: 'legendary',
    accentColor: '#C85A32',
  },
];

const ITEM_BY_ID = new Map<string, NotoplayCatalogItem>(
  NOTOPLAY_ITEM_CATALOG.map((item) => [item.id, item])
);

export function getNotoplayItemById(id?: string | null): NotoplayCatalogItem | null {
  if (!id) return null;
  return ITEM_BY_ID.get(id) || null;
}

export function getItemsByCategory(category: NotoplayItemCategory): NotoplayCatalogItem[] {
  return NOTOPLAY_ITEM_CATALOG.filter((item) => item.category === category);
}

// =========================================================================
// WIB (Asia/Jakarta) Date & Schedule Helpers
// =========================================================================

export interface NotoplayGameScheduleInfo {
  id: NotoplayGameType;
  title: string;
  subtitle: string;
  openWeekdays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  scheduleLabel: string;
  rewardSummary: string;
}

export const NOTOPLAY_GAMES: NotoplayGameScheduleInfo[] = [
  {
    id: 'wordie',
    title: 'Wordie',
    subtitle: 'Tebak kata 5 huruf Bahasa Indonesia dalam 6 percobaan.',
    openWeekdays: [1, 2, 3, 4], // Sen, Sel, Rab, Kam
    scheduleLabel: 'Sen · Sel · Rab · Kam',
    rewardSummary: '+10 PC (+5 PC menang)',
  },
  {
    id: 'memory',
    title: 'Memory Card',
    subtitle: 'Cocokkan 8 pasang kartu ilustrasi kopi & Notomee.',
    openWeekdays: [3, 4, 5, 6], // Rab, Kam, Jum, Sab
    scheduleLabel: 'Rab · Kam · Jum · Sab',
    rewardSummary: '+10 PC (+5 PC selesai)',
  },
  {
    id: 'math',
    title: 'Matematika Cepat',
    subtitle: 'Jawab soal hitung dasar selama 45 detik dengan pengganda kombo.',
    openWeekdays: [4, 6, 0], // Kam, Sab, Min
    scheduleLabel: 'Kam · Sab · Min',
    rewardSummary: '+10 PC (+5 PC skor ≥ 80)',
  },
];

const WEEKDAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const ENGLISH_SHORT_TO_WEEKDAY: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getWibDateString(date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
    return new Date(wibMs).toISOString().slice(0, 10);
  }
}

export function getWibWeekdayIndex(date = new Date()): number {
  try {
    const shortName = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
    }).format(date);
    if (shortName in ENGLISH_SHORT_TO_WEEKDAY) {
      return ENGLISH_SHORT_TO_WEEKDAY[shortName];
    }
  } catch {
    // fallback below
  }
  const wibDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wibDate.getUTCDay();
}

export function getWibTodayLabel(date = new Date()): string {
  const weekday = WEEKDAY_NAMES_ID[getWibWeekdayIndex(date)] || 'Hari ini';
  return `${weekday}, ${getWibDateString(date)} WIB`;
}

export function getGameOverrideFromConfig(
  config: NotoplayConfig,
  gameType: NotoplayGameType
): NotoplayOverrideMode {
  if (gameType === 'wordie') return config.wordie_override;
  if (gameType === 'memory') return config.memory_override;
  return config.math_override;
}

export function evaluateGameAvailability(
  gameType: NotoplayGameType,
  config: NotoplayConfig,
  date = new Date()
): {
  isOpen: boolean;
  isOverridden: boolean;
  overrideMode: NotoplayOverrideMode;
  statusLabel: string;
  nextOpenHint: string;
} {
  const gameInfo = NOTOPLAY_GAMES.find((g) => g.id === gameType) || NOTOPLAY_GAMES[0];
  const overrideMode = getGameOverrideFromConfig(config, gameType);
  const weekday = getWibWeekdayIndex(date);
  const scheduledOpen = gameInfo.openWeekdays.includes(weekday);

  let nextOpenHint = '';
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidateDay = (weekday + offset) % 7;
    if (gameInfo.openWeekdays.includes(candidateDay)) {
      nextOpenHint =
        offset === 1 ? 'Buka besok (WIB)' : `Buka hari ${WEEKDAY_NAMES_ID[candidateDay]}`;
      break;
    }
  }

  if (overrideMode === 'force_open') {
    return {
      isOpen: true,
      isOverridden: true,
      overrideMode,
      statusLabel: 'BUKA (Override Admin)',
      nextOpenHint,
    };
  }

  if (overrideMode === 'force_closed') {
    return {
      isOpen: false,
      isOverridden: true,
      overrideMode,
      statusLabel: 'TUTUP (Override Admin)',
      nextOpenHint: 'Ditutup sementara oleh Admin',
    };
  }

  return {
    isOpen: scheduledOpen,
    isOverridden: false,
    overrideMode,
    statusLabel: scheduledOpen ? 'BUKA HARI INI' : 'TUTUP',
    nextOpenHint,
  };
}

// =========================================================================
// Gachapon Roll & Drop Rate Helpers
// =========================================================================

export function normalizeDropRates(raw?: Partial<NotoplayDropRates> | null): NotoplayDropRates {
  const common = Math.max(0, Math.round(Number(raw?.common ?? DEFAULT_NOTOPLAY_DROP_RATES.common)));
  const rare = Math.max(0, Math.round(Number(raw?.rare ?? DEFAULT_NOTOPLAY_DROP_RATES.rare)));
  const epic = Math.max(0, Math.round(Number(raw?.epic ?? DEFAULT_NOTOPLAY_DROP_RATES.epic)));
  const legendary = Math.max(
    0,
    Math.round(Number(raw?.legendary ?? DEFAULT_NOTOPLAY_DROP_RATES.legendary))
  );
  const sum = common + rare + epic + legendary;
  if (sum !== 100) {
    return { ...DEFAULT_NOTOPLAY_DROP_RATES };
  }
  return { common, rare, epic, legendary };
}

function pickRarity(dropRates: NotoplayDropRates): NotoplayRarity {
  const roll = Math.random() * 100;
  if (roll < dropRates.legendary) return 'legendary';
  if (roll < dropRates.legendary + dropRates.epic) return 'epic';
  if (roll < dropRates.legendary + dropRates.epic + dropRates.rare) return 'rare';
  return 'common';
}

export interface GachaPullResultItem {
  item: NotoplayCatalogItem;
  isDuplicate: boolean;
  refundCoins: number;
}

export function rollGachaPulls(
  count: 1 | 5,
  dropRates: NotoplayDropRates,
  currentUnlockedItems: string[]
): {
  pulls: GachaPullResultItem[];
  nextUnlockedItems: string[];
  totalDuplicateRefund: number;
} {
  const ownedSet = new Set(currentUnlockedItems);
  const pulls: GachaPullResultItem[] = [];
  let totalDuplicateRefund = 0;

  for (let i = 0; i < count; i += 1) {
    const rarity = pickRarity(dropRates);
    const pool = NOTOPLAY_ITEM_CATALOG.filter((item) => item.rarity === rarity);
    const fallbackPool = pool.length > 0 ? pool : NOTOPLAY_ITEM_CATALOG;
    const picked = fallbackPool[Math.floor(Math.random() * fallbackPool.length)];
    const isDuplicate = ownedSet.has(picked.id);
    const refundCoins = isDuplicate ? NOTOPLAY_DUPLICATE_REFUND_PC : 0;

    if (!isDuplicate) {
      ownedSet.add(picked.id);
    } else {
      totalDuplicateRefund += refundCoins;
    }

    pulls.push({
      item: picked,
      isDuplicate,
      refundCoins,
    });
  }

  return {
    pulls,
    nextUnlockedItems: Array.from(ownedSet),
    totalDuplicateRefund,
  };
}

// =========================================================================
// Gentle Synthesized Web Audio FX (Optional, zero external audio assets)
// =========================================================================

let sharedAudioCtx: AudioContext | null = null;

export function playNotoplaySound(
  effect: 'tap' | 'match' | 'win' | 'lose' | 'gacha' | 'rare',
  muted = false
): void {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    const scheduleNote = (freq: number, startOffset: number, duration: number, gainPeak = 0.05) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = effect === 'lose' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (effect) {
      case 'tap':
        scheduleNote(520, 0, 0.06, 0.035);
        break;
      case 'match':
        scheduleNote(587.33, 0, 0.08, 0.045);
        scheduleNote(783.99, 0.06, 0.11, 0.05);
        break;
      case 'win':
        scheduleNote(523.25, 0, 0.12, 0.05);
        scheduleNote(659.25, 0.09, 0.12, 0.05);
        scheduleNote(783.99, 0.18, 0.14, 0.055);
        scheduleNote(1046.5, 0.28, 0.24, 0.06);
        break;
      case 'lose':
        scheduleNote(349.23, 0, 0.12, 0.045);
        scheduleNote(293.66, 0.12, 0.18, 0.045);
        break;
      case 'gacha':
        scheduleNote(440, 0, 0.08, 0.04);
        scheduleNote(554.37, 0.08, 0.08, 0.045);
        scheduleNote(659.25, 0.16, 0.12, 0.05);
        break;
      case 'rare':
        scheduleNote(587.33, 0, 0.09, 0.05);
        scheduleNote(739.99, 0.08, 0.09, 0.055);
        scheduleNote(880, 0.16, 0.12, 0.06);
        scheduleNote(1174.66, 0.26, 0.25, 0.065);
        break;
    }
  } catch {
    // Ignore audio context restrictions silently
  }
}
