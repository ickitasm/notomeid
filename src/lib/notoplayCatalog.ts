/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayDifficulty,
  NotoplayDropRates,
  NotoplayGameStats,
  NotoplayGameType,
  NotoplayItemCategory,
  NotoplayOverrideMode,
  NotoplayRarity,
} from '../types';

export const NOTOPLAY_DAILY_QUOTA_PER_GAME = 5;
export const NOTOPLAY_BASE_REWARD_PC = 10;
export const NOTOPLAY_WIN_BONUS_PC = 5;
export const NOTOPLAY_DUPLICATE_REFUND_PC = 10;
export const NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE = 3;

export interface NotoplayDifficultyMeta {
  id: NotoplayDifficulty;
  label: string;
  badgeText: string;
  basePc: number;
  winPc: number;
  maxBonusPc: number;
  totalMaxPc: number;
  wordie: {
    durationSec: number;
    maxAttempts: number;
    hardMode: boolean;
    ruleSummary: string;
  };
  memory: {
    pairs: number;
    gridLabel: string;
    durationSec: number | null;
    flipDelayMs: number;
    ruleSummary: string;
  };
  math: {
    durationSec: number;
    maxWrong: number;
    winTargetScore: number;
    ruleSummary: string;
  };
}

export const NOTOPLAY_DIFFICULTY_ORDER: NotoplayDifficulty[] = ['easy', 'normal', 'hard'];

export const NOTOPLAY_DIFFICULTY_META: Record<NotoplayDifficulty, NotoplayDifficultyMeta> = {
  easy: {
    id: 'easy',
    label: 'Mudah',
    badgeText: 'Maks +18 PC',
    basePc: 10,
    winPc: 5,
    maxBonusPc: 3,
    totalMaxPc: 18,
    wordie: {
      durationSec: 120,
      maxAttempts: 6,
      hardMode: false,
      ruleSummary:
        'Tebak kata 5 huruf Bahasa Indonesia dalam 6 percobaan (waktu 120 detik). Cocok untuk pemanasan santai.',
    },
    memory: {
      pairs: 6,
      gridLabel: '3×4',
      durationSec: null,
      flipDelayMs: 620,
      ruleSummary:
        'Cocokkan 6 pasang kartu ikon (grid 3×4) tanpa batas waktu dengan jumlah langkah sesedikit mungkin.',
    },
    math: {
      durationSec: 50,
      maxWrong: 7,
      winTargetScore: 60,
      ruleSummary:
        'Operasi + dan − bilangan kecil selama 50 detik. Target menang 60 poin, batas maksimal 7× salah (salah ke-8 langsung kalah).',
    },
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    badgeText: 'Maks +25 PC',
    basePc: 12,
    winPc: 8,
    maxBonusPc: 5,
    totalMaxPc: 25,
    wordie: {
      durationSec: 90,
      maxAttempts: 6,
      hardMode: false,
      ruleSummary:
        'Tebak kata 5 huruf Bahasa Indonesia dalam 6 percobaan (waktu 90 detik). Hijau = posisi tepat, kuning = huruf ada di posisi lain.',
    },
    memory: {
      pairs: 8,
      gridLabel: '4×4',
      durationSec: 75,
      flipDelayMs: 620,
      ruleSummary:
        'Cocokkan 8 pasang kartu ikon (grid 4×4) sebelum batas waktu 75 detik berakhir.',
    },
    math: {
      durationSec: 45,
      maxWrong: 5,
      winTargetScore: 80,
      ruleSummary:
        'Operasi +, −, ×, ÷ selama 45 detik dengan kombo hingga 3×. Target menang 80 poin, batas maksimal 5× salah (salah ke-6 langsung kalah).',
    },
  },
  hard: {
    id: 'hard',
    label: 'Sulit',
    badgeText: 'Maks +35 PC',
    basePc: 15,
    winPc: 12,
    maxBonusPc: 8,
    totalMaxPc: 35,
    wordie: {
      durationSec: 60,
      maxAttempts: 5,
      hardMode: true,
      ruleSummary:
        'Mode Sulit aktif: hanya 5 percobaan dalam 60 detik! Tebakan berikutnya wajib mempertahankan huruf hijau di posisinya dan memakai semua huruf kuning yang sudah ditemukan.',
    },
    memory: {
      pairs: 10,
      gridLabel: '4×5',
      durationSec: 55,
      flipDelayMs: 400,
      ruleSummary:
        'Cocokkan 10 pasang kartu ikon (grid 4×5) dalam 55 detik dengan jeda tutup kartu cepat (400ms).',
    },
    math: {
      durationSec: 35,
      maxWrong: 3,
      winTargetScore: 110,
      ruleSummary:
        'Operasi campuran angka lebih besar (×, ÷, +, − 2 digit) selama 35 detik. Target menang 110 poin, batas maksimal 3× salah (salah ke-4 langsung kalah).',
    },
  },
};

export const DAILY_PC_REWARDS = [10, 12, 15, 18, 20, 25, 40] as const;
export const ADVENT_CATCHUP_COST_PC = 10;

export interface AdventCalendarDayReward {
  day: number; // 14..25 (December 2026)
  dateWib: string;
  label: string;
  rewardType: 'coins' | 'item';
  coinsAmount?: number;
  itemId?: string;
}

export const ADVENT_CALENDAR_DAYS: AdventCalendarDayReward[] = [
  { day: 14, dateWib: '2026-12-14', label: '14 Des', rewardType: 'coins', coinsAmount: 15 },
  { day: 15, dateWib: '2026-12-15', label: '15 Des', rewardType: 'coins', coinsAmount: 20 },
  { day: 16, dateWib: '2026-12-16', label: '16 Des', rewardType: 'item', itemId: 'frame_holly_wreath' },
  { day: 17, dateWib: '2026-12-17', label: '17 Des', rewardType: 'coins', coinsAmount: 20 },
  { day: 18, dateWib: '2026-12-18', label: '18 Des', rewardType: 'coins', coinsAmount: 25 },
  { day: 19, dateWib: '2026-12-19', label: '19 Des', rewardType: 'item', itemId: 'note_winter_frost' },
  { day: 20, dateWib: '2026-12-20', label: '20 Des', rewardType: 'coins', coinsAmount: 25 },
  { day: 21, dateWib: '2026-12-21', label: '21 Des', rewardType: 'coins', coinsAmount: 30 },
  { day: 22, dateWib: '2026-12-22', label: '22 Des', rewardType: 'item', itemId: 'badge_snowflake' },
  { day: 23, dateWib: '2026-12-23', label: '23 Des', rewardType: 'coins', coinsAmount: 30 },
  { day: 24, dateWib: '2026-12-24', label: '24 Des', rewardType: 'coins', coinsAmount: 35 },
  { day: 25, dateWib: '2026-12-25', label: '25 Des', rewardType: 'item', itemId: 'pet_snowman' },
];

export const DEFAULT_NOTOPLAY_DROP_RATES: NotoplayDropRates = {
  zonk: 30,
  common: 35,
  uncommon: 20,
  rare: 10,
  very_rare: 5,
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
  uncommon: {
    label: 'Uncommon',
    colorHex: '#059669',
    lightBadgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    darkBadgeClass: 'border-emerald-800/80 bg-emerald-950/60 text-emerald-300',
    capsuleColor: '#10B981',
  },
  rare: {
    label: 'Rare',
    colorHex: '#2563EB',
    lightBadgeClass: 'border-blue-300 bg-blue-50 text-blue-800',
    darkBadgeClass: 'border-blue-800/80 bg-blue-950/60 text-blue-300',
    capsuleColor: '#3B82F6',
  },
  very_rare: {
    label: 'Very Rare',
    colorHex: '#D97706',
    lightBadgeClass: 'border-amber-400 bg-amber-50 text-amber-800',
    darkBadgeClass: 'border-amber-700/80 bg-amber-950/60 text-amber-300',
    capsuleColor: '#F59E0B',
  },
};

export const NOTOPLAY_ZONK_META = {
  label: 'Zonk',
  colorHex: '#6B7280',
  lightBadgeClass: 'border-stone-300 bg-stone-100 text-stone-700',
  darkBadgeClass: 'border-stone-700 bg-stone-900/70 text-stone-300',
};

export const NOTOPLAY_ITEM_CATALOG: NotoplayCatalogItem[] = [
  // 1. Ava Frame (7 Permata)
  {
    id: 'frame_pearl',
    name: 'Pearl',
    description: '',
    category: 'frame',
    rarity: 'common',
    accentColor: '#94A3B8',
  },
  {
    id: 'frame_red_coral',
    name: 'Red Coral',
    description: '',
    category: 'frame',
    rarity: 'common',
    accentColor: '#E11D48',
  },
  {
    id: 'frame_moonstone',
    name: 'Moonstone',
    description: '',
    category: 'frame',
    rarity: 'uncommon',
    accentColor: '#6366F1',
  },
  {
    id: 'frame_yellow_sapphire',
    name: 'Yellow Sapphire',
    description: '',
    category: 'frame',
    rarity: 'uncommon',
    accentColor: '#EAB308',
  },
  {
    id: 'frame_blue_sapphire',
    name: 'Blue Sapphire',
    description: '',
    category: 'frame',
    rarity: 'rare',
    accentColor: '#2563EB',
  },
  {
    id: 'frame_emerald',
    name: 'Emerald',
    description: '',
    category: 'frame',
    rarity: 'rare',
    accentColor: '#059669',
  },
  {
    id: 'frame_ruby',
    name: 'Ruby',
    description: '',
    category: 'frame',
    rarity: 'very_rare',
    accentColor: '#DC2626',
  },

  // 2. Note Pallete (11)
  {
    id: 'theme_matcha_latte',
    name: 'Matcha Latte',
    description: '',
    category: 'note_theme',
    rarity: 'common',
    accentColor: '#65A30D',
    noteBackgroundId: 'matcha_latte',
  },
  {
    id: 'theme_toasted_almond',
    name: 'Toasted Almond',
    description: '',
    category: 'note_theme',
    rarity: 'common',
    accentColor: '#B45309',
    noteBackgroundId: 'toasted_almond',
  },
  {
    id: 'theme_paper_kraft',
    name: 'Paper Kraft',
    description: '',
    category: 'note_theme',
    rarity: 'common',
    accentColor: '#9A5B32',
    noteBackgroundId: 'paper_kraft',
  },
  {
    id: 'theme_terracotta_clay',
    name: 'Terracotta Clay',
    description: '',
    category: 'note_theme',
    rarity: 'uncommon',
    accentColor: '#C85A32',
    noteBackgroundId: 'terracotta_clay',
  },
  {
    id: 'theme_blueberry_milk',
    name: 'Blueberry Milk',
    description: '',
    category: 'note_theme',
    rarity: 'uncommon',
    accentColor: '#6366F1',
    noteBackgroundId: 'blueberry_milk',
  },
  {
    id: 'theme_honey_butter',
    name: 'Honey Butter',
    description: '',
    category: 'note_theme',
    rarity: 'uncommon',
    accentColor: '#D97706',
    noteBackgroundId: 'honey_butter',
  },
  {
    id: 'theme_midnight_espresso',
    name: 'Midnight Espresso',
    description: '',
    category: 'note_theme',
    rarity: 'rare',
    accentColor: '#451A03',
    noteBackgroundId: 'midnight_espresso',
  },
  {
    id: 'theme_sakura_parchment',
    name: 'Sakura Parchment',
    description: '',
    category: 'note_theme',
    rarity: 'rare',
    accentColor: '#EC4899',
    noteBackgroundId: 'sakura_parchment',
  },
  {
    id: 'theme_retro_blueprint',
    name: 'Retro Blueprint',
    description: '',
    category: 'note_theme',
    rarity: 'rare',
    accentColor: '#2563EB',
    noteBackgroundId: 'retro_blueprint',
  },
  {
    id: 'theme_aurora_silk',
    name: 'Aurora Silk',
    description: '',
    category: 'note_theme',
    rarity: 'very_rare',
    accentColor: '#0D9488',
    noteBackgroundId: 'aurora_silk',
  },
  {
    id: 'theme_obsidian_gold_foil',
    name: 'Obsidian Gold Foil',
    description: '',
    category: 'note_theme',
    rarity: 'very_rare',
    accentColor: '#D97706',
    noteBackgroundId: 'obsidian_gold_foil',
  },

  // 3. Stickon-Name (11)
  {
    id: 'badge_happy_smile',
    name: 'Happy Smile',
    description: '',
    category: 'mini_badge',
    rarity: 'common',
    accentColor: '#F59E0B',
  },
  {
    id: 'badge_cool_shades',
    name: 'Cool Shades',
    description: '',
    category: 'mini_badge',
    rarity: 'common',
    accentColor: '#3B82F6',
  },
  {
    id: 'badge_sleepy_zzz',
    name: 'Sleepy Zzz',
    description: '',
    category: 'mini_badge',
    rarity: 'common',
    accentColor: '#6366F1',
  },
  {
    id: 'badge_sparkle_grin',
    name: 'Sparkle Grin',
    description: '',
    category: 'mini_badge',
    rarity: 'uncommon',
    accentColor: '#10B981',
  },
  {
    id: 'badge_thinking_face',
    name: 'Thinking Face',
    description: '',
    category: 'mini_badge',
    rarity: 'uncommon',
    accentColor: '#D97706',
  },
  {
    id: 'badge_peace_sign',
    name: 'Peace Sign',
    description: '',
    category: 'mini_badge',
    rarity: 'uncommon',
    accentColor: '#EC4899',
  },
  {
    id: 'badge_hot_espresso',
    name: 'Hot Espresso',
    description: '',
    category: 'mini_badge',
    rarity: 'rare',
    accentColor: '#9A5B32',
  },
  {
    id: 'badge_retro_cassette',
    name: 'Retro Cassette',
    description: '',
    category: 'mini_badge',
    rarity: 'rare',
    accentColor: '#C85A32',
  },
  {
    id: 'badge_pixel_gamepad',
    name: 'Pixel Gamepad',
    description: '',
    category: 'mini_badge',
    rarity: 'rare',
    accentColor: '#2563EB',
  },
  {
    id: 'badge_golden_crown',
    name: 'Golden Crown',
    description: '',
    category: 'mini_badge',
    rarity: 'very_rare',
    accentColor: '#D97706',
  },
  {
    id: 'badge_vip_ticket',
    name: 'VIP Ticket',
    description: '',
    category: 'mini_badge',
    rarity: 'very_rare',
    accentColor: '#EA580C',
  },

  // 4. Virtual Pet (11: Pengerat -> Ternak)
  {
    id: 'pet_hamster',
    name: 'Hamster',
    description: '',
    category: 'pet',
    rarity: 'common',
    accentColor: '#D97706',
  },
  {
    id: 'pet_marmut',
    name: 'Marmut',
    description: '',
    category: 'pet',
    rarity: 'common',
    accentColor: '#9A5B32',
  },
  {
    id: 'pet_tikus_putih',
    name: 'Tikus Putih',
    description: '',
    category: 'pet',
    rarity: 'common',
    accentColor: '#94A3B8',
  },
  {
    id: 'pet_tupai',
    name: 'Tupai',
    description: '',
    category: 'pet',
    rarity: 'uncommon',
    accentColor: '#B45309',
  },
  {
    id: 'pet_chinchilla',
    name: 'Chinchilla',
    description: '',
    category: 'pet',
    rarity: 'uncommon',
    accentColor: '#64748B',
  },
  {
    id: 'pet_kapibara',
    name: 'Kapibara',
    description: '',
    category: 'pet',
    rarity: 'uncommon',
    accentColor: '#8C5327',
  },
  {
    id: 'pet_ayam_betina',
    name: 'Ayam Betina',
    description: '',
    category: 'pet',
    rarity: 'rare',
    accentColor: '#DC2626',
  },
  {
    id: 'pet_bebek_kuning',
    name: 'Bebek Kuning',
    description: '',
    category: 'pet',
    rarity: 'rare',
    accentColor: '#EAB308',
  },
  {
    id: 'pet_domba',
    name: 'Domba',
    description: '',
    category: 'pet',
    rarity: 'rare',
    accentColor: '#64748B',
  },
  {
    id: 'pet_sapi_perah',
    name: 'Sapi Perah',
    description: '',
    category: 'pet',
    rarity: 'very_rare',
    accentColor: '#1E293B',
  },
  {
    id: 'pet_kuda_poni',
    name: 'Kuda Poni',
    description: '',
    category: 'pet',
    rarity: 'very_rare',
    accentColor: '#C85A32',
  },

  // 5. Event Eksklusif Advent Calendar Natal (4)
  {
    id: 'frame_holly_wreath',
    name: 'Holly Wreath',
    description: 'Bingkai daun holly Natal dengan aksen buah beri merah & emas.',
    category: 'frame',
    rarity: 'rare',
    accentColor: '#15803D',
    eventOnly: true,
  },
  {
    id: 'note_winter_frost',
    name: 'Winter Frost',
    description: 'Palet catatan embun musim dingin bernuansa biru es lembut.',
    category: 'note_theme',
    rarity: 'rare',
    accentColor: '#38BDF8',
    noteBackgroundId: 'winter_frost',
    eventOnly: true,
  },
  {
    id: 'badge_snowflake',
    name: 'Snowflake Crystal',
    description: 'Stiker kristal keping salju biru cerah di samping nama.',
    category: 'mini_badge',
    rarity: 'rare',
    accentColor: '#38BDF8',
    eventOnly: true,
  },
  {
    id: 'pet_snowman',
    name: 'Snowman',
    description: 'Manusia salju bertopi & syal merah hangat dari hari puncak Natal.',
    category: 'pet',
    rarity: 'very_rare',
    accentColor: '#0EA5E9',
    eventOnly: true,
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

export function getVisibleCollectionItems(
  unlockedItems: string[],
  category: 'all' | NotoplayItemCategory = 'all'
): NotoplayCatalogItem[] {
  const ownedSet = new Set(unlockedItems);
  return NOTOPLAY_ITEM_CATALOG.filter(
    (item) =>
      (category === 'all' || item.category === category) &&
      (!item.eventOnly || ownedSet.has(item.id))
  );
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
    subtitle: 'Tebak kata 5 huruf Bahasa Indonesia dengan pilihan level Mudah, Normal, & Sulit.',
    openWeekdays: [1, 2, 3, 4], // Sen, Sel, Rab, Kam
    scheduleLabel: 'Sen · Sel · Rab · Kam',
    rewardSummary: '+10–15 PC (+bonus menang & cepat/cerdas)',
  },
  {
    id: 'memory',
    title: 'Memory Card',
    subtitle: 'Cocokkan 6–10 pasang kartu ikon Notomee sesuai tingkat kesulitan.',
    openWeekdays: [3, 4, 5, 6], // Rab, Kam, Jum, Sab
    scheduleLabel: 'Rab · Kam · Jum · Sab',
    rewardSummary: '+10–15 PC (+bonus menang & cepat/cerdas)',
  },
  {
    id: 'math',
    title: 'Matematika Cepat',
    subtitle: 'Hitung cepat dengan kombo, batas kesalahan, & bonus performa.',
    openWeekdays: [4, 6, 0], // Kam, Sab, Min
    scheduleLabel: 'Kam · Sab · Min',
    rewardSummary: '+10–15 PC (+bonus menang & cepat/cerdas)',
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

export function getWibYesterdayDateString(todayWib = getWibDateString()): string {
  const middayMs = Date.parse(`${todayWib}T12:00:00Z`);
  if (!Number.isFinite(middayMs)) {
    return getWibDateString(new Date(Date.now() - 86_400_000));
  }
  return new Date(middayMs - 86_400_000).toISOString().slice(0, 10);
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
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_NOTOPLAY_DROP_RATES };
  }

  const rawZonk = raw.zonk === undefined || raw.zonk === null ? 0 : Number(raw.zonk);
  const rawCommon = Number(raw.common);
  const rawUncommon = Number(raw.uncommon);
  const rawRare = Number(raw.rare);
  const rawVeryRare = Number(raw.very_rare);

  if (
    !Number.isFinite(rawZonk) ||
    !Number.isFinite(rawCommon) ||
    !Number.isFinite(rawUncommon) ||
    !Number.isFinite(rawRare) ||
    !Number.isFinite(rawVeryRare)
  ) {
    return { ...DEFAULT_NOTOPLAY_DROP_RATES };
  }

  const zonk = Math.max(0, Math.round(rawZonk));
  const common = Math.max(0, Math.round(rawCommon));
  const uncommon = Math.max(0, Math.round(rawUncommon));
  const rare = Math.max(0, Math.round(rawRare));
  const very_rare = Math.max(0, Math.round(rawVeryRare));
  const sum = zonk + common + uncommon + rare + very_rare;
  if (sum !== 100) {
    return { ...DEFAULT_NOTOPLAY_DROP_RATES };
  }
  return { zonk, common, uncommon, rare, very_rare };
}

function pickRarity(dropRates: NotoplayDropRates): 'zonk' | NotoplayRarity {
  const roll = Math.random() * 100;
  if (roll < dropRates.very_rare) return 'very_rare';
  if (roll < dropRates.very_rare + dropRates.rare) return 'rare';
  if (roll < dropRates.very_rare + dropRates.rare + dropRates.uncommon) return 'uncommon';
  if (roll < dropRates.very_rare + dropRates.rare + dropRates.uncommon + dropRates.common) {
    return 'common';
  }
  return 'zonk';
}

export interface GachaPullResultItem {
  item: NotoplayCatalogItem | null;
  isZonk: boolean;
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
    const rolled = pickRarity(dropRates);
    if (rolled === 'zonk') {
      pulls.push({
        item: null,
        isZonk: true,
        isDuplicate: false,
        refundCoins: 0,
      });
      continue;
    }

    const gachaEligibleCatalog = NOTOPLAY_ITEM_CATALOG.filter((item) => !item.eventOnly);
    const pool = gachaEligibleCatalog.filter((item) => item.rarity === rolled);
    const fallbackPool = pool.length > 0 ? pool : gachaEligibleCatalog;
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
      isZonk: false,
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

    // Gentle output limiter/compressor prevents mobile speaker clipping on stacked chord voices
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, now);
    compressor.knee.setValueAtTime(10, now);
    compressor.ratio.setValueAtTime(6, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.14, now);
    compressor.connect(ctx.destination);

    const scheduleNote = (
      freq: number,
      startOffset: number,
      duration: number,
      gainPeak = 0.11,
      waveType: OscillatorType = effect === 'lose' ? 'triangle' : 'sine'
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = waveType;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(compressor);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (effect) {
      case 'tap':
        scheduleNote(520, 0, 0.06, 0.085);
        break;
      case 'match':
        scheduleNote(587.33, 0, 0.08, 0.1);
        scheduleNote(783.99, 0.06, 0.11, 0.115);
        break;
      case 'win':
        scheduleNote(523.25, 0, 0.12, 0.11);
        scheduleNote(659.25, 0.09, 0.12, 0.115);
        scheduleNote(783.99, 0.18, 0.14, 0.13);
        scheduleNote(1046.5, 0.28, 0.24, 0.15);
        break;
      case 'lose':
        scheduleNote(349.23, 0, 0.12, 0.105, 'triangle');
        scheduleNote(293.66, 0.12, 0.18, 0.105, 'triangle');
        break;
      case 'gacha':
        scheduleNote(440, 0, 0.08, 0.095);
        scheduleNote(554.37, 0.08, 0.08, 0.11);
        scheduleNote(659.25, 0.16, 0.12, 0.13);
        break;
      case 'rare': {
        // Fast ascending chime arpeggio with crisp bell overtones (instrumental only)
        const arpeggioNotes = [
          { freq: 587.33, offset: 0.0, dur: 0.14, peak: 0.09 }, // D5
          { freq: 739.99, offset: 0.06, dur: 0.14, peak: 0.095 }, // F#5
          { freq: 880.0, offset: 0.12, dur: 0.15, peak: 0.1 }, // A5
          { freq: 1108.73, offset: 0.18, dur: 0.16, peak: 0.105 }, // C#6
          { freq: 1174.66, offset: 0.24, dur: 0.22, peak: 0.115 }, // D6
        ];

        arpeggioNotes.forEach(({ freq, offset, dur, peak }) => {
          scheduleNote(freq, offset, dur, peak, 'sine');
          // Bell harmonic overtone (2x octave + subtle 3x shimmer)
          scheduleNote(freq * 2, offset, dur * 0.72, peak * 0.34, 'sine');
          scheduleNote(freq * 3, offset + 0.004, dur * 0.45, peak * 0.14, 'triangle');
        });

        // Celebratory bright high D-major chord shimmer (combined peak well within headroom)
        const chordOffset = 0.31;
        scheduleNote(587.33, chordOffset, 0.38, 0.065, 'sine'); // D5 anchor
        scheduleNote(1174.66, chordOffset, 0.44, 0.09, 'sine'); // D6
        scheduleNote(1479.98, chordOffset + 0.015, 0.44, 0.075, 'sine'); // F#6
        scheduleNote(1760.0, chordOffset + 0.03, 0.46, 0.075, 'sine'); // A6
        scheduleNote(2349.32, chordOffset + 0.045, 0.48, 0.048, 'triangle'); // D7 sparkle
        break;
      }
    }
  } catch {
    // Ignore audio context restrictions silently
  }
}
