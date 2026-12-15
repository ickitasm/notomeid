/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayDifficulty,
  NotoplayDropRates,
  NotoplayGameStats,
  NotoplayGameType,
  NotoplayItemCategory,
  NotoplayOverrideMode,
  NotoplayPublicCosmetics,
  NotoplaySession,
  NotoplayTrade,
  NotoplayTradeStatus,
  NotoplayWallet,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser } from './useAuth';
import {
  ADVENT_CALENDAR_DAYS,
  ADVENT_CATCHUP_COST_PC,
  DAILY_PC_REWARDS,
  DEFAULT_NOTOPLAY_CONFIG,
  DEFAULT_NOTOPLAY_DROP_RATES,
  GachaPullResultItem,
  NOTOPLAY_DAILY_QUOTA_PER_GAME,
  NOTOPLAY_DIFFICULTY_META,
  NOTOPLAY_DUPLICATE_REFUND_PC,
  NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE,
  getDefaultNotoplayGameStats,
  getNotoplayItemById,
  getWibDateString,
  getWibYesterdayDateString,
  normalizeDropRates,
  rollGachaPulls,
} from '../lib/notoplayCatalog';
import {
  ACHIEVEMENT_CATALOG,
  composeProfileBioWithBadges,
  parseProfileBioAndBadges,
} from '../lib/notomediaAchievements';

const LOCAL_NOTOPLAY_CONFIG_KEY = 'notoplay_config_v1';
const LOCAL_NOTOPLAY_WALLETS_KEY = 'notoplay_wallets_v1';
const LOCAL_NOTOPLAY_SESSIONS_KEY = 'notoplay_sessions_v1';
const LOCAL_NOTOPLAY_TRADES_KEY = 'notoplay_trades_v1';
const LOCAL_SOCIAL_PROFILES_KEY = 'notomedia_profiles_v1';

const WALLET_BASE_COLUMNS =
  'user_id, play_coins, unlocked_items, equipped_frame, equipped_note_theme, equipped_mini_badge, equipped_pet, game_stats';
const WALLET_FULL_COLUMNS = `${WALLET_BASE_COLUMNS}, daily_streak, last_daily_claim_wib, advent_claimed_days`;
const CONFIG_BASE_COLUMNS =
  'id, wordie_override, memory_override, math_override, gacha_cost_single, gacha_cost_multi, drop_rates';
const CONFIG_FULL_COLUMNS =
  'id, wordie_override, memory_override, math_override, crossword_override, gacha_cost_single, gacha_cost_multi, drop_rates';
const TRADE_COLUMNS =
  'id, sender_id, receiver_id, offered_item_ids, requested_item_ids, offered_coins, status, created_at, responded_at';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function normalizeOverrideMode(value: unknown): NotoplayOverrideMode {
  if (value === 'force_open' || value === 'force_closed' || value === 'schedule') {
    return value;
  }
  return 'schedule';
}

function normalizeUnlockedItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  raw.forEach((item) => {
    if (typeof item === 'string' && item.trim() && !seen.has(item.trim())) {
      seen.add(item.trim());
      clean.push(item.trim());
    }
  });
  return clean;
}

function normalizeGameStats(raw: unknown): NotoplayGameStats {
  const base = getDefaultNotoplayGameStats();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  return {
    wordie_played: Math.max(0, Math.round(Number(r.wordie_played ?? 0)) || 0),
    wordie_won: Math.max(0, Math.round(Number(r.wordie_won ?? 0)) || 0),
    wordie_streak: Math.max(0, Math.round(Number(r.wordie_streak ?? 0)) || 0),
    memory_played: Math.max(0, Math.round(Number(r.memory_played ?? 0)) || 0),
    memory_won: Math.max(0, Math.round(Number(r.memory_won ?? 0)) || 0),
    memory_best_moves:
      typeof r.memory_best_moves === 'number' && Number.isFinite(r.memory_best_moves)
        ? Math.max(1, Math.round(r.memory_best_moves))
        : null,
    math_played: Math.max(0, Math.round(Number(r.math_played ?? 0)) || 0),
    math_won: Math.max(0, Math.round(Number(r.math_won ?? 0)) || 0),
    math_high_score: Math.max(0, Math.round(Number(r.math_high_score ?? 0)) || 0),
    crossword_played: Math.max(0, Math.round(Number(r.crossword_played ?? 0)) || 0),
    crossword_won: Math.max(0, Math.round(Number(r.crossword_won ?? 0)) || 0),
    crossword_best_time_sec:
      typeof r.crossword_best_time_sec === 'number' && Number.isFinite(r.crossword_best_time_sec)
        ? Math.max(1, Math.round(r.crossword_best_time_sec))
        : null,
    gacha_spins: Math.max(0, Math.round(Number(r.gacha_spins ?? 0)) || 0),
    kyawthuite_won: Math.max(0, Math.round(Number(r.kyawthuite_won ?? 0)) || 0),
    best_daily_streak: Math.max(0, Math.round(Number(r.best_daily_streak ?? 0)) || 0),
  };
}

function mapConfigRow(row: any): NotoplayConfig {
  if (!row || typeof row !== 'object') return { ...DEFAULT_NOTOPLAY_CONFIG };
  return {
    id: row.id,
    wordie_override: normalizeOverrideMode(row.wordie_override),
    memory_override: normalizeOverrideMode(row.memory_override),
    math_override: normalizeOverrideMode(row.math_override),
    crossword_override: normalizeOverrideMode(row.crossword_override),
    gacha_cost_single: Math.max(1, Math.round(Number(row.gacha_cost_single ?? 25)) || 25),
    gacha_cost_multi: Math.max(1, Math.round(Number(row.gacha_cost_multi ?? 100)) || 100),
    drop_rates: normalizeDropRates(row.drop_rates),
  };
}

function normalizeAdventClaimedDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  raw.forEach((d) => {
    const n = Math.round(Number(d));
    if (Number.isFinite(n) && n >= 14 && n <= 25) {
      seen.add(n);
    }
  });
  return Array.from(seen).sort((a, b) => a - b);
}

function createEmptyWallet(userId: string): NotoplayWallet {
  return {
    user_id: userId,
    play_coins: 0,
    unlocked_items: [],
    equipped_frame: null,
    equipped_note_theme: null,
    equipped_mini_badge: null,
    equipped_pet: null,
    game_stats: getDefaultNotoplayGameStats(),
    daily_streak: 0,
    last_daily_claim_wib: null,
    advent_claimed_days: [],
  };
}

function mapWalletRow(row: any, fallbackUserId: string): NotoplayWallet {
  if (!row || typeof row !== 'object') return createEmptyWallet(fallbackUserId);
  return {
    user_id: typeof row.user_id === 'string' && row.user_id ? row.user_id : fallbackUserId,
    play_coins: Math.max(0, Math.round(Number(row.play_coins ?? 0)) || 0),
    unlocked_items: normalizeUnlockedItems(row.unlocked_items),
    equipped_frame: typeof row.equipped_frame === 'string' && row.equipped_frame ? row.equipped_frame : null,
    equipped_note_theme:
      typeof row.equipped_note_theme === 'string' && row.equipped_note_theme
        ? row.equipped_note_theme
        : null,
    equipped_mini_badge:
      typeof row.equipped_mini_badge === 'string' && row.equipped_mini_badge
        ? row.equipped_mini_badge
        : null,
    equipped_pet: typeof row.equipped_pet === 'string' && row.equipped_pet ? row.equipped_pet : null,
    game_stats: normalizeGameStats(row.game_stats),
    daily_streak: Math.max(0, Math.min(7, Math.round(Number(row.daily_streak ?? 0)) || 0)),
    last_daily_claim_wib:
      typeof row.last_daily_claim_wib === 'string' && row.last_daily_claim_wib.trim()
        ? row.last_daily_claim_wib.trim()
        : null,
    advent_claimed_days: normalizeAdventClaimedDays(row.advent_claimed_days),
  };
}

function toWalletUpsertRow(wallet: NotoplayWallet) {
  return {
    user_id: wallet.user_id,
    play_coins: wallet.play_coins,
    unlocked_items: wallet.unlocked_items,
    equipped_frame: wallet.equipped_frame,
    equipped_note_theme: wallet.equipped_note_theme,
    equipped_mini_badge: wallet.equipped_mini_badge,
    equipped_pet: wallet.equipped_pet,
    game_stats: wallet.game_stats,
    daily_streak: wallet.daily_streak,
    last_daily_claim_wib: wallet.last_daily_claim_wib,
    advent_claimed_days: wallet.advent_claimed_days,
  };
}

function normalizeTradeStatus(value: unknown): NotoplayTradeStatus {
  if (
    value === 'pending' ||
    value === 'accepted' ||
    value === 'declined' ||
    value === 'cancelled'
  ) {
    return value;
  }
  return 'pending';
}

function mapTradeRow(row: any): NotoplayTrade | null {
  if (!row || typeof row !== 'object' || typeof row.id !== 'string') return null;
  return {
    id: row.id,
    sender_id: String(row.sender_id || ''),
    receiver_id: String(row.receiver_id || ''),
    offered_item_ids: normalizeUnlockedItems(row.offered_item_ids).slice(
      0,
      NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE
    ),
    requested_item_ids: normalizeUnlockedItems(row.requested_item_ids).slice(
      0,
      NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE
    ),
    offered_coins: Math.max(0, Math.round(Number(row.offered_coins ?? 0)) || 0),
    status: normalizeTradeStatus(row.status),
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    responded_at: typeof row.responded_at === 'string' ? row.responded_at : null,
  };
}

function toPublicCosmetics(wallet: NotoplayWallet): NotoplayPublicCosmetics {
  return {
    user_id: wallet.user_id,
    equipped_frame: wallet.equipped_frame,
    equipped_note_theme: wallet.equipped_note_theme,
    equipped_mini_badge: wallet.equipped_mini_badge,
    equipped_pet: wallet.equipped_pet,
    unlocked_items: wallet.unlocked_items,
    game_stats: wallet.game_stats,
    daily_streak: wallet.daily_streak,
  };
}

export interface NotoplayGameQuota {
  used: number;
  remaining: number;
  limit: number;
}

export interface RecordGameSessionOutcome {
  success: boolean;
  coinsEarned: number;
  basePc: number;
  winPc: number;
  bonusPc: number;
  newBalance: number;
  remainingQuota: number;
  error?: string;
}

export interface SpinGachaOutcome {
  success: boolean;
  pulls: GachaPullResultItem[];
  costSpent: number;
  duplicateRefund: number;
  newBalance: number;
  error?: string;
}

export interface ClaimDailyPcOutcome {
  success: boolean;
  coinsEarned: number;
  streakDay: number;
  newBalance: number;
  error?: string;
}

export interface ClaimAdventDayOutcome {
  success: boolean;
  day: number;
  rewardType?: 'coins' | 'item';
  coinsDelta: number;
  costPaid: number;
  item?: NotoplayCatalogItem | null;
  isDuplicateRefund?: boolean;
  newBalance: number;
  error?: string;
}

export interface UseNotoplayOptions {
  onRefreshProfiles?: () => Promise<void> | void;
}

export function useNotoplay(
  user: AppUser | null,
  isPrimaryAdmin: boolean,
  options?: UseNotoplayOptions
) {
  const onRefreshProfiles = options?.onRefreshProfiles;
  const [config, setConfig] = useState<NotoplayConfig>(() => ({
    ...DEFAULT_NOTOPLAY_CONFIG,
    ...loadLocal<Partial<NotoplayConfig>>(LOCAL_NOTOPLAY_CONFIG_KEY, {}),
    drop_rates: normalizeDropRates(
      loadLocal<Partial<NotoplayConfig>>(LOCAL_NOTOPLAY_CONFIG_KEY, {}).drop_rates
    ),
  }));
  const [wallet, setWallet] = useState<NotoplayWallet>(() => {
    if (!user?.id) return createEmptyWallet('');
    const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
    return localMap[user.id] ? mapWalletRow(localMap[user.id], user.id) : createEmptyWallet(user.id);
  });
  const [cosmeticsByUserId, setCosmeticsByUserId] = useState<Record<string, NotoplayPublicCosmetics>>(
    () => {
      const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
      const out: Record<string, NotoplayPublicCosmetics> = {};
      Object.entries(localMap).forEach(([uid, w]) => {
        out[uid] = toPublicCosmetics(mapWalletRow(w, uid));
      });
      return out;
    }
  );
  const [playCoinsByUserId, setPlayCoinsByUserId] = useState<Record<string, number>>(() => {
    const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
    const out: Record<string, number> = {};
    Object.entries(localMap).forEach(([uid, w]) => {
      out[uid] = mapWalletRow(w, uid).play_coins;
    });
    return out;
  });
  const [todaySessions, setTodaySessions] = useState<NotoplaySession[]>([]);
  const [trades, setTrades] = useState<NotoplayTrade[]>(() =>
    loadLocal<NotoplayTrade[]>(LOCAL_NOTOPLAY_TRADES_KEY, [])
  );
  const [loading, setLoading] = useState(false);
  const [spinningGacha, setSpinningGacha] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [grantingCoins, setGrantingCoins] = useState(false);
  const [resettingData, setResettingData] = useState(false);
  const [wibDateToday, setWibDateToday] = useState<string>(() => getWibDateString());

  const walletRef = useRef<NotoplayWallet>(wallet);
  const todaySessionsRef = useRef<NotoplaySession[]>(todaySessions);
  const spinningGachaRef = useRef(false);

  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  useEffect(() => {
    todaySessionsRef.current = todaySessions;
  }, [todaySessions]);

  // Periodically check WIB day boundary so daily quota resets cleanly at 00:00 WIB
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextWib = getWibDateString();
      setWibDateToday((prev) => (prev !== nextWib ? nextWib : prev));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const persistLocalWallet = useCallback((nextWallet: NotoplayWallet) => {
    if (!nextWallet.user_id) return;
    const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
    localMap[nextWallet.user_id] = nextWallet;
    saveLocal(LOCAL_NOTOPLAY_WALLETS_KEY, localMap);
  }, []);

  const syncNotoplayData = useCallback(async () => {
    const currentWib = getWibDateString();
    setWibDateToday(currentWib);

    if (!user?.id) {
      const emptyWallet = createEmptyWallet('');
      walletRef.current = emptyWallet;
      todaySessionsRef.current = [];
      setWallet(emptyWallet);
      setTodaySessions([]);
      setTrades([]);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
      const localWallet = localMap[user.id]
        ? mapWalletRow(localMap[user.id], user.id)
        : createEmptyWallet(user.id);
      walletRef.current = localWallet;
      setWallet(localWallet);
      const localSessions = loadLocal<NotoplaySession[]>(LOCAL_NOTOPLAY_SESSIONS_KEY, []).filter(
        (s) => s.user_id === user.id && s.play_date_wib === currentWib
      );
      todaySessionsRef.current = localSessions;
      setTodaySessions(localSessions);
      const localTrades = loadLocal<NotoplayTrade[]>(LOCAL_NOTOPLAY_TRADES_KEY, [])
        .map(mapTradeRow)
        .filter((t): t is NotoplayTrade => Boolean(t && (t.sender_id === user.id || t.receiver_id === user.id)));
      setTrades(localTrades);
      return;
    }

    setLoading(true);
    try {
      const [configInitialRes, allWalletsInitialRes, sessionsRes, tradesRes] = await Promise.all([
        supabase
          .from('notoplay_config')
          .select(CONFIG_FULL_COLUMNS)
          .eq('id', 'global')
          .maybeSingle(),
        supabase.from('notoplay_wallets').select(WALLET_FULL_COLUMNS),
        supabase
          .from('notoplay_sessions')
          .select('id, user_id, game_type, score, won, coins_earned, play_date_wib, created_at')
          .eq('user_id', user.id)
          .eq('play_date_wib', currentWib),
        supabase
          .from('notoplay_trades')
          .select(TRADE_COLUMNS)
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .order('created_at', { ascending: false })
          .limit(60),
      ]);

      let configRes = configInitialRes;
      if (configInitialRes.error && /column|crossword_override/i.test(configInitialRes.error.message)) {
        configRes = (await supabase
          .from('notoplay_config')
          .select(CONFIG_BASE_COLUMNS)
          .eq('id', 'global')
          .maybeSingle()) as typeof configInitialRes;
      }

      // Fallback gracefully if remote schema has not yet run ALTER TABLE for new wallet columns
      let allWalletsRes = allWalletsInitialRes;
      if (
        allWalletsInitialRes.error &&
        /column|daily_streak|last_daily_claim_wib|advent_claimed_days/i.test(
          allWalletsInitialRes.error.message
        )
      ) {
        allWalletsRes = (await supabase
          .from('notoplay_wallets')
          .select(WALLET_BASE_COLUMNS)) as typeof allWalletsInitialRes;
      }

      if (!configRes.error && configRes.data) {
        const cachedCfg = loadLocal<Partial<NotoplayConfig>>(LOCAL_NOTOPLAY_CONFIG_KEY, {});
        const mappedCfg = mapConfigRow({
          ...configRes.data,
          crossword_override:
            (configRes.data as any).crossword_override !== undefined
              ? (configRes.data as any).crossword_override
              : cachedCfg.crossword_override,
        });
        setConfig(mappedCfg);
        saveLocal(LOCAL_NOTOPLAY_CONFIG_KEY, mappedCfg);
      }

      if (!allWalletsRes.error && Array.isArray(allWalletsRes.data)) {
        const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
        const nextCosmetics: Record<string, NotoplayPublicCosmetics> = {};
        const nextCoinsMap: Record<string, number> = {};
        let ownWallet: NotoplayWallet | null = null;

        allWalletsRes.data.forEach((row: any) => {
          if (!row?.user_id) return;
          const cached = localMap[row.user_id];
          const mergedRow = {
            ...row,
            daily_streak:
              row.daily_streak !== undefined ? row.daily_streak : cached?.daily_streak ?? 0,
            last_daily_claim_wib:
              row.last_daily_claim_wib !== undefined
                ? row.last_daily_claim_wib
                : cached?.last_daily_claim_wib ?? null,
            advent_claimed_days:
              row.advent_claimed_days !== undefined
                ? row.advent_claimed_days
                : cached?.advent_claimed_days ?? [],
          };
          const mapped = mapWalletRow(mergedRow, row.user_id);
          nextCosmetics[mapped.user_id] = toPublicCosmetics(mapped);
          nextCoinsMap[mapped.user_id] = mapped.play_coins;
          if (mapped.user_id === user.id) {
            ownWallet = mapped;
          }
        });

        if (!ownWallet) {
          const fresh = createEmptyWallet(user.id);
          const { data: insertedWallet, error: insertErr } = await supabase
            .from('notoplay_wallets')
            .upsert(toWalletUpsertRow(fresh), { onConflict: 'user_id' })
            .select(WALLET_FULL_COLUMNS)
            .maybeSingle();

          ownWallet =
            !insertErr && insertedWallet
              ? mapWalletRow(insertedWallet, user.id)
              : fresh;
          nextCosmetics[user.id] = toPublicCosmetics(ownWallet);
          nextCoinsMap[user.id] = ownWallet.play_coins;
        }

        walletRef.current = ownWallet;
        setWallet(ownWallet);
        persistLocalWallet(ownWallet);
        setCosmeticsByUserId((prev) => ({ ...prev, ...nextCosmetics }));
        setPlayCoinsByUserId((prev) => ({ ...prev, ...nextCoinsMap }));
      }

      if (!sessionsRes.error && Array.isArray(sessionsRes.data)) {
        const mappedSessions = sessionsRes.data.map((row: any) => ({
          id: row.id,
          user_id: row.user_id,
          game_type: row.game_type as NotoplayGameType,
          score: Number(row.score ?? 0) || 0,
          won: Boolean(row.won),
          coins_earned: Number(row.coins_earned ?? 0) || 0,
          play_date_wib: String(row.play_date_wib || currentWib),
          created_at: row.created_at,
        }));
        todaySessionsRef.current = mappedSessions;
        setTodaySessions(mappedSessions);
      }

      if (!tradesRes.error && Array.isArray(tradesRes.data)) {
        const mappedTrades = tradesRes.data
          .map(mapTradeRow)
          .filter((t): t is NotoplayTrade => Boolean(t));
        setTrades(mappedTrades);
        saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, mappedTrades);
      }
    } catch {
      // Keep local fallback gracefully
    } finally {
      setLoading(false);
    }
  }, [persistLocalWallet, user?.id]);

  useEffect(() => {
    void syncNotoplayData();
  }, [syncNotoplayData, wibDateToday]);

  // Compute daily per-game quota (5 rewarded sessions per game per WIB day)
  const quotaByGame = useMemo<Record<NotoplayGameType, NotoplayGameQuota>>(() => {
    const counts: Record<NotoplayGameType, number> = {
      wordie: 0,
      memory: 0,
      math: 0,
      crossword: 0,
    };

    todaySessions.forEach((s) => {
      if (s.play_date_wib === wibDateToday && s.coins_earned > 0 && s.game_type in counts) {
        counts[s.game_type] += 1;
      }
    });

    return {
      wordie: {
        used: Math.min(NOTOPLAY_DAILY_QUOTA_PER_GAME, counts.wordie),
        remaining: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - counts.wordie),
        limit: NOTOPLAY_DAILY_QUOTA_PER_GAME,
      },
      memory: {
        used: Math.min(NOTOPLAY_DAILY_QUOTA_PER_GAME, counts.memory),
        remaining: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - counts.memory),
        limit: NOTOPLAY_DAILY_QUOTA_PER_GAME,
      },
      math: {
        used: Math.min(NOTOPLAY_DAILY_QUOTA_PER_GAME, counts.math),
        remaining: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - counts.math),
        limit: NOTOPLAY_DAILY_QUOTA_PER_GAME,
      },
      crossword: {
        used: Math.min(NOTOPLAY_DAILY_QUOTA_PER_GAME, counts.crossword),
        remaining: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - counts.crossword),
        limit: NOTOPLAY_DAILY_QUOTA_PER_GAME,
      },
    };
  }, [todaySessions, wibDateToday]);

  const recordGameSession = useCallback(
    async (input: {
      gameType: NotoplayGameType;
      score: number;
      won: boolean;
      moves?: number;
      elapsedSec?: number;
      difficulty?: NotoplayDifficulty;
      performanceBonusRatio?: number;
    }): Promise<RecordGameSessionOutcome> => {
      if (!user?.id) {
        return {
          success: false,
          coinsEarned: 0,
          basePc: 0,
          winPc: 0,
          bonusPc: 0,
          newBalance: 0,
          remainingQuota: 0,
          error: 'Masuk terlebih dahulu untuk menyimpan hasil permainan.',
        };
      }

      const prevWallet = walletRef.current;
      const prevSessions = todaySessionsRef.current;
      const currentWib = getWibDateString();
      const currentQuotaUsed = prevSessions.filter(
        (s) =>
          s.play_date_wib === currentWib &&
          s.game_type === input.gameType &&
          s.coins_earned > 0
      ).length;

      if (currentQuotaUsed >= NOTOPLAY_DAILY_QUOTA_PER_GAME) {
        return {
          success: false,
          coinsEarned: 0,
          basePc: 0,
          winPc: 0,
          bonusPc: 0,
          newBalance: prevWallet.play_coins,
          remainingQuota: 0,
          error: 'Kuota harian (5/5) game ini sudah habis. Reset otomatis pukul 00:00 WIB.',
        };
      }

      const difficulty: NotoplayDifficulty = input.difficulty || 'normal';
      const diffMeta = NOTOPLAY_DIFFICULTY_META[difficulty] || NOTOPLAY_DIFFICULTY_META.normal;
      const clampedRatio = input.won
        ? Math.min(1, Math.max(0, Number(input.performanceBonusRatio ?? 0) || 0))
        : 0;

      const basePc = diffMeta.basePc;
      const winPc = input.won ? diffMeta.winPc : 0;
      const bonusPc = input.won ? Math.round(diffMeta.maxBonusPc * clampedRatio) : 0;
      const coinsEarned = basePc + winPc + bonusPc;

      const newSession: NotoplaySession = {
        user_id: user.id,
        game_type: input.gameType,
        score: Math.max(0, Math.round(input.score)),
        won: Boolean(input.won),
        coins_earned: coinsEarned,
        play_date_wib: currentWib,
        created_at: new Date().toISOString(),
      };

      const nextStats: NotoplayGameStats = { ...prevWallet.game_stats };
      if (input.gameType === 'wordie') {
        nextStats.wordie_played += 1;
        if (input.won) {
          nextStats.wordie_won += 1;
          nextStats.wordie_streak += 1;
        } else {
          nextStats.wordie_streak = 0;
        }
      } else if (input.gameType === 'memory') {
        nextStats.memory_played += 1;
        if (input.won) {
          nextStats.memory_won += 1;
          if (typeof input.moves === 'number' && input.moves > 0) {
            nextStats.memory_best_moves =
              nextStats.memory_best_moves === null
                ? input.moves
                : Math.min(nextStats.memory_best_moves, input.moves);
          }
        }
      } else if (input.gameType === 'math') {
        nextStats.math_played += 1;
        if (input.won) nextStats.math_won += 1;
        nextStats.math_high_score = Math.max(nextStats.math_high_score, newSession.score);
      } else if (input.gameType === 'crossword') {
        nextStats.crossword_played += 1;
        if (input.won) {
          nextStats.crossword_won += 1;
          if (typeof input.elapsedSec === 'number' && input.elapsedSec > 0) {
            const cleanSec = Math.max(1, Math.round(input.elapsedSec));
            nextStats.crossword_best_time_sec =
              nextStats.crossword_best_time_sec === null
                ? cleanSec
                : Math.min(nextStats.crossword_best_time_sec, cleanSec);
          }
        }
      }

      if (input.won && difficulty === 'hard') {
        nextStats.kyawthuite_won = (nextStats.kyawthuite_won ?? 0) + 1;
      }

      const nextBalance = prevWallet.play_coins + coinsEarned;
      const nextWallet: NotoplayWallet = {
        ...prevWallet,
        play_coins: nextBalance,
        game_stats: nextStats,
      };
      const nextSessions = [...prevSessions, newSession];
      const nextRemainingQuota = Math.max(
        0,
        NOTOPLAY_DAILY_QUOTA_PER_GAME - (currentQuotaUsed + 1)
      );

      const rollbackLocal = () => {
        todaySessionsRef.current = prevSessions;
        walletRef.current = prevWallet;
        setTodaySessions(prevSessions);
        setWallet(prevWallet);
        persistLocalWallet(prevWallet);
        setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: prevWallet.play_coins }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [user.id]: toPublicCosmetics(prevWallet),
        }));
      };

      todaySessionsRef.current = nextSessions;
      walletRef.current = nextWallet;
      setTodaySessions(nextSessions);
      setWallet(nextWallet);
      persistLocalWallet(nextWallet);
      setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: nextBalance }));
      setCosmeticsByUserId((prev) => ({
        ...prev,
        [user.id]: toPublicCosmetics(nextWallet),
      }));

      if (!isSupabaseConfigured || !supabase) {
        const allLocalSessions = loadLocal<NotoplaySession[]>(LOCAL_NOTOPLAY_SESSIONS_KEY, []);
        saveLocal(LOCAL_NOTOPLAY_SESSIONS_KEY, [...allLocalSessions.slice(-200), newSession]);
        return {
          success: true,
          coinsEarned,
          basePc,
          winPc,
          bonusPc,
          newBalance: nextBalance,
          remainingQuota: nextRemainingQuota,
        };
      }

      try {
        const { error: walletErr } = await supabase
          .from('notoplay_wallets')
          .upsert(toWalletUpsertRow(nextWallet), { onConflict: 'user_id' });

        if (walletErr) {
          rollbackLocal();
          return {
            success: false,
            coinsEarned: 0,
            basePc: 0,
            winPc: 0,
            bonusPc: 0,
            newBalance: prevWallet.play_coins,
            remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - currentQuotaUsed),
            error: walletErr.message,
          };
        }

        const { error: sessErr } = await supabase.from('notoplay_sessions').insert({
          user_id: user.id,
          game_type: newSession.game_type,
          score: newSession.score,
          won: newSession.won,
          coins_earned: newSession.coins_earned,
          play_date_wib: newSession.play_date_wib,
        });

        if (sessErr) {
          await supabase
            .from('notoplay_wallets')
            .upsert(toWalletUpsertRow(prevWallet), { onConflict: 'user_id' });
          rollbackLocal();
          return {
            success: false,
            coinsEarned: 0,
            basePc: 0,
            winPc: 0,
            bonusPc: 0,
            newBalance: prevWallet.play_coins,
            remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - currentQuotaUsed),
            error: sessErr.message,
          };
        }
      } catch (err: any) {
        rollbackLocal();
        return {
          success: false,
          coinsEarned: 0,
          basePc: 0,
          winPc: 0,
          bonusPc: 0,
          newBalance: prevWallet.play_coins,
          remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - currentQuotaUsed),
          error: err?.message || 'Gagal menyinkronkan sesi Notoplay.',
        };
      }

      return {
        success: true,
        coinsEarned,
        basePc,
        winPc,
        bonusPc,
        newBalance: nextBalance,
        remainingQuota: nextRemainingQuota,
      };
    },
    [persistLocalWallet, user?.id]
  );

  const spinGachapon = useCallback(
    async (count: 1 | 5): Promise<SpinGachaOutcome> => {
      if (!user?.id) {
        return {
          success: false,
          pulls: [],
          costSpent: 0,
          duplicateRefund: 0,
          newBalance: walletRef.current.play_coins,
          error: 'Masuk terlebih dahulu untuk memutar Gachapon.',
        };
      }

      if (spinningGachaRef.current) {
        return {
          success: false,
          pulls: [],
          costSpent: 0,
          duplicateRefund: 0,
          newBalance: walletRef.current.play_coins,
          error: 'Putaran Gachapon sedang berlangsung.',
        };
      }

      spinningGachaRef.current = true;
      setSpinningGacha(true);

      const prevWallet = walletRef.current;
      const rollbackLocal = () => {
        walletRef.current = prevWallet;
        setWallet(prevWallet);
        persistLocalWallet(prevWallet);
        setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: prevWallet.play_coins }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [user.id]: toPublicCosmetics(prevWallet),
        }));
      };

      try {
        const cost = count === 5 ? config.gacha_cost_multi : config.gacha_cost_single;
        if (prevWallet.play_coins < cost) {
          return {
            success: false,
            pulls: [],
            costSpent: 0,
            duplicateRefund: 0,
            newBalance: prevWallet.play_coins,
            error: `Saldo Play Coins belum cukup. Dibutuhkan ${cost} PC.`,
          };
        }

        const { pulls, nextUnlockedItems, totalDuplicateRefund } = rollGachaPulls(
          count,
          config.drop_rates,
          prevWallet.unlocked_items
        );

        const nextBalance = Math.max(0, prevWallet.play_coins - cost + totalDuplicateRefund);
        const nextStats: NotoplayGameStats = {
          ...prevWallet.game_stats,
          gacha_spins: prevWallet.game_stats.gacha_spins + count,
        };

        const nextWallet: NotoplayWallet = {
          ...prevWallet,
          play_coins: nextBalance,
          unlocked_items: nextUnlockedItems,
          game_stats: nextStats,
        };

        walletRef.current = nextWallet;
        setWallet(nextWallet);
        persistLocalWallet(nextWallet);
        setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: nextBalance }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [user.id]: toPublicCosmetics(nextWallet),
        }));

        if (isSupabaseConfigured && supabase) {
          const { error } = await supabase
            .from('notoplay_wallets')
            .upsert(toWalletUpsertRow(nextWallet), { onConflict: 'user_id' });

          if (error) {
            rollbackLocal();
            return {
              success: false,
              pulls: [],
              costSpent: 0,
              duplicateRefund: 0,
              newBalance: prevWallet.play_coins,
              error: error.message,
            };
          }
        }

        return {
          success: true,
          pulls,
          costSpent: cost,
          duplicateRefund: totalDuplicateRefund,
          newBalance: nextBalance,
        };
      } catch (err: any) {
        rollbackLocal();
        return {
          success: false,
          pulls: [],
          costSpent: 0,
          duplicateRefund: 0,
          newBalance: prevWallet.play_coins,
          error: err?.message || 'Gagal menyinkronkan putaran Gachapon.',
        };
      } finally {
        spinningGachaRef.current = false;
        setSpinningGacha(false);
      }
    },
    [config.drop_rates, config.gacha_cost_multi, config.gacha_cost_single, persistLocalWallet, user?.id]
  );

  const equipCosmetic = useCallback(
    async (
      category: NotoplayItemCategory,
      itemId: string | null
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user?.id) {
        return { success: false, error: 'Akun belum terautentikasi.' };
      }

      const prevWallet = walletRef.current;

      if (itemId !== null) {
        if (!prevWallet.unlocked_items.includes(itemId)) {
          return { success: false, error: 'Item belum dimiliki di koleksi Anda.' };
        }
        const catalogItem: NotoplayCatalogItem | null = getNotoplayItemById(itemId);
        if (!catalogItem || catalogItem.category !== category) {
          return { success: false, error: 'Kategori item tidak sesuai.' };
        }
      }

      const nextWallet: NotoplayWallet = {
        ...prevWallet,
        equipped_frame: category === 'frame' ? itemId : prevWallet.equipped_frame,
        equipped_note_theme: category === 'note_theme' ? itemId : prevWallet.equipped_note_theme,
        equipped_mini_badge: category === 'mini_badge' ? itemId : prevWallet.equipped_mini_badge,
        equipped_pet: category === 'pet' ? itemId : prevWallet.equipped_pet,
      };

      const rollbackLocal = () => {
        walletRef.current = prevWallet;
        setWallet(prevWallet);
        persistLocalWallet(prevWallet);
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [user.id]: toPublicCosmetics(prevWallet),
        }));
      };

      walletRef.current = nextWallet;
      setWallet(nextWallet);
      persistLocalWallet(nextWallet);
      setCosmeticsByUserId((prev) => ({
        ...prev,
        [user.id]: toPublicCosmetics(nextWallet),
      }));

      if (isSupabaseConfigured && supabase) {
        try {
          const { error } = await supabase
            .from('notoplay_wallets')
            .upsert(toWalletUpsertRow(nextWallet), { onConflict: 'user_id' });
          if (error) {
            rollbackLocal();
            return { success: false, error: error.message };
          }
        } catch (err: any) {
          rollbackLocal();
          return { success: false, error: err?.message || 'Gagal memperbarui item terpasang.' };
        }
      }

      return { success: true };
    },
    [persistLocalWallet, user?.id]
  );

  // =========================================================================
  // Daily PC (7-Day Streak Cycle, WIB Midnight Reset)
  // =========================================================================
  const claimDailyPc = useCallback(async (): Promise<ClaimDailyPcOutcome> => {
    const prevWallet = walletRef.current;
    if (!user?.id) {
      return {
        success: false,
        coinsEarned: 0,
        streakDay: 1,
        newBalance: prevWallet.play_coins,
        error: 'Masuk terlebih dahulu untuk klaim Daily PC.',
      };
    }

    const todayWib = getWibDateString();
    if (prevWallet.last_daily_claim_wib === todayWib) {
      return {
        success: false,
        coinsEarned: 0,
        streakDay: prevWallet.daily_streak || 1,
        newBalance: prevWallet.play_coins,
        error: 'Daily PC hari ini sudah diklaim. Reset pukul 00:00 WIB.',
      };
    }

    const yesterdayWib = getWibYesterdayDateString(todayWib);
    const nextStreak =
      prevWallet.last_daily_claim_wib === yesterdayWib
        ? (prevWallet.daily_streak % 7) + 1
        : 1;
    const rewardPc = DAILY_PC_REWARDS[nextStreak - 1] ?? DAILY_PC_REWARDS[0];
    const nextBalance = prevWallet.play_coins + rewardPc;

    const nextBestDailyStreak = Math.max(
      prevWallet.game_stats.best_daily_streak ?? 0,
      prevWallet.daily_streak,
      nextStreak
    );

    const nextWallet: NotoplayWallet = {
      ...prevWallet,
      play_coins: nextBalance,
      daily_streak: nextStreak,
      last_daily_claim_wib: todayWib,
      game_stats: {
        ...prevWallet.game_stats,
        best_daily_streak: nextBestDailyStreak,
      },
    };

    const rollbackLocal = () => {
      walletRef.current = prevWallet;
      setWallet(prevWallet);
      persistLocalWallet(prevWallet);
      setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: prevWallet.play_coins }));
      setCosmeticsByUserId((prev) => ({
        ...prev,
        [user.id]: toPublicCosmetics(prevWallet),
      }));
    };

    walletRef.current = nextWallet;
    setWallet(nextWallet);
    persistLocalWallet(nextWallet);
    setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: nextBalance }));
    setCosmeticsByUserId((prev) => ({
      ...prev,
      [user.id]: toPublicCosmetics(nextWallet),
    }));

    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase
          .from('notoplay_wallets')
          .upsert(toWalletUpsertRow(nextWallet), { onConflict: 'user_id' });

        if (error) {
          rollbackLocal();
          return {
            success: false,
            coinsEarned: 0,
            streakDay: prevWallet.daily_streak,
            newBalance: prevWallet.play_coins,
            error: error.message,
          };
        }
      } catch (err: any) {
        rollbackLocal();
        return {
          success: false,
          coinsEarned: 0,
          streakDay: prevWallet.daily_streak,
          newBalance: prevWallet.play_coins,
          error: err?.message || 'Gagal mengklaim Daily PC.',
        };
      }
    }

    return {
      success: true,
      coinsEarned: rewardPc,
      streakDay: nextStreak,
      newBalance: nextBalance,
    };
  }, [persistLocalWallet, user?.id]);

  // =========================================================================
  // Advent Calendar (14–25 Des 2026 WIB, Free Today / 10 PC Catch-up)
  // =========================================================================
  const claimAdventDay = useCallback(
    async (dayNumber: number): Promise<ClaimAdventDayOutcome> => {
      const prevWallet = walletRef.current;
      if (!user?.id) {
        return {
          success: false,
          day: dayNumber,
          coinsDelta: 0,
          costPaid: 0,
          newBalance: prevWallet.play_coins,
          error: 'Masuk terlebih dahulu untuk membuka kotak Advent Calendar.',
        };
      }

      const dayInfo = ADVENT_CALENDAR_DAYS.find((d) => d.day === dayNumber);
      if (!dayInfo) {
        return {
          success: false,
          day: dayNumber,
          coinsDelta: 0,
          costPaid: 0,
          newBalance: prevWallet.play_coins,
          error: 'Tanggal Advent Calendar tidak valid.',
        };
      }

      if (prevWallet.advent_claimed_days.includes(dayNumber)) {
        return {
          success: false,
          day: dayNumber,
          coinsDelta: 0,
          costPaid: 0,
          newBalance: prevWallet.play_coins,
          error: `Kotak ${dayInfo.label} sudah pernah dibuka.`,
        };
      }

      const todayWib = getWibDateString();
      if (todayWib < dayInfo.dateWib) {
        return {
          success: false,
          day: dayNumber,
          coinsDelta: 0,
          costPaid: 0,
          newBalance: prevWallet.play_coins,
          error: `Kotak ${dayInfo.label} masih terkunci hingga tanggalnya (WIB).`,
        };
      }

      const isCatchUp = todayWib > dayInfo.dateWib;
      const costPaid = isCatchUp ? ADVENT_CATCHUP_COST_PC : 0;
      if (prevWallet.play_coins < costPaid) {
        return {
          success: false,
          day: dayNumber,
          coinsDelta: 0,
          costPaid,
          newBalance: prevWallet.play_coins,
          error: `Play Coins tidak cukup untuk buka susulan (${ADVENT_CATCHUP_COST_PC} PC).`,
        };
      }

      let coinsAdded = 0;
      let nextUnlocked = prevWallet.unlocked_items;
      let rewardItem: NotoplayCatalogItem | null = null;
      let isDuplicateRefund = false;

      if (dayInfo.rewardType === 'coins') {
        coinsAdded = dayInfo.coinsAmount || 0;
      } else if (dayInfo.itemId) {
        rewardItem = getNotoplayItemById(dayInfo.itemId);
        if (prevWallet.unlocked_items.includes(dayInfo.itemId)) {
          isDuplicateRefund = true;
          coinsAdded = NOTOPLAY_DUPLICATE_REFUND_PC;
        } else {
          nextUnlocked = [...prevWallet.unlocked_items, dayInfo.itemId];
        }
      }

      const nextBalance = Math.max(0, prevWallet.play_coins - costPaid + coinsAdded);
      const nextAdventDays = [...prevWallet.advent_claimed_days, dayNumber].sort((a, b) => a - b);

      const nextWallet: NotoplayWallet = {
        ...prevWallet,
        play_coins: nextBalance,
        unlocked_items: nextUnlocked,
        advent_claimed_days: nextAdventDays,
      };

      const rollbackLocal = () => {
        walletRef.current = prevWallet;
        setWallet(prevWallet);
        persistLocalWallet(prevWallet);
        setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: prevWallet.play_coins }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [user.id]: toPublicCosmetics(prevWallet),
        }));
      };

      walletRef.current = nextWallet;
      setWallet(nextWallet);
      persistLocalWallet(nextWallet);
      setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: nextBalance }));
      setCosmeticsByUserId((prev) => ({
        ...prev,
        [user.id]: toPublicCosmetics(nextWallet),
      }));

      if (isSupabaseConfigured && supabase) {
        try {
          const { error } = await supabase
            .from('notoplay_wallets')
            .upsert(toWalletUpsertRow(nextWallet), { onConflict: 'user_id' });

          if (error) {
            rollbackLocal();
            return {
              success: false,
              day: dayNumber,
              coinsDelta: 0,
              costPaid: 0,
              newBalance: prevWallet.play_coins,
              error: error.message,
            };
          }
        } catch (err: any) {
          rollbackLocal();
          return {
            success: false,
            day: dayNumber,
            coinsDelta: 0,
            costPaid: 0,
            newBalance: prevWallet.play_coins,
            error: err?.message || 'Gagal membuka kotak Advent Calendar.',
          };
        }
      }

      return {
        success: true,
        day: dayNumber,
        rewardType: dayInfo.rewardType,
        coinsDelta: coinsAdded - costPaid,
        costPaid,
        item: rewardItem,
        isDuplicateRefund,
        newBalance: nextBalance,
      };
    },
    [persistLocalWallet, user?.id]
  );

  // =========================================================================
  // Direct Trade (Member-to-Member Max 3 Items/Side + Optional PC)
  // =========================================================================
  const pendingIncomingTradesCount = useMemo(
    () =>
      user?.id
        ? trades.filter((t) => t.receiver_id === user.id && t.status === 'pending').length
        : 0,
    [trades, user?.id]
  );

  const createTradeOffer = useCallback(
    async (input: {
      receiverId: string;
      offeredItemIds: string[];
      requestedItemIds: string[];
      offeredCoins: number;
    }): Promise<{ success: boolean; error?: string }> => {
      if (!user?.id) {
        return { success: false, error: 'Masuk terlebih dahulu untuk mengirim penawaran trade.' };
      }

      const receiverId = input.receiverId.trim();
      if (!receiverId || receiverId === user.id) {
        return { success: false, error: 'Pilih anggota tujuan yang valid.' };
      }

      const offeredItems = Array.from(new Set(input.offeredItemIds.map((x) => x.trim()).filter(Boolean)));
      const requestedItems = Array.from(new Set(input.requestedItemIds.map((x) => x.trim()).filter(Boolean)));
      const offeredCoins = Math.max(0, Math.round(Number(input.offeredCoins) || 0));

      if (
        offeredItems.length > NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE ||
        requestedItems.length > NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE
      ) {
        return {
          success: false,
          error: `Maksimal ${NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE} item per sisi dalam satu penawaran.`,
        };
      }

      if (offeredItems.length === 0 && requestedItems.length === 0 && offeredCoins <= 0) {
        return {
          success: false,
          error: 'Pilih minimal 1 item atau tambahkan Play Coins untuk ditukar.',
        };
      }

      const pendingOutgoing = trades.filter(
        (t) => t.sender_id === user.id && t.status === 'pending'
      );
      const lockedOutgoingItems = new Set<string>();
      let lockedOutgoingCoins = 0;
      pendingOutgoing.forEach((t) => {
        t.offered_item_ids.forEach((id) => lockedOutgoingItems.add(id));
        lockedOutgoingCoins += t.offered_coins;
      });

      if (offeredCoins > Math.max(0, wallet.play_coins - lockedOutgoingCoins)) {
        return {
          success: false,
          error: 'Saldo Play Coins yang tersedia (di luar penawaran aktif) tidak mencukupi.',
        };
      }

      for (const itemId of offeredItems) {
        if (!wallet.unlocked_items.includes(itemId)) {
          return { success: false, error: 'Item yang ditawarkan tidak ada di koleksi Anda.' };
        }
        if (lockedOutgoingItems.has(itemId)) {
          return {
            success: false,
            error: 'Salah satu item masih terkunci di penawaran trade lain yang menunggu.',
          };
        }
      }

      const partnerCosmetics = cosmeticsByUserId[receiverId];
      const partnerOwned = new Set(partnerCosmetics?.unlocked_items || []);
      for (const itemId of offeredItems) {
        if (partnerOwned.has(itemId)) {
          return { success: false, error: 'Anggota tujuan sudah memiliki item yang ditawarkan.' };
        }
      }
      for (const itemId of requestedItems) {
        if (!partnerOwned.has(itemId)) {
          return { success: false, error: 'Anggota tujuan tidak memiliki item yang diminta.' };
        }
        if (wallet.unlocked_items.includes(itemId)) {
          return { success: false, error: 'Anda sudah memiliki salah satu item yang diminta.' };
        }
      }

      if (!isSupabaseConfigured || !supabase) {
        const localTrade: NotoplayTrade = {
          id:
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `trade-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          sender_id: user.id,
          receiver_id: receiverId,
          offered_item_ids: offeredItems,
          requested_item_ids: requestedItems,
          offered_coins: offeredCoins,
          status: 'pending',
          created_at: new Date().toISOString(),
          responded_at: null,
        };
        const nextTrades = [localTrade, ...trades];
        setTrades(nextTrades);
        saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, nextTrades);
        return { success: true };
      }

      const { data, error } = await supabase
        .from('notoplay_trades')
        .insert({
          sender_id: user.id,
          receiver_id: receiverId,
          offered_item_ids: offeredItems,
          requested_item_ids: requestedItems,
          offered_coins: offeredCoins,
          status: 'pending',
        })
        .select(TRADE_COLUMNS)
        .single();

      if (error || !data) {
        return {
          success: false,
          error: error?.message || 'Gagal membuat penawaran Direct Trade.',
        };
      }

      const mapped = mapTradeRow(data);
      if (mapped) {
        const nextTrades = [mapped, ...trades.filter((t) => t.id !== mapped.id)];
        setTrades(nextTrades);
        saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, nextTrades);
      }

      return { success: true };
    },
    [cosmeticsByUserId, trades, user?.id, wallet.play_coins, wallet.unlocked_items]
  );

  const respondToTradeOffer = useCallback(
    async (
      tradeId: string,
      action: 'accept' | 'decline' | 'cancel'
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user?.id) {
        return { success: false, error: 'Akun belum terautentikasi.' };
      }

      const targetTrade = trades.find((t) => t.id === tradeId);
      if (!targetTrade) {
        return { success: false, error: 'Penawaran trade tidak ditemukan.' };
      }
      if (targetTrade.status !== 'pending') {
        return { success: false, error: 'Penawaran trade sudah diproses sebelumnya.' };
      }
      if ((action === 'accept' || action === 'decline') && targetTrade.receiver_id !== user.id) {
        return { success: false, error: 'Hanya penerima yang dapat merespons penawaran ini.' };
      }
      if (action === 'cancel' && targetTrade.sender_id !== user.id) {
        return { success: false, error: 'Hanya pengirim yang dapat membatalkan penawaran ini.' };
      }

      if (!isSupabaseConfigured || !supabase) {
        const nowIso = new Date().toISOString();
        if (action === 'decline' || action === 'cancel') {
          const nextStatus: NotoplayTradeStatus = action === 'decline' ? 'declined' : 'cancelled';
          const nextTrades = trades.map((t) =>
            t.id === tradeId ? { ...t, status: nextStatus, responded_at: nowIso } : t
          );
          setTrades(nextTrades);
          saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, nextTrades);
          return { success: true };
        }

        // Offline atomic swap simulation
        const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
        const senderWallet = localMap[targetTrade.sender_id]
          ? mapWalletRow(localMap[targetTrade.sender_id], targetTrade.sender_id)
          : createEmptyWallet(targetTrade.sender_id);
        const receiverWallet = mapWalletRow(wallet, user.id);

        if (senderWallet.play_coins < targetTrade.offered_coins) {
          return { success: false, error: 'Saldo Play Coins pengirim tidak lagi mencukupi.' };
        }
        const senderSet = new Set(senderWallet.unlocked_items);
        const receiverSet = new Set(receiverWallet.unlocked_items);
        if (targetTrade.offered_item_ids.some((id) => !senderSet.has(id) || receiverSet.has(id))) {
          return { success: false, error: 'Kepemilikan item yang ditawarkan telah berubah.' };
        }
        if (targetTrade.requested_item_ids.some((id) => !receiverSet.has(id) || senderSet.has(id))) {
          return { success: false, error: 'Kepemilikan item yang diminta telah berubah.' };
        }

        const offeredSet = new Set(targetTrade.offered_item_ids);
        const requestedSet = new Set(targetTrade.requested_item_ids);

        const nextSender: NotoplayWallet = {
          ...senderWallet,
          play_coins: senderWallet.play_coins - targetTrade.offered_coins,
          unlocked_items: Array.from(
            new Set([
              ...senderWallet.unlocked_items.filter((id) => !offeredSet.has(id)),
              ...targetTrade.requested_item_ids,
            ])
          ),
          equipped_frame:
            senderWallet.equipped_frame && offeredSet.has(senderWallet.equipped_frame)
              ? null
              : senderWallet.equipped_frame,
          equipped_note_theme:
            senderWallet.equipped_note_theme && offeredSet.has(senderWallet.equipped_note_theme)
              ? null
              : senderWallet.equipped_note_theme,
          equipped_mini_badge:
            senderWallet.equipped_mini_badge && offeredSet.has(senderWallet.equipped_mini_badge)
              ? null
              : senderWallet.equipped_mini_badge,
          equipped_pet:
            senderWallet.equipped_pet && offeredSet.has(senderWallet.equipped_pet)
              ? null
              : senderWallet.equipped_pet,
        };

        const nextReceiver: NotoplayWallet = {
          ...receiverWallet,
          play_coins: receiverWallet.play_coins + targetTrade.offered_coins,
          unlocked_items: Array.from(
            new Set([
              ...receiverWallet.unlocked_items.filter((id) => !requestedSet.has(id)),
              ...targetTrade.offered_item_ids,
            ])
          ),
          equipped_frame:
            receiverWallet.equipped_frame && requestedSet.has(receiverWallet.equipped_frame)
              ? null
              : receiverWallet.equipped_frame,
          equipped_note_theme:
            receiverWallet.equipped_note_theme && requestedSet.has(receiverWallet.equipped_note_theme)
              ? null
              : receiverWallet.equipped_note_theme,
          equipped_mini_badge:
            receiverWallet.equipped_mini_badge && requestedSet.has(receiverWallet.equipped_mini_badge)
              ? null
              : receiverWallet.equipped_mini_badge,
          equipped_pet:
            receiverWallet.equipped_pet && requestedSet.has(receiverWallet.equipped_pet)
              ? null
              : receiverWallet.equipped_pet,
        };

        persistLocalWallet(nextSender);
        persistLocalWallet(nextReceiver);
        walletRef.current = nextReceiver;
        setWallet(nextReceiver);
        setPlayCoinsByUserId((prev) => ({
          ...prev,
          [nextSender.user_id]: nextSender.play_coins,
          [nextReceiver.user_id]: nextReceiver.play_coins,
        }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [nextSender.user_id]: toPublicCosmetics(nextSender),
          [nextReceiver.user_id]: toPublicCosmetics(nextReceiver),
        }));
        const nextTrades = trades.map((t) =>
          t.id === tradeId ? { ...t, status: 'accepted' as const, responded_at: nowIso } : t
        );
        setTrades(nextTrades);
        saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, nextTrades);
        return { success: true };
      }

      if (action === 'accept') {
        const { data, error } = await supabase.rpc('accept_notoplay_trade', {
          p_trade_id: tradeId,
        });

        if (error) {
          return { success: false, error: error.message };
        }
        const rpcOutcome = data as { success?: boolean; error?: string } | null;
        if (rpcOutcome && rpcOutcome.success === false) {
          return {
            success: false,
            error: rpcOutcome.error || 'Penawaran trade tidak dapat diproses.',
          };
        }

        await syncNotoplayData();
        return { success: true };
      }

      const nextStatus: NotoplayTradeStatus = action === 'decline' ? 'declined' : 'cancelled';
      const { data: updatedRow, error: updateErr } = await supabase
        .from('notoplay_trades')
        .update({
          status: nextStatus,
          responded_at: new Date().toISOString(),
        })
        .eq('id', tradeId)
        .eq('status', 'pending')
        .select(TRADE_COLUMNS)
        .maybeSingle();

      if (updateErr || !updatedRow) {
        return {
          success: false,
          error: updateErr?.message || 'Penawaran trade sudah berubah statusnya.',
        };
      }

      const mapped = mapTradeRow(updatedRow);
      if (mapped) {
        const nextTrades = trades.map((t) => (t.id === tradeId ? mapped : t));
        setTrades(nextTrades);
        saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, nextTrades);
      }

      return { success: true };
    },
    [persistLocalWallet, syncNotoplayData, trades, user?.id, wallet]
  );

  const updateAdminConfig = useCallback(
    async (nextInput: {
      wordie_override: NotoplayOverrideMode;
      memory_override: NotoplayOverrideMode;
      math_override: NotoplayOverrideMode;
      crossword_override: NotoplayOverrideMode;
      gacha_cost_single: number;
      gacha_cost_multi: number;
      drop_rates: NotoplayDropRates;
    }): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat mengubah pengaturan Notoplay.' };
      }

      const zonkRate = Math.max(0, Math.round(nextInput.drop_rates.zonk ?? 0));
      const commonRate = Math.max(0, Math.round(nextInput.drop_rates.common ?? 0));
      const uncommonRate = Math.max(0, Math.round(nextInput.drop_rates.uncommon ?? 0));
      const rareRate = Math.max(0, Math.round(nextInput.drop_rates.rare ?? 0));
      const veryRareRate = Math.max(0, Math.round(nextInput.drop_rates.very_rare ?? 0));

      const rateSum = zonkRate + commonRate + uncommonRate + rareRate + veryRareRate;

      if (rateSum !== 100) {
        return { success: false, error: `Total drop rate harus tepat 100% (saat ini ${rateSum}%).` };
      }

      const cleanRates: NotoplayDropRates = {
        zonk: zonkRate,
        common: commonRate,
        uncommon: uncommonRate,
        rare: rareRate,
        very_rare: veryRareRate,
      };

      const payload = {
        wordie_override: normalizeOverrideMode(nextInput.wordie_override),
        memory_override: normalizeOverrideMode(nextInput.memory_override),
        math_override: normalizeOverrideMode(nextInput.math_override),
        crossword_override: normalizeOverrideMode(nextInput.crossword_override),
        gacha_cost_single: Math.max(1, Math.round(nextInput.gacha_cost_single) || 25),
        gacha_cost_multi: Math.max(1, Math.round(nextInput.gacha_cost_multi) || 100),
        drop_rates: cleanRates || DEFAULT_NOTOPLAY_DROP_RATES,
      };

      setSavingConfig(true);
      try {
        if (isSupabaseConfigured && supabase) {
          const targetId = config.id || 'global';
          let { data: savedRow, error } = await supabase
            .from('notoplay_config')
            .upsert(
              {
                id: targetId,
                ...payload,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'id' }
            )
            .select(CONFIG_FULL_COLUMNS)
            .single();

          if (error && /column|crossword_override/i.test(error.message)) {
            const { crossword_override: _omit, ...legacyPayload } = payload;
            const fallbackRes = await supabase
              .from('notoplay_config')
              .upsert(
                {
                  id: targetId,
                  ...legacyPayload,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'id' }
              )
              .select(CONFIG_BASE_COLUMNS)
              .single();
            savedRow = fallbackRes.data
              ? ({ ...fallbackRes.data, crossword_override: payload.crossword_override } as any)
              : null;
            error = fallbackRes.error;
          }

          if (error || !savedRow) {
            return {
              success: false,
              error:
                error?.message ||
                'Gagal menyimpan ke database notoplay_config (periksa izin RLS Admin).',
            };
          }

          const mappedSaved = mapConfigRow(savedRow);
          setConfig(mappedSaved);
          saveLocal(LOCAL_NOTOPLAY_CONFIG_KEY, mappedSaved);
          return { success: true };
        }

        const nextConfig: NotoplayConfig = {
          ...config,
          id: config.id || 'global',
          ...payload,
        };
        setConfig(nextConfig);
        saveLocal(LOCAL_NOTOPLAY_CONFIG_KEY, nextConfig);
        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Gagal menyimpan konfigurasi Notoplay.' };
      } finally {
        setSavingConfig(false);
      }
    },
    [config, isPrimaryAdmin]
  );

  const adminGrantPlayCoins = useCallback(
    async (
      targetUserId: string,
      amount: number
    ): Promise<{ success: boolean; newBalance?: number; error?: string }> => {
      if (!isPrimaryAdmin) {
        return {
          success: false,
          error: 'Hanya Primary Admin yang dapat menambah Play Coins.',
        };
      }
      const cleanUserId = targetUserId.trim();
      const cleanAmount = Math.round(Number(amount));
      if (!cleanUserId) {
        return { success: false, error: 'Pilih akun tujuan terlebih dahulu.' };
      }
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 100_000) {
        return {
          success: false,
          error: 'Nominal PC harus antara 1 hingga 100.000 PC.',
        };
      }

      setGrantingCoins(true);
      try {
        const isSelf = Boolean(user?.id && cleanUserId === user.id);

        if (!isSupabaseConfigured || !supabase) {
          const localMap = loadLocal<Record<string, NotoplayWallet>>(
            LOCAL_NOTOPLAY_WALLETS_KEY,
            {}
          );
          const baseWallet = isSelf
            ? walletRef.current
            : localMap[cleanUserId]
            ? mapWalletRow(localMap[cleanUserId], cleanUserId)
            : createEmptyWallet(cleanUserId);
          const nextBalance = Math.max(0, baseWallet.play_coins + cleanAmount);
          const nextTargetWallet: NotoplayWallet = {
            ...baseWallet,
            play_coins: nextBalance,
          };
          persistLocalWallet(nextTargetWallet);
          setPlayCoinsByUserId((prev) => ({ ...prev, [cleanUserId]: nextBalance }));
          if (isSelf) {
            walletRef.current = nextTargetWallet;
            setWallet(nextTargetWallet);
          }
          return { success: true, newBalance: nextBalance };
        }

        const localMap = loadLocal<Record<string, NotoplayWallet>>(
          LOCAL_NOTOPLAY_WALLETS_KEY,
          {}
        );
        let { data: existingRow, error: fetchErr } = await supabase
          .from('notoplay_wallets')
          .select(WALLET_FULL_COLUMNS)
          .eq('user_id', cleanUserId)
          .maybeSingle();

        if (
          fetchErr &&
          /column|daily_streak|last_daily_claim_wib|advent_claimed_days/i.test(fetchErr.message)
        ) {
          const fallbackRes = await supabase
            .from('notoplay_wallets')
            .select(WALLET_BASE_COLUMNS)
            .eq('user_id', cleanUserId)
            .maybeSingle();
          existingRow = fallbackRes.data as typeof existingRow;
          fetchErr = fallbackRes.error;
        }

        if (fetchErr) {
          return { success: false, error: fetchErr.message };
        }

        const cachedWallet = isSelf ? walletRef.current : localMap[cleanUserId];
        const baseWallet = existingRow
          ? mapWalletRow(
              {
                ...existingRow,
                daily_streak:
                  (existingRow as any).daily_streak !== undefined
                    ? (existingRow as any).daily_streak
                    : cachedWallet?.daily_streak ?? 0,
                last_daily_claim_wib:
                  (existingRow as any).last_daily_claim_wib !== undefined
                    ? (existingRow as any).last_daily_claim_wib
                    : cachedWallet?.last_daily_claim_wib ?? null,
                advent_claimed_days:
                  (existingRow as any).advent_claimed_days !== undefined
                    ? (existingRow as any).advent_claimed_days
                    : cachedWallet?.advent_claimed_days ?? [],
              },
              cleanUserId
            )
          : isSelf
          ? walletRef.current
          : createEmptyWallet(cleanUserId);

        const nextBalance = Math.max(0, baseWallet.play_coins + cleanAmount);

        if (existingRow) {
          const { error: updateErr } = await supabase
            .from('notoplay_wallets')
            .update({ play_coins: nextBalance })
            .eq('user_id', cleanUserId);

          if (updateErr) {
            return {
              success: false,
              error:
                !isSelf && /row-level security|permission/i.test(updateErr.message)
                  ? 'Izin RLS Supabase untuk Admin mengelola wallet anggota lain belum aktif. Jalankan kebijakan "Primary Admin can manage any notoplay wallet" di supabase_schema.sql.'
                  : updateErr.message,
            };
          }
        } else {
          const fresh: NotoplayWallet = {
            ...baseWallet,
            play_coins: nextBalance,
          };
          const { error: insertErr } = await supabase
            .from('notoplay_wallets')
            .upsert(toWalletUpsertRow(fresh), { onConflict: 'user_id' });

          if (insertErr) {
            return {
              success: false,
              error:
                !isSelf && /row-level security|permission/i.test(insertErr.message)
                  ? 'Izin RLS Supabase untuk Admin mengelola wallet anggota lain belum aktif. Jalankan kebijakan "Primary Admin can manage any notoplay wallet" di supabase_schema.sql.'
                  : insertErr.message,
            };
          }
        }

        const nextTargetWallet: NotoplayWallet = {
          ...baseWallet,
          play_coins: nextBalance,
        };
        persistLocalWallet(nextTargetWallet);
        setPlayCoinsByUserId((prev) => ({ ...prev, [cleanUserId]: nextBalance }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [cleanUserId]: toPublicCosmetics(nextTargetWallet),
        }));
        if (isSelf) {
          walletRef.current = nextTargetWallet;
          setWallet(nextTargetWallet);
        }

        return { success: true, newBalance: nextBalance };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Gagal menambahkan Play Coins.',
        };
      } finally {
        setGrantingCoins(false);
      }
    },
    [isPrimaryAdmin, persistLocalWallet, user?.id]
  );

  const adminResetNotoplayData = useCallback(
    async (
      target: 'all' | string
    ): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return {
          success: false,
          error: 'Hanya Primary Admin yang dapat mereset data Notoplay.',
        };
      }
      const cleanTarget = target.trim();
      if (!cleanTarget) {
        return { success: false, error: 'Pilih target akun atau reset semua anggota.' };
      }

      const isResetAll = cleanTarget === 'all';
      const defaultStats = getDefaultNotoplayGameStats();
      const nowIso = new Date().toISOString();
      const emptyPayload = {
        play_coins: 0,
        unlocked_items: [] as string[],
        equipped_frame: null,
        equipped_note_theme: null,
        equipped_mini_badge: null,
        equipped_pet: null,
        game_stats: defaultStats,
        daily_streak: 0,
        last_daily_claim_wib: null,
        advent_claimed_days: [] as number[],
      };
      const notoplayBadgeIdSet = new Set(
        ACHIEVEMENT_CATALOG.filter((b) => b.category === 'notoplay').map((b) => b.id)
      );

      setResettingData(true);
      try {
        if (isSupabaseConfigured && supabase) {
          const isSelf = Boolean(user?.id && cleanTarget === user.id);
          const formatRlsError = (msg: string, contextLabel: string) =>
            !isSelf && /row-level security|permission/i.test(msg)
              ? `Izin RLS Supabase untuk Admin ${contextLabel} anggota lain belum aktif. Jalankan kebijakan Admin pada tabel notoplay_wallets, notoplay_sessions, & notoplay_trades di supabase_schema.sql.`
              : /row-level security|permission/i.test(msg)
              ? `Izin RLS Supabase untuk Admin ${contextLabel} belum aktif. Jalankan kebijakan Admin pada tabel notoplay_wallets, notoplay_sessions, & notoplay_trades di supabase_schema.sql.`
              : msg;

          const walletRes = isResetAll
            ? await supabase
                .from('notoplay_wallets')
                .update(emptyPayload)
                .not('user_id', 'is', null)
            : await supabase.from('notoplay_wallets').upsert(
                {
                  user_id: cleanTarget,
                  ...emptyPayload,
                },
                { onConflict: 'user_id' }
              );
          if (walletRes.error) {
            return {
              success: false,
              error: formatRlsError(walletRes.error.message, 'mereset wallet'),
            };
          }

          const sessRes = isResetAll
            ? await supabase.from('notoplay_sessions').delete().not('id', 'is', null)
            : await supabase.from('notoplay_sessions').delete().eq('user_id', cleanTarget);
          if (sessRes.error) {
            return {
              success: false,
              error: formatRlsError(sessRes.error.message, 'menghapus sesi permainan'),
            };
          }

          const tradesRes = isResetAll
            ? await supabase.from('notoplay_trades').delete().not('id', 'is', null)
            : await supabase
                .from('notoplay_trades')
                .delete()
                .or(`sender_id.eq.${cleanTarget},receiver_id.eq.${cleanTarget}`);
          if (tradesRes.error) {
            return {
              success: false,
              error: formatRlsError(tradesRes.error.message, 'menghapus riwayat trade'),
            };
          }

          const profilesRes = isResetAll
            ? await supabase.from('social_profiles').select('id, bio')
            : await supabase.from('social_profiles').select('id, bio').eq('id', cleanTarget);
          if (profilesRes.error) {
            return {
              success: false,
              error: profilesRes.error.message,
            };
          }

          const profileUpdates: Array<{ id: string; bio: string }> = [];
          (profilesRes.data || []).forEach((row: any) => {
            if (!row?.id) return;
            const parsed = parseProfileBioAndBadges(String(row.bio ?? ''));
            if (
              !parsed.hasExplicitMarker ||
              !parsed.equippedBadges.some((badgeId) => notoplayBadgeIdSet.has(badgeId))
            ) {
              return;
            }
            const remainingBadges = parsed.equippedBadges.filter(
              (badgeId) => !notoplayBadgeIdSet.has(badgeId)
            );
            profileUpdates.push({
              id: String(row.id),
              bio: composeProfileBioWithBadges(parsed.cleanBio, remainingBadges),
            });
          });

          for (const item of profileUpdates) {
            const { error: profUpdateErr } = await supabase
              .from('social_profiles')
              .update({ bio: item.bio, updated_at: nowIso })
              .eq('id', item.id);
            if (profUpdateErr) {
              return {
                success: false,
                error: /row-level security|permission/i.test(profUpdateErr.message)
                  ? 'Izin RLS Supabase untuk Admin melepas emblem Notoplay pada social_profiles belum aktif. Jalankan kebijakan "Primary Admin can update any social profile" di supabase_schema.sql.'
                  : profUpdateErr.message,
              };
            }
          }
        }

        // Sync local caches and active state (wallets, sessions, trades, social_profiles badges)
        const localMap = loadLocal<Record<string, NotoplayWallet>>(
          LOCAL_NOTOPLAY_WALLETS_KEY,
          {}
        );
        const localSessions = loadLocal<NotoplaySession[]>(LOCAL_NOTOPLAY_SESSIONS_KEY, []);
        const localTrades = loadLocal<NotoplayTrade[]>(LOCAL_NOTOPLAY_TRADES_KEY, []);
        const localProfiles = loadLocal<Record<string, any>>(LOCAL_SOCIAL_PROFILES_KEY, {});

        if (isResetAll) {
          const resetMap: Record<string, NotoplayWallet> = {};
          const nextCoins: Record<string, number> = {};
          const nextCosmetics: Record<string, NotoplayPublicCosmetics> = {};
          Object.keys({ ...localMap, ...cosmeticsByUserId }).forEach((uid) => {
            const blank = createEmptyWallet(uid);
            resetMap[uid] = blank;
            nextCoins[uid] = 0;
            nextCosmetics[uid] = toPublicCosmetics(blank);
          });
          saveLocal(LOCAL_NOTOPLAY_WALLETS_KEY, resetMap);
          saveLocal(LOCAL_NOTOPLAY_SESSIONS_KEY, []);
          saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, []);

          Object.keys(localProfiles).forEach((uid) => {
            const prof = localProfiles[uid];
            if (!prof || typeof prof !== 'object') return;
            const parsed = parseProfileBioAndBadges(String(prof.bio ?? ''));
            const currentBadges = Array.isArray(prof.equippedBadges)
              ? prof.equippedBadges
              : parsed.equippedBadges;
            const remainingBadges = currentBadges.filter(
              (badgeId: any) => !notoplayBadgeIdSet.has(badgeId)
            );
            localProfiles[uid] = {
              ...prof,
              bio: parsed.cleanBio,
              equippedBadges: remainingBadges,
              updatedAt: nowIso,
            };
          });
          saveLocal(LOCAL_SOCIAL_PROFILES_KEY, localProfiles);

          setPlayCoinsByUserId(nextCoins);
          setCosmeticsByUserId(nextCosmetics);
          todaySessionsRef.current = [];
          setTodaySessions([]);
          setTrades([]);
          if (user?.id) {
            const blankOwn = createEmptyWallet(user.id);
            walletRef.current = blankOwn;
            setWallet(blankOwn);
          }
        } else {
          const blank = createEmptyWallet(cleanTarget);
          localMap[cleanTarget] = blank;
          saveLocal(LOCAL_NOTOPLAY_WALLETS_KEY, localMap);
          const nextLocalSessions = localSessions.filter((s) => s.user_id !== cleanTarget);
          saveLocal(LOCAL_NOTOPLAY_SESSIONS_KEY, nextLocalSessions);
          const remainingTrades = localTrades.filter(
            (t) => t.sender_id !== cleanTarget && t.receiver_id !== cleanTarget
          );
          saveLocal(LOCAL_NOTOPLAY_TRADES_KEY, remainingTrades);

          if (localProfiles[cleanTarget] && typeof localProfiles[cleanTarget] === 'object') {
            const prof = localProfiles[cleanTarget];
            const parsed = parseProfileBioAndBadges(String(prof.bio ?? ''));
            const currentBadges = Array.isArray(prof.equippedBadges)
              ? prof.equippedBadges
              : parsed.equippedBadges;
            const remainingBadges = currentBadges.filter(
              (badgeId: any) => !notoplayBadgeIdSet.has(badgeId)
            );
            localProfiles[cleanTarget] = {
              ...prof,
              bio: parsed.cleanBio,
              equippedBadges: remainingBadges,
              updatedAt: nowIso,
            };
            saveLocal(LOCAL_SOCIAL_PROFILES_KEY, localProfiles);
          }

          setPlayCoinsByUserId((prev) => ({ ...prev, [cleanTarget]: 0 }));
          setCosmeticsByUserId((prev) => ({
            ...prev,
            [cleanTarget]: toPublicCosmetics(blank),
          }));
          setTrades((prev) =>
            prev.filter((t) => t.sender_id !== cleanTarget && t.receiver_id !== cleanTarget)
          );
          if (user?.id && cleanTarget === user.id) {
            walletRef.current = blank;
            todaySessionsRef.current = [];
            setWallet(blank);
            setTodaySessions([]);
          }
        }

        if (onRefreshProfiles) {
          await onRefreshProfiles();
        }

        return { success: true };
      } catch (err: any) {
        return {
          success: false,
          error: err?.message || 'Gagal mereset data Notoplay.',
        };
      } finally {
        setResettingData(false);
      }
    },
    [cosmeticsByUserId, isPrimaryAdmin, onRefreshProfiles, user?.id]
  );

  return {
    config,
    wallet,
    cosmeticsByUserId,
    playCoinsByUserId,
    quotaByGame,
    wibDateToday,
    trades,
    pendingIncomingTradesCount,
    loading,
    spinningGacha,
    savingConfig,
    grantingCoins,
    resettingData,
    refreshNotoplay: syncNotoplayData,
    recordGameSession,
    spinGachapon,
    equipCosmetic,
    claimDailyPc,
    claimAdventDay,
    createTradeOffer,
    respondToTradeOffer,
    updateAdminConfig,
    adminGrantPlayCoins,
    adminResetNotoplayData,
  };
}
