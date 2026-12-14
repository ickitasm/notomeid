/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Coins,
  Gamepad2,
  Gift,
  Lock,
  Package,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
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
  ADVENT_CALENDAR_DAYS,
  ADVENT_CATCHUP_COST_PC,
  DAILY_PC_REWARDS,
  GachaPullResultItem,
  NOTOPLAY_DIFFICULTY_META,
  NOTOPLAY_DIFFICULTY_ORDER,
  NOTOPLAY_GAMES,
  NOTOPLAY_RARITY_META,
  NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE,
  NOTOPLAY_ZONK_META,
  evaluateGameAvailability,
  getNotoplayItemById,
  getVisibleCollectionItems,
  getWibYesterdayDateString,
  playNotoplaySound,
} from '../../lib/notoplayCatalog';
import { getNoteBackgroundOption } from '../../lib/notomediaContent';
import {
  ClaimAdventDayOutcome,
  ClaimDailyPcOutcome,
  NotoplayGameQuota,
  RecordGameSessionOutcome,
  SpinGachaOutcome,
} from '../../hooks/useNotoplay';
import { FastMathArena, MemoryCardArena, WordieArena } from './NotoplayGames';
import {
  NotoplayAvatarFrame,
  NotoplayMiniBadge,
  NotoplayVirtualPet,
} from './NotoplayCosmetics';
import { InfoHint } from '../Common/InfoHint';
import { AdaptiveModalShell } from '../Common/AdaptiveModalShell';

export type NotoplayPageId =
  | 'account'
  | 'gachapon'
  | 'wordie'
  | 'memory'
  | 'math'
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
};

const COLLECTION_FILTERS: {
  id: 'all' | NotoplayItemCategory;
  label: string;
}[] = [
  { id: 'all', label: 'Semua' },
  { id: 'frame', label: 'Ava Frame' },
  { id: 'note_theme', label: 'Note Pallete' },
  { id: 'mini_badge', label: 'Stickon-Name' },
  { id: 'pet', label: 'Virtual Pet' },
];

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
    if (activePage === 'wordie' || activePage === 'memory' || activePage === 'math') {
      const avail = evaluateGameAvailability(activePage, config);
      if (!avail.isOpen) {
        setIsSessionStarted(false);
        setIsPlayConfirmOpen(false);
      }
    }
  }, [activePage, config]);

  const navigateToPage = (targetId: NotoplayPageId, explicitDirection?: 'left' | 'right') => {
    if (targetId === activePage) return;
    const targetIdx = NOTOPLAY_PAGES.findIndex((p) => p.id === targetId);
    const direction =
      explicitDirection ??
      (targetIdx >= 0 && currentIndex >= 0 && targetIdx < currentIndex ? 'left' : 'right');
    playNotoplaySound('tap', muted);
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
    playNotoplaySound('gacha', muted);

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

        const hasRareOrBetter = outcome.pulls.some(
          (p) => !p.isZonk && p.item && (p.item.rarity === 'rare' || p.item.rarity === 'very_rare')
        );
        const allZonk = outcome.pulls.every((p) => p.isZonk);
        playNotoplaySound(hasRareOrBetter ? 'rare' : allZonk ? 'lose' : 'win', muted);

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
      playNotoplaySound('tap', muted);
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
      playNotoplaySound('win', muted);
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
        playNotoplaySound(outcome.isDuplicateRefund ? 'win' : 'rare', muted);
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
        playNotoplaySound('win', muted);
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
      playNotoplaySound('gacha', muted);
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
        playNotoplaySound('rare', muted);
        onShowToast('success', 'Direct Trade selesai! Item & Play Coins telah bertukar.');
      } else if (action === 'decline') {
        playNotoplaySound('tap', muted);
        onShowToast('info', 'Penawaran trade ditolak.');
      } else {
        playNotoplaySound('tap', muted);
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
  const totalPlayed = stats.wordie_played + stats.memory_played + stats.math_played;
  const totalWon = stats.wordie_won + stats.memory_won + stats.math_won;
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

  const filteredCatalogItems = getVisibleCollectionItems(
    wallet.unlocked_items,
    collectionFilter
  )
    .slice()
    .sort((a, b) => {
      const aOwned = wallet.unlocked_items.includes(a.id) ? 1 : 0;
      const bOwned = wallet.unlocked_items.includes(b.id) ? 1 : 0;
      return bOwned - aOwned;
    });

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
    const isPractice = quota.remaining <= 0;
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
                isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
              }`}
            >
              Kuota: {quota.remaining}/{quota.limit}
            </span>
          </div>

          <button
            type="button"
            disabled={!availability.isOpen || isSessionStarted}
            onClick={() => {
              if (!availability.isOpen || isSessionStarted) return;
              playNotoplaySound('tap', muted);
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
                isPractice={isPractice}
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
                isPractice={isPractice}
                difficulty={activeDifficulty}
                locked={isArenaLocked}
                onRequestNewSession={() => {
                  setIsSessionStarted(false);
                  setGameSessionSeq((prev) => prev + 1);
                }}
                onRecordSession={onRecordGameSession}
              />
            ) : (
              <FastMathArena
                key={`math-${gameSessionSeq}`}
                isDark={isDark}
                muted={muted}
                isPractice={isPractice}
                difficulty={activeDifficulty}
                locked={isArenaLocked}
                autoStart={!isArenaLocked}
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
                  {availability.isOpen ? 'Arena Terkunci' : 'Game Sedang Tutup'}
                </p>
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  {availability.isOpen
                    ? 'Tekan tombol PLAY di atas dan konfirmasi untuk mulai bermain.'
                    : 'Game ini sedang ditutup sementara.'}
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
            <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <h2 className="text-sm font-bold uppercase tracking-wider truncate">
                    DAILY PC
                  </h2>
                </div>
                <span
                  className={`text-xs font-semibold tabular-nums shrink-0 ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                  }`}
                >
                  Hari {activeDailyDay}/7
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="list" aria-label="Progres 7 Hari Daily PC">
                {DAILY_PC_REWARDS.map((rewardAmount, idx) => {
                  const dayNum = idx + 1;
                  const isActiveDay = dayNum === activeDailyDay;
                  const isPastClaimed = dayNum <= completedCycleDays && !isActiveDay;

                  return (
                    <div
                      key={dayNum}
                      role="listitem"
                      aria-current={isActiveDay ? 'step' : undefined}
                      className={`py-1.5 px-0.5 rounded-[2px] border text-center tabular-nums transition-colors ${
                        isActiveDay
                          ? claimedDailyToday
                            ? isDark
                              ? 'border-emerald-600 bg-emerald-950/50 text-emerald-300 ring-1 ring-emerald-500/40'
                              : 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/35'
                            : isDark
                            ? 'border-[#C85A32] bg-[#C85A32]/20 text-[#FDBA74] ring-1 ring-[#C85A32]/50'
                            : 'border-[#C85A32] bg-[#C85A32]/12 text-[#A84824] ring-1 ring-[#C85A32]/40'
                          : isPastClaimed
                          ? isDark
                            ? 'border-emerald-800/60 bg-emerald-950/25 text-emerald-400/85'
                            : 'border-emerald-300 bg-emerald-50/70 text-emerald-700'
                          : isDark
                          ? 'border-[#262626] bg-[#121212] text-[#737373]'
                          : 'border-[#EAE2D8] bg-[#FAF7F2] text-[#8F8275]'
                      }`}
                    >
                      <p className="text-[10px] font-bold leading-none">H{dayNum}</p>
                      <p className="text-[11px] font-extrabold leading-tight mt-1">
                        +{rewardAmount}
                      </p>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={claimedDailyToday || claimingDaily}
                onClick={() => void handleClaimDailyPc()}
                className={`w-full min-h-[42px] px-4 py-2 rounded-[2px] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors touch-manipulation ${
                  claimedDailyToday
                    ? isDark
                      ? 'border border-[#262626] bg-[#141414] text-[#A8A8A8] cursor-default'
                      : 'border border-[#D9CEBF] bg-[#F2ECE3] text-[#6F645A] cursor-default'
                    : 'bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white cursor-pointer'
                }`}
              >
                {claimedDailyToday ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>Sudah Diklaim · Reset 00:00 WIB</span>
                  </>
                ) : (
                  <>
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>
                      {claimingDaily ? 'Mengklaim...' : `Klaim +${activeDailyRewardPc} PC`}
                    </span>
                  </>
                )}
              </button>
            </section>

            {/* 2. Bagian PLAY MEDIA */}
            <section className={`p-4 rounded-[2px] border space-y-2.5 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider">PLAY MEDIA</h2>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMuted((prev) => !prev)}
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
                    {stats.math_played}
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
            <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0">
                  <h2 className="text-sm font-bold uppercase tracking-wider shrink-0">
                    PLAY COLLECTION
                  </h2>
                  <span
                    className={`text-xs font-semibold tabular-nums truncate ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                    }`}
                  >
                    {unlockedCount}/{totalCatalogCount}
                  </span>
                </div>

                <select
                  aria-label="Filter Kategori Koleksi"
                  value={collectionFilter}
                  onChange={(e) =>
                    setCollectionFilter(e.target.value as 'all' | NotoplayItemCategory)
                  }
                  className={`min-h-[36px] px-2.5 py-1 rounded-[2px] border text-xs font-semibold focus:outline-hidden focus:border-[#C85A32] cursor-pointer ${
                    isDark
                      ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                  }`}
                >
                  {COLLECTION_FILTERS.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {collectionFilter === 'note_theme' && (
                <p
                  className={`text-xs px-3 py-2 rounded-[2px] border ${
                    isDark
                      ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44]'
                  }`}
                >
                  Note Pallete yang sudah terbuka otomatis tersedia di pembuat postingan
                  Catatan Notomedia.
                </p>
              )}

              {/* Direct Item List (Visual Preview, Name Top / Rarity Bottom, Pasang/Lepas Only) */}
              <div className="space-y-2">
                {filteredCatalogItems.map((item) => {
                  const owned = wallet.unlocked_items.includes(item.id);
                  const equipped = getEquippedIdForCategory(item.category) === item.id;
                  const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                        owned
                          ? isDark
                            ? 'border-[#262626] bg-[#121212]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2]'
                          : isDark
                          ? 'border-[#1E1E1E] bg-[#0D0D0D] opacity-60'
                          : 'border-[#EAE2D8] bg-[#F6F1EA] opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ItemMiniPreview item={item} isDark={isDark} />
                        <div className="min-w-0 flex flex-col">
                          <span className="text-sm font-bold truncate">{item.name}</span>
                          <span
                            className={`text-[11px] font-bold leading-tight mt-0.5 ${
                              isDark ? 'opacity-90' : ''
                            }`}
                            style={{ color: rarityMeta.colorHex }}
                          >
                            {rarityMeta.label}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {!owned ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold opacity-80 px-2">
                            <Lock className="w-3.5 h-3.5" />
                            <span>Terkunci</span>
                          </span>
                        ) : equipped ? (
                          <button
                            type="button"
                            onClick={() => void handleToggleEquip(item)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              isDark
                                ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#F5F5F5]'
                                : 'border-[#C85A32] bg-[#FAF7F2] text-[#C85A32]'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Lepas</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleEquip(item)}
                            className="min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
                          >
                            Pasang
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ===============================================================
            HALAMAN 2: GACHAPON (DEFAULT SUB-PAGE)
           =============================================================== */}
        {activePage === 'gachapon' && (
          <div className="space-y-4">
            <PlayCoinsCard playCoins={wallet.play_coins} isDark={isDark} />

            {/* Compact Top Control Bar: InfoHint (Left) + Full-Width Play Collection Modal Button (Right) */}
            <div className="relative flex items-center gap-2.5">
              <div className="shrink-0">
                <InfoHint
                  accentColor="#C85A32"
                  title="Tentang Gachapon"
                  ariaLabel="Tentang Gachapon"
                  fullWidthMobile
                  text="Gunakan Play Coins (PC) dari bermain game harian untuk memutar kapsul Gachapon. Dapatkan Ava Frame, Note Pallete, Stickon-Name, dan Virtual Pet—item duplikat otomatis ditukar menjadi +10 PC."
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  playNotoplaySound('tap', muted);
                  setIsCollectionModalOpen(true);
                }}
                className={`flex-1 min-h-[42px] px-3.5 py-2 rounded-[2px] border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${
                  isDark
                    ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32]'
                }`}
              >
                <Package className="w-4 h-4 text-[#C85A32] shrink-0" />
                <span>
                  Play Collection ({unlockedCount}/{totalCatalogCount})
                </span>
              </button>
            </div>

            {/* Main Gachapon Machine Showcase & Controls */}
            <div className={`p-4 sm:p-6 rounded-[2px] border space-y-6 ${surfaceCardClass}`}>
              {/* Centered Classic Gashapon Machine (Notomee Terracotta, Cream & Metallic) */}
              <div className="flex flex-col items-center justify-center">
                <div className="relative w-64 sm:w-72 flex flex-col items-center select-none">
                  <svg
                    viewBox="0 0 260 310"
                    fill="none"
                    className={`w-64 sm:w-72 h-auto ${
                      gachaAnimating ? 'gacha-machine-shake' : ''
                    }`}
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="gachaBodyGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#A84824" />
                        <stop offset="22%" stopColor="#D6673E" />
                        <stop offset="68%" stopColor="#C85A32" />
                        <stop offset="100%" stopColor="#8F3819" />
                      </linearGradient>
                      <linearGradient id="gachaCreamGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={isDark ? '#241F1A' : '#FFFDF9'} />
                        <stop offset="55%" stopColor={isDark ? '#1B1713' : '#FAF3E8'} />
                        <stop offset="100%" stopColor={isDark ? '#14110E' : '#EDE2D3'} />
                      </linearGradient>
                      <linearGradient id="gachaMetalGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#9C7A54" />
                        <stop offset="30%" stopColor="#E6CEAE" />
                        <stop offset="65%" stopColor="#C6A278" />
                        <stop offset="100%" stopColor="#7C5E3E" />
                      </linearGradient>
                      <linearGradient id="gachaGlassGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop
                          offset="0%"
                          stopColor={isDark ? '#232830' : '#FFFFFF'}
                          stopOpacity={isDark ? '0.88' : '0.96'}
                        />
                        <stop
                          offset="60%"
                          stopColor={isDark ? '#15181E' : '#F6EFE6'}
                          stopOpacity={isDark ? '0.92' : '0.9'}
                        />
                        <stop
                          offset="100%"
                          stopColor={isDark ? '#0D1015' : '#EADDCF'}
                          stopOpacity="0.96"
                        />
                      </linearGradient>
                      <clipPath id="gachaChamberClip">
                        <rect x="46" y="37" width="168" height="121" rx="5" />
                      </clipPath>
                    </defs>

                    {/* Soft Floor Shadow */}
                    <ellipse
                      cx="130"
                      cy="298"
                      rx="88"
                      ry="8"
                      fill={isDark ? '#000000' : '#4E4339'}
                      opacity={isDark ? '0.55' : '0.16'}
                    />

                    {/* Machine Feet */}
                    <rect x="58" y="283" width="28" height="11" rx="3" fill="#4A2D1F" />
                    <rect x="174" y="283" width="28" height="11" rx="3" fill="#4A2D1F" />

                    {/* Classic Top Terracotta Lid & Cream Emblem Plate */}
                    <rect
                      x="38"
                      y="17"
                      width="184"
                      height="15"
                      rx="4"
                      fill="url(#gachaBodyGrad)"
                      stroke="#5C2612"
                      strokeWidth="2.2"
                    />
                    <rect
                      x="92"
                      y="20.5"
                      width="76"
                      height="8"
                      rx="2"
                      fill="url(#gachaCreamGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.2"
                    />
                    <rect x="104" y="23.5" width="52" height="2" rx="1" fill="#C85A32" opacity="0.8" />
                    <circle cx="50" cy="24.5" r="2" fill="url(#gachaMetalGrad)" stroke="#5C3A24" strokeWidth="1" />
                    <circle cx="210" cy="24.5" r="2" fill="url(#gachaMetalGrad)" stroke="#5C3A24" strokeWidth="1" />

                    {/* Upper Metallic Rim Collar */}
                    <rect
                      x="42"
                      y="31"
                      width="176"
                      height="7"
                      rx="2"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.6"
                    />

                    {/* Square Transparent Glass Display Chamber */}
                    <rect
                      x="46"
                      y="37"
                      width="168"
                      height="121"
                      rx="5"
                      fill="url(#gachaGlassGrad)"
                      stroke="#5C3A24"
                      strokeWidth="2.2"
                    />

                    {/* Chamber Interior: Capsules + Wavy Partitioned Base Tray */}
                    <g clipPath="url(#gachaChamberClip)">
                      {/* Back-row subtle cabinet depth wall */}
                      <rect
                        x="46"
                        y="37"
                        width="168"
                        height="121"
                        fill={isDark ? '#12151B' : '#EFE5D8'}
                        opacity="0.32"
                      />

                      {/* 1. Top-Left Capsule (Sapphire) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-2' : ''}
                        style={{ transformOrigin: '78px 66px' }}
                      >
                        <circle cx="78" cy="66" r="15.5" fill="#FFFDF9" fillOpacity="0.93" stroke="#1E3A8A" strokeWidth="1.6" />
                        <path d="M62.5 66 A15.5 15.5 0 0 0 93.5 66 Z" fill="#3B82F6" />
                        <line x1="62.5" y1="66" x2="93.5" y2="66" stroke="#1E3A8A" strokeWidth="1.6" />
                        <path d="M68 58 A9 9 0 0 1 78 53" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 2. Top-Center Capsule (Rose) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-3' : ''}
                        style={{ transformOrigin: '130px 62px' }}
                      >
                        <circle cx="130" cy="62" r="16" fill="#FFFDF9" fillOpacity="0.93" stroke="#831843" strokeWidth="1.6" />
                        <path d="M114 62 A16 16 0 0 0 146 62 Z" fill="#EC4899" />
                        <line x1="114" y1="62" x2="146" y2="62" stroke="#831843" strokeWidth="1.6" />
                        <path d="M120 54 A9 9 0 0 1 130 49" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 3. Top-Right Capsule (Amber) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-1' : ''}
                        style={{ transformOrigin: '182px 67px' }}
                      >
                        <circle cx="182" cy="67" r="15.5" fill="#FFFDF9" fillOpacity="0.93" stroke="#78350F" strokeWidth="1.6" />
                        <path d="M166.5 67 A15.5 15.5 0 0 0 197.5 67 Z" fill="#F59E0B" />
                        <line x1="166.5" y1="67" x2="197.5" y2="67" stroke="#78350F" strokeWidth="1.6" />
                        <path d="M172 59 A9 9 0 0 1 182 54" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 4. Mid-Left Capsule (Emerald) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-1' : ''}
                        style={{ transformOrigin: '103px 93px' }}
                      >
                        <circle cx="103" cy="93" r="17" fill="#FFFDF9" fillOpacity="0.94" stroke="#065F46" strokeWidth="1.7" />
                        <path d="M86 93 A17 17 0 0 0 120 93 Z" fill="#10B981" />
                        <line x1="86" y1="93" x2="120" y2="93" stroke="#065F46" strokeWidth="1.7" />
                        <path d="M92 84 A10 10 0 0 1 103 79" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 5. Mid-Right Capsule (Terracotta) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-2' : ''}
                        style={{ transformOrigin: '158px 92px' }}
                      >
                        <circle cx="158" cy="92" r="17" fill="#FFFDF9" fillOpacity="0.94" stroke="#7C2D12" strokeWidth="1.7" />
                        <path d="M141 92 A17 17 0 0 0 175 92 Z" fill="#E05A38" />
                        <line x1="141" y1="92" x2="175" y2="92" stroke="#7C2D12" strokeWidth="1.7" />
                        <path d="M147 83 A10 10 0 0 1 158 78" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 6. Bottom-Left Capsule (Slate) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-3' : ''}
                        style={{ transformOrigin: '73px 120px' }}
                      >
                        <circle cx="73" cy="120" r="17.5" fill="#FFFDF9" fillOpacity="0.94" stroke="#334155" strokeWidth="1.8" />
                        <path d="M55.5 120 A17.5 17.5 0 0 0 90.5 120 Z" fill="#64748B" />
                        <line x1="55.5" y1="120" x2="90.5" y2="120" stroke="#334155" strokeWidth="1.8" />
                        <path d="M62 110 A10 10 0 0 1 73 105" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 7. Bottom-Center Capsule (Gold) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-1' : ''}
                        style={{ transformOrigin: '130px 119px' }}
                      >
                        <circle cx="130" cy="119" r="18" fill="#FFFDF9" fillOpacity="0.95" stroke="#78350F" strokeWidth="1.8" />
                        <path d="M112 119 A18 18 0 0 0 148 119 Z" fill="#FBBF24" />
                        <line x1="112" y1="119" x2="148" y2="119" stroke="#78350F" strokeWidth="1.8" />
                        <path d="M119 109 A11 11 0 0 1 130 104" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* 8. Bottom-Right Capsule (Indigo) */}
                      <g
                        className={gachaAnimating ? 'gacha-capsule-hop-2' : ''}
                        style={{ transformOrigin: '187px 120px' }}
                      >
                        <circle cx="187" cy="120" r="17.5" fill="#FFFDF9" fillOpacity="0.94" stroke="#312E81" strokeWidth="1.8" />
                        <path d="M169.5 120 A17.5 17.5 0 0 0 204.5 120 Z" fill="#6366F1" />
                        <line x1="169.5" y1="120" x2="204.5" y2="120" stroke="#312E81" strokeWidth="1.8" />
                        <path d="M176 110 A10 10 0 0 1 187 105" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                      </g>

                      {/* Wavy / Partitioned Dispensing Tray at Base of Display Box */}
                      <path
                        d="M46 138 Q67 128 88 138 T130 138 T172 138 T214 138 L214 158 L46 158 Z"
                        fill="url(#gachaCreamGrad)"
                        stroke="#9C7A54"
                        strokeWidth="1.8"
                      />
                      <line x1="88" y1="138" x2="88" y2="158" stroke="#9C7A54" strokeWidth="1.6" />
                      <line x1="130" y1="138" x2="130" y2="158" stroke="#9C7A54" strokeWidth="1.6" />
                      <line x1="172" y1="138" x2="172" y2="158" stroke="#9C7A54" strokeWidth="1.6" />
                      <path
                        d="M46 140 Q67 131 88 140 T130 140 T172 140 T214 140"
                        stroke="#FFFFFF"
                        strokeWidth="1.4"
                        opacity={isDark ? '0.14' : '0.65'}
                      />
                    </g>

                    {/* Glass Diagonal Specular Reflections */}
                    <path
                      d="M55 46 L55 130"
                      stroke="#FFFFFF"
                      strokeWidth="4"
                      strokeLinecap="round"
                      opacity="0.45"
                    />
                    <path
                      d="M62 43 L92 43"
                      stroke="#FFFFFF"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      opacity="0.4"
                    />
                    <path
                      d="M204 52 L204 128"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      opacity="0.24"
                    />

                    {/* Middle Metallic Divider Band */}
                    <rect
                      x="38"
                      y="158"
                      width="184"
                      height="11"
                      rx="3"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.8"
                    />
                    <circle cx="48" cy="163.5" r="1.7" fill="#5C3A24" />
                    <circle cx="212" cy="163.5" r="1.7" fill="#5C3A24" />

                    {/* Lower Enamel Dispenser Cabinet (Terracotta Body + Cream Face Plate) */}
                    <rect
                      x="44"
                      y="169"
                      width="172"
                      height="115"
                      rx="6"
                      fill="url(#gachaBodyGrad)"
                      stroke="#5C2612"
                      strokeWidth="2.2"
                    />
                    <rect
                      x="54"
                      y="177"
                      width="152"
                      height="99"
                      rx="4"
                      fill="url(#gachaCreamGrad)"
                      stroke="#9C7A54"
                      strokeWidth="1.6"
                    />

                    {/* Vertical Coin Slot Mechanism (Upper-Right of Cabinet) */}
                    <rect
                      x="172"
                      y="185"
                      width="24"
                      height="34"
                      rx="3"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.6"
                    />
                    <rect x="182" y="191" width="4" height="16" rx="1.5" fill="#1F1915" />
                    <circle cx="184" cy="212.5" r="2" fill="#78350F" opacity="0.75" />

                    {/* Animated Coin Insertion when Spinning */}
                    {gachaAnimating && (
                      <g className="gacha-coin-insert" style={{ transformOrigin: '184px 190px' }}>
                        <ellipse
                          cx="184"
                          cy="188"
                          rx="3.2"
                          ry="5.5"
                          fill="#FBBF24"
                          stroke="#92400E"
                          strokeWidth="1.3"
                        />
                        <line x1="184" y1="184.5" x2="184" y2="191.5" stroke="#FFFBEB" strokeWidth="1" />
                      </g>
                    )}

                    {/* Center Turning Dial with Circular Arrow Ring & 360° Rotating Crank */}
                    <circle
                      cx="130"
                      cy="208"
                      r="26"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="2"
                    />
                    <circle
                      cx="130"
                      cy="208"
                      r="20.5"
                      fill={isDark ? '#1A1613' : '#FFFDF9'}
                      stroke="#78350F"
                      strokeWidth="1.5"
                    />
                    {/* Circular Arrow Ring showing clockwise twist */}
                    <path
                      d="M117 199 A15.5 15.5 0 0 1 144 200"
                      stroke="#C85A32"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M141 196.5 L145.5 200.5 L140 202.5"
                      stroke="#C85A32"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                    <path
                      d="M143 217 A15.5 15.5 0 0 1 116 216"
                      stroke="#C85A32"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M119 219.5 L114.5 215.5 L120 213.5"
                      stroke="#C85A32"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />

                    {/* Rotating Turn Crank (Full 360° spin on gachaAnimating) */}
                    <g
                      className={gachaAnimating ? 'gacha-dial-spin' : ''}
                      style={{ transformOrigin: '130px 208px' }}
                    >
                      <rect
                        x="107"
                        y="203"
                        width="46"
                        height="10"
                        rx="5"
                        fill="url(#gachaMetalGrad)"
                        stroke="#5C3A24"
                        strokeWidth="1.8"
                      />
                      <circle cx="130" cy="208" r="5" fill="#C85A32" stroke="#5C2612" strokeWidth="1.4" />
                    </g>

                    {/* Square Capsule Exit Chute (Lower-Left of Cabinet) */}
                    <rect
                      x="63"
                      y="237"
                      width="52"
                      height="32"
                      rx="3"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.8"
                    />
                    <rect
                      x="67"
                      y="241"
                      width="44"
                      height="24"
                      rx="2"
                      fill="#1B1612"
                      stroke="#4A2D1F"
                      strokeWidth="1.4"
                    />

                    {/* Dispensed Capsule Dropping Into Lower-Left Square Chute */}
                    {gachaAnimating && (
                      <g className="gacha-capsule-drop" style={{ transformOrigin: '89px 253px' }}>
                        <circle cx="89" cy="253" r="9.5" fill="#FFFDF9" stroke="#78350F" strokeWidth="1.6" />
                        <path d="M79.5 253 A9.5 9.5 0 0 0 98.5 253 Z" fill="#C85A32" />
                        <line x1="79.5" y1="253" x2="98.5" y2="253" stroke="#78350F" strokeWidth="1.5" />
                      </g>
                    )}

                    {/* Translucent Hinged Flap Over Square Chute */}
                    <rect
                      x="68"
                      y="242"
                      width="42"
                      height="9.5"
                      rx="1.5"
                      fill="#FFFFFF"
                      opacity="0.14"
                    />

                    {/* Lower-Right Classic Cabinet Louver Accent */}
                    <rect
                      x="130"
                      y="242"
                      width="66"
                      height="22"
                      rx="3"
                      fill="url(#gachaBodyGrad)"
                      fillOpacity="0.12"
                      stroke="#9C7A54"
                      strokeWidth="1.2"
                    />
                    <line x1="138" y1="248.5" x2="188" y2="248.5" stroke="#9C7A54" strokeWidth="1.6" strokeLinecap="round" />
                    <line x1="138" y1="253" x2="188" y2="253" stroke="#9C7A54" strokeWidth="1.6" strokeLinecap="round" />
                    <line x1="138" y1="257.5" x2="188" y2="257.5" stroke="#9C7A54" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              {/* 2 Round Knob Spin Buttons (Pressed button spins 360° with dial crank) */}
              <div className="flex items-center justify-center gap-5 sm:gap-8">
                <button
                  type="button"
                  disabled={
                    gachaAnimating ||
                    spinningGacha ||
                    wallet.play_coins < config.gacha_cost_single
                  }
                  onClick={() => void handleSpin(1)}
                  className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white border-[3px] flex flex-col items-center justify-center overflow-hidden shadow-md transition-colors active:scale-95 cursor-pointer touch-manipulation ${
                    gachaAnimating && spinningButtonCount === 1 ? 'gacha-knob-button-spin' : ''
                  } ${
                    isDark
                      ? 'border-[#FDE68A]/35 ring-4 ring-[#C85A32]/25'
                      : 'border-[#FFFDF9]/65 ring-4 ring-[#78350F]/15'
                  }`}
                >
                  {/* Subtle Gacha Turn-Knob Handle Groove */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2.5 top-1/2 -translate-y-1/2 h-3 rounded-full bg-white/15 border border-white/20"
                  />
                  <span className="relative z-10 text-sm sm:text-base font-extrabold tracking-tight leading-tight">
                    Putar 1×
                  </span>
                  <span className="relative z-10 text-xs sm:text-sm font-bold tabular-nums mt-0.5 opacity-95">
                    {config.gacha_cost_single} PC
                  </span>
                </button>

                <button
                  type="button"
                  disabled={
                    gachaAnimating ||
                    spinningGacha ||
                    wallet.play_coins < config.gacha_cost_multi
                  }
                  onClick={() => void handleSpin(5)}
                  className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#D97706] hover:bg-[#B45309] disabled:opacity-45 text-white border-[3px] flex flex-col items-center justify-center overflow-hidden shadow-md transition-colors active:scale-95 cursor-pointer touch-manipulation ${
                    gachaAnimating && spinningButtonCount === 5 ? 'gacha-knob-button-spin' : ''
                  } ${
                    isDark
                      ? 'border-[#FDE68A]/35 ring-4 ring-[#D97706]/25'
                      : 'border-[#FFFDF9]/65 ring-4 ring-[#78350F]/15'
                  }`}
                >
                  {/* Subtle Gacha Turn-Knob Handle Groove */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2.5 top-1/2 -translate-y-1/2 h-3 rounded-full bg-white/15 border border-white/20"
                  />
                  <span className="relative z-10 text-sm sm:text-base font-extrabold tracking-tight leading-tight">
                    Putar 5×
                  </span>
                  <span className="relative z-10 text-xs sm:text-sm font-bold tabular-nums mt-0.5 opacity-95">
                    {config.gacha_cost_multi} PC
                  </span>
                </button>
              </div>

              {/* Drop Rate Odds (Full-Width Zonk Bar on Row 1 + 4-Item Grid on Row 2) */}
              <div className="space-y-2 text-xs tabular-nums">
                <div
                  className={`relative overflow-hidden w-full px-3 py-2 rounded-[2px] border flex items-center justify-between gap-2 whitespace-nowrap ${
                    isDark ? NOTOPLAY_ZONK_META.darkBadgeClass : NOTOPLAY_ZONK_META.lightBadgeClass
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 pointer-events-none opacity-15"
                    style={{
                      width: `${Math.min(100, Math.max(0, config.drop_rates.zonk))}%`,
                      backgroundColor: NOTOPLAY_ZONK_META.colorHex,
                    }}
                  />
                  <span className="relative z-10 font-semibold">{NOTOPLAY_ZONK_META.label}</span>
                  <span className="relative z-10 font-bold">{config.drop_rates.zonk}%</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['common', 'uncommon', 'rare', 'very_rare'] as const).map((rarity) => {
                    const meta = NOTOPLAY_RARITY_META[rarity];
                    const pct = config.drop_rates[rarity];
                    return (
                      <div
                        key={rarity}
                        className={`relative overflow-hidden px-2.5 py-2 rounded-[2px] border flex items-center justify-between gap-2 whitespace-nowrap ${
                          isDark ? meta.darkBadgeClass : meta.lightBadgeClass
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="absolute inset-y-0 left-0 pointer-events-none opacity-15"
                          style={{
                            width: `${Math.min(100, Math.max(0, pct))}%`,
                            backgroundColor: meta.colorHex,
                          }}
                        />
                        <span className="relative z-10 font-semibold truncate">{meta.label}</span>
                        <span className="relative z-10 font-bold shrink-0">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Inline Spin Results Card (No Modal, Auto-scroll Target) */}
            {gachaResults && (
              <section
                ref={gachaResultsRef}
                aria-label="Hasil Putaran Gachapon"
                className={`p-4 sm:p-5 rounded-[2px] border space-y-3 animate-in fade-in duration-150 ${surfaceCardClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C85A32]" />
                    <h3 className="text-sm sm:text-base font-bold">Hasil Gachapon!</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGachaResults(null)}
                    aria-label="Tutup hasil Gachapon"
                    className="p-1.5 rounded-[2px] cursor-pointer opacity-75 hover:opacity-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2">
                  {gachaResults.pulls.map((pull, idx) => {
                    if (pull.isZonk || !pull.item) {
                      return (
                        <div
                          key={`zonk-${idx}`}
                          className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                            isDark
                              ? 'border-[#262626] bg-[#121212]'
                              : 'border-[#D9CEBF] bg-[#FAF7F2]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ZonkStonePreview isDark={isDark} />
                            <span className="text-sm font-bold truncate">Batu</span>
                          </div>

                          <span
                            className={`shrink-0 text-[11px] font-medium ${
                              isDark ? 'text-[#737373]' : 'text-[#8F8275]'
                            }`}
                          >
                            Tanpa efek
                          </span>
                        </div>
                      );
                    }

                    const pulledItem = pull.item;
                    const rarityMeta = NOTOPLAY_RARITY_META[pulledItem.rarity];
                    const isEquipped =
                      getEquippedIdForCategory(pulledItem.category) === pulledItem.id;
                    return (
                      <div
                        key={`${pulledItem.id}-${idx}`}
                        className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                          isDark
                            ? 'border-[#262626] bg-[#121212]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ItemMiniPreview item={pulledItem} isDark={isDark} />
                          <div className="min-w-0 flex flex-col">
                            <span className="text-sm font-bold truncate">{pulledItem.name}</span>
                            <span
                              className="text-[11px] font-bold leading-tight mt-0.5"
                              style={{ color: rarityMeta.colorHex }}
                            >
                              {rarityMeta.label}
                            </span>
                          </div>
                        </div>

                        {pull.isDuplicate ? (
                          <span className="shrink-0 text-xs font-bold text-[#C85A32] tabular-nums">
                            +{pull.refundCoins} PC
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleEquip(pulledItem)}
                            className={`shrink-0 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold cursor-pointer ${
                              isEquipped
                                ? 'border border-[#C85A32] text-[#C85A32]'
                                : 'bg-[#C85A32] hover:bg-[#B24E29] text-white'
                            }`}
                          >
                            {isEquipped ? 'Lepas' : 'Pasang'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {gachaResults.duplicateRefund > 0 && (
                  <p className="text-xs font-semibold text-[#C85A32] tabular-nums">
                    Total pengembalian item duplikat: +{gachaResults.duplicateRefund} PC
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2.5 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => navigateToPage('account', 'left')}
                    className={`w-full min-h-[42px] px-3 py-2 rounded-[2px] border text-xs font-semibold text-center cursor-pointer transition-colors ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                    }`}
                  >
                    Kelola di Play Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setGachaResults(null)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold text-center cursor-pointer transition-colors"
                  >
                    Selesai
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* ===============================================================
            HALAMAN 3, 4, 5: WORDIE | MEMORY CARDS | QUICK MATH (FULL PAGE)
           =============================================================== */}
        {(activePage === 'wordie' || activePage === 'memory' || activePage === 'math') &&
          renderGameSubPage(activePage)}

        {/* ===============================================================
            HALAMAN 6: ADVENT CALENDAR (14–25 DESEMBER 2026 WIB)
           =============================================================== */}
        {activePage === 'advent' && (
          <div className="space-y-4">
            <PlayCoinsCard playCoins={wallet.play_coins} isDark={isDark} />

            <section
              className={`p-4 rounded-[2px] border space-y-1.5 ${
                isDark
                  ? 'border-[#991B1B]/70 bg-[#140A0A]'
                  : 'border-[#FCA5A5] bg-[#FEF2F2]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Gift className="w-4 h-4 text-[#DC2626] shrink-0" />
                  <h2 className="text-sm font-bold uppercase tracking-wider truncate">
                    ADVENT CALENDAR NATAL
                  </h2>
                </div>
                <span className="text-xs font-bold tabular-nums text-[#DC2626] shrink-0">
                  {wallet.advent_claimed_days.length}/12 terbuka
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-[#D4D4D4]' : 'text-[#594E44]'}`}>
                Buka 1 kotak gratis tepat pada tanggalnya (14–25 Des WIB). Kotak yang
                terlewat tetap bisa dibuka susulan seharga {ADVENT_CATCHUP_COST_PC} PC.
              </p>
            </section>

            <section className={`p-3.5 sm:p-4 rounded-[2px] border ${surfaceCardClass}`}>
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {ADVENT_CALENDAR_DAYS.map((entry) => {
                  const isClaimed = wallet.advent_claimed_days.includes(entry.day);
                  const isToday = wibDateToday === entry.dateWib;
                  const isPastMissed = !isClaimed && wibDateToday > entry.dateWib;
                  const isFutureLocked = wibDateToday < entry.dateWib;
                  const rewardItem =
                    entry.rewardType === 'item' && entry.itemId
                      ? getNotoplayItemById(entry.itemId)
                      : null;
                  const rarityBorderColor =
                    entry.rewardType === 'item' && rewardItem
                      ? NOTOPLAY_RARITY_META[rewardItem.rarity].colorHex
                      : undefined;
                  const diffDays = isFutureLocked
                    ? Math.max(
                        1,
                        Math.round(
                          (Date.parse(`${entry.dateWib}T00:00:00Z`) -
                            Date.parse(`${wibDateToday}T00:00:00Z`)) /
                            86_400_000
                        )
                      )
                    : 0;
                  const futureCountdownLabel = `in ${diffDays} ${diffDays === 1 ? 'Day' : 'Days'}`;
                  const isBusy = claimingAdventDay === entry.day;
                  const canClick = !isClaimed && !isFutureLocked && claimingAdventDay === null;

                  return (
                    <button
                      key={entry.day}
                      type="button"
                      disabled={!canClick}
                      onClick={() => void handleClaimAdventDay(entry.day)}
                      style={rarityBorderColor ? { borderColor: rarityBorderColor } : undefined}
                      className={`min-h-[116px] p-2.5 rounded-[2px] ${
                        rarityBorderColor ? 'border-2' : 'border'
                      } flex flex-col items-center justify-between gap-1.5 text-center transition-all touch-manipulation ${
                        isClaimed
                          ? isDark
                            ? `${rarityBorderColor ? '' : 'border-emerald-800/70 '}bg-emerald-950/25 text-[#F5F5F5]`
                            : `${rarityBorderColor ? '' : 'border-emerald-300 '}bg-emerald-50/75 text-[#2B241E]`
                          : isToday
                          ? isDark
                            ? `${rarityBorderColor ? '' : 'border-[#F59E0B] '}bg-[#7F1D1D]/45 text-white ring-1 ring-[#F59E0B]/50 hover:bg-[#991B1B]/60 cursor-pointer active:scale-[0.98]`
                            : `${rarityBorderColor ? '' : 'border-[#B91C1C] '}bg-[#FEE2E2] text-[#7F1D1D] ring-1 ring-[#F59E0B]/60 hover:bg-[#FECACA] cursor-pointer active:scale-[0.98]`
                          : isPastMissed
                          ? isDark
                            ? `${rarityBorderColor ? '' : 'border-[#C85A32]/70 '}bg-[#1A120E] text-[#F5F5F5] hover:border-[#C85A32] cursor-pointer active:scale-[0.98]`
                            : `${rarityBorderColor ? '' : 'border-[#D97706]/70 '}bg-[#FFFBEB] text-[#2B241E] hover:border-[#C85A32] cursor-pointer active:scale-[0.98]`
                          : isDark
                          ? `${rarityBorderColor ? '' : 'border-[#262626] '}bg-[#111111] text-[#A8A8A8] ${
                              rarityBorderColor ? 'opacity-90' : 'opacity-70'
                            } cursor-not-allowed`
                          : `${rarityBorderColor ? '' : 'border-[#EAE2D8] '}bg-[#F5F0E8] text-[#594E44] ${
                              rarityBorderColor ? 'opacity-95' : 'opacity-75'
                            } cursor-not-allowed`
                      }`}
                    >
                      {!isFutureLocked && (
                        <span className="text-[11px] font-extrabold uppercase tracking-wide tabular-nums">
                          {entry.label}
                        </span>
                      )}

                      <div className="flex-1 flex flex-col items-center justify-center py-0.5">
                        {isClaimed ? (
                          rewardItem ? (
                            <div className="flex flex-col items-center gap-1">
                              <ItemMiniPreview item={rewardItem} isDark={isDark} />
                              <span className="text-[10px] font-bold leading-tight line-clamp-1">
                                {rewardItem.name}
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                              <Coins className="w-5 h-5" />
                              <span className="text-xs font-extrabold tabular-nums">
                                +{entry.coinsAmount} PC
                              </span>
                            </div>
                          )
                        ) : isFutureLocked ? (
                          <span className="text-base sm:text-lg font-black uppercase tracking-wide tabular-nums leading-tight">
                            {entry.label}
                          </span>
                        ) : (
                          <div className="flex flex-col items-center gap-0.5">
                            <Gift
                              className={`w-6 h-6 ${
                                isToday ? 'text-[#DC2626] dark:text-[#FBBF24]' : 'text-[#C85A32]'
                              }`}
                            />
                            <span className="text-[10px] font-bold tabular-nums opacity-90">
                              {entry.rewardType === 'item'
                                ? 'Item Natal'
                                : `+${entry.coinsAmount} PC`}
                            </span>
                          </div>
                        )}
                      </div>

                      <span
                        className={`w-full py-1 px-1.5 rounded-[2px] text-[10px] font-bold tracking-tight leading-none truncate ${
                          isFutureLocked ? '' : 'uppercase'
                        } ${
                          isClaimed
                            ? isDark
                              ? 'bg-emerald-900/60 text-emerald-200'
                              : 'bg-emerald-600 text-white'
                            : isToday
                            ? 'bg-[#B91C1C] text-white'
                            : isPastMissed
                            ? 'bg-[#C85A32] text-white'
                            : isDark
                            ? 'bg-[#1D1D1D] text-[#A8A8A8]'
                            : 'bg-[#E7DFD3] text-[#594E44]'
                        }`}
                      >
                        {isBusy
                          ? 'Membuka...'
                          : isClaimed
                          ? 'UNWRAPPED'
                          : isToday
                          ? 'Buka Gratis'
                          : isPastMissed
                          ? `Susulan ${ADVENT_CATCHUP_COST_PC} PC`
                          : futureCountdownLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ===============================================================
            HALAMAN EKSKLUSIF: PLAY TRADE (HANYA DARI KARTU PLAY COINS)
           =============================================================== */}
        {activePage === 'trade' && (
          <div className="space-y-4">
            <div
              className={`flex items-stretch rounded-[2px] border overflow-hidden ${
                isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
              }`}
              role="tablist"
              aria-label="Tab Play Trade"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tradeTab === 'create'}
                onClick={() => setTradeTab('create')}
                className={`flex-1 min-w-0 min-h-[44px] px-3 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  tradeTab === 'create'
                    ? 'bg-[#C85A32] text-white'
                    : isDark
                    ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                    : 'text-[#6F645A] hover:text-[#2B241E]'
                }`}
              >
                Buat Penawaran
              </button>
              <div className="flex-1 min-w-0 flex items-stretch">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tradeTab === 'inbox'}
                  onClick={() => setTradeTab('inbox')}
                  className={`flex-1 min-w-0 min-h-[44px] px-2.5 py-2 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    tradeTab === 'inbox'
                      ? 'bg-[#C85A32] text-white'
                      : isDark
                      ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                      : 'text-[#6F645A] hover:text-[#2B241E]'
                  }`}
                >
                  <span className="truncate">Penawaran</span>
                  {pendingIncomingTradesCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums shrink-0 ${
                        tradeTab === 'inbox'
                          ? 'bg-white text-[#C85A32]'
                          : 'bg-[#DC2626] text-white'
                      }`}
                    >
                      {pendingIncomingTradesCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void onRefresh()}
                  disabled={loading}
                  aria-label="Segarkan data Play Trade"
                  title="Segarkan data Play Trade"
                  className={`w-11 shrink-0 min-h-[44px] border-l flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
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

            {tradeTab === 'create' ? (
              <div className="space-y-3.5">
                {/* Step 1: Cari & Pilih Anggota (@username) */}
                <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                      1. TRADE WITH
                    </h2>
                    <span className={`text-[11px] tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                      Maks. {NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE} item/sisi
                    </span>
                  </div>

                  <div className="relative">
                    <Search
                      className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                      }`}
                    />
                    <input
                      type="text"
                      value={partnerSearchQuery}
                      onChange={(e) => setPartnerSearchQuery(e.target.value)}
                      placeholder="Cari @username atau nama anggota..."
                      className={`w-full min-h-[42px] pl-9 pr-3 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                        isDark
                          ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] placeholder-[#737373]'
                          : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] placeholder-[#8F8275]'
                      }`}
                    />
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                    {tradePartnerCandidates.length === 0 ? (
                      <p className={`text-xs py-3 text-center ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                        Tidak ada anggota yang cocok.
                      </p>
                    ) : (
                      tradePartnerCandidates.map((member) => {
                        const isSelected = selectedPartnerId === member.id;
                        const memberItemCount =
                          cosmeticsByUserId[member.id]?.unlocked_items.length ?? 0;

                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => {
                              const isChanged = selectedPartnerId !== member.id;
                              setSelectedPartnerId(member.id);
                              setOfferedItemIds([]);
                              setRequestedItemIds([]);
                              if (isChanged) {
                                void onRefreshRef.current();
                              }
                            }}
                            className={`w-full p-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#C85A32] bg-[#C85A32]/12'
                                : isDark
                                ? 'border-[#262626] bg-[#121212] hover:border-[#404040]'
                                : 'border-[#EAE2D8] bg-[#FAF7F2] hover:border-[#C85A32]/60'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {member.avatarUrl ? (
                                <img
                                  src={member.avatarUrl}
                                  alt={member.displayName}
                                  className="w-8 h-8 rounded-[2px] object-cover shrink-0"
                                />
                              ) : (
                                <div
                                  className={`w-8 h-8 rounded-[2px] flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isDark
                                      ? 'bg-[#262626] text-[#F5F5F5]'
                                      : 'bg-[#E6DCCE] text-[#2B241E]'
                                  }`}
                                >
                                  {member.displayName.slice(0, 1).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold truncate">
                                  {member.displayName}
                                </p>
                                <p className={`text-[11px] truncate ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                                  @{member.username}
                                </p>
                              </div>
                            </div>

                            <span className={`text-[11px] font-semibold tabular-nums shrink-0 ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                              {memberItemCount} item
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </section>

                {selectedPartnerProfile && (
                  <>
                    {/* Step 2: Preview & Pilih Item Diminta dari Partner */}
                    <section className={`p-4 rounded-[2px] border space-y-2.5 ${surfaceCardClass}`}>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider truncate">
                          2. ASK @{selectedPartnerProfile.username}
                        </h2>
                        <span className="text-xs font-bold tabular-nums text-[#C85A32] shrink-0">
                          {requestedItemIds.length}/{NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE}
                        </span>
                      </div>

                      {requestablePartnerItems.length === 0 ? (
                        <p className={`text-xs py-2 ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                          Tidak ada item milik @{selectedPartnerProfile.username} yang belum Anda miliki.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                          {requestablePartnerItems.map((item) => {
                            const selected = requestedItemIds.includes(item.id);
                            const disableNewPick =
                              !selected &&
                              requestedItemIds.length >= NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE;
                            const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={disableNewPick}
                                onClick={() => toggleRequestedItem(item.id)}
                                className={`w-full p-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 text-left transition-colors ${
                                  selected
                                    ? 'border-[#C85A32] bg-[#C85A32]/12 cursor-pointer'
                                    : disableNewPick
                                    ? 'opacity-45 cursor-not-allowed border-[#262626]/40'
                                    : isDark
                                    ? 'border-[#262626] bg-[#121212] hover:border-[#404040] cursor-pointer'
                                    : 'border-[#EAE2D8] bg-[#FAF7F2] hover:border-[#C85A32]/60 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <ItemMiniPreview item={item} isDark={isDark} />
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-bold truncate">
                                      {item.name}
                                    </p>
                                    <p
                                      className="text-[11px] font-bold"
                                      style={{ color: rarityMeta.colorHex }}
                                    >
                                      {rarityMeta.label}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`w-5 h-5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                    selected
                                      ? 'border-[#C85A32] bg-[#C85A32] text-white'
                                      : isDark
                                      ? 'border-[#333333]'
                                      : 'border-[#D9CEBF]'
                                  }`}
                                >
                                  {selected && <Check className="w-3.5 h-3.5" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Step 3: Pilih Item Ditawarkan & Opsional Play Coins */}
                    <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                          3. YOUR OFFER
                        </h2>
                        <span className="text-xs font-bold tabular-nums text-[#C85A32] shrink-0">
                          {offeredItemIds.length}/{NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE}
                        </span>
                      </div>

                      {offerableOwnItems.length === 0 ? (
                        <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                          Tidak ada item milikmu yang belum dimiliki @{selectedPartnerProfile.username}.
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                          {offerableOwnItems.map((item) => {
                            const selected = offeredItemIds.includes(item.id);
                            const isLockedPending = lockedOutgoingItemSet.has(item.id);
                            const disableNewPick =
                              isLockedPending ||
                              (!selected &&
                                offeredItemIds.length >= NOTOPLAY_TRADE_MAX_ITEMS_PER_SIDE);
                            const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={disableNewPick}
                                onClick={() => toggleOfferedItem(item.id)}
                                className={`w-full p-2.5 rounded-[2px] border flex items-center justify-between gap-2.5 text-left transition-colors ${
                                  selected
                                    ? 'border-[#C85A32] bg-[#C85A32]/12 cursor-pointer'
                                    : disableNewPick
                                    ? 'opacity-45 cursor-not-allowed border-[#262626]/40'
                                    : isDark
                                    ? 'border-[#262626] bg-[#121212] hover:border-[#404040] cursor-pointer'
                                    : 'border-[#EAE2D8] bg-[#FAF7F2] hover:border-[#C85A32]/60 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <ItemMiniPreview item={item} isDark={isDark} />
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-bold truncate">
                                      {item.name}
                                    </p>
                                    <p
                                      className="text-[11px] font-bold"
                                      style={{ color: rarityMeta.colorHex }}
                                    >
                                      {isLockedPending
                                        ? 'Terkunci di penawaran aktif'
                                        : rarityMeta.label}
                                    </p>
                                  </div>
                                </div>
                                <span
                                  className={`w-5 h-5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                    selected
                                      ? 'border-[#C85A32] bg-[#C85A32] text-white'
                                      : isDark
                                      ? 'border-[#333333]'
                                      : 'border-[#D9CEBF]'
                                  }`}
                                >
                                  {selected && <Check className="w-3.5 h-3.5" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="pt-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <label htmlFor="notoplay-trade-coins" className="font-semibold">
                            Tambah Play Coins (Opsional)
                          </label>
                          <span className={`tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                            PC: {availableTradeCoins.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <input
                          id="notoplay-trade-coins"
                          type="number"
                          min={0}
                          max={availableTradeCoins}
                          value={offeredCoinsInput}
                          onChange={(e) => {
                            const raw = Math.max(
                              0,
                              Math.min(availableTradeCoins, Math.round(Number(e.target.value) || 0))
                            );
                            setOfferedCoinsInput(String(raw));
                          }}
                          className={`w-full min-h-[42px] px-3 py-2 rounded-[2px] border text-sm font-bold tabular-nums focus:outline-hidden focus:border-[#C85A32] ${
                            isDark
                              ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                          }`}
                        />
                      </div>

                      <button
                        type="button"
                        disabled={
                          submittingTrade ||
                          (offeredItemIds.length === 0 &&
                            requestedItemIds.length === 0 &&
                            (Math.round(Number(offeredCoinsInput) || 0) <= 0))
                        }
                        onClick={() => void handleSubmitTradeOffer()}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span>
                          {submittingTrade ? 'Mengirim...' : 'Kirim Penawaran Trade'}
                        </span>
                      </button>
                    </section>
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Penawaran Masuk */}
                <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                    Penawaran Masuk ({pendingIncomingTrades.length})
                  </h2>

                  {pendingIncomingTrades.length === 0 ? (
                    <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                      Belum ada penawaran masuk saat ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingIncomingTrades.map((trade) => {
                        const sender = profileByUserId.get(trade.sender_id);
                        const isBusy = respondingTradeId === trade.id;
                        return (
                          <div
                            key={trade.id}
                            className={`p-3 rounded-[2px] border space-y-2.5 ${
                              isDark
                                ? 'border-[#262626] bg-[#121212]'
                                : 'border-[#D9CEBF] bg-[#FAF7F2]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold truncate">
                                Dari {sender ? `@${sender.username}` : 'Anggota'}
                              </span>
                              <span className={`tabular-nums shrink-0 ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                                {new Date(trade.created_at).toLocaleDateString('id-ID')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div className="space-y-1">
                                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                                  Kamu Terima:
                                </p>
                                {trade.offered_item_ids.map((id) => {
                                  const it = getNotoplayItemById(id);
                                  return it ? (
                                    <div key={id} className="flex items-center gap-2">
                                      <ItemMiniPreview item={it} isDark={isDark} />
                                      <span className="font-semibold truncate">{it.name}</span>
                                    </div>
                                  ) : null;
                                })}
                                {trade.offered_coins > 0 && (
                                  <p className="font-bold text-[#C85A32] tabular-nums">
                                    +{trade.offered_coins.toLocaleString('id-ID')} PC
                                  </p>
                                )}
                                {trade.offered_item_ids.length === 0 && trade.offered_coins <= 0 && (
                                  <p className="opacity-65">-</p>
                                )}
                              </div>

                              <div className="space-y-1">
                                <p className="font-bold text-[#C85A32]">Kamu Beri:</p>
                                {trade.requested_item_ids.map((id) => {
                                  const it = getNotoplayItemById(id);
                                  return it ? (
                                    <div key={id} className="flex items-center gap-2">
                                      <ItemMiniPreview item={it} isDark={isDark} />
                                      <span className="font-semibold truncate">{it.name}</span>
                                    </div>
                                  ) : null;
                                })}
                                {trade.requested_item_ids.length === 0 && (
                                  <p className="opacity-65">Tanpa item (hadiah gratis)</p>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button
                                type="button"
                                disabled={Boolean(respondingTradeId)}
                                onClick={() => void handleTradeAction(trade.id, 'decline')}
                                className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
                                  isDark
                                    ? 'border-[#333333] bg-[#1A1A1A] text-[#F5F5F5]'
                                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                                }`}
                              >
                                Tolak
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(respondingTradeId)}
                                onClick={() => void handleTradeAction(trade.id, 'accept')}
                                className="min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                              >
                                {isBusy ? 'Memproses...' : 'Terima Trade'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Penawaran Keluar */}
                <section className={`p-4 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                    Penawaran Keluar ({pendingOutgoingTrades.length})
                  </h2>

                  {pendingOutgoingTrades.length === 0 ? (
                    <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                      Tidak ada penawaran keluar yang menunggu respons.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {pendingOutgoingTrades.map((trade) => {
                        const receiver = profileByUserId.get(trade.receiver_id);
                        return (
                          <div
                            key={trade.id}
                            className={`p-3 rounded-[2px] border space-y-2 ${
                              isDark
                                ? 'border-[#262626] bg-[#121212]'
                                : 'border-[#D9CEBF] bg-[#FAF7F2]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold truncate">
                                Kepada {receiver ? `@${receiver.username}` : 'Anggota'}
                              </span>
                              <button
                                type="button"
                                disabled={Boolean(respondingTradeId)}
                                onClick={() => void handleTradeAction(trade.id, 'cancel')}
                                className="px-2.5 py-1 rounded-[2px] border border-[#DC2626]/60 text-[#DC2626] text-[11px] font-bold cursor-pointer"
                              >
                                Batalkan
                              </button>
                            </div>
                            <p className={`text-xs tabular-nums ${isDark ? 'text-[#D4D4D4]' : 'text-[#594E44]'}`}>
                              Menawarkan:{' '}
                              {trade.offered_item_ids
                                .map((id) => getNotoplayItemById(id)?.name || id)
                                .join(', ') || '0 item'}
                              {trade.offered_coins > 0 ? ` + ${trade.offered_coins} PC` : ''} ·
                              Meminta:{' '}
                              {trade.requested_item_ids
                                .map((id) => getNotoplayItemById(id)?.name || id)
                                .join(', ') || '0 item'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Riwayat Selesai */}
                {completedTradeHistory.length > 0 && (
                  <section className={`p-4 rounded-[2px] border space-y-2.5 ${surfaceCardClass}`}>
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                      Riwayat Trade ({completedTradeHistory.length})
                    </h2>
                    <div className="space-y-2">
                      {completedTradeHistory.slice(0, 15).map((trade) => {
                        const isSender = trade.sender_id === currentUserId;
                        const partnerId = isSender ? trade.receiver_id : trade.sender_id;
                        const partner = profileByUserId.get(partnerId);
                        const statusLabel =
                          trade.status === 'accepted'
                            ? 'Diterima'
                            : trade.status === 'declined'
                            ? 'Ditolak'
                            : 'Dibatalkan';
                        const statusClass =
                          trade.status === 'accepted'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#8F8275]';
                        const offeredNames = trade.offered_item_ids.map(
                          (id) => getNotoplayItemById(id)?.name || id
                        );
                        const offeredWithCoins = [
                          ...offeredNames,
                          ...(trade.offered_coins > 0
                            ? [`+ ${trade.offered_coins.toLocaleString('id-ID')} PC`]
                            : []),
                        ];
                        const requestedNames = trade.requested_item_ids.map(
                          (id) => getNotoplayItemById(id)?.name || id
                        );
                        const offeredText =
                          offeredWithCoins.length > 0 ? offeredWithCoins.join(', ') : '-';
                        const requestedText =
                          requestedNames.length > 0 ? requestedNames.join(', ') : '-';

                        return (
                          <div
                            key={trade.id}
                            className={`p-2.5 rounded-[2px] border flex items-start justify-between gap-2 text-xs ${
                              isDark
                                ? 'border-[#262626] bg-[#111111]'
                                : 'border-[#EAE2D8] bg-[#FAF7F2]'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="font-bold truncate">
                                {isSender ? 'Ke' : 'Dari'}{' '}
                                {partner ? `@${partner.username}` : 'Anggota'}
                              </p>
                              {isSender ? (
                                <div className={`text-[11px] leading-relaxed space-y-0.5 tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                                  <p>
                                    <span className="font-semibold text-[#C85A32]">Beri:</span>{' '}
                                    {offeredText}
                                  </p>
                                  <p>
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">Terima:</span>{' '}
                                    {requestedText}
                                  </p>
                                </div>
                              ) : (
                                <div className={`text-[11px] leading-relaxed space-y-0.5 tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                                  <p>
                                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">Terima:</span>{' '}
                                    {offeredText}
                                  </p>
                                  <p>
                                    <span className="font-semibold text-[#C85A32]">Beri:</span>{' '}
                                    {requestedText}
                                  </p>
                                </div>
                              )}
                            </div>
                            <span className={`font-bold shrink-0 ${statusClass}`}>
                              {statusLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Konfirmasi PLAY Sebelum Membuka Arena Game */}
      {(activePage === 'wordie' || activePage === 'memory' || activePage === 'math') && (() => {
        const confirmGameId: NotoplayGameType = activePage;
        const confirmQuota = quotaByGame[confirmGameId];
        const hasQuota = confirmQuota.remaining > 0;
        const selectedDiff = selectedDifficultyByGame[confirmGameId] || 'normal';
        const diffMeta = NOTOPLAY_DIFFICULTY_META[selectedDiff];

        const ruleText =
          confirmGameId === 'wordie'
            ? diffMeta.wordie.ruleSummary
            : confirmGameId === 'memory'
            ? diffMeta.memory.ruleSummary
            : diffMeta.math.ruleSummary;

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
            : [
                `Waktu ${diffMeta.math.durationSec}d`,
                `Target ${diffMeta.math.winTargetScore} Poin`,
                `Maks ${diffMeta.math.maxWrong}× Salah`,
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
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPlayConfirmOpen(false)}
                  className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-semibold cursor-pointer transition-colors ${
                    isDark
                      ? 'border-[#262626] bg-[#1A1A1A] text-[#F5F5F5] hover:bg-[#222222]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:bg-[#EFE8DD]'
                  }`}
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playNotoplaySound('tap', muted);
                    setIsPlayConfirmOpen(false);
                    setIsSessionStarted(true);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Mulai Main</span>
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
                          playNotoplaySound('tap', muted);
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
                      : `Kuota: 0/${confirmQuota.limit} · Mode Latihan`}
                  </span>
                </div>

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
                        {hasQuota ? `Hingga +${diffMeta.totalMaxPc} PC` : '0 PC (Mode Latihan)'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2">Finish PCs</td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        {hasQuota ? `+${diffMeta.basePc} PC` : '0 PC'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2">Win PCs</td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        {hasQuota ? `+${diffMeta.winPc} PC` : '0 PC'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2">Bonus PCs</td>
                      <td className="py-2 text-right font-semibold tabular-nums">
                        {hasQuota ? `Hingga +${diffMeta.maxBonusPc} PC` : '0 PC'}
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
      <AdaptiveModalShell
        isOpen={isCollectionModalOpen}
        onClose={() => setIsCollectionModalOpen(false)}
        title="Play Collection"
        subtitle={`${unlockedCount}/${totalCatalogCount} item terbuka`}
        icon={<Package className="w-5 h-5 text-[#C85A32]" />}
        maxWidthClass="md:max-w-xl"
        forceDark={isDark}
      >
        <div className="space-y-3.5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter Kategori Koleksi">
            {COLLECTION_FILTERS.map(({ id, label }) => {
              const active = collectionFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCollectionFilter(id)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-[2px] border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-[#C85A32] bg-[#C85A32] text-white'
                      : isDark
                      ? 'border-[#262626] bg-[#161616] text-[#A8A8A8] hover:text-[#F5F5F5]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44] hover:text-[#2B241E]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {collectionFilter === 'note_theme' && (
            <p
              className={`text-xs px-3 py-2 rounded-[2px] border ${
                isDark
                  ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44]'
              }`}
            >
              Note Pallete yang sudah terbuka otomatis tersedia di pembuat postingan
              Catatan Notomedia.
            </p>
          )}

          <div className="space-y-2">
            {filteredCatalogItems.map((item) => {
              const owned = wallet.unlocked_items.includes(item.id);
              const equipped = getEquippedIdForCategory(item.category) === item.id;
              const rarityMeta = NOTOPLAY_RARITY_META[item.rarity];

              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                    owned
                      ? isDark
                        ? 'border-[#262626] bg-[#161616]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2]'
                      : isDark
                      ? 'border-[#1E1E1E] bg-[#0D0D0D] opacity-60'
                      : 'border-[#EAE2D8] bg-[#F6F1EA] opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ItemMiniPreview item={item} isDark={isDark} />
                    <div className="min-w-0 flex flex-col">
                      <span className="text-sm font-bold truncate">{item.name}</span>
                      <span
                        className={`text-[11px] font-bold leading-tight mt-0.5 ${
                          isDark ? 'opacity-90' : ''
                        }`}
                        style={{ color: rarityMeta.colorHex }}
                      >
                        {rarityMeta.label}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {!owned ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold opacity-80 px-2">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Terkunci</span>
                      </span>
                    ) : equipped ? (
                      <button
                        type="button"
                        onClick={() => void handleToggleEquip(item)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                          isDark
                            ? 'border-[#C85A32] bg-[#C85A32]/15 text-[#F5F5F5]'
                            : 'border-[#C85A32] bg-[#FAF7F2] text-[#C85A32]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Lepas</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleToggleEquip(item)}
                        className="min-h-[38px] px-3 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
                      >
                        Pasang
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </AdaptiveModalShell>

      {activePage === 'trade' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-0 right-0 z-40 pointer-events-none">
            <div className="max-w-[680px] w-full mx-auto px-4 sm:px-5 flex justify-end">
              <button
                type="button"
                onClick={() => navigateToPage('account', 'left')}
                aria-label="Kembali ke Play Account"
                title="Kembali ke Play Account"
                className="pointer-events-auto w-14 h-14 rounded-full bg-[#C85A32] hover:bg-[#B24E29] text-white shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border border-black/25 dark:border-white/20 touch-manipulation focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#C85A32]"
              >
                <ArrowLeft className="w-6 h-6" />
                <span className="sr-only">Kembali ke Play Account</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

// =========================================================================
// Shared PLAY COINS Card Component
// =========================================================================

const PlayCoinsCard: React.FC<{
  playCoins: number;
  isDark: boolean;
  onOpenTrade?: () => void;
  pendingTradeCount?: number;
}> = ({ playCoins, isDark, onOpenTrade, pendingTradeCount = 0 }) => (
  <section
    className={`p-4 rounded-[2px] border ${
      isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
    }`}
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          aria-hidden="true"
          className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FB923C] via-[#F97316] to-[#EA580C] flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(249,115,22,0.45)]"
        >
          <span className="text-white font-black text-base tracking-tight select-none">
            PC
          </span>
        </div>
        <div className="min-w-0">
          <p
            className={`text-xs font-bold uppercase tracking-wider ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            PLAY COINS
          </p>
          <p className="text-3xl font-bold tabular-nums leading-tight truncate">
            {playCoins.toLocaleString('id-ID')}{' '}
            <span className="text-base font-bold text-[#C85A32]">PC</span>
          </p>
        </div>
      </div>

      {onOpenTrade && (
        <button
          type="button"
          onClick={onOpenTrade}
          aria-label={
            pendingTradeCount > 0
              ? `Buka Play Trade (${pendingTradeCount} penawaran masuk)`
              : 'Buka Play Trade'
          }
          title="Play Trade (Tukar Item & PC)"
          className={`relative ml-auto w-12 h-12 sm:w-14 sm:h-14 rounded-[2px] border shrink-0 flex items-center justify-center transition-colors active:scale-95 cursor-pointer touch-manipulation ${
            isDark
              ? 'border-[#333333] bg-[#141414] text-[#F5F5F5] hover:border-[#C85A32] hover:text-[#C85A32]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32] hover:text-[#C85A32]'
          }`}
        >
          <ArrowLeftRight className="w-6 h-6" />
          {pendingTradeCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#DC2626] text-white text-[11px] font-bold tabular-nums flex items-center justify-center border border-[#FFFDF9] dark:border-[#0A0A0A]">
              {pendingTradeCount > 9 ? '9+' : pendingTradeCount}
            </span>
          )}
        </button>
      )}
    </div>
  </section>
);

// =========================================================================
// Helper Preview Icon Inside Gacha Results & Play Account Collection
// =========================================================================

const ItemMiniPreview: React.FC<{ item: NotoplayCatalogItem; isDark: boolean }> = ({
  item,
  isDark,
}) => {
  if (item.category === 'frame') {
    return (
      <NotoplayAvatarFrame frameId={item.id} size="sm" shape="square">
        <div
          className={`w-9 h-9 rounded-[2px] flex items-center justify-center text-xs font-bold ${
            isDark ? 'bg-[#262626] text-[#F5F5F5]' : 'bg-[#EAE2D8] text-[#2B241E]'
          }`}
        >
          N
        </div>
      </NotoplayAvatarFrame>
    );
  }

  if (item.category === 'note_theme') {
    const bgOpt = item.noteBackgroundId
      ? getNoteBackgroundOption(item.noteBackgroundId)
      : null;
    return (
      <div
        className={`w-10 h-10 rounded-[2px] border shrink-0 ${bgOpt?.bgClass || ''} ${
          isDark ? 'border-[#333333]' : 'border-[#D9CEBF]'
        }`}
      />
    );
  }

  if (item.category === 'mini_badge') {
    return (
      <div
        className={`w-10 h-10 rounded-[2px] border flex items-center justify-center shrink-0 ${
          isDark ? 'border-[#262626] bg-[#1A1A1A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
        }`}
      >
        <NotoplayMiniBadge badgeId={item.id} size="sm" />
      </div>
    );
  }

  return (
    <div
      className={`w-12 h-12 rounded-[2px] border flex items-center justify-center shrink-0 overflow-hidden ${
        isDark ? 'border-[#262626] bg-[#1A1A1A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
      }`}
    >
      <NotoplayVirtualPet petId={item.id} size="sm" interactive={false} isDark={isDark} />
    </div>
  );
};

const ZonkStonePreview: React.FC<{ isDark: boolean }> = ({ isDark }) => (
  <div
    className={`w-10 h-10 rounded-[2px] border flex items-center justify-center shrink-0 ${
      isDark ? 'border-[#262626] bg-[#1A1A1A]' : 'border-[#D9CEBF] bg-[#F2ECE3]'
    }`}
  >
    <svg viewBox="0 0 32 32" fill="none" className="w-7 h-7" aria-hidden="true">
      <path
        d="M7 22.5L5.5 16.5L10.5 10.5L17.5 8.5L24.5 12L26.5 19.5L22 23.5H10.5L7 22.5Z"
        fill="#9CA3AF"
        stroke="#4B5563"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 10.5L14 14.5L20 13.5L24.5 12"
        stroke="#D1D5DB"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M13 18.5L16.5 19.5" stroke="#6B7280" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  </div>
);
