/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayDropRates,
  NotoplayGameStats,
  NotoplayGameType,
  NotoplayItemCategory,
  NotoplayOverrideMode,
  NotoplayPublicCosmetics,
  NotoplaySession,
  NotoplayWallet,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AppUser } from './useAuth';
import {
  DEFAULT_NOTOPLAY_CONFIG,
  DEFAULT_NOTOPLAY_DROP_RATES,
  GachaPullResultItem,
  NOTOPLAY_BASE_REWARD_PC,
  NOTOPLAY_DAILY_QUOTA_PER_GAME,
  NOTOPLAY_WIN_BONUS_PC,
  getDefaultNotoplayGameStats,
  getNotoplayItemById,
  getWibDateString,
  normalizeDropRates,
  rollGachaPulls,
} from '../lib/notoplayCatalog';

const LOCAL_NOTOPLAY_CONFIG_KEY = 'notoplay_config_v1';
const LOCAL_NOTOPLAY_WALLETS_KEY = 'notoplay_wallets_v1';
const LOCAL_NOTOPLAY_SESSIONS_KEY = 'notoplay_sessions_v1';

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
    gacha_spins: Math.max(0, Math.round(Number(r.gacha_spins ?? 0)) || 0),
  };
}

function mapConfigRow(row: any): NotoplayConfig {
  if (!row || typeof row !== 'object') return { ...DEFAULT_NOTOPLAY_CONFIG };
  return {
    id: row.id,
    wordie_override: normalizeOverrideMode(row.wordie_override),
    memory_override: normalizeOverrideMode(row.memory_override),
    math_override: normalizeOverrideMode(row.math_override),
    gacha_cost_single: Math.max(1, Math.round(Number(row.gacha_cost_single ?? 25)) || 25),
    gacha_cost_multi: Math.max(1, Math.round(Number(row.gacha_cost_multi ?? 100)) || 100),
    drop_rates: normalizeDropRates(row.drop_rates),
  };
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
  isPracticeMode: boolean;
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

export function useNotoplay(user: AppUser | null, isPrimaryAdmin: boolean) {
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
  const [loading, setLoading] = useState(false);
  const [spinningGacha, setSpinningGacha] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [grantingCoins, setGrantingCoins] = useState(false);
  const [resettingData, setResettingData] = useState(false);
  const [wibDateToday, setWibDateToday] = useState<string>(() => getWibDateString());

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
      setWallet(createEmptyWallet(''));
      setTodaySessions([]);
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      const localMap = loadLocal<Record<string, NotoplayWallet>>(LOCAL_NOTOPLAY_WALLETS_KEY, {});
      const localWallet = localMap[user.id]
        ? mapWalletRow(localMap[user.id], user.id)
        : createEmptyWallet(user.id);
      setWallet(localWallet);
      const localSessions = loadLocal<NotoplaySession[]>(LOCAL_NOTOPLAY_SESSIONS_KEY, []).filter(
        (s) => s.user_id === user.id && s.play_date_wib === currentWib
      );
      setTodaySessions(localSessions);
      return;
    }

    setLoading(true);
    try {
      const [configRes, allWalletsRes, sessionsRes] = await Promise.all([
        supabase
          .from('notoplay_config')
          .select(
            'id, wordie_override, memory_override, math_override, gacha_cost_single, gacha_cost_multi, drop_rates'
          )
          .limit(1)
          .maybeSingle(),
        supabase
          .from('notoplay_wallets')
          .select(
            'user_id, play_coins, unlocked_items, equipped_frame, equipped_note_theme, equipped_mini_badge, equipped_pet, game_stats'
          ),
        supabase
          .from('notoplay_sessions')
          .select('id, user_id, game_type, score, won, coins_earned, play_date_wib, created_at')
          .eq('user_id', user.id)
          .eq('play_date_wib', currentWib),
      ]);

      if (!configRes.error && configRes.data) {
        const mappedCfg = mapConfigRow(configRes.data);
        setConfig(mappedCfg);
        saveLocal(LOCAL_NOTOPLAY_CONFIG_KEY, mappedCfg);
      }

      if (!allWalletsRes.error && Array.isArray(allWalletsRes.data)) {
        const nextCosmetics: Record<string, NotoplayPublicCosmetics> = {};
        const nextCoinsMap: Record<string, number> = {};
        let ownWallet: NotoplayWallet | null = null;

        allWalletsRes.data.forEach((row: any) => {
          if (!row?.user_id) return;
          const mapped = mapWalletRow(row, row.user_id);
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
            .upsert(
              {
                user_id: fresh.user_id,
                play_coins: fresh.play_coins,
                unlocked_items: fresh.unlocked_items,
                equipped_frame: fresh.equipped_frame,
                equipped_note_theme: fresh.equipped_note_theme,
                equipped_mini_badge: fresh.equipped_mini_badge,
                equipped_pet: fresh.equipped_pet,
                game_stats: fresh.game_stats,
              },
              { onConflict: 'user_id' }
            )
            .select(
              'user_id, play_coins, unlocked_items, equipped_frame, equipped_note_theme, equipped_mini_badge, equipped_pet, game_stats'
            )
            .maybeSingle();

          ownWallet =
            !insertErr && insertedWallet
              ? mapWalletRow(insertedWallet, user.id)
              : fresh;
          nextCosmetics[user.id] = toPublicCosmetics(ownWallet);
          nextCoinsMap[user.id] = ownWallet.play_coins;
        }

        setWallet(ownWallet);
        persistLocalWallet(ownWallet);
        setCosmeticsByUserId((prev) => ({ ...prev, ...nextCosmetics }));
        setPlayCoinsByUserId((prev) => ({ ...prev, ...nextCoinsMap }));
      }

      if (!sessionsRes.error && Array.isArray(sessionsRes.data)) {
        setTodaySessions(
          sessionsRes.data.map((row: any) => ({
            id: row.id,
            user_id: row.user_id,
            game_type: row.game_type as NotoplayGameType,
            score: Number(row.score ?? 0) || 0,
            won: Boolean(row.won),
            coins_earned: Number(row.coins_earned ?? 0) || 0,
            play_date_wib: String(row.play_date_wib || currentWib),
            created_at: row.created_at,
          }))
        );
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

  // Compute daily per-game quota (3 rewarded sessions per game per WIB day)
  const quotaByGame = useMemo<Record<NotoplayGameType, NotoplayGameQuota>>(() => {
    const counts: Record<NotoplayGameType, number> = {
      wordie: 0,
      memory: 0,
      math: 0,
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
    };
  }, [todaySessions, wibDateToday]);

  const recordGameSession = useCallback(
    async (input: {
      gameType: NotoplayGameType;
      score: number;
      won: boolean;
      moves?: number;
    }): Promise<RecordGameSessionOutcome> => {
      if (!user?.id) {
        return {
          success: false,
          coinsEarned: 0,
          isPracticeMode: true,
          newBalance: 0,
          remainingQuota: 0,
          error: 'Masuk terlebih dahulu untuk menyimpan hasil permainan.',
        };
      }

      const currentWib = getWibDateString();
      const currentQuotaUsed = todaySessions.filter(
        (s) =>
          s.play_date_wib === currentWib &&
          s.game_type === input.gameType &&
          s.coins_earned > 0
      ).length;

      const isPracticeMode = currentQuotaUsed >= NOTOPLAY_DAILY_QUOTA_PER_GAME;
      const coinsEarned = isPracticeMode
        ? 0
        : NOTOPLAY_BASE_REWARD_PC + (input.won ? NOTOPLAY_WIN_BONUS_PC : 0);

      const newSession: NotoplaySession = {
        user_id: user.id,
        game_type: input.gameType,
        score: Math.max(0, Math.round(input.score)),
        won: Boolean(input.won),
        coins_earned: coinsEarned,
        play_date_wib: currentWib,
        created_at: new Date().toISOString(),
      };

      const nextStats: NotoplayGameStats = { ...wallet.game_stats };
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
      }

      const nextBalance = wallet.play_coins + coinsEarned;
      const nextWallet: NotoplayWallet = {
        ...wallet,
        play_coins: nextBalance,
        game_stats: nextStats,
      };

      setTodaySessions((prev) => [...prev, newSession]);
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
          isPracticeMode,
          newBalance: nextBalance,
          remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - (currentQuotaUsed + (isPracticeMode ? 0 : 1))),
        };
      }

      try {
        const [sessRes, walletRes] = await Promise.all([
          supabase.from('notoplay_sessions').insert({
            user_id: user.id,
            game_type: newSession.game_type,
            score: newSession.score,
            won: newSession.won,
            coins_earned: newSession.coins_earned,
            play_date_wib: newSession.play_date_wib,
          }),
          supabase.from('notoplay_wallets').upsert(
            {
              user_id: user.id,
              play_coins: nextWallet.play_coins,
              unlocked_items: nextWallet.unlocked_items,
              equipped_frame: nextWallet.equipped_frame,
              equipped_note_theme: nextWallet.equipped_note_theme,
              equipped_mini_badge: nextWallet.equipped_mini_badge,
              equipped_pet: nextWallet.equipped_pet,
              game_stats: nextWallet.game_stats,
            },
            { onConflict: 'user_id' }
          ),
        ]);

        if (sessRes.error || walletRes.error) {
          return {
            success: false,
            coinsEarned,
            isPracticeMode,
            newBalance: nextBalance,
            remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - (currentQuotaUsed + (isPracticeMode ? 0 : 1))),
            error: sessRes.error?.message || walletRes.error?.message,
          };
        }
      } catch (err: any) {
        return {
          success: false,
          coinsEarned,
          isPracticeMode,
          newBalance: nextBalance,
          remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - (currentQuotaUsed + (isPracticeMode ? 0 : 1))),
          error: err?.message || 'Gagal menyinkronkan sesi Notoplay.',
        };
      }

      return {
        success: true,
        coinsEarned,
        isPracticeMode,
        newBalance: nextBalance,
        remainingQuota: Math.max(0, NOTOPLAY_DAILY_QUOTA_PER_GAME - (currentQuotaUsed + (isPracticeMode ? 0 : 1))),
      };
    },
    [persistLocalWallet, todaySessions, user?.id, wallet]
  );

  const spinGachapon = useCallback(
    async (count: 1 | 5): Promise<SpinGachaOutcome> => {
      if (!user?.id) {
        return {
          success: false,
          pulls: [],
          costSpent: 0,
          duplicateRefund: 0,
          newBalance: wallet.play_coins,
          error: 'Masuk terlebih dahulu untuk memutar Gachapon.',
        };
      }

      if (spinningGacha) {
        return {
          success: false,
          pulls: [],
          costSpent: 0,
          duplicateRefund: 0,
          newBalance: wallet.play_coins,
          error: 'Putaran Gachapon sedang berlangsung.',
        };
      }

      const cost = count === 5 ? config.gacha_cost_multi : config.gacha_cost_single;
      if (wallet.play_coins < cost) {
        return {
          success: false,
          pulls: [],
          costSpent: 0,
          duplicateRefund: 0,
          newBalance: wallet.play_coins,
          error: `Saldo Play Coins belum cukup. Dibutuhkan ${cost} PC.`,
        };
      }

      setSpinningGacha(true);
      try {
        const { pulls, nextUnlockedItems, totalDuplicateRefund } = rollGachaPulls(
          count,
          config.drop_rates,
          wallet.unlocked_items
        );

        const nextBalance = Math.max(0, wallet.play_coins - cost + totalDuplicateRefund);
        const nextStats: NotoplayGameStats = {
          ...wallet.game_stats,
          gacha_spins: wallet.game_stats.gacha_spins + count,
        };

        const nextWallet: NotoplayWallet = {
          ...wallet,
          play_coins: nextBalance,
          unlocked_items: nextUnlockedItems,
          game_stats: nextStats,
        };

        setWallet(nextWallet);
        persistLocalWallet(nextWallet);
        setPlayCoinsByUserId((prev) => ({ ...prev, [user.id]: nextBalance }));
        setCosmeticsByUserId((prev) => ({
          ...prev,
          [user.id]: toPublicCosmetics(nextWallet),
        }));

        if (isSupabaseConfigured && supabase) {
          const { error } = await supabase.from('notoplay_wallets').upsert(
            {
              user_id: user.id,
              play_coins: nextWallet.play_coins,
              unlocked_items: nextWallet.unlocked_items,
              equipped_frame: nextWallet.equipped_frame,
              equipped_note_theme: nextWallet.equipped_note_theme,
              equipped_mini_badge: nextWallet.equipped_mini_badge,
              equipped_pet: nextWallet.equipped_pet,
              game_stats: nextWallet.game_stats,
            },
            { onConflict: 'user_id' }
          );

          if (error) {
            return {
              success: false,
              pulls,
              costSpent: cost,
              duplicateRefund: totalDuplicateRefund,
              newBalance: nextBalance,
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
      } finally {
        setSpinningGacha(false);
      }
    },
    [config.drop_rates, config.gacha_cost_multi, config.gacha_cost_single, persistLocalWallet, spinningGacha, user?.id, wallet]
  );

  const equipCosmetic = useCallback(
    async (
      category: NotoplayItemCategory,
      itemId: string | null
    ): Promise<{ success: boolean; error?: string }> => {
      if (!user?.id) {
        return { success: false, error: 'Akun belum terautentikasi.' };
      }

      if (itemId !== null) {
        if (!wallet.unlocked_items.includes(itemId)) {
          return { success: false, error: 'Item belum dimiliki di koleksi Anda.' };
        }
        const catalogItem: NotoplayCatalogItem | null = getNotoplayItemById(itemId);
        if (!catalogItem || catalogItem.category !== category) {
          return { success: false, error: 'Kategori item tidak sesuai.' };
        }
      }

      const nextWallet: NotoplayWallet = {
        ...wallet,
        equipped_frame: category === 'frame' ? itemId : wallet.equipped_frame,
        equipped_note_theme: category === 'note_theme' ? itemId : wallet.equipped_note_theme,
        equipped_mini_badge: category === 'mini_badge' ? itemId : wallet.equipped_mini_badge,
        equipped_pet: category === 'pet' ? itemId : wallet.equipped_pet,
      };

      setWallet(nextWallet);
      persistLocalWallet(nextWallet);
      setCosmeticsByUserId((prev) => ({
        ...prev,
        [user.id]: toPublicCosmetics(nextWallet),
      }));

      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('notoplay_wallets').upsert(
          {
            user_id: user.id,
            play_coins: nextWallet.play_coins,
            unlocked_items: nextWallet.unlocked_items,
            equipped_frame: nextWallet.equipped_frame,
            equipped_note_theme: nextWallet.equipped_note_theme,
            equipped_mini_badge: nextWallet.equipped_mini_badge,
            equipped_pet: nextWallet.equipped_pet,
            game_stats: nextWallet.game_stats,
          },
          { onConflict: 'user_id' }
        );
        if (error) {
          return { success: false, error: error.message };
        }
      }

      return { success: true };
    },
    [persistLocalWallet, user?.id, wallet]
  );

  const updateAdminConfig = useCallback(
    async (nextInput: {
      wordie_override: NotoplayOverrideMode;
      memory_override: NotoplayOverrideMode;
      math_override: NotoplayOverrideMode;
      gacha_cost_single: number;
      gacha_cost_multi: number;
      drop_rates: NotoplayDropRates;
    }): Promise<{ success: boolean; error?: string }> => {
      if (!isPrimaryAdmin) {
        return { success: false, error: 'Hanya Primary Admin yang dapat mengubah pengaturan Notoplay.' };
      }

      const rateSum =
        Math.round(nextInput.drop_rates.zonk) +
        Math.round(nextInput.drop_rates.common) +
        Math.round(nextInput.drop_rates.uncommon) +
        Math.round(nextInput.drop_rates.rare) +
        Math.round(nextInput.drop_rates.very_rare);

      if (rateSum !== 100) {
        return { success: false, error: `Total drop rate harus tepat 100% (saat ini ${rateSum}%).` };
      }

      const cleanRates: NotoplayDropRates = {
        zonk: Math.max(0, Math.round(nextInput.drop_rates.zonk)),
        common: Math.max(0, Math.round(nextInput.drop_rates.common)),
        uncommon: Math.max(0, Math.round(nextInput.drop_rates.uncommon)),
        rare: Math.max(0, Math.round(nextInput.drop_rates.rare)),
        very_rare: Math.max(0, Math.round(nextInput.drop_rates.very_rare)),
      };

      const payload = {
        wordie_override: normalizeOverrideMode(nextInput.wordie_override),
        memory_override: normalizeOverrideMode(nextInput.memory_override),
        math_override: normalizeOverrideMode(nextInput.math_override),
        gacha_cost_single: Math.max(1, Math.round(nextInput.gacha_cost_single) || 25),
        gacha_cost_multi: Math.max(1, Math.round(nextInput.gacha_cost_multi) || 100),
        drop_rates: cleanRates || DEFAULT_NOTOPLAY_DROP_RATES,
      };

      setSavingConfig(true);
      try {
        const nextConfig: NotoplayConfig = {
          ...config,
          ...payload,
        };
        setConfig(nextConfig);
        saveLocal(LOCAL_NOTOPLAY_CONFIG_KEY, nextConfig);

        if (isSupabaseConfigured && supabase) {
          if (config.id !== undefined && config.id !== null) {
            const { error } = await supabase
              .from('notoplay_config')
              .update(payload)
              .eq('id', config.id);
            if (error) return { success: false, error: error.message };
          } else {
            const { data: existingRow } = await supabase
              .from('notoplay_config')
              .select('id')
              .limit(1)
              .maybeSingle();

            if (existingRow?.id !== undefined && existingRow?.id !== null) {
              const { error } = await supabase
                .from('notoplay_config')
                .update(payload)
                .eq('id', existingRow.id);
              if (error) return { success: false, error: error.message };
              setConfig({ ...nextConfig, id: existingRow.id });
            } else {
              const { data: inserted, error } = await supabase
                .from('notoplay_config')
                .upsert({ id: 'global', ...payload }, { onConflict: 'id' })
                .select(
                  'id, wordie_override, memory_override, math_override, gacha_cost_single, gacha_cost_multi, drop_rates'
                )
                .maybeSingle();
              if (error) return { success: false, error: error.message };
              if (inserted) {
                setConfig(mapConfigRow(inserted));
              }
            }
          }
        }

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
            ? wallet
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
            setWallet(nextTargetWallet);
          }
          return { success: true, newBalance: nextBalance };
        }

        const { data: existingRow, error: fetchErr } = await supabase
          .from('notoplay_wallets')
          .select(
            'user_id, play_coins, unlocked_items, equipped_frame, equipped_note_theme, equipped_mini_badge, equipped_pet, game_stats'
          )
          .eq('user_id', cleanUserId)
          .maybeSingle();

        if (fetchErr) {
          return { success: false, error: fetchErr.message };
        }

        const baseWallet = existingRow
          ? mapWalletRow(existingRow, cleanUserId)
          : isSelf
          ? wallet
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
          const fresh = {
            ...baseWallet,
            play_coins: nextBalance,
          };
          const { error: insertErr } = await supabase.from('notoplay_wallets').upsert(
            {
              user_id: cleanUserId,
              play_coins: fresh.play_coins,
              unlocked_items: fresh.unlocked_items,
              equipped_frame: fresh.equipped_frame,
              equipped_note_theme: fresh.equipped_note_theme,
              equipped_mini_badge: fresh.equipped_mini_badge,
              equipped_pet: fresh.equipped_pet,
              game_stats: fresh.game_stats,
            },
            { onConflict: 'user_id' }
          );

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
    [isPrimaryAdmin, persistLocalWallet, user?.id, wallet]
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
      const emptyPayload = {
        play_coins: 0,
        unlocked_items: [] as string[],
        equipped_frame: null,
        equipped_note_theme: null,
        equipped_mini_badge: null,
        equipped_pet: null,
        game_stats: defaultStats,
      };

      setResettingData(true);
      try {
        if (isSupabaseConfigured && supabase) {
          if (isResetAll) {
            const [walletRes, sessRes] = await Promise.all([
              supabase
                .from('notoplay_wallets')
                .update(emptyPayload)
                .not('user_id', 'is', null),
              supabase
                .from('notoplay_sessions')
                .delete()
                .not('id', 'is', null),
            ]);

            if (walletRes.error || sessRes.error) {
              const msg = walletRes.error?.message || sessRes.error?.message || '';
              return {
                success: false,
                error: /row-level security|permission/i.test(msg)
                  ? 'Izin RLS Supabase untuk Admin mereset data Notoplay belum aktif. Jalankan kebijakan Admin pada tabel notoplay_wallets & notoplay_sessions di supabase_schema.sql.'
                  : msg,
              };
            }
          } else {
            const isSelf = Boolean(user?.id && cleanTarget === user.id);
            const [walletRes, sessRes] = await Promise.all([
              supabase.from('notoplay_wallets').upsert(
                {
                  user_id: cleanTarget,
                  ...emptyPayload,
                },
                { onConflict: 'user_id' }
              ),
              supabase
                .from('notoplay_sessions')
                .delete()
                .eq('user_id', cleanTarget),
            ]);

            if (walletRes.error || sessRes.error) {
              const msg = walletRes.error?.message || sessRes.error?.message || '';
              return {
                success: false,
                error:
                  !isSelf && /row-level security|permission/i.test(msg)
                    ? 'Izin RLS Supabase untuk Admin mereset data anggota lain belum aktif. Jalankan kebijakan Admin pada tabel notoplay_wallets & notoplay_sessions di supabase_schema.sql.'
                    : msg,
              };
            }
          }
        }

        // Sync local caches and active state
        const localMap = loadLocal<Record<string, NotoplayWallet>>(
          LOCAL_NOTOPLAY_WALLETS_KEY,
          {}
        );
        const localSessions = loadLocal<NotoplaySession[]>(LOCAL_NOTOPLAY_SESSIONS_KEY, []);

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
          setPlayCoinsByUserId(nextCoins);
          setCosmeticsByUserId(nextCosmetics);
          setTodaySessions([]);
          if (user?.id) {
            setWallet(createEmptyWallet(user.id));
          }
        } else {
          const blank = createEmptyWallet(cleanTarget);
          localMap[cleanTarget] = blank;
          saveLocal(LOCAL_NOTOPLAY_WALLETS_KEY, localMap);
          saveLocal(
            LOCAL_NOTOPLAY_SESSIONS_KEY,
            localSessions.filter((s) => s.user_id !== cleanTarget)
          );
          setPlayCoinsByUserId((prev) => ({ ...prev, [cleanTarget]: 0 }));
          setCosmeticsByUserId((prev) => ({
            ...prev,
            [cleanTarget]: toPublicCosmetics(blank),
          }));
          if (user?.id && cleanTarget === user.id) {
            setWallet(blank);
            setTodaySessions([]);
          }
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
    [cosmeticsByUserId, isPrimaryAdmin, user?.id]
  );

  return {
    config,
    wallet,
    cosmeticsByUserId,
    playCoinsByUserId,
    quotaByGame,
    wibDateToday,
    loading,
    spinningGacha,
    savingConfig,
    grantingCoins,
    resettingData,
    refreshNotoplay: syncNotoplayData,
    recordGameSession,
    spinGachapon,
    equipCosmetic,
    updateAdminConfig,
    adminGrantPlayCoins,
    adminResetNotoplayData,
  };
}
