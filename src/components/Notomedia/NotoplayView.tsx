/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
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
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayGameType,
  NotoplayItemCategory,
  NotoplayWallet,
} from '../../types';
import {
  GachaPullResultItem,
  NOTOPLAY_BASE_REWARD_PC,
  NOTOPLAY_GAMES,
  NOTOPLAY_ITEM_CATALOG,
  NOTOPLAY_RARITY_META,
  NOTOPLAY_WIN_BONUS_PC,
  NOTOPLAY_ZONK_META,
  evaluateGameAvailability,
  getItemsByCategory,
  playNotoplaySound,
} from '../../lib/notoplayCatalog';
import { getNoteBackgroundOption } from '../../lib/notomediaContent';
import {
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

export type NotoplayPageId = 'account' | 'gachapon' | 'wordie' | 'memory' | 'math';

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
];

const GAME_PAGE_TITLES: Record<NotoplayGameType, string> = {
  wordie: 'WORDIE',
  memory: 'MEMORY CARDS',
  math: 'QUICK MATH',
};

const GAME_CONFIRM_RULES: Record<NotoplayGameType, string> = {
  wordie:
    'Tebak kata 5 huruf Bahasa Indonesia dalam 6 percobaan. Hijau menandakan huruf dan posisi tepat, sedangkan kuning menandakan huruf ada di posisi lain.',
  memory:
    'Cocokkan 8 pasang kartu ilustrasi kopi dan Notomee dengan jumlah langkah sesedikit mungkin.',
  math:
    'Jawab soal hitung cepat selama 45 detik dengan pengganda kombo hingga 3×. Raih minimal 80 poin untuk mendapatkan bonus menang.',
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
  config: NotoplayConfig;
  wallet: NotoplayWallet;
  quotaByGame: Record<NotoplayGameType, NotoplayGameQuota>;
  loading: boolean;
  spinningGacha: boolean;
  onRefresh: () => Promise<void>;
  onRecordGameSession: (input: {
    gameType: NotoplayGameType;
    score: number;
    won: boolean;
    moves?: number;
  }) => Promise<RecordGameSessionOutcome>;
  onSpinGachapon: (count: 1 | 5) => Promise<SpinGachaOutcome>;
  onEquipCosmetic: (
    category: NotoplayItemCategory,
    itemId: string | null
  ) => Promise<{ success: boolean; error?: string }>;
  onShowToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const NotoplayView: React.FC<NotoplayViewProps> = ({
  isDark,
  config,
  wallet,
  quotaByGame,
  loading,
  spinningGacha,
  onRefresh,
  onRecordGameSession,
  onSpinGachapon,
  onEquipCosmetic,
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
  const [gameSessionSeq, setGameSessionSeq] = useState(0);
  const [isCollectionModalOpen, setIsCollectionModalOpen] = useState(false);

  // Gachapon inline animation & result state (no modal)
  const [gachaAnimating, setGachaAnimating] = useState(false);
  const [gachaResults, setGachaResults] = useState<{
    pulls: GachaPullResultItem[];
    costSpent: number;
    duplicateRefund: number;
  } | null>(null);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const gachaResultsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!gachaResults || activePage !== 'gachapon') return;
    const rafId = window.requestAnimationFrame(() => {
      gachaResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activePage, gachaResults]);

  const currentIndex = NOTOPLAY_PAGES.findIndex((p) => p.id === activePage);
  const currentPageMeta = NOTOPLAY_PAGES[currentIndex] || NOTOPLAY_PAGES[1];
  const isFirstPage = currentIndex === 0;
  const isLastPage = currentIndex === NOTOPLAY_PAGES.length - 1;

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
      explicitDirection ?? (targetIdx >= currentIndex ? 'right' : 'left');
    playNotoplaySound('tap', muted);
    setSlideDir(direction);
    setAnimSeq((prev) => prev + 1);
    setActivePage(targetId);
    setIsSessionStarted(false);
    setIsPlayConfirmOpen(false);
    setGameSessionSeq((prev) => prev + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrevPage = () => {
    if (isFirstPage) {
      navigateToPage(NOTOPLAY_PAGES[NOTOPLAY_PAGES.length - 1].id, 'left');
    } else {
      navigateToPage(NOTOPLAY_PAGES[currentIndex - 1].id, 'left');
    }
  };

  const handleNextPage = () => {
    if (isLastPage) {
      navigateToPage(NOTOPLAY_PAGES[0].id, 'right');
    } else {
      navigateToPage(NOTOPLAY_PAGES[currentIndex + 1].id, 'right');
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0) {
        handleNextPage();
      } else {
        handlePrevPage();
      }
    }
  };

  const handleSpin = async (count: 1 | 5) => {
    if (gachaAnimating || spinningGacha) return;
    const cost = count === 5 ? config.gacha_cost_multi : config.gacha_cost_single;
    if (wallet.play_coins < cost) {
      onShowToast('error', `Play Coins belum cukup. Diperlukan ${cost} PC.`);
      return;
    }

    setGachaAnimating(true);
    playNotoplaySound('gacha', muted);

    window.setTimeout(async () => {
      const outcome = await onSpinGachapon(count);
      setGachaAnimating(false);

      if (!outcome.success) {
        onShowToast('error', outcome.error || 'Gagal memutar Gachapon.');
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

  const surfaceCardClass = isDark
    ? 'border-[#262626] bg-[#0A0A0A]'
    : 'border-[#D9CEBF] bg-[#FFFDF9]';

  // KPI calculations for Play Account
  const stats = wallet.game_stats;
  const totalPlayed = stats.wordie_played + stats.memory_played + stats.math_played;
  const totalWon = stats.wordie_won + stats.memory_won + stats.math_won;
  const winRatePct = totalPlayed > 0 ? Math.round((totalWon / totalPlayed) * 100) : 0;
  const unlockedCount = wallet.unlocked_items.length;
  const totalCatalogCount = NOTOPLAY_ITEM_CATALOG.length;
  const collectionPct =
    totalCatalogCount > 0 ? Math.round((unlockedCount / totalCatalogCount) * 100) : 0;

  const filteredCatalogItems = (
    collectionFilter === 'all'
      ? NOTOPLAY_ITEM_CATALOG
      : getItemsByCategory(collectionFilter)
  )
    .slice()
    .sort((a, b) => {
      const aOwned = wallet.unlocked_items.includes(a.id) ? 1 : 0;
      const bOwned = wallet.unlocked_items.includes(b.id) ? 1 : 0;
      return bOwned - aOwned;
    });

  const renderGameSubPage = (gameId: NotoplayGameType) => {
    const availability = evaluateGameAvailability(gameId, config);
    const quota = quotaByGame[gameId];
    const isPractice = quota.remaining <= 0;
    const isArenaLocked = !availability.isOpen || !isSessionStarted;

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
      className="font-sans pb-28"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top Sub-Navigation Shell (Directly starts with < | Colored Active Page | >) */}
      <section
        aria-label="Navigasi Halaman Notoplay"
        className={`border-b px-4 sm:px-5 py-3.5 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        {/* To Center-Style Left/Right Bar (Title Only, CAPSLOCK) */}
        <div className="flex items-stretch gap-0">
          <button
            type="button"
            onClick={handlePrevPage}
            aria-label={
              isFirstPage
                ? `Lompat ke ${NOTOPLAY_PAGES[NOTOPLAY_PAGES.length - 1].label}`
                : `Sebelumnya: ${NOTOPLAY_PAGES[currentIndex - 1].label}`
            }
            title={
              isFirstPage
                ? `Lompat ke ${NOTOPLAY_PAGES[NOTOPLAY_PAGES.length - 1].label}`
                : `Ke ${NOTOPLAY_PAGES[currentIndex - 1].label}`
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
                : `Berikutnya: ${NOTOPLAY_PAGES[currentIndex + 1].label}`
            }
            title={
              isLastPage
                ? `Kembali ke ${NOTOPLAY_PAGES[0].label}`
                : `Ke ${NOTOPLAY_PAGES[currentIndex + 1].label}`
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
      </section>

      {/* Directional Animated Sub-Page Body */}
      <div
        key={`${activePage}-${animSeq}`}
        className={`px-4 sm:px-5 pt-4 ${
          slideDir === 'right' ? 'tocenter-enter-right' : 'tocenter-enter-left'
        }`}
      >
        {/* ===============================================================
            HALAMAN 1: PLAY ACCOUNT
           =============================================================== */}
        {activePage === 'account' && (
          <div className="space-y-3.5">
            {/* 1. Kartu PLAY COINS */}
            <PlayCoinsCard playCoins={wallet.play_coins} isDark={isDark} />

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
                          Kuota main: {quota.remaining}/{quota.limit} tersisa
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
              {/* Centered 2D Realistic Gachapon Machine */}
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
                        <stop offset="65%" stopColor="#C85A32" />
                        <stop offset="100%" stopColor="#943B1B" />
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
                          stopColor={isDark ? '#242A33' : '#FFFFFF'}
                          stopOpacity={isDark ? '0.85' : '0.95'}
                        />
                        <stop
                          offset="60%"
                          stopColor={isDark ? '#15181E' : '#F4ECE3'}
                          stopOpacity={isDark ? '0.92' : '0.9'}
                        />
                        <stop
                          offset="100%"
                          stopColor={isDark ? '#0D1015' : '#E7DACB'}
                          stopOpacity="0.96"
                        />
                      </linearGradient>
                    </defs>

                    {/* Soft Floor Shadow */}
                    <ellipse
                      cx="130"
                      cy="298"
                      rx="86"
                      ry="8"
                      fill={isDark ? '#000000' : '#4E4339'}
                      opacity={isDark ? '0.55' : '0.16'}
                    />

                    {/* Machine Feet */}
                    <rect x="62" y="283" width="26" height="11" rx="3" fill="#4A2D1F" />
                    <rect x="172" y="283" width="26" height="11" rx="3" fill="#4A2D1F" />

                    {/* Top Metallic Finial Knob */}
                    <rect x="116" y="13" width="28" height="8" rx="3" fill="url(#gachaMetalGrad)" stroke="#5C3A24" strokeWidth="1.5" />
                    <circle cx="130" cy="11" r="6" fill="url(#gachaMetalGrad)" stroke="#5C3A24" strokeWidth="1.5" />

                    {/* Terracotta Curved Lid */}
                    <path
                      d="M54 44 C60 22 92 17 130 17 C168 17 200 22 206 44 Z"
                      fill="url(#gachaBodyGrad)"
                      stroke="#5C2612"
                      strokeWidth="2.2"
                    />
                    {/* Lid Highlight */}
                    <path
                      d="M72 34 C86 24 108 22 126 22"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      opacity="0.35"
                    />

                    {/* Upper Metallic Collar */}
                    <rect
                      x="48"
                      y="43"
                      width="164"
                      height="11"
                      rx="3"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.8"
                    />
                    <circle cx="58" cy="48.5" r="1.8" fill="#5C3A24" />
                    <circle cx="202" cy="48.5" r="1.8" fill="#5C3A24" />

                    {/* Curved Glass Dome Container */}
                    <path
                      d="M46 164 L44 96 C44 62 76 54 130 54 C184 54 216 62 216 96 L214 164 Z"
                      fill="url(#gachaGlassGrad)"
                      stroke="#5C3A24"
                      strokeWidth="2.2"
                    />
                    {/* Subtle Inner Glass Floor */}
                    <path
                      d="M48 156 Q130 163 212 156 L214 164 L46 164 Z"
                      fill={isDark ? '#0B0D11' : '#DFD2C3'}
                      opacity="0.65"
                    />

                    {/* 6 Two-Tone Capsules Inside Dome with Category Icons */}
                    {/* 1. Capsule Bottom-Left: Ava Frame (Gem Icon) */}
                    <g
                      className={gachaAnimating ? 'gacha-capsule-hop-1' : ''}
                      style={{ transformOrigin: '82px 136px' }}
                    >
                      <circle cx="82" cy="136" r="19" fill="#FFFDF9" fillOpacity="0.92" stroke="#78350F" strokeWidth="1.8" />
                      <path d="M63 136 A19 19 0 0 0 101 136 Z" fill="#F59E0B" />
                      <line x1="63" y1="136" x2="101" y2="136" stroke="#78350F" strokeWidth="1.8" />
                      {/* Mini Gem Icon in transparent top half */}
                      <polygon
                        points="82,121 89,126 86,133 78,133 75,126"
                        fill="#38BDF8"
                        stroke="#0369A1"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <path d="M75 126 H89" stroke="#E0F2FE" strokeWidth="1" />
                      <path d="M72 124 A12 12 0 0 1 82 119" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                    </g>

                    {/* 2. Capsule Bottom-Right: Stickon-Name (Crown/Smile Icon) */}
                    <g
                      className={gachaAnimating ? 'gacha-capsule-hop-3' : ''}
                      style={{ transformOrigin: '178px 135px' }}
                    >
                      <circle cx="178" cy="135" r="19" fill="#FFFDF9" fillOpacity="0.92" stroke="#78350F" strokeWidth="1.8" />
                      <path d="M159 135 A19 19 0 0 0 197 135 Z" fill="#E05A38" />
                      <line x1="159" y1="135" x2="197" y2="135" stroke="#78350F" strokeWidth="1.8" />
                      {/* Mini Crown Icon in transparent top half */}
                      <path
                        d="M170 132 L171 122 L175 127 L178 120 L181 127 L185 122 L186 132 Z"
                        fill="#FBBF24"
                        stroke="#92400E"
                        strokeWidth="1.1"
                        strokeLinejoin="round"
                      />
                      <path d="M168 123 A12 12 0 0 1 178 118" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                    </g>

                    {/* 3. Capsule Bottom-Center: Virtual Pet (Cute Animal Silhouette) */}
                    <g
                      className={gachaAnimating ? 'gacha-capsule-hop-2' : ''}
                      style={{ transformOrigin: '130px 139px' }}
                    >
                      <circle cx="130" cy="139" r="20" fill="#FFFDF9" fillOpacity="0.94" stroke="#065F46" strokeWidth="1.8" />
                      <path d="M110 139 A20 20 0 0 0 150 139 Z" fill="#10B981" />
                      <line x1="110" y1="139" x2="150" y2="139" stroke="#065F46" strokeWidth="1.8" />
                      {/* Mini Cute Animal (Cat/Bear) Silhouette in transparent top half */}
                      <path
                        d="M123 136 C123 130 126 126 130 126 C134 126 137 130 137 136 Z"
                        fill="#8C5A3C"
                      />
                      <circle cx="125" cy="126" r="2.3" fill="#8C5A3C" />
                      <circle cx="135" cy="126" r="2.3" fill="#8C5A3C" />
                      <circle cx="128" cy="131" r="0.9" fill="#FFFDF9" />
                      <circle cx="132" cy="131" r="0.9" fill="#FFFDF9" />
                      <path d="M119 126 A13 13 0 0 1 130 121" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                    </g>

                    {/* 4. Capsule Mid-Left: Note Pallete (Color Swatch Palette Icon) */}
                    <g
                      className={gachaAnimating ? 'gacha-capsule-hop-2' : ''}
                      style={{ transformOrigin: '101px 103px' }}
                    >
                      <circle cx="101" cy="103" r="18.5" fill="#FFFDF9" fillOpacity="0.92" stroke="#1E3A8A" strokeWidth="1.8" />
                      <path d="M82.5 103 A18.5 18.5 0 0 0 119.5 103 Z" fill="#3B82F6" />
                      <line x1="82.5" y1="103" x2="119.5" y2="103" stroke="#1E3A8A" strokeWidth="1.8" />
                      {/* Mini Color Swatch Palette Icon in transparent top half */}
                      <rect x="93" y="90" width="16" height="10" rx="2" fill="#FDE68A" stroke="#78350F" strokeWidth="1" />
                      <circle cx="96.5" cy="95" r="1.6" fill="#EF4444" />
                      <circle cx="101" cy="95" r="1.6" fill="#10B981" />
                      <circle cx="105.5" cy="95" r="1.6" fill="#6366F1" />
                      <path d="M91 91 A11 11 0 0 1 101 86" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                    </g>

                    {/* 5. Capsule Mid-Right: Batu (Stone Icon) */}
                    <g
                      className={gachaAnimating ? 'gacha-capsule-hop-1' : ''}
                      style={{ transformOrigin: '158px 104px' }}
                    >
                      <circle cx="158" cy="104" r="18.5" fill="#FFFDF9" fillOpacity="0.92" stroke="#334155" strokeWidth="1.8" />
                      <path d="M139.5 104 A18.5 18.5 0 0 0 176.5 104 Z" fill="#64748B" />
                      <line x1="139.5" y1="104" x2="176.5" y2="104" stroke="#334155" strokeWidth="1.8" />
                      {/* Mini Rock / Stone Icon in transparent top half */}
                      <path
                        d="M150 101 L149 96 L154 91 L161 90 L166 94 L167 101 Z"
                        fill="#9CA3AF"
                        stroke="#4B5563"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <path d="M154 91 L157 95 L162 94" stroke="#E5E7EB" strokeWidth="1" strokeLinecap="round" />
                      <path d="M148 92 A11 11 0 0 1 158 87" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
                    </g>

                    {/* 6. Capsule Top-Center: Rare Sparkle / Emoticon Capsule */}
                    <g
                      className={gachaAnimating ? 'gacha-capsule-hop-3' : ''}
                      style={{ transformOrigin: '130px 76px' }}
                    >
                      <circle cx="130" cy="76" r="17.5" fill="#FFFDF9" fillOpacity="0.92" stroke="#831843" strokeWidth="1.8" />
                      <path d="M112.5 76 A17.5 17.5 0 0 0 147.5 76 Z" fill="#EC4899" />
                      <line x1="112.5" y1="76" x2="147.5" y2="76" stroke="#831843" strokeWidth="1.8" />
                      {/* Mini Star / Emoticon Face in transparent top half */}
                      <circle cx="130" cy="67.5" r="5.5" fill="#FDE047" stroke="#92400E" strokeWidth="1.1" />
                      <circle cx="128.2" cy="66.8" r="0.8" fill="#78350F" />
                      <circle cx="131.8" cy="66.8" r="0.8" fill="#78350F" />
                      <path d="M128 69.2 Q130 71 132 69.2" stroke="#78350F" strokeWidth="1" strokeLinecap="round" />
                      <path d="M120 65 A10 10 0 0 1 130 60" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
                    </g>

                    {/* Glass Specular Reflections */}
                    <path
                      d="M57 74 C53 96 53 125 56 150"
                      stroke="#FFFFFF"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      opacity="0.52"
                    />
                    <path
                      d="M64 66 C74 60 88 58 102 58"
                      stroke="#FFFFFF"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      opacity="0.45"
                    />
                    <path
                      d="M202 82 C205 102 205 126 202 146"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      opacity="0.28"
                    />

                    {/* Middle Metallic Divider Band */}
                    <rect
                      x="42"
                      y="163"
                      width="176"
                      height="11"
                      rx="3"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.8"
                    />

                    {/* Lower Enamel Dispenser Body */}
                    <rect
                      x="46"
                      y="174"
                      width="168"
                      height="110"
                      rx="7"
                      fill="url(#gachaBodyGrad)"
                      stroke="#5C2612"
                      strokeWidth="2.2"
                    />

                    {/* Subtle Decorative Side Panels */}
                    <line x1="60" y1="184" x2="60" y2="274" stroke="#7C2D12" strokeWidth="1.5" opacity="0.35" />
                    <line x1="200" y1="184" x2="200" y2="274" stroke="#7C2D12" strokeWidth="1.5" opacity="0.35" />

                    {/* Coin Slot Mechanism (Upper-Right of Cabinet) */}
                    <rect
                      x="169"
                      y="186"
                      width="24"
                      height="32"
                      rx="3"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.6"
                    />
                    <rect x="179" y="193" width="4" height="14" rx="1.5" fill="#2B241E" />
                    <circle cx="181" cy="212" r="2.2" fill="#78350F" opacity="0.7" />

                    {/* Center Turn Dial Plate & Rotating Crank */}
                    <circle
                      cx="126"
                      cy="210"
                      r="27"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="2"
                    />
                    <circle
                      cx="126"
                      cy="210"
                      r="21"
                      fill={isDark ? '#1A1613' : '#FAF7F2'}
                      stroke="#78350F"
                      strokeWidth="1.6"
                    />
                    {/* Dial Notch Marks */}
                    <line x1="126" y1="191" x2="126" y2="195" stroke="#9C7A54" strokeWidth="1.5" />
                    <line x1="126" y1="225" x2="126" y2="229" stroke="#9C7A54" strokeWidth="1.5" />
                    <line x1="107" y1="210" x2="111" y2="210" stroke="#9C7A54" strokeWidth="1.5" />
                    <line x1="141" y1="210" x2="145" y2="210" stroke="#9C7A54" strokeWidth="1.5" />

                    {/* Rotating Turn Crank (Full 360° spin on gachaAnimating) */}
                    <g
                      className={gachaAnimating ? 'gacha-dial-spin' : ''}
                      style={{ transformOrigin: '126px 210px' }}
                    >
                      <rect
                        x="102"
                        y="205"
                        width="48"
                        height="10"
                        rx="5"
                        fill="url(#gachaMetalGrad)"
                        stroke="#5C3A24"
                        strokeWidth="1.8"
                      />
                      <circle cx="126" cy="210" r="5" fill="#C85A32" stroke="#5C2612" strokeWidth="1.4" />
                    </g>

                    {/* Capsule Exit Chute Door (Bottom Center) */}
                    <rect
                      x="86"
                      y="245"
                      width="88"
                      height="33"
                      rx="5"
                      fill="url(#gachaMetalGrad)"
                      stroke="#5C3A24"
                      strokeWidth="1.8"
                    />
                    <rect
                      x="92"
                      y="250"
                      width="76"
                      height="24"
                      rx="3"
                      fill="#1B1612"
                      stroke="#4A2D1F"
                      strokeWidth="1.4"
                    />

                    {/* Dispensed Capsule Dropping Into Chute */}
                    {gachaAnimating && (
                      <g className="gacha-capsule-drop" style={{ transformOrigin: '130px 262px' }}>
                        <circle cx="130" cy="262" r="10.5" fill="#FFFDF9" stroke="#78350F" strokeWidth="1.6" />
                        <path d="M119.5 262 A10.5 10.5 0 0 0 140.5 262 Z" fill="#F59E0B" />
                        <line x1="119.5" y1="262" x2="140.5" y2="262" stroke="#78350F" strokeWidth="1.5" />
                      </g>
                    )}

                    {/* Translucent Hinged Flap Lines Over Chute */}
                    <rect
                      x="93"
                      y="251"
                      width="74"
                      height="11"
                      rx="2"
                      fill="#FFFFFF"
                      opacity="0.12"
                    />
                  </svg>
                </div>
              </div>

              {/* 2 Round Knob Spin Buttons */}
              <div className="flex items-center justify-center gap-5 sm:gap-8">
                <button
                  type="button"
                  disabled={
                    gachaAnimating ||
                    spinningGacha ||
                    wallet.play_coins < config.gacha_cost_single
                  }
                  onClick={() => void handleSpin(1)}
                  className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white border-[3px] flex flex-col items-center justify-center overflow-hidden shadow-md transition-all active:scale-95 cursor-pointer touch-manipulation ${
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
                  className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#D97706] hover:bg-[#B45309] disabled:opacity-45 text-white border-[3px] flex flex-col items-center justify-center overflow-hidden shadow-md transition-all active:scale-95 cursor-pointer touch-manipulation ${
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
      </div>

      {/* Modal Konfirmasi PLAY Sebelum Membuka Arena Game */}
      {(activePage === 'wordie' || activePage === 'memory' || activePage === 'math') && (() => {
        const confirmGameId: NotoplayGameType = activePage;
        const confirmQuota = quotaByGame[confirmGameId];
        const maxReward = NOTOPLAY_BASE_REWARD_PC + NOTOPLAY_WIN_BONUS_PC;
        const hasQuota = confirmQuota.remaining > 0;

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
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-[2px] border space-y-1.5 ${
                  isDark ? 'border-[#262626] bg-[#161616]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                }`}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-[#C85A32]">
                  Aturan Singkat
                </p>
                <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-[#E5E5E5]' : 'text-[#2B241E]'}`}>
                  {GAME_CONFIRM_RULES[confirmGameId]}
                </p>
              </div>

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
                    <span>Hadiah Play Coins</span>
                  </span>
                  <span className="text-xs font-bold tabular-nums">
                    Kuota: {confirmQuota.remaining}/{confirmQuota.limit}
                  </span>
                </div>

                {hasQuota ? (
                  <p className="text-xs sm:text-sm leading-relaxed tabular-nums">
                    <strong>+{NOTOPLAY_BASE_REWARD_PC} PC</strong> selesai bermain +{' '}
                    <strong>+{NOTOPLAY_WIN_BONUS_PC} PC</strong> bonus menang (hingga{' '}
                    <strong>+{maxReward} PC</strong>).
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm leading-relaxed tabular-nums">
                    <strong>Mode Latihan (0 PC)</strong> — kuota hadiah harian telah habis,
                    permainan tetap dapat dimainkan tanpa tambahan Play Coins.
                  </p>
                )}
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
    </div>
  );
};

// =========================================================================
// Shared PLAY COINS Card Component
// =========================================================================

const PlayCoinsCard: React.FC<{ playCoins: number; isDark: boolean }> = ({
  playCoins,
  isDark,
}) => (
  <section
    className={`p-4 rounded-[2px] border ${
      isDark ? 'border-[#262626] bg-[#0A0A0A]' : 'border-[#D9CEBF] bg-[#FFFDF9]'
    }`}
  >
    <div className="flex items-center gap-3.5">
      <div
        aria-hidden="true"
        className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FB923C] via-[#F97316] to-[#EA580C] flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(249,115,22,0.45)]"
      >
        <span className="text-white font-black text-base tracking-tight select-none">
          PC
        </span>
      </div>
      <div>
        <p
          className={`text-xs font-bold uppercase tracking-wider ${
            isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
          }`}
        >
          PLAY COINS
        </p>
        <p className="text-3xl font-bold tabular-nums leading-tight">
          {playCoins.toLocaleString('id-ID')}{' '}
          <span className="text-base font-bold text-[#C85A32]">PC</span>
        </p>
      </div>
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
