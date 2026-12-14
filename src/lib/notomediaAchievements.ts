/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AchievementBadgeId,
  AchievementDefinition,
  SocialAchievementMetrics,
} from '../types';
import { getNotoplayItemById } from './notoplayCatalog';

export const MAX_SOCIAL_BIO_CHARS = 120;
export const MAX_DB_BIO_CHARS = 140;
export const MAX_EQUIPPED_BADGES = 3;
export const DAILY_UPLOAD_QUOTA = 10;
export const MAX_ADMIN_UPLOAD_QUOTA = 25;
export const QUOTA_WINDOW_MS = 24 * 60 * 60 * 1000;

export function clampUploadQuotaLimit(value: number): number {
  if (!Number.isFinite(value)) return DAILY_UPLOAD_QUOTA;
  return Math.min(MAX_ADMIN_UPLOAD_QUOTA, Math.max(DAILY_UPLOAD_QUOTA, Math.round(value)));
}

const BADGES_MARKER_REGEX = /\s*\[\[badges:([^\]]*)\]\]/g;

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    id: 'notomee',
    code: 'n',
    category: 'notomedia',
    title: 'Notomee',
    description: 'Akun aktif resmi yang terverifikasi dan bergabung di ruang komunitas Notomedia.',
    target: 1,
    metric: 'account_active',
    accentColor: '#10B981',
  },
  {
    id: 'first_note',
    code: 'fn',
    category: 'notomedia',
    title: 'First Note',
    description: 'Menerbitkan postingan pertama Anda berupa foto Media atau kartu Note di Notomedia.',
    target: 1,
    metric: 'posts_uploaded',
    accentColor: '#9A5B32',
  },
  {
    id: 'socinote',
    code: 'sn',
    category: 'notomedia',
    title: 'Socinote',
    description: 'Memberikan minimal 5 apresiasi atau komentar pada postingan anggota lain di Notomedia.',
    target: 5,
    metric: 'external_interactions',
    accentColor: '#4D8B55',
  },
  {
    id: 'apprenote',
    code: 'an',
    category: 'notomedia',
    title: 'Apprenote',
    description: 'Menerima total minimal 5 apresiasi pada postingan yang Anda bagikan.',
    target: 5,
    metric: 'likes_received',
    accentColor: '#C85A32',
  },
  {
    id: 'fednote',
    code: 'fd',
    category: 'notomedia',
    title: 'Fednote',
    description: 'Menerima total minimal 5 komentar dari anggota pada postingan Anda.',
    target: 5,
    metric: 'comments_received',
    accentColor: '#D99B26',
  },
  {
    id: 'highnote',
    code: 'hn',
    category: 'notomedia',
    title: 'Highnote',
    description: 'Menerima total 25 apresiasi dari komunitas pada postingan yang Anda terbitkan.',
    target: 25,
    metric: 'likes_received',
    accentColor: '#B45309',
  },
  {
    id: 'highnotees',
    code: 'hs',
    category: 'notomedia',
    title: 'Highnotees',
    description: 'Menerima total 25 komentar diskusi pada postingan Anda di Notomedia.',
    target: 25,
    metric: 'comments_received',
    accentColor: '#2563EB',
  },
  {
    id: 'note_bucket',
    code: 'nb',
    category: 'notomedia',
    title: 'Note Bucket',
    description: 'Mengunggah total 50 postingan jenis Media maupun Note ke linimasa Notomedia.',
    target: 50,
    metric: 'posts_uploaded',
    accentColor: '#CA8A04',
  },
  {
    id: 'note_factory',
    code: 'nf',
    category: 'notomedia',
    title: 'Note Factory',
    description: 'Konsisten berkarya hingga mencapai total 250 postingan di ruang Notomedia.',
    target: 250,
    metric: 'posts_uploaded',
    accentColor: '#64748B',
  },
  {
    id: 'the_editor',
    code: 'ed',
    category: 'notomedia',
    title: 'The Editor',
    description: 'Tonggak tertinggi kontributor aktif dengan 500 postingan diterbitkan di Notomedia.',
    target: 500,
    metric: 'posts_uploaded',
    accentColor: '#4F46E5',
  },
  // Notoplay Achievements (Diurutkan dari yang paling mudah di atas hingga paling sulit di bawah)
  {
    id: 'play_first_game',
    code: 'pg',
    category: 'notoplay',
    title: 'First Play',
    description: 'Mainkan 1 sesi game apa saja (Wordie, Memory Cards, Quick Math, atau Teka-Teki Silang) di Notoplay.',
    target: 1,
    metric: 'notoplay_total_played',
    accentColor: '#64748B',
  },
  {
    id: 'crossword_starter',
    code: 'cs',
    category: 'notoplay',
    title: 'Grid Initiate',
    description: 'Menyelesaikan sesi pertama permainan Teka-Teki Silang di Notoplay.',
    target: 1,
    metric: 'crossword_played',
    accentColor: '#0F766E',
  },
  {
    id: 'first_victory',
    code: 'fv',
    category: 'notoplay',
    title: 'First Spark',
    description: 'Meraih kemenangan pertama di mini-game Notoplay mana pun.',
    target: 1,
    metric: 'notoplay_total_wins',
    accentColor: '#10B981',
  },
  {
    id: 'wordie_winner',
    code: 'ww',
    category: 'notoplay',
    title: 'Wordie Solver',
    description: 'Menyelesaikan tebak kata 5 huruf Bahasa Indonesia di game Wordie Notoplay.',
    target: 1,
    metric: 'wordie_wins',
    accentColor: '#059669',
  },
  {
    id: 'gacha_spinner_3',
    code: 'gs',
    category: 'notoplay',
    title: 'Capsule Spinner',
    description: 'Putar mesin Gachapon Notoplay sebanyak 3 kali untuk mencoba keberuntungan.',
    target: 3,
    metric: 'gacha_spins',
    accentColor: '#C85A32',
  },
  {
    id: 'memory_master',
    code: 'mm',
    category: 'notoplay',
    title: 'Card Maestro',
    description: 'Menuntaskan papan Memory Cards sebanyak 3 kali untuk melatih daya ingat.',
    target: 3,
    metric: 'memory_wins',
    accentColor: '#B45309',
  },
  {
    id: 'math_rookie',
    code: 'mr',
    category: 'notoplay',
    title: 'Sharp Mind',
    description: 'Meraih skor minimal 60 poin dalam satu sesi permainan Quick Math.',
    target: 60,
    metric: 'math_high_score',
    accentColor: '#2563EB',
  },
  {
    id: 'gacha_collector',
    code: 'gc',
    category: 'notoplay',
    title: 'Curio Hunter',
    description: 'Mengumpulkan minimal 5 item unik di Play Collection Notoplay.',
    target: 5,
    metric: 'gacha_unlocked_count',
    accentColor: '#7C3AED',
  },
  {
    id: 'pet_keeper',
    code: 'pk',
    category: 'notoplay',
    title: 'Pet Keeper',
    description: 'Mengoleksi minimal 4 Virtual Pet berbeda di Play Collection untuk menemani profilmu.',
    target: 4,
    metric: 'pet_unlocked_count',
    accentColor: '#EC4899',
  },
  {
    id: 'daily_devotee',
    code: 'dd',
    category: 'notoplay',
    title: 'Streak Seeker',
    description: 'Mencapai minimal 5 hari beruntun klaim Daily PC pada kalender harian Notoplay.',
    target: 5,
    metric: 'daily_streak_best',
    accentColor: '#F97316',
  },
  {
    id: 'arena_champion',
    code: 'ac',
    category: 'notoplay',
    title: 'Arena Ace',
    description: 'Memenangkan total 10 ronde permainan Wordie, Memory Cards, atau Teka-Teki Silang di Notoplay.',
    target: 10,
    metric: 'arena_total_wins',
    accentColor: '#DC2626',
  },
  {
    id: 'crossword_master',
    code: 'cm',
    category: 'notoplay',
    title: 'Crossword Ace',
    description: 'Memenangkan 10 ronde Teka-Teki Silang untuk membuktikan ketajaman kosakata.',
    target: 10,
    metric: 'crossword_wins',
    accentColor: '#0D9488',
  },
  {
    id: 'math_lightning',
    code: 'ml',
    category: 'notoplay',
    title: 'Flash Solver',
    description: 'Mencapai skor tertinggi minimal 120 poin dalam satu sesi Quick Math.',
    target: 120,
    metric: 'math_high_score',
    accentColor: '#D97706',
  },
  {
    id: 'gacha_master',
    code: 'gm',
    category: 'notoplay',
    title: 'Vault Curator',
    description: 'Mengumpulkan minimal 15 item unik di Play Collection Notoplay.',
    target: 15,
    metric: 'gacha_unlocked_count',
    accentColor: '#059669',
  },
  {
    id: 'very_rare_finder',
    code: 'vr',
    category: 'notoplay',
    title: 'Mythic Seeker',
    description: 'Mendapatkan minimal 1 item kosmetik langka tier Very Rare ke dalam Play Collection.',
    target: 1,
    metric: 'very_rare_unlocked_count',
    accentColor: '#F59E0B',
  },
  {
    id: 'kyawthuite_conqueror',
    code: 'kc',
    category: 'notoplay',
    title: 'Kyawthuite Slayer',
    description: 'Menaklukkan 5 ronde tingkat kesulitan tertinggi Kyawthuite (Hard) di mini-game Notoplay mana pun.',
    target: 5,
    metric: 'kyawthuite_wins',
    accentColor: '#9333EA',
  },
  {
    id: 'grand_archivist',
    code: 'ga',
    category: 'notoplay',
    title: 'Grand Archivist',
    description: 'Mengumpulkan minimal 40 item kosmetik unik di Play Collection Notoplay.',
    target: 40,
    metric: 'gacha_unlocked_count',
    accentColor: '#4F46E5',
  },
  {
    id: 'notoplay_legend',
    code: 'nl',
    category: 'notoplay',
    title: 'Arcade Sovereign',
    description: 'Tonggak tertinggi pemain Notoplay dengan total 50 kemenangan lintas seluruh mini-game.',
    target: 50,
    metric: 'notoplay_total_wins',
    accentColor: '#B91C1C',
  },
];

const BADGE_BY_ID = new Map<AchievementBadgeId, AchievementDefinition>(
  ACHIEVEMENT_CATALOG.map((item) => [item.id, item])
);

const BADGE_BY_CODE = new Map<string, AchievementDefinition>(
  ACHIEVEMENT_CATALOG.map((item) => [item.code, item])
);

export function getAchievementById(id: AchievementBadgeId): AchievementDefinition {
  return BADGE_BY_ID.get(id) || ACHIEVEMENT_CATALOG[0];
}

export function getDefaultAchievementMetrics(): SocialAchievementMetrics {
  return {
    postsUploaded: 0,
    externalInteractions: 0,
    likesReceived: 0,
    commentsReceived: 0,
    notoplayTotalPlayed: 0,
    crosswordPlayed: 0,
    notoplayTotalWins: 0,
    wordieWins: 0,
    gachaSpins: 0,
    memoryWins: 0,
    mathHighScore: 0,
    gachaUnlockedCount: 0,
    petUnlockedCount: 0,
    dailyStreakBest: 0,
    arenaTotalWins: 0,
    crosswordWins: 0,
    veryRareUnlockedCount: 0,
    kyawthuiteWins: 0,
  };
}

export function extractNotoplayAchievementMetrics(walletRow: any) {
  if (!walletRow || typeof walletRow !== 'object') {
    return {
      notoplayTotalPlayed: 0,
      crosswordPlayed: 0,
      notoplayTotalWins: 0,
      wordieWins: 0,
      gachaSpins: 0,
      memoryWins: 0,
      mathHighScore: 0,
      gachaUnlockedCount: 0,
      petUnlockedCount: 0,
      dailyStreakBest: 0,
      arenaTotalWins: 0,
      crosswordWins: 0,
      veryRareUnlockedCount: 0,
      kyawthuiteWins: 0,
    };
  }

  const stats =
    walletRow.game_stats && typeof walletRow.game_stats === 'object'
      ? walletRow.game_stats
      : {};
  const wordiePlayed = Math.max(0, Math.round(Number(stats.wordie_played ?? 0)) || 0);
  const memoryPlayed = Math.max(0, Math.round(Number(stats.memory_played ?? 0)) || 0);
  const mathPlayed = Math.max(0, Math.round(Number(stats.math_played ?? 0)) || 0);
  const crosswordPlayed = Math.max(0, Math.round(Number(stats.crossword_played ?? 0)) || 0);
  const wordieWins = Math.max(0, Math.round(Number(stats.wordie_won ?? 0)) || 0);
  const memoryWins = Math.max(0, Math.round(Number(stats.memory_won ?? 0)) || 0);
  const mathWins = Math.max(0, Math.round(Number(stats.math_won ?? 0)) || 0);
  const crosswordWins = Math.max(0, Math.round(Number(stats.crossword_won ?? 0)) || 0);
  const mathHighScore = Math.max(0, Math.round(Number(stats.math_high_score ?? 0)) || 0);
  const gachaSpins = Math.max(0, Math.round(Number(stats.gacha_spins ?? 0)) || 0);
  const kyawthuiteWins = Math.max(0, Math.round(Number(stats.kyawthuite_won ?? 0)) || 0);
  const dailyStreakBest = Math.max(
    0,
    Math.round(Number(walletRow.daily_streak ?? 0)) || 0,
    Math.round(Number(stats.best_daily_streak ?? 0)) || 0
  );

  const unlockedIdSet = new Set<string>();
  if (Array.isArray(walletRow.unlocked_items)) {
    walletRow.unlocked_items.forEach((item: unknown) => {
      if (typeof item === 'string' && item.trim()) {
        unlockedIdSet.add(item.trim());
      }
    });
  }

  let petUnlockedCount = 0;
  let veryRareUnlockedCount = 0;
  unlockedIdSet.forEach((id) => {
    const item = getNotoplayItemById(id);
    if (!item) return;
    if (item.category === 'pet') petUnlockedCount += 1;
    if (item.rarity === 'very_rare') veryRareUnlockedCount += 1;
  });

  return {
    notoplayTotalPlayed: wordiePlayed + memoryPlayed + mathPlayed + crosswordPlayed,
    crosswordPlayed,
    notoplayTotalWins: wordieWins + memoryWins + mathWins + crosswordWins,
    wordieWins,
    gachaSpins,
    memoryWins,
    mathHighScore,
    gachaUnlockedCount: unlockedIdSet.size,
    petUnlockedCount,
    dailyStreakBest,
    arenaTotalWins: wordieWins + memoryWins + crosswordWins,
    crosswordWins,
    veryRareUnlockedCount,
    kyawthuiteWins,
  };
}

export function mergeNotoplayAchievementMetrics(
  baseMetrics: SocialAchievementMetrics,
  latest: ReturnType<typeof extractNotoplayAchievementMetrics>
): SocialAchievementMetrics {
  return {
    ...baseMetrics,
    notoplayTotalPlayed: Math.max(baseMetrics.notoplayTotalPlayed ?? 0, latest.notoplayTotalPlayed),
    crosswordPlayed: Math.max(baseMetrics.crosswordPlayed ?? 0, latest.crosswordPlayed),
    notoplayTotalWins: Math.max(baseMetrics.notoplayTotalWins ?? 0, latest.notoplayTotalWins),
    wordieWins: Math.max(baseMetrics.wordieWins ?? 0, latest.wordieWins),
    gachaSpins: Math.max(baseMetrics.gachaSpins ?? 0, latest.gachaSpins),
    memoryWins: Math.max(baseMetrics.memoryWins ?? 0, latest.memoryWins),
    mathHighScore: Math.max(baseMetrics.mathHighScore ?? 0, latest.mathHighScore),
    gachaUnlockedCount: Math.max(baseMetrics.gachaUnlockedCount ?? 0, latest.gachaUnlockedCount),
    petUnlockedCount: Math.max(baseMetrics.petUnlockedCount ?? 0, latest.petUnlockedCount),
    dailyStreakBest: Math.max(baseMetrics.dailyStreakBest ?? 0, latest.dailyStreakBest),
    arenaTotalWins: Math.max(baseMetrics.arenaTotalWins ?? 0, latest.arenaTotalWins),
    crosswordWins: Math.max(baseMetrics.crosswordWins ?? 0, latest.crosswordWins),
    veryRareUnlockedCount: Math.max(
      baseMetrics.veryRareUnlockedCount ?? 0,
      latest.veryRareUnlockedCount
    ),
    kyawthuiteWins: Math.max(baseMetrics.kyawthuiteWins ?? 0, latest.kyawthuiteWins),
  };
}

export interface AchievementProgressResult {
  rawCurrent: number;
  clampedCurrent: number;
  target: number;
  ratio: number;
  percentage: number;
  unlocked: boolean;
  statusText: string;
}

export function getAchievementProgress(
  badge: AchievementDefinition,
  metrics: SocialAchievementMetrics
): AchievementProgressResult {
  let rawCurrent = 0;

  switch (badge.metric) {
    case 'account_active':
      rawCurrent = 1;
      break;
    case 'posts_uploaded':
      rawCurrent = Math.max(0, metrics.postsUploaded);
      break;
    case 'external_interactions':
      rawCurrent = Math.max(0, metrics.externalInteractions);
      break;
    case 'likes_received':
      rawCurrent = Math.max(0, metrics.likesReceived);
      break;
    case 'comments_received':
      rawCurrent = Math.max(0, metrics.commentsReceived);
      break;
    case 'notoplay_total_played':
      rawCurrent = Math.max(0, metrics.notoplayTotalPlayed ?? 0);
      break;
    case 'crossword_played':
      rawCurrent = Math.max(0, metrics.crosswordPlayed ?? 0);
      break;
    case 'notoplay_total_wins':
      rawCurrent = Math.max(0, metrics.notoplayTotalWins ?? 0);
      break;
    case 'wordie_wins':
      rawCurrent = Math.max(0, metrics.wordieWins ?? 0);
      break;
    case 'gacha_spins':
      rawCurrent = Math.max(0, metrics.gachaSpins ?? 0);
      break;
    case 'memory_wins':
      rawCurrent = Math.max(0, metrics.memoryWins ?? 0);
      break;
    case 'math_high_score':
      rawCurrent = Math.max(0, metrics.mathHighScore ?? 0);
      break;
    case 'gacha_unlocked_count':
      rawCurrent = Math.max(0, metrics.gachaUnlockedCount ?? 0);
      break;
    case 'pet_unlocked_count':
      rawCurrent = Math.max(0, metrics.petUnlockedCount ?? 0);
      break;
    case 'daily_streak_best':
      rawCurrent = Math.max(0, metrics.dailyStreakBest ?? 0);
      break;
    case 'arena_total_wins':
      rawCurrent = Math.max(0, metrics.arenaTotalWins ?? 0);
      break;
    case 'crossword_wins':
      rawCurrent = Math.max(0, metrics.crosswordWins ?? 0);
      break;
    case 'very_rare_unlocked_count':
      rawCurrent = Math.max(0, metrics.veryRareUnlockedCount ?? 0);
      break;
    case 'kyawthuite_wins':
      rawCurrent = Math.max(0, metrics.kyawthuiteWins ?? 0);
      break;
  }

  const target = Math.max(1, badge.target);
  const clampedCurrent = Math.min(rawCurrent, target);
  const ratio = Math.min(1, rawCurrent / target);
  const percentage = Math.round(ratio * 100);
  const unlocked = rawCurrent >= target;

  let statusText = '';
  if (badge.metric === 'account_active') {
    statusText = 'Tercapai — Akun aktif dan terverifikasi di Notomedia (1/1)';
  } else if (badge.metric === 'posts_uploaded') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} postingan telah diterbitkan`
      : `Sudah menerbitkan ${rawCurrent} dari ${target} postingan`;
  } else if (badge.metric === 'external_interactions') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} interaksi komunitas tercatat`
      : `Sudah berinteraksi ${rawCurrent} dari ${target} kali pada postingan anggota lain`;
  } else if (badge.metric === 'likes_received') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} apresiasi diterima`
      : `Sudah menerima ${rawCurrent} dari ${target} apresiasi`;
  } else if (badge.metric === 'comments_received') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} komentar diterima`
      : `Sudah menerima ${rawCurrent} dari ${target} komentar`;
  } else if (badge.metric === 'notoplay_total_played') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} sesi permainan Notoplay dimainkan`
      : `Sudah memainkan ${rawCurrent} dari ${target} sesi permainan Notoplay`;
  } else if (badge.metric === 'crossword_played') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} sesi Teka-Teki Silang telah dimainkan`
      : `Sudah memainkan ${rawCurrent} dari ${target} sesi Teka-Teki Silang`;
  } else if (badge.metric === 'notoplay_total_wins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} kemenangan lintas mini-game Notoplay`
      : `Sudah meraih ${rawCurrent} dari ${target} kemenangan mini-game Notoplay`;
  } else if (badge.metric === 'wordie_wins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} kemenangan Wordie diraih`
      : `Sudah menang ${rawCurrent} dari ${target} ronde Wordie`;
  } else if (badge.metric === 'gacha_spins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} kali memutar Gachapon`
      : `Sudah memutar Gachapon ${rawCurrent} dari ${target} kali`;
  } else if (badge.metric === 'memory_wins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} papan Memory Cards diselesaikan`
      : `Sudah menuntaskan ${rawCurrent} dari ${target} papan Memory Cards`;
  } else if (badge.metric === 'math_high_score') {
    statusText = unlocked
      ? `Tercapai — Skor tertinggi Quick Math ${rawCurrent} poin`
      : `Skor terbaik saat ini ${rawCurrent} dari target ${target} poin`;
  } else if (badge.metric === 'pet_unlocked_count') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} Virtual Pet berbeda telah terkumpul`
      : `Sudah mengoleksi ${rawCurrent} dari ${target} Virtual Pet berbeda`;
  } else if (badge.metric === 'daily_streak_best') {
    statusText = unlocked
      ? `Tercapai — Rekor streak klaim Daily PC mencapai hari ke-${rawCurrent}`
      : `Rekor streak Daily PC saat ini hari ke-${rawCurrent} dari target ${target}`;
  } else if (badge.metric === 'arena_total_wins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} ronde Wordie, Memory Cards & TTS dimenangkan`
      : `Sudah menang ${rawCurrent} dari ${target} ronde Wordie, Memory Cards & TTS`;
  } else if (badge.metric === 'crossword_wins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} ronde Teka-Teki Silang dimenangkan`
      : `Sudah menang ${rawCurrent} dari ${target} ronde Teka-Teki Silang`;
  } else if (badge.metric === 'very_rare_unlocked_count') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} item langka tier Very Rare dimiliki`
      : `Belum memiliki item Very Rare (${rawCurrent}/${target})`;
  } else if (badge.metric === 'kyawthuite_wins') {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} kemenangan mode Kyawthuite (Hard) tercatat`
      : `Sudah menaklukkan ${rawCurrent} dari ${target} ronde Kyawthuite (Hard)`;
  } else {
    statusText = unlocked
      ? `Tercapai — ${rawCurrent} item unik Play Collection terkumpul`
      : `Sudah mengoleksi ${rawCurrent} dari ${target} item unik Play Collection`;
  }

  return {
    rawCurrent,
    clampedCurrent,
    target,
    ratio,
    percentage,
    unlocked,
    statusText,
  };
}

export function getUnlockedBadgeIds(metrics: SocialAchievementMetrics): AchievementBadgeId[] {
  return ACHIEVEMENT_CATALOG.filter((b) => getAchievementProgress(b, metrics).unlocked).map(
    (b) => b.id
  );
}

export function isBadgeUnlocked(
  badgeId: AchievementBadgeId,
  metrics: SocialAchievementMetrics
): boolean {
  const badge = BADGE_BY_ID.get(badgeId);
  if (!badge) return false;
  return getAchievementProgress(badge, metrics).unlocked;
}

export function parseProfileBioAndBadges(rawBio: string): {
  cleanBio: string;
  equippedBadges: AchievementBadgeId[];
  hasExplicitMarker: boolean;
} {
  const source = String(rawBio || '');
  let hasExplicitMarker = false;
  let lastPayload = '';

  const cleanBio = source
    .replace(BADGES_MARKER_REGEX, (_full, payload: string) => {
      hasExplicitMarker = true;
      lastPayload = String(payload || '').trim().toLowerCase();
      return '';
    })
    .trim();

  if (!hasExplicitMarker) {
    return {
      cleanBio,
      equippedBadges: ['notomee'],
      hasExplicitMarker: false,
    };
  }

  if (!lastPayload || lastPayload === 'none') {
    return {
      cleanBio,
      equippedBadges: [],
      hasExplicitMarker: true,
    };
  }

  const parsed: AchievementBadgeId[] = [];
  const seen = new Set<AchievementBadgeId>();

  lastPayload
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean)
    .forEach((token) => {
      const def = BADGE_BY_CODE.get(token) || BADGE_BY_ID.get(token as AchievementBadgeId);
      if (def && !seen.has(def.id) && parsed.length < MAX_EQUIPPED_BADGES) {
        seen.add(def.id);
        parsed.push(def.id);
      }
    });

  return {
    cleanBio,
    equippedBadges: parsed,
    hasExplicitMarker: true,
  };
}

export function formatBadgesMarker(badges: AchievementBadgeId[]): string {
  const deduped: AchievementBadgeId[] = [];
  const seen = new Set<AchievementBadgeId>();
  badges.forEach((id) => {
    if (BADGE_BY_ID.has(id) && !seen.has(id) && deduped.length < MAX_EQUIPPED_BADGES) {
      seen.add(id);
      deduped.push(id);
    }
  });

  if (deduped.length === 0) {
    return '[[badges:none]]';
  }

  const codes = deduped.map((id) => getAchievementById(id).code).join(',');
  return `[[badges:${codes}]]`;
}

export function composeProfileBioWithBadges(
  cleanBioInput: string,
  badges: AchievementBadgeId[]
): string {
  const marker = formatBadgesMarker(badges);
  const maxCleanLen = Math.max(0, MAX_DB_BIO_CHARS - marker.length);
  const sanitizedClean = parseProfileBioAndBadges(cleanBioInput)
    .cleanBio.slice(0, Math.min(MAX_SOCIAL_BIO_CHARS, maxCleanLen))
    .trim();

  if (!sanitizedClean) {
    return marker;
  }

  if (sanitizedClean.length + 1 + marker.length <= MAX_DB_BIO_CHARS) {
    return `${sanitizedClean} ${marker}`;
  }

  return `${sanitizedClean.slice(0, maxCleanLen)}${marker}`;
}

export function formatQuotaCountdownId(msRemaining: number): string {
  if (msRemaining <= 60_000) {
    return 'kurang dari 1 menit';
  }
  const totalMinutes = Math.ceil(msRemaining / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) {
    return `${hours} jam ${minutes} menit`;
  }
  if (hours > 0) {
    return `${hours} jam`;
  }
  return `${minutes} menit`;
}

export function formatQuotaLimitToastMessage(
  nextResetAtMs: number | null,
  quotaLimit = DAILY_UPLOAD_QUOTA,
  nowMs = Date.now()
): string {
  const safeLimit = clampUploadQuotaLimit(quotaLimit);
  if (!nextResetAtMs) {
    return `Batas ${safeLimit} postingan per 24 jam tercapai. Silakan coba lagi nanti.`;
  }
  const remainingMs = Math.max(0, nextResetAtMs - nowMs);
  const countdown = formatQuotaCountdownId(remainingMs);
  return `Batas ${safeLimit} postingan per 24 jam tercapai. Kuota berikutnya tersedia dalam ${countdown} lagi.`;
}

export function formatQuotaInfoToastMessage(
  quotaUsed: number,
  quotaLimit: number,
  nextResetAtMs: number | null,
  nowMs = Date.now()
): { message: string; subtitle?: string } {
  const remaining = Math.max(0, quotaLimit - quotaUsed);
  if (quotaUsed <= 0) {
    return {
      message: `Kuota unggah tersedia: ${quotaLimit} dari ${quotaLimit} postingan dalam 24 jam`,
      subtitle: 'Belum ada postingan diterbitkan dalam 24 jam terakhir.',
    };
  }

  const countdownText = nextResetAtMs
    ? formatQuotaCountdownId(Math.max(0, nextResetAtMs - nowMs))
    : null;

  if (remaining === 0) {
    return {
      message: `Kuota unggah penuh (${quotaUsed}/${quotaLimit} dalam 24 jam)`,
      subtitle: countdownText
        ? `1 slot kuota berikutnya tersedia dalam ${countdownText} lagi.`
        : undefined,
    };
  }

  return {
    message: `Sisa kuota unggah: ${remaining} dari ${quotaLimit} postingan dalam 24 jam`,
    subtitle: countdownText
      ? `Slot terpakai paling awal akan pulih dalam ${countdownText} lagi.`
      : undefined,
  };
}
