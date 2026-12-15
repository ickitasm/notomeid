/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Gamepad2,
  Lock,
  Package,
  Play,
  RefreshCw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayDifficulty,
  NotoplayGameType,
  NotoplayItemCategory,
  NotoplayPublicCosmetics,
  NotoplayTrade,
  NotoplayWallet,
  SocialProfile,
} from '../../types';
import {
  DAILY_PC_REWARDS,
  GachaPullResultItem,
  NOTOPLAY_DIFFICULTY_META,
  NOTOPLAY_DIFFICULTY_ORDER,
  NOTOPLAY_GAMES,
  NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE,
  evaluateGameAvailability,
  getNotoplayItemById,
  getVisibleCollectionItems,
  getWibYesterdayDateString,
} from '../../lib/notoplayCatalog';
import {
  NotoplaySfxRarity,
  notomediaAudioManager,
  playNotoplaySfx,
} from '../../lib/notomediaAudioManager';
import {
  ClaimAdventDayOutcome,
  ClaimDailyPcOutcome,
  NotoplayGameQuota,
  RecordGameSessionOutcome,
  SpinGachaOutcome,
} from '../../hooks/useNotoplay';
import {
  CrosswordArena,
  FastMathArena,
  MemoryCardArena,
  WordieArena,
} from './NotoplayGames';
import { PlayCoinsCard } from './NotoplayCosmetics';
import { NotoplayGachaTab } from './NotoplayGachaTab';
import {
  NotoplayCollectionModal,
  NotoplayWardrobeTab,
  sortPlayCollectionItems,
} from './NotoplayWardrobeTab';
import { NotoplayTradeTab } from './NotoplayTradeTab';
import {
  DailyPcClaimCard,
  NotoplayAdventModal,
} from './NotoplayAdventModal';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

export type NotoplayPageId =
  | 'account'
  | 'gachapon'
  | 'wordie'
  | 'memory'
  | 'math'
  | 'crossword'
  | 'advent'
  | 'trade';

interface NotoplayPageMeta {
  id: NotoplayPageId;
  label: string;
  accent: string;
  border: string;
}

const NOTOPLAY_PAGES: NotoplayPageMeta[] = [
  {
    id: 'account',
    label: 'PLAY ACCOUNT',
    accent: '#8C6D4F',
    border: '#72573E',
  },
  {
    id: 'gachapon',
    label: 'GACHAPON',
    accent: '#C85A32',
    border: '#A84824',
  },
  {
    id: 'wordie',
    label: 'WORDIE',
    accent: '#059669',
    border: '#047857',
  },
  {
    id: 'memory',
    label: 'MEMORY CARDS',
    accent: '#B45309',
    border: '#92400E',
  },
  {
    id: 'math',
    label: 'QUICK MATH',
    accent: '#2563EB',
    border: '#1D4ED8',
  },
  {
    id: 'crossword',
    label: 'TEKA-TEKI SILANG',
    accent: '#0F766E',
    border: '#115E59',
  },
  {
    id: 'advent',
    label: 'ADVENT CALENDAR',
    accent: '#B91C1C',
    border: '#991B1B',
  },
];

const GAME_PAGE_TITLES: Record<NotoplayGameType, string> = {
  wordie: 'WORDIE',
  memory: 'MEMORY CARDS',
  math: 'QUICK MATH',
  crossword: 'TEKA-TEKI SILANG',
};

interface NotoplayViewProps {
  isDark: boolean;
  currentUserId: string;
  config: NotoplayConfig;
  wallet: NotoplayWallet;
  quotaByGame: Record<NotoplayGameType, NotoplayGameQuota>;
  wibDateToday: string;
  cosmeticsByUserId: Record<string, NotoplayPublicCosmetics>;
  memberProfiles: SocialProfile[];
  trades: NotoplayTrade[];
  pendingIncomingTradesCount: number;
  loading: boolean;
  spinningGacha: boolean;
  onRefresh: () => Promise<void>;
  onRecordGameSession: (input: {
    gameType: NotoplayGameType;
    score: number;
    won: boolean;
    moves?: number;
    elapsedSec?: number;
    difficulty?: NotoplayDifficulty;
    performanceBonusRatio?: number;
  }) => Promise<RecordGameSessionOutcome>;
  onSpinGachapon: (count: 1 | 5) => Promise<SpinGachaOutcome>;
  onEquipCosmetic: (
    category: NotoplayItemCategory,
    itemId: string | null
  ) => Promise<{ success: boolean; error?: string }>;
  onClaimDailyPc: () => Promise<ClaimDailyPcOutcome>;
  onClaimAdventDay: (dayNumber: number) => Promise<ClaimAdventDayOutcome>;
  onCreateTradeOffer: (input: {
    receiverId: string;
    offeredItemIds: string[];
    requestedItemIds: string[];
    offeredCoins: number;
  }) => Promise<{ success: boolean; error?: string }>;
  onRespondToTradeOffer: (
    tradeId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => Promise<{ success: boolean; error?: string }>;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const NotoplayView: React.FC<NotoplayViewProps> = ({
  isDark,
  currentUserId,
  config,
  wallet,
  quotaByGame,
  wibDateToday,
  cosmeticsByUserId,
  memberProfiles,
  trades,
  pendingIncomingTradesCount,
  loading,
  spinningGacha,
  onRefresh,
  onRecordGameSession,
  onSpinGachapon,
  onEquipCosmetic,
  onClaimDailyPc,
  onClaimAdventDay,
  onCreateTradeOffer,
  onRespondToTradeOffer,
  onShowToast,
}) => {
  // Default landing sub-page is Halaman 2: Gachapon
  const [activePage, setActivePage] = useState<NotoplayPageId>('gachapon');
  const [slideDir, setSlideDir] = useState<'left' | 'right'>('right');
  const [animSeq, setAnimSeq] = useState(0);

  const [collectionFilter, setCollectionFilter] = useState<'all' | NotoplayItemCategory>('all');
  const [muted, setMuted] = useState(false);
  const [isSessionStarted, setIsSessionStarted] = useState(false);
  const [isPlayConfirmOpen, setIsPlayConfirmOpen] = useState(false);
  const [selectedDifficultyByGame, setSelectedDifficultyByGame] = useState<
    Record<NotoplayGameType, NotoplayDifficulty>
  >({
    wordie: 'normal',
    memory: 'normal',
    math: 'normal',
    crossword: 'normal',
  });
  const [gameSessionSeq, setGameSessionSeq] = useState(0);
  const [isCollectionModalOpen, setIsCollectionModalOpen] = useState(false);

  // Daily PC & Advent loading guards
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [claimingAdventDay, setClaimingAdventDay] = useState<number | null>(null);

  // Direct Trade sub-page state
  const [tradeTab, setTradeTab] = useState<'create' | 'inbox'>('create');
  const [partnerSearchQuery, setPartnerSearchQuery] = useState('');
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>('');
  const [offeredItemIds, setOfferedItemIds] = useState<string[]>([]);
  const [requestedItemIds, setRequestedItemIds] = useState<string[]>([]);
  const [offeredCoinsInput, setOfferedCoinsInput] = useState<string>('0');
  const [submittingTrade, setSubmittingTrade] = useState(false);
  const [respondingTradeId, setRespondingTradeId] = useState<string | null>(null);

  // Gachapon inline animation & result state (no modal)
  const [gachaAnimating, setGachaAnimating] = useState(false);
  const [spinningButtonCount, setSpinningButtonCount] = useState<1 | 5 | null>(null);
  const [gachaResults, setGachaResults] = useState<{
    pulls: GachaPullResultItem[];
    costSpent: number;
    duplicateRefund: number;
  } | null>(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const gachaResultsRef = useRef<HTMLElement | null>(null);
  const spinLockRef = useRef(false);
  const spinTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    notomediaAudioManager.setSfxMuted(muted);
  }, [muted]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (spinTimeoutRef.current !== null) {
        window.clearTimeout(spinTimeoutRef.current);
        spinTimeoutRef.current = null;
      }
      spinLockRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!gachaResults || activePage !== 'gachapon') return;
    const rafId = window.requestAnimationFrame(() => {
      gachaResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activePage, gachaResults]);

  useEffect(() => {
    if (activePage === 'trade' && tradeTab === 'create') {
      void onRefreshRef.current();
    }
  }, [activePage, tradeTab]);

  const currentIndex = NOTOPLAY_PAGES.findIndex((p) => p.id === activePage);
  const safeCarouselIndex = currentIndex >= 0 ? currentIndex : 1;
  const currentPageMeta = NOTOPLAY_PAGES[safeCarouselIndex] || NOTOPLAY_PAGES[1];
  const isFirstPage = safeCarouselIndex === 0;
  const isLastPage = safeCarouselIndex === NOTOPLAY_PAGES.length - 1;

  useEffect(() => {
    if (
      activePage === 'wordie' ||
      activePage === 'memory' ||
      activePage === 'math' ||
      activePage === 'crossword'
    ) {
      const avail = evaluateGameAvailability(activePage, config);
      if (!avail.isOpen) {
        setIsSessionStarted(false);
      }
    }
  }, [activePage, config]);

  const navigateToPage = (targetId: NotoplayPageId, explicitDirection?: 'left' | 'right') => {
    if (targetId === activePage) return;
    const targetIdx = NOTOPLAY_PAGES.findIndex((p) => p.id === targetId);
    const direction =
      explicitDirection ??
      (targetIdx >= 0 && currentIndex >= 0 && targetIdx < currentIndex ? 'left' : 'right');
    playNotoplaySfx('tap', { muted });
    setSlideDir(direction);
    setAnimSeq((prev) => prev + 1);
    setActivePage(targetId);
    setIsSessionStarted(false);
    setIsPlayConfirmOpen(false);
    setGameSessionSeq((prev) => prev + 1);
    window.scrollTo({ left: 0 });
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  };

  const handlePrevPage = () => {
    if (activePage === 'trade') return;
    if (isFirstPage) {
      navigateToPage(NOTOPLAY_PAGES[NOTOPLAY_PAGES.length - 1].id, 'left');
    } else {
      navigateToPage(NOTOPLAY_PAGES[safeCarouselIndex - 1].id, 'left');
    }
  };

  const handleNextPage = () => {
    if (activePage === 'trade') return;
    if (isLastPage) {
      navigateToPage(NOTOPLAY_PAGES[0].id, 'right');
    } else {
      navigateToPage(NOTOPLAY_PAGES[safeCarouselIndex + 1].id, 'right');
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activePage === 'trade' || isPlayConfirmOpen || isCollectionModalOpen) {
      touchStartRef.current = null;
      return;
    }
    const targetEl = e.target as HTMLElement | null;
    if (
      targetEl &&
      (targetEl.closest('input, textarea, select') || targetEl.isContentEditable)
    ) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    if (touch.clientX < 20 || touch.clientX > window.innerWidth - 20) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || activePage === 'trade' || isPlayConfirmOpen || isCollectionModalOpen) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) {
        handleNextPage();
      } else {
        handlePrevPage();
      }
    }
  };

  const handleSpin = async (count: 1 | 5) => {
    if (spinLockRef.current || gachaAnimating || spinningGacha) return;
    const cost = count === 5 ? config.gacha_cost_multi : config.gacha_cost_single;
    if (wallet.play_coins < cost) {
      onShowToast('error', `Play Coins belum cukup. Diperlukan ${cost} PC.`);
      return;
    }

    spinLockRef.current = true;
    setGachaAnimating(true);
    setSpinningButtonCount(count);
    playNotoplaySfx('gacha', { muted });

    if (spinTimeoutRef.current !== null) {
      window.clearTimeout(spinTimeoutRef.current);
    }

    spinTimeoutRef.current = window.setTimeout(async () => {
      spinTimeoutRef.current = null;
      if (!isMountedRef.current) {
        spinLockRef.current = false;
        return;
      }

      try {
        const outcome = await onSpinGachapon(count);
        if (!isMountedRef.current) return;

        if (!outcome?.success || !Array.isArray(outcome.pulls) || outcome.pulls.length === 0) {
          onShowToast('error', outcome?.error || 'Gagal memutar Gachapon.');
          return;
        }

        const rarityRank: Record<NotoplaySfxRarity, number> = {
          zonk: 0,
          common: 1,
          uncommon: 2,
          rare: 3,
          very_rare: 4,
        };
        const topRarity = outcome.pulls.reduce<NotoplaySfxRarity>((best, pull) => {
          const current: NotoplaySfxRarity =
            pull.isZonk || !pull.item ? 'zonk' : pull.item.rarity;
          return rarityRank[current] > rarityRank[best] ? current : best;
        }, 'zonk');
        playNotoplaySfx('reveal', { muted, rarity: topRarity });

        setGachaResults({
          pulls: outcome.pulls,
          costSpent: outcome.costSpent,
          duplicateRefund: outcome.duplicateRefund,
        });
      } catch (err: any) {
        if (isMountedRef.current) {
          onShowToast('error', err?.message || 'Gagal memutar Gachapon.');
        }
      } finally {
        spinLockRef.current = false;
        if (isMountedRef.current) {
          setGachaAnimating(false);
          setSpinningButtonCount(null);
        }
      }
    }, 650);
  };

  const getEquippedIdForCategory = (cat: NotoplayItemCategory): string | null => {
    if (cat === 'frame') return wallet.equipped_frame;
    if (cat === 'note_theme') return wallet.equipped_note_theme;
    if (cat === 'mini_badge') return wallet.equipped_mini_badge;
    return wallet.equipped_pet;
  };

  const handleToggleEquip = async (item: NotoplayCatalogItem) => {
    const isEquipped = getEquippedIdForCategory(item.category) === item.id;
    const res = await onEquipCosmetic(item.category, isEquipped ? null : item.id);
    if (res.success) {
      playNotoplaySfx('equip', { muted, equipped: !isEquipped });
      onShowToast(
        'success',
        isEquipped ? `${item.name} dilepas.` : `${item.name} berhasil dipasang!`
      );
    } else {
      onShowToast('error', res.error || 'Gagal memperbarui item terpasang.');
    }
  };

  const handleClaimDailyPc = async () => {
    if (claimingDaily) return;
    setClaimingDaily(true);
    try {
      const outcome = await onClaimDailyPc();
      if (!outcome?.success) {
        onShowToast('error', outcome?.error || 'Gagal mengklaim Daily PC.');
        return;
      }
      playNotoplaySfx('coin', { muted });
      onShowToast(
        'success',
        `Daily PC Hari ke-${outcome.streakDay}: +${outcome.coinsEarned} PC berhasil diklaim!`
      );
    } catch (err: any) {
      onShowToast('error', err?.message || 'Gagal mengklaim Daily PC.');
    } finally {
      setClaimingDaily(false);
    }
  };

  const handleClaimAdventDay = async (dayNumber: number) => {
    if (claimingAdventDay !== null) return;
    setClaimingAdventDay(dayNumber);
    try {
      const outcome = await onClaimAdventDay(dayNumber);
      if (!outcome?.success) {
        onShowToast('error', outcome?.error || 'Gagal membuka kotak Advent Calendar.');
        return;
      }
      if (outcome.rewardType === 'item' && outcome.item) {
        if (outcome.isDuplicateRefund) {
          playNotoplaySfx('coin', { muted });
        } else {
          playNotoplaySfx('reveal', { muted, rarity: outcome.item.rarity });
        }
        if (outcome.isDuplicateRefund) {
          onShowToast(
            'info',
            `${outcome.item.name} sudah dimiliki — ditukar menjadi +10 PC!`
          );
        } else {
          onShowToast(
            'success',
            `Hadiah Advent ${outcome.day} Des terbuka: ${outcome.item.name}!`
          );
        }
      } else {
        playNotoplaySfx('coin', { muted });
        onShowToast(
          'success',
          outcome.costPaid > 0
            ? `Kotak susulan ${outcome.day} Des dibuka (+${outcome.coinsDelta + outcome.costPaid} PC, biaya ${outcome.costPaid} PC)!`
            : `Hadiah Advent ${outcome.day} Des: +${outcome.coinsDelta} PC!`
        );
      }
    } catch (err: any) {
      onShowToast('error', err?.message || 'Gagal membuka kotak Advent Calendar.');
    } finally {
      setClaimingAdventDay(null);
    }
  };

  const toggleOfferedItem = (itemId: string) => {
    setOfferedItemIds((prev) => {
      if (prev.includes(itemId)) return prev.filter((id) => id !== itemId);
      if (prev.length >= NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE) return prev;
      return [...prev, itemId];
    });
  };

  const toggleRequestedItem = (itemId: string) => {
    setRequestedItemIds((prev) => {
      if (prev.includes(itemId)) return prev.filter((id) => id !== itemId);
      if (prev.length >= NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE) return prev;
      return [...prev, itemId];
    });
  };

  const handleSubmitTradeOffer = async () => {
    if (submittingTrade || !selectedPartnerId) return;
    const coinsNum = Math.max(0, Math.round(Number(offeredCoinsInput) || 0));
    setSubmittingTrade(true);
    try {
      const res = await onCreateTradeOffer({
        receiverId: selectedPartnerId,
        offeredItemIds,
        requestedItemIds,
        offeredCoins: coinsNum,
      });
      if (!res.success) {
        onShowToast('error', res.error || 'Gagal mengirim penawaran trade.');
        return;
      }
      playNotoplaySfx('gacha', { muted });
      onShowToast('success', 'Penawaran Direct Trade berhasil dikirim!');
      setOfferedItemIds([]);
      setRequestedItemIds([]);
      setOfferedCoinsInput('0');
      setTradeTab('inbox');
    } finally {
      setSubmittingTrade(false);
    }
  };

  const handleTradeAction = async (
    tradeId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => {
    if (respondingTradeId) return;
    setRespondingTradeId(tradeId);
    try {
      const res = await onRespondToTradeOffer(tradeId, action);
      if (!res.success) {
        onShowToast('error', res.error || 'Gagal memproses penawaran trade.');
        return;
      }
      if (action === 'accept') {
        playNotoplaySfx('rare', { muted });
        onShowToast('success', 'Direct Trade selesai! Item & Play Coins telah bertukar.');
      } else if (action === 'decline') {
        playNotoplaySfx('tap', { muted });
        onShowToast('info', 'Penawaran trade ditolak.');
      } else {
        playNotoplaySfx('tap', { muted });
        onShowToast('info', 'Penawaran trade dibatalkan.');
      }
    } finally {
      setRespondingTradeId(null);
    }
  };

  const surfaceCardClass = isDark
    ? 'border-[#262626] bg-[#0A0A0A]'
    : 'border-[#D9CEBF] bg-[#FFFDF9]';

  // KPI & Play Collection calculations (Event-only items hidden until unlocked)
  const stats = wallet.game_stats;
  const totalPlayed =
    stats.wordie_played +
    stats.memory_played +
    stats.math_played +
    stats.crossword_played;
  const totalWon =
    stats.wordie_won + stats.memory_won + stats.math_won + stats.crossword_won;
  const winRatePct = totalPlayed > 0 ? Math.round((totalWon / totalPlayed) * 100) : 0;
  const visibleAllCatalog = useMemo(
    () => getVisibleCollectionItems(wallet.unlocked_items, 'all'),
    [wallet.unlocked_items]
  );
  const unlockedCount = visibleAllCatalog.filter((item) =>
    wallet.unlocked_items.includes(item.id)
  ).length;
  const totalCatalogCount = visibleAllCatalog.length;
  const collectionPct =
    totalCatalogCount > 0 ? Math.round((unlockedCount / totalCatalogCount) * 100) : 0;

  const filteredCatalogItems = useMemo(
    () =>
      sortPlayCollectionItems(
        getVisibleCollectionItems(wallet.unlocked_items, collectionFilter),
        wallet.unlocked_items
      ),
    [collectionFilter, wallet.unlocked_items]
  );

  // Daily PC state derivations
  const claimedDailyToday = wallet.last_daily_claim_wib === wibDateToday;
  const yesterdayWib = getWibYesterdayDateString(wibDateToday);
  const isStreakContinuing = wallet.last_daily_claim_wib === yesterdayWib;
  const activeDailyDay = claimedDailyToday
    ? wallet.daily_streak >= 1 && wallet.daily_streak <= 7
      ? wallet.daily_streak
      : 1
    : isStreakContinuing
    ? (wallet.daily_streak % 7) + 1
    : 1;
  const activeDailyRewardPc = DAILY_PC_REWARDS[activeDailyDay - 1] ?? DAILY_PC_REWARDS[0];
  const completedCycleDays = claimedDailyToday
    ? activeDailyDay
    : isStreakContinuing
    ? activeDailyDay === 1
      ? 0
      : activeDailyDay - 1
    : 0;

  // Direct Trade derived maps
  const profileByUserId = useMemo(() => {
    const map = new Map<string, SocialProfile>();
    memberProfiles.forEach((p) => {
      if (p?.id) map.set(p.id, p);
    });
    return map;
  }, [memberProfiles]);

  const tradePartnerCandidates = useMemo(() => {
    const q = partnerSearchQuery.trim().toLowerCase().replace(/^@/, '');
    return memberProfiles
      .filter((p) => p.id && p.id !== currentUserId)
      .filter((p) => {
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          p.displayName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aItems = cosmeticsByUserId[a.id]?.unlocked_items.length ?? 0;
        const bItems = cosmeticsByUserId[b.id]?.unlocked_items.length ?? 0;
        if (bItems !== aItems) return bItems - aItems;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [cosmeticsByUserId, currentUserId, memberProfiles, partnerSearchQuery]);

  const selectedPartnerProfile = selectedPartnerId
    ? profileByUserId.get(selectedPartnerId) || null
    : null;
  const selectedPartnerUnlocked = useMemo(
    () => new Set(cosmeticsByUserId[selectedPartnerId]?.unlocked_items || []),
    [cosmeticsByUserId, selectedPartnerId]
  );

  const pendingOutgoingTrades = useMemo(
    () => trades.filter((t) => t.sender_id === currentUserId && t.status === 'pending'),
    [currentUserId, trades]
  );
  const pendingIncomingTrades = useMemo(
    () => trades.filter((t) => t.receiver_id === currentUserId && t.status === 'pending'),
    [currentUserId, trades]
  );
  const completedTradeHistory = useMemo(
    () => trades.filter((t) => t.status !== 'pending'),
    [trades]
  );

  const lockedOutgoingItemSet = useMemo(() => {
    const set = new Set<string>();
    pendingOutgoingTrades.forEach((t) => {
      t.offered_item_ids.forEach((id) => set.add(id));
    });
    return set;
  }, [pendingOutgoingTrades]);

  const lockedOutgoingCoins = useMemo(
    () => pendingOutgoingTrades.reduce((sum, t) => sum + t.offered_coins, 0),
    [pendingOutgoingTrades]
  );
  const availableTradeCoins = Math.max(0, wallet.play_coins - lockedOutgoingCoins);

  const ownOwnedSet = useMemo(() => new Set(wallet.unlocked_items), [wallet.unlocked_items]);

  // Partner's unlocked items that current user does NOT already own
  const requestablePartnerItems = useMemo(() => {
    if (!selectedPartnerId) return [];
    const list = cosmeticsByUserId[selectedPartnerId]?.unlocked_items || [];
    return list
      .filter((id) => !ownOwnedSet.has(id))
      .map((id) => getNotoplayItemById(id))
      .filter((item): item is NotoplayCatalogItem => Boolean(item));
  }, [cosmeticsByUserId, ownOwnedSet, selectedPartnerId]);

  // User's unlocked items (always read directly from active wallet.unlocked_items) that selected partner does NOT already own
  const offerableOwnItems = useMemo(
    () =>
      Array.from(ownOwnedSet)
        .filter((id) => !selectedPartnerUnlocked.has(id))
        .map((id) => getNotoplayItemById(id))
        .filter((item): item is NotoplayCatalogItem => Boolean(item)),
    [ownOwnedSet, selectedPartnerUnlocked]
  );

  useEffect(() => {
    const validOfferIds = new Set(offerableOwnItems.map((i) => i.id));
    setOfferedItemIds((prev) => {
      const next = prev.filter((id) => validOfferIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [offerableOwnItems]);

  useEffect(() => {
    const validRequestIds = new Set(requestablePartnerItems.map((i) => i.id));
    setRequestedItemIds((prev) => {
      const next = prev.filter((id) => validRequestIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [requestablePartnerItems]);

  const renderGameSubPage = (gameId: NotoplayGameType) => {
    const availability = evaluateGameAvailability(gameId, config);
    const quota = quotaByGame[gameId];
    const hasQuota = quota.remaining > 0;
    const isArenaLocked = !availability.isOpen || !isSessionStarted;
    const activeDifficulty = selectedDifficultyByGame[gameId] || 'normal';

    return (
      <div className="space-y-4">
        <PlayCoinsCard playCoins={wallet.play_coins} isDark={isDark} />

        {/* Compact Game Header + PLAY Trigger */}
        <div className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-bold uppercase tracking-wide truncate">
                {GAME_PAGE_TITLES[gameId]}
              </h2>
              <span
                aria-label={availability.isOpen ? 'Buka' : 'Tutup'}
                title={availability.isOpen ? 'Buka' : 'Tutup'}
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  availability.isOpen ? 'bg-[#10B981]' : 'bg-[#EAB308]'
                }`}
              />
            </div>
            <span
              className={`text-xs font-semibold tabular-nums shrink-0 ${
                !hasQuota
                  ? 'text-[#C85A32]'
                  : isDark
                  ? 'text-[#A8A8A8]'
                  : 'text-[#6F645A]'
              }`}
            >
              Kuota: {quota.remaining}/{quota.limit}
            </span>
          </div>

          <button
            type="button"
            disabled={isSessionStarted}
            onClick={() => {
              if (isSessionStarted) return;
              playNotoplaySfx('tap', { muted });
              setIsPlayConfirmOpen(true);
            }}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>PLAY</span>
          </button>
        </div>

        {/* Locked / Active Game Arena */}
        <div className={`relative p-4 sm:p-5 rounded-[2px] border overflow-hidden ${surfaceCardClass}`}>
          <div className={isArenaLocked ? 'pointer-events-none select-none opacity-40 blur-[1px]' : ''}>
            {gameId === 'wordie' ? (
              <WordieArena
                key={`wordie-${gameSessionSeq}`}
                isDark={isDark}
                muted={muted}
                currentUserId={currentUserId}
                remainingQuota={quota.remaining}
                difficulty={activeDifficulty}
                locked={isArenaLocked}
                onRequestNewSession={() => {
                  setIsSessionStarted(false);
                  setGameSessionSeq((prev) => prev + 1);
                }}
                onRecordSession={onRecordGameSession}
              />
            ) : gameId === 'memory' ? (
              <MemoryCardArena
                key={`memory-${gameSessionSeq}`}
                isDark={isDark}
                muted={muted}
                currentUserId={currentUserId}
                remainingQuota={quota.remaining}
                difficulty={activeDifficulty}
                locked={isArenaLocked}
                onRequestNewSession={() => {
                  setIsSessionStarted(false);
                  setGameSessionSeq((prev) => prev + 1);
                }}
                onRecordSession={onRecordGameSession}
              />
            ) : gameId === 'math' ? (
              <FastMathArena
                key={`math-${gameSessionSeq}`}
                isDark={isDark}
                muted={muted}
                currentUserId={currentUserId}
                remainingQuota={quota.remaining}
                difficulty={activeDifficulty}
                locked={isArenaLocked}
                autoStart={!isArenaLocked}
                onRequestNewSession={() => {
                  setIsSessionStarted(false);
                  setGameSessionSeq((prev) => prev + 1);
                }}
                onRecordSession={onRecordGameSession}
              />
            ) : (
              <CrosswordArena
                key={`crossword-${gameSessionSeq}`}
                isDark={isDark}
                muted={muted}
                currentUserId={currentUserId}
                remainingQuota={quota.remaining}
                difficulty={activeDifficulty}
                locked={isArenaLocked}
                onRequestNewSession={() => {
                  setIsSessionStarted(false);
                  setGameSessionSeq((prev) => prev + 1);
                }}
                onRecordSession={onRecordGameSession}
              />
            )}
          </div>

          {isArenaLocked && (
            <div
              className={`absolute inset-0 z-10 flex flex-col items-center justify-center p-5 text-center backdrop-blur-[1px] ${
                isDark ? 'bg-black/45' : 'bg-[#FAF7F2]/60'
              }`}
            >
              <div
                className={`max-w-xs w-full p-4 rounded-[2px] border space-y-2 shadow-sm ${
                  isDark
                    ? 'border-[#262626] bg-[#0A0A0A]/95 text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9]/95 text-[#2B241E]'
                }`}
              >
                <div
                  className={`w-10 h-10 mx-auto rounded-[2px] border flex items-center justify-center ${
                    isDark
                      ? 'border-[#262626] bg-[#141414] text-[#C85A32]'
                      : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#C85A32]'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-sm font-bold">
                  {!availability.isOpen
                    ? 'Game Sedang Tutup'
                    : !hasQuota
                    ? `Kuota Harian Habis (0/${quota.limit})`
                    : 'Arena Terkunci'}
                </p>
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  {!availability.isOpen
                    ? 'Game ini sedang ditutup sementara. Tekan PLAY untuk melihat info permainan.'
                    : !hasQuota
                    ? 'Kuota hadiah harian game ini telah terpakai. Reset otomatis pukul 00:00 WIB.'
                    : 'Tekan tombol PLAY di atas dan konfirmasi untuk mulai bermain.'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="font-sans pb-28 overflow-x-hidden w-full max-w-full"
      style={{ touchAction: 'pan-y' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top Sub-Navigation Shell (Dedicated PLAY TRADE Bar or < | Colored Active Page | > Carousel) */}
      <section
        aria-label="Navigasi Halaman Notoplay"
        className={`border-b px-4 sm:px-5 py-3.5 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        {activePage === 'trade' ? (
          <div
            className="w-full rounded-[2px] border px-3.5 py-2.5 flex items-center justify-center gap-2"
            style={{
              backgroundColor: '#C85A32',
              borderColor: '#A84824',
              color: '#FFFFFF',
            }}
          >
            <ArrowLeftRight className="w-4 h-4 shrink-0 text-white" />
            <h1 className="text-base sm:text-lg font-bold tracking-wider uppercase leading-tight truncate text-white">
              PLAY TRADE
            </h1>
          </div>
        ) : (
          /* To Center-Style Left/Right Bar (Title Only, CAPSLOCK) */
          <div className="flex items-stretch gap-0">
            <button
              type="button"
              onClick={handlePrevPage}
              aria-label={
                isFirstPage
                  ? `Lompat ke ${NOTOPLAY_PAGES[NOTOPLAY_PAGES.length - 1].label}`
                  : `Sebelumnya: ${NOTOPLAY_PAGES[safeCarouselIndex - 1].label}`
              }
              title={
                isFirstPage
                  ? `Lompat ke ${NOTOPLAY_PAGES[NOTOPLAY_PAGES.length - 1].label}`
                  : `Ke ${NOTOPLAY_PAGES[safeCarouselIndex - 1].label}`
              }
              className={`w-11 min-h-[46px] shrink-0 rounded-l-[2px] rounded-r-none border border-r-0 flex items-center justify-center transition-colors active:scale-95 cursor-pointer touch-manipulation ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] hover:bg-[#161616]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] hover:bg-[#EFE8DD]'
              }`}
            >
              {isFirstPage ? (
                <ChevronsLeft className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              ) : (
                <ChevronLeft className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              )}
            </button>

            <div
              className="flex-1 min-w-0 rounded-none border px-3.5 py-2.5 flex items-center justify-center transition-colors duration-200"
              style={{
                backgroundColor: currentPageMeta.accent,
                borderColor: currentPageMeta.border,
                color: '#FFFFFF',
              }}
            >
              <h1
                className="text-base sm:text-lg font-bold tracking-wider uppercase leading-tight truncate"
                style={{ color: '#FFFFFF' }}
              >
                {currentPageMeta.label}
              </h1>
            </div>

            <button
              type="button"
              onClick={handleNextPage}
              aria-label={
                isLastPage
                  ? `Lompat ke ${NOTOPLAY_PAGES[0].label}`
                  : `Berikutnya: ${NOTOPLAY_PAGES[safeCarouselIndex + 1].label}`
              }
              title={
                isLastPage
                  ? `Kembali ke ${NOTOPLAY_PAGES[0].label}`
                  : `Ke ${NOTOPLAY_PAGES[safeCarouselIndex + 1].label}`
              }
              className={`w-11 min-h-[46px] shrink-0 rounded-r-[2px] rounded-l-none border border-l-0 flex items-center justify-center transition-colors active:scale-95 cursor-pointer touch-manipulation ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] hover:bg-[#161616]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] hover:bg-[#EFE8DD]'
              }`}
            >
              {isLastPage ? (
                <ChevronsRight className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              ) : (
                <ChevronRight className="w-5 h-5" style={{ color: currentPageMeta.accent }} />
              )}
            </button>
          </div>
        )}
      </section>

      {/* Directional Animated Sub-Page Body */}
      <div
        key={`${activePage}-${animSeq}`}
        className={`px-4 sm:px-5 pt-4 w-full max-w-full ${
          slideDir === 'right' ? 'tocenter-enter-right' : 'tocenter-enter-left'
        }`}
      >
        {/* ===============================================================
            HALAMAN 1: PLAY ACCOUNT
           =============================================================== */}
        {activePage === 'account' && (
          <div className="space-y-3.5">
            {/* 1. Kartu PLAY COINS + Tombol Eksklusif Direct Trade */}
            <PlayCoinsCard
              playCoins={wallet.play_coins}
              isDark={isDark}
              onOpenTrade={() => navigateToPage('trade', 'right')}
              pendingTradeCount={pendingIncomingTradesCount}
            />

            {/* 1B. Kartu DAILY PC (Tepat di Bawah PLAY COINS, Strip Ringkas H1–H7) */}
            <DailyPcClaimCard
              isDark={isDark}
              surfaceCardClass={surfaceCardClass}
              activeDailyDay={activeDailyDay}
              completedCycleDays={completedCycleDays}
              claimedDailyToday={claimedDailyToday}
              claimingDaily={claimingDaily}
              activeDailyRewardPc={activeDailyRewardPc}
              onClaimDailyPc={handleClaimDailyPc}
            />

            {/* 2. Bagian PLAY MEDIA */}
            <section className={`p-4 rounded-[2px] border space-y-2.5 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider">PLAY MEDIA</h2>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMuted((prev) => {
                        const nextMuted = !prev;
                        notomediaAudioManager.setSfxMuted(nextMuted);
                        if (!nextMuted) {
                          playNotoplaySfx('tap', { muted: false });
                        }
                        return nextMuted;
                      });
                    }}
                    aria-label={muted ? 'Aktifkan suara game' : 'Matikan suara game'}
                    title={muted ? 'Aktifkan suara game' : 'Matikan suara game'}
                    className={`min-w-[34px] min-h-[34px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:text-[#2B241E]'
                    }`}
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => void onRefresh()}
                    disabled={loading}
                    aria-label="Segarkan data Notoplay"
                    title="Segarkan data Notoplay"
                    className={`min-w-[34px] min-h-[34px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:text-[#2B241E]'
                    }`}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${loading ? 'animate-spin text-[#C85A32]' : ''}`}
                    />
                  </button>
                </div>
              </div>

              <div
                className={`divide-y border rounded-[2px] ${
                  isDark
                    ? 'divide-[#262626] border-[#262626]'
                    : 'divide-[#EAE2D8] border-[#D9CEBF]'
                }`}
              >
                {NOTOPLAY_GAMES.map((game) => {
                  const availability = evaluateGameAvailability(game.id, config);
                  const quota = quotaByGame[game.id];
                  const gameDisplayTitle = GAME_PAGE_TITLES[game.id];

                  return (
                    <div
                      key={game.id}
                      className="p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-bold uppercase tracking-wide truncate">
                            {gameDisplayTitle}
                          </span>
                          <span
                            aria-label={availability.isOpen ? 'Buka' : 'Tutup'}
                            title={availability.isOpen ? 'Buka' : 'Tutup'}
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              availability.isOpen ? 'bg-[#10B981]' : 'bg-[#EAB308]'
                            }`}
                          />
                        </div>
                        <p
                          className={`text-xs tabular-nums ${
                            isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                          }`}
                        >
                          Kuota: {quota.remaining}/{quota.limit}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigateToPage(game.id, 'right')}
                        aria-label={`Buka ${gameDisplayTitle}`}
                        title={`Buka ${gameDisplayTitle}`}
                        className={`shrink-0 min-w-[40px] min-h-[40px] px-2.5 py-1.5 rounded-[2px] border inline-flex items-center justify-center cursor-pointer transition-colors touch-manipulation ${
                          availability.isOpen
                            ? 'border-[#C85A32] bg-[#C85A32] hover:bg-[#B24E29] text-white'
                            : isDark
                            ? 'border-[#262626] bg-[#141414] text-[#A8A8A8] hover:text-[#F5F5F5]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44] hover:text-[#2B241E]'
                        }`}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Bagian PLAY KPI */}
            <section className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wider">PLAY KPI</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className={`p-3 rounded-[2px] border space-y-1 ${surfaceCardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                      }`}
                    >
                      Total Sesi
                    </span>
                    <Gamepad2 className="w-4 h-4 text-[#C85A32]" />
                  </div>
                  <p className="text-2xl font-bold tabular-nums">{totalPlayed}</p>
                  <p className={`text-[11px] tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                    Wordie {stats.wordie_played} · Memory {stats.memory_played} · Math{' '}
                    {stats.math_played} · TTS {stats.crossword_played}
                  </p>
                </div>

                <div className={`p-3 rounded-[2px] border space-y-1 ${surfaceCardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                      }`}
                    >
                      Menang &amp; Rekor
                    </span>
                    <Trophy className="w-4 h-4 text-[#D97706]" />
                  </div>
                  <p className="text-2xl font-bold tabular-nums">{winRatePct}%</p>
                  <p className={`text-[11px] tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                    {totalWon} menang · Skor Math: {stats.math_high_score}
                    {stats.memory_best_moves !== null
                      ? ` · Memory: ${stats.memory_best_moves} lkh`
                      : ''}
                    {stats.crossword_best_time_sec !== null
                      ? ` · TTS: ${stats.crossword_best_time_sec}d`
                      : ''}
                  </p>
                </div>

                <div className={`p-3 rounded-[2px] border space-y-1 ${surfaceCardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                      }`}
                    >
                      Koleksi Gachapon
                    </span>
                    <Package className="w-4 h-4 text-[#059669]" />
                  </div>
                  <p className="text-2xl font-bold tabular-nums">{collectionPct}%</p>
                  <p className={`text-[11px] tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                    {unlockedCount} / {totalCatalogCount} item · {stats.gacha_spins} putaran
                  </p>
                </div>
              </div>
            </section>

            {/* 4. Bagian PLAY COLLECTION (Dropdown Kategori & Nama di Atas, Rarity di Bawah) */}
            <NotoplayWardrobeTab
              isDark={isDark}
              surfaceCardClass={surfaceCardClass}
              unlockedCount={unlockedCount}
              totalCatalogCount={totalCatalogCount}
              collectionFilter={collectionFilter}
              onChangeFilter={setCollectionFilter}
              filteredCatalogItems={filteredCatalogItems}
              unlockedItems={wallet.unlocked_items}
              getEquippedIdForCategory={getEquippedIdForCategory}
              onToggleEquip={handleToggleEquip}
            />
          </div>
        )}

        {/* ===============================================================
            HALAMAN 2: GACHAPON (DEFAULT SUB-PAGE)
           =============================================================== */}
        {activePage === 'gachapon' && (
          <NotoplayGachaTab
            isDark={isDark}
            surfaceCardClass={surfaceCardClass}
            wallet={wallet}
            config={config}
            muted={muted}
            unlockedCount={unlockedCount}
            totalCatalogCount={totalCatalogCount}
            gachaAnimating={gachaAnimating}
            spinningGacha={spinningGacha}
            spinningButtonCount={spinningButtonCount}
            gachaResults={gachaResults}
            gachaResultsRef={gachaResultsRef}
            onOpenCollectionModal={() => setIsCollectionModalOpen(true)}
            onSpin={handleSpin}
            onClearResults={() => setGachaResults(null)}
            onNavigateToAccount={() => navigateToPage('account', 'left')}
            getEquippedIdForCategory={getEquippedIdForCategory}
            onToggleEquip={handleToggleEquip}
          />
        )}

        {/* ===============================================================
            HALAMAN 3, 4, 5, 6: WORDIE | MEMORY CARDS | QUICK MATH | TEKA-TEKI SILANG
           =============================================================== */}
        {(activePage === 'wordie' ||
          activePage === 'memory' ||
          activePage === 'math' ||
          activePage === 'crossword') &&
          renderGameSubPage(activePage)}

        {/* ===============================================================
            HALAMAN 6: ADVENT CALENDAR (14–25 DESEMBER 2026 WIB)
           =============================================================== */}
        {activePage === 'advent' && (
          <NotoplayAdventModal
            isDark={isDark}
            surfaceCardClass={surfaceCardClass}
            playCoins={wallet.play_coins}
            adventClaimedDays={wallet.advent_claimed_days}
            wibDateToday={wibDateToday}
            claimingAdventDay={claimingAdventDay}
            onClaimAdventDay={handleClaimAdventDay}
          />
        )}

        {/* ===============================================================
            HALAMAN EKSKLUSIF: PLAY TRADE (HANYA DARI KARTU PLAY COINS)
           =============================================================== */}
        {activePage === 'trade' && (
          <NotoplayTradeTab
            isDark={isDark}
            surfaceCardClass={surfaceCardClass}
            currentUserId={currentUserId}
            loading={loading}
            tradeTab={tradeTab}
            pendingIncomingTradesCount={pendingIncomingTradesCount}
            partnerSearchQuery={partnerSearchQuery}
            selectedPartnerId={selectedPartnerId}
            tradePartnerCandidates={tradePartnerCandidates}
            cosmeticsByUserId={cosmeticsByUserId}
            selectedPartnerProfile={selectedPartnerProfile}
            requestablePartnerItems={requestablePartnerItems}
            offerableOwnItems={offerableOwnItems}
            offeredItemIds={offeredItemIds}
            requestedItemIds={requestedItemIds}
            lockedOutgoingItemSet={lockedOutgoingItemSet}
            availableTradeCoins={availableTradeCoins}
            offeredCoinsInput={offeredCoinsInput}
            submittingTrade={submittingTrade}
            respondingTradeId={respondingTradeId}
            pendingIncomingTrades={pendingIncomingTrades}
            pendingOutgoingTrades={pendingOutgoingTrades}
            completedTradeHistory={completedTradeHistory}
            profileByUserId={profileByUserId}
            onSetTradeTab={setTradeTab}
            onRefresh={onRefresh}
            onSetPartnerSearchQuery={setPartnerSearchQuery}
            onSelectPartner={(memberId) => {
              const isChanged = selectedPartnerId !== memberId;
              setSelectedPartnerId(memberId);
              setOfferedItemIds([]);
              setRequestedItemIds([]);
              if (isChanged) {
                void onRefreshRef.current();
              }
            }}
            onToggleRequestedItem={toggleRequestedItem}
            onToggleOfferedItem={toggleOfferedItem}
            onSetOfferedCoinsInput={setOfferedCoinsInput}
            onSubmitTradeOffer={handleSubmitTradeOffer}
            onTradeAction={handleTradeAction}
            onBackToAccount={() => navigateToPage('account', 'left')}
          />
        )}
      </div>

      {/* Modal Konfirmasi PLAY Sebelum Membuka Arena Game */}
      {(activePage === 'wordie' ||
        activePage === 'memory' ||
        activePage === 'math' ||
        activePage === 'crossword') && (() => {
        const confirmGameId: NotoplayGameType = activePage;
        const confirmAvailability = evaluateGameAvailability(confirmGameId, config);
        const confirmQuota = quotaByGame[confirmGameId];
        const hasQuota = confirmQuota.remaining > 0;
        const canStartGame = confirmAvailability.isOpen && hasQuota;
        const selectedDiff = selectedDifficultyByGame[confirmGameId] || 'normal';
        const diffMeta = NOTOPLAY_DIFFICULTY_META[selectedDiff];

        const ruleText =
          confirmGameId === 'wordie'
            ? diffMeta.wordie.ruleSummary
            : confirmGameId === 'memory'
            ? diffMeta.memory.ruleSummary
            : confirmGameId === 'math'
            ? diffMeta.math.ruleSummary
            : diffMeta.crossword.ruleSummary;

        const specBadges =
          confirmGameId === 'wordie'
            ? [
                `Waktu ${diffMeta.wordie.durationSec}d`,
                `${diffMeta.wordie.maxAttempts} Baris`,
                diffMeta.wordie.hardMode ? 'Hard Mode Aktif' : 'Mode Standar',
              ]
            : confirmGameId === 'memory'
            ? [
                `Grid ${diffMeta.memory.gridLabel} (${diffMeta.memory.pairs} Pasang)`,
                diffMeta.memory.durationSec ? `Waktu ${diffMeta.memory.durationSec}d` : 'Tanpa Timer',
                diffMeta.memory.flipDelayMs <= 450 ? 'Tutup Cepat 400ms' : 'Tutup Standar',
              ]
            : confirmGameId === 'math'
            ? [
                `Waktu ${diffMeta.math.durationSec}d`,
                `Target ${diffMeta.math.winTargetScore} Poin`,
                `Maks ${diffMeta.math.maxWrong}× Salah`,
              ]
            : [
                `Grid ${diffMeta.crossword.size}×${diffMeta.crossword.size}`,
                `Waktu ${diffMeta.crossword.durationSec}d`,
                diffMeta.crossword.clueStyleLabel,
                diffMeta.crossword.maxHints > 0
                  ? `Cek Bebas · ${diffMeta.crossword.maxHints}× Huruf`
                  : diffMeta.crossword.maxWordChecks === 2
                  ? 'Cek Kata Maks 2×'
                  : 'Cek Kata Nonaktif',
              ];

        return (
          <AdaptiveModalShell
            isOpen={isPlayConfirmOpen}
            onClose={() => setIsPlayConfirmOpen(false)}
            title={GAME_PAGE_TITLES[confirmGameId]}
            subtitle="Konfirmasi Mulai Permainan"
            icon={<Gamepad2 className="w-5 h-5 text-[#C85A32]" />}
            maxWidthClass="md:max-w-md"
            forceDark={isDark}
            footer={
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playNotoplaySfx('tap', { muted });
                    setIsPlayConfirmOpen(false);
                  }}
                  className={`shrink-0 min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-semibold cursor-pointer transition-colors ${
                    isDark
                      ? 'border-[#262626] bg-[#1A1A1A] text-[#F5F5F5] hover:bg-[#222222]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:bg-[#EFE8DD]'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={!canStartGame}
                  onClick={() => {
                    if (!canStartGame) return;
                    playNotoplaySfx('tap', { muted });
                    setIsPlayConfirmOpen(false);
                    setIsSessionStarted(true);
                  }}
                  className={`flex-1 min-h-[44px] px-4 py-2 rounded-[2px] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    canStartGame
                      ? 'bg-[#C85A32] hover:bg-[#B24E29] cursor-pointer'
                      : 'bg-[#78716C] opacity-70 cursor-not-allowed'
                  }`}
                >
                  {canStartGame ? (
                    <>
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      <span>Mulai Main</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {!confirmAvailability.isOpen
                          ? 'Sedang Tutup'
                          : 'Kuota Habis (Reset 00:00 WIB)'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            }
          >
            <div className="space-y-3.5">
              {/* DIFFICULTY */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C85A32]">
                  DIFFICULTY
                </p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="DIFFICULTY">
                  {NOTOPLAY_DIFFICULTY_ORDER.map((diffId) => {
                    const opt = NOTOPLAY_DIFFICULTY_META[diffId];
                    const isActive = selectedDiff === diffId;
                    return (
                      <button
                        key={diffId}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => {
                          playNotoplaySfx('tap', { muted });
                          setSelectedDifficultyByGame((prev) => ({
                            ...prev,
                            [confirmGameId]: diffId,
                          }));
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-[2px] border flex items-center justify-center text-center transition-colors cursor-pointer touch-manipulation ${
                          isActive
                            ? 'border-[#C85A32] bg-[#C85A32] text-white'
                            : isDark
                            ? 'border-[#262626] bg-[#161616] text-[#E5E5E5] hover:border-[#C85A32]/60'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]/60'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-bold leading-tight">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Aturan & Risiko Level Terpilih */}
              <div
                className={`p-3.5 rounded-[2px] border space-y-2 ${
                  isDark ? 'border-[#262626] bg-[#161616]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#C85A32]">
                    Aturan &amp; Risiko ({diffMeta.label})
                  </p>
                </div>
                <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-[#E5E5E5]' : 'text-[#2B241E]'}`}>
                  {ruleText}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {specBadges.map((spec) => (
                    <span
                      key={spec}
                      className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-semibold tabular-nums ${
                        isDark
                          ? 'border-[#333333] bg-[#0F0F0F] text-[#D4D4D4]'
                          : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#594E44]'
                      }`}
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              </div>

              {/* Tabel Rincian Potensi Hadiah Play Coins */}
              <div
                className={`p-3.5 rounded-[2px] border space-y-2 ${
                  hasQuota
                    ? isDark
                      ? 'border-emerald-800/80 bg-emerald-950/30 text-emerald-200'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : isDark
                    ? 'border-[#262626] bg-[#161616] text-[#A8A8A8]'
                    : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#594E44]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                    <Coins className="w-4 h-4 text-[#C85A32]" />
                    <span>HADIAH PLAY COINS</span>
                  </span>
                  <span className="text-xs font-bold tabular-nums">
                    {hasQuota
                      ? `Kuota: ${confirmQuota.remaining}/${confirmQuota.limit}`
                      : `Kuota: 0/${confirmQuota.limit} · Habis`}
                  </span>
                </div>

                {!hasQuota && (
                  <p
                    className={`text-xs font-medium leading-relaxed px-2.5 py-2 rounded-[2px] border ${
                      isDark
                        ? 'border-amber-800/70 bg-amber-950/35 text-amber-200'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
                    }`}
                  >
                    Kuota harian (0/{confirmQuota.limit}) telah habis — permainan dikunci hingga reset otomatis pukul 00:00 WIB.
                  </p>
                )}

                <table className="w-full text-xs sm:text-sm border-collapse">
                  <tbody
                    className={`divide-y ${
                      hasQuota
                        ? isDark
                          ? 'divide-emerald-800/60'
                          : 'divide-emerald-200'
                        : isDark
                        ? 'divide-[#262626]'
                        : 'divide-[#D9CEBF]'
                    }`}
                  >
                    <tr>
                      <td className="py-2 font-bold">Total PCs</td>
                      <td className="py-2 text-right font-bold tabular-nums">
                        Hingga +{diffMeta.totalMaxPc} PC
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2">Finish PCs</td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        +{diffMeta.basePc} PC
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2">Win PCs</td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        +{diffMeta.winPc} PC
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2">Bonus PCs</td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        Hingga +{diffMeta.maxBonusPc} PC
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </AdaptiveModalShell>
        );
      })()}

      {/* Modal Play Collection Langsung di Halaman Gachapon */}
      <NotoplayCollectionModal
        isOpen={isCollectionModalOpen}
        onClose={() => setIsCollectionModalOpen(false)}
        isDark={isDark}
        unlockedCount={unlockedCount}
        totalCatalogCount={totalCatalogCount}
        collectionFilter={collectionFilter}
        onChangeFilter={setCollectionFilter}
        filteredCatalogItems={filteredCatalogItems}
        unlockedItems={wallet.unlocked_items}
        getEquippedIdForCategory={getEquippedIdForCategory}
        onToggleEquip={handleToggleEquip}
      />
    </div>
  );
};
