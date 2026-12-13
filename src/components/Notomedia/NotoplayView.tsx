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
  Clock,
  Gamepad2,
  Lock,
  Package,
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

const COLLECTION_FILTERS: {
  id: 'all' | NotoplayItemCategory;
  label: string;
}[] = [
  { id: 'all', label: 'Semua Kategori' },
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

  const navigateToPage = (targetId: NotoplayPageId, explicitDirection?: 'left' | 'right') => {
    if (targetId === activePage) return;
    const targetIdx = NOTOPLAY_PAGES.findIndex((p) => p.id === targetId);
    const direction =
      explicitDirection ?? (targetIdx >= currentIndex ? 'right' : 'left');
    playNotoplaySound('tap', muted);
    setSlideDir(direction);
    setAnimSeq((prev) => prev + 1);
    setActivePage(targetId);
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
    const gameMeta = NOTOPLAY_GAMES.find((g) => g.id === gameId) || NOTOPLAY_GAMES[0];
    const availability = evaluateGameAvailability(gameId, config);
    const quota = quotaByGame[gameId];
    const isPractice = quota.remaining <= 0;

    return (
      <div className="space-y-4">
        {/* Sub-page status & quota strip */}
        <div className={`p-3.5 rounded-[2px] border space-y-2 ${surfaceCardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">{GAME_PAGE_TITLES[gameId]}</h2>
              <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                {gameMeta.subtitle}
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                availability.isOpen
                  ? isDark
                    ? 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : isDark
                  ? 'border-[#333333] bg-[#171717] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#7B6F63]'
              }`}
            >
              {availability.statusLabel}
            </span>
          </div>

          <div
            className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums ${
              isDark ? 'border-[#262626] text-[#A8A8A8]' : 'border-[#EAE2D8] text-[#6F645A]'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#C85A32]" />
              {gameMeta.scheduleLabel}
            </span>
            <span>
              {isPractice
                ? `Mode Latihan (0 PC) · Kuota ${quota.limit}/${quota.limit} terpakai`
                : `Sisa kuota: ${quota.remaining}/${quota.limit} sesi (+${NOTOPLAY_BASE_REWARD_PC} PC, +${NOTOPLAY_WIN_BONUS_PC} PC bonus)`}
            </span>
          </div>
        </div>

        {/* Direct Full-Page Game Arena or Locked Notice */}
        {!availability.isOpen ? (
          <div
            className={`p-6 rounded-[2px] border text-center space-y-4 ${surfaceCardClass}`}
          >
            <div
              className={`w-12 h-12 mx-auto rounded-[2px] border flex items-center justify-center ${
                isDark
                  ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]'
                  : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#7B6F63]'
              }`}
            >
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <p className="text-sm font-bold">
                {GAME_PAGE_TITLES[gameId]} Sedang Tutup
              </p>
              <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                {availability.nextOpenHint}. Jadwal buka otomatis WIB: {gameMeta.scheduleLabel}.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => navigateToPage('gachapon', 'left')}
                className="min-h-[42px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
              >
                Ke Gachapon
              </button>
              <button
                type="button"
                onClick={() => navigateToPage('account', 'left')}
                className={`min-h-[42px] px-4 py-2 rounded-[2px] border text-xs font-semibold cursor-pointer ${
                  isDark
                    ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                }`}
              >
                Lihat Play Account
              </button>
            </div>
          </div>
        ) : (
          <div className={`p-4 sm:p-5 rounded-[2px] border ${surfaceCardClass}`}>
            {gameId === 'wordie' ? (
              <WordieArena
                isDark={isDark}
                muted={muted}
                isPractice={isPractice}
                onRecordSession={onRecordGameSession}
              />
            ) : gameId === 'memory' ? (
              <MemoryCardArena
                isDark={isDark}
                muted={muted}
                isPractice={isPractice}
                onRecordSession={onRecordGameSession}
              />
            ) : (
              <FastMathArena
                isDark={isDark}
                muted={muted}
                isPractice={isPractice}
                onRecordSession={onRecordGameSession}
              />
            )}
          </div>
        )}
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
            {/* 1. Kartu PLAY COINS (Tanpa tombol Putar Gachapon, koin bulat oranye PC bercahaya lembut) */}
            <section className={`p-4 rounded-[2px] border ${surfaceCardClass}`}>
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
                    {wallet.play_coins.toLocaleString('id-ID')}{' '}
                    <span className="text-base font-bold text-[#C85A32]">PC</span>
                  </p>
                </div>
              </div>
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
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold uppercase tracking-wide">
                            {gameDisplayTitle}
                          </span>
                          <span
                            aria-label={availability.isOpen ? 'Buka' : 'Tutup'}
                            title={availability.isOpen ? 'Buka' : 'Tutup'}
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              availability.isOpen ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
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
            {/* Compact Status Bar */}
            <div className={`p-3.5 rounded-[2px] border flex flex-wrap items-center justify-between gap-2 ${surfaceCardClass}`}>
              <div className="space-y-0.5">
                <p className="text-sm font-bold">Mesin Gachapon Notoplay</p>
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  Buka setiap hari tanpa batas putaran · Item duplikat otomatis jadi +10 PC
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToPage('account', 'left')}
                className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
                  isDark
                    ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                    : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                }`}
              >
                Koleksi ({unlockedCount}/{totalCatalogCount})
              </button>
            </div>

            {/* 2D Warm Editorial Gachapon Machine */}
            <div className={`p-4 sm:p-5 rounded-[2px] border space-y-5 ${surfaceCardClass}`}>
              <div className="flex flex-col sm:flex-row items-center gap-5">
                {/* Machine Illustration */}
                <div className="relative w-44 shrink-0 flex flex-col items-center select-none">
                  <svg
                    viewBox="0 0 180 210"
                    fill="none"
                    className={`w-44 h-52 ${gachaAnimating ? 'motion-safe:animate-pulse' : ''}`}
                    aria-hidden="true"
                  >
                    <path
                      d="M36 42C36 24 56 14 90 14C124 14 144 24 144 42H36Z"
                      fill="#C85A32"
                      stroke="#78350F"
                      strokeWidth="2.5"
                    />
                    <rect
                      x="30"
                      y="38"
                      width="120"
                      height="10"
                      rx="2"
                      fill="#A84824"
                      stroke="#78350F"
                      strokeWidth="2"
                    />
                    <rect
                      x="34"
                      y="48"
                      width="112"
                      height="86"
                      rx="8"
                      fill={isDark ? '#1A1A1A' : '#FFFDF9'}
                      stroke="#78350F"
                      strokeWidth="2.5"
                    />
                    <g className={gachaAnimating ? 'motion-safe:animate-bounce' : ''}>
                      <circle cx="62" cy="112" r="14" fill="#F59E0B" stroke="#78350F" strokeWidth="2" />
                      <path d="M48 112H76" stroke="#FFFDF9" strokeWidth="2" />
                      <circle cx="92" cy="110" r="15" fill="#10B981" stroke="#065F46" strokeWidth="2" />
                      <path d="M77 110H107" stroke="#FFFDF9" strokeWidth="2" />
                      <circle cx="120" cy="114" r="13" fill="#C85A32" stroke="#78350F" strokeWidth="2" />
                      <path d="M107 114H133" stroke="#FFFDF9" strokeWidth="2" />
                      <circle cx="76" cy="88" r="13" fill="#60A5FA" stroke="#1E3A8A" strokeWidth="2" />
                      <path d="M63 88H89" stroke="#FFFDF9" strokeWidth="2" />
                      <circle cx="106" cy="86" r="14" fill="#FBBF24" stroke="#92400E" strokeWidth="2" />
                      <path d="M92 86H120" stroke="#FFFDF9" strokeWidth="2" />
                    </g>
                    <path
                      d="M44 58V122"
                      stroke="#FFFFFF"
                      strokeWidth="3"
                      strokeLinecap="round"
                      opacity="0.45"
                    />
                    <rect
                      x="30"
                      y="134"
                      width="120"
                      height="64"
                      rx="4"
                      fill="#C85A32"
                      stroke="#78350F"
                      strokeWidth="2.5"
                    />
                    <circle cx="90" cy="156" r="15" fill="#FAF7F2" stroke="#78350F" strokeWidth="2" />
                    <g
                      style={{
                        transformOrigin: '90px 156px',
                        transform: gachaAnimating ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.55s ease-in-out',
                      }}
                    >
                      <rect x="77" y="153" width="26" height="6" rx="3" fill="#78350F" />
                      <circle cx="90" cy="156" r="3" fill="#F59E0B" />
                    </g>
                    <rect
                      x="64"
                      y="176"
                      width="52"
                      height="16"
                      rx="2"
                      fill="#2B241E"
                      stroke="#78350F"
                      strokeWidth="2"
                    />
                    {gachaAnimating && (
                      <circle
                        cx="90"
                        cy="184"
                        r="7"
                        fill="#F59E0B"
                        stroke="#FFFDF9"
                        strokeWidth="1.5"
                      />
                    )}
                  </svg>
                </div>

                {/* Spin Controls & Drop Rate Table */}
                <div className="flex-1 w-full space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold">Koleksi Kosmetik &amp; Virtual Pet</h2>
                    <p
                      className={`text-xs leading-relaxed ${
                        isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'
                      }`}
                    >
                      Dapatkan Ava Frame, Note Pallete, Stickon-Name, dan Virtual Pet untuk menghiasi profil Anda.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={
                        gachaAnimating ||
                        spinningGacha ||
                        wallet.play_coins < config.gacha_cost_single
                      }
                      onClick={() => void handleSpin(1)}
                      className="min-h-[48px] px-3 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-45 text-white flex flex-col items-center justify-center transition-colors cursor-pointer touch-manipulation"
                    >
                      <span className="text-xs sm:text-sm font-bold">Putar 1×</span>
                      <span className="text-[11px] font-semibold tabular-nums opacity-95">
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
                      className="min-h-[48px] px-3 py-2 rounded-[2px] bg-[#D97706] hover:bg-[#B45309] disabled:opacity-45 text-white flex flex-col items-center justify-center transition-colors cursor-pointer touch-manipulation"
                    >
                      <span className="text-xs sm:text-sm font-bold">Putar 5× Hemat</span>
                      <span className="text-[11px] font-semibold tabular-nums opacity-95">
                        {config.gacha_cost_multi} PC
                      </span>
                    </button>
                  </div>

                  {/* Drop Rate Odds Strip (Including Zonk) */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px] tabular-nums">
                    <div
                      className={`px-2 py-1.5 rounded-[2px] border flex items-center justify-between gap-1 ${
                        isDark ? NOTOPLAY_ZONK_META.darkBadgeClass : NOTOPLAY_ZONK_META.lightBadgeClass
                      }`}
                    >
                      <span className="font-semibold">{NOTOPLAY_ZONK_META.label}</span>
                      <span className="font-bold">{config.drop_rates.zonk}%</span>
                    </div>
                    {(['common', 'uncommon', 'rare', 'very_rare'] as const).map((rarity) => {
                      const meta = NOTOPLAY_RARITY_META[rarity];
                      const pct = config.drop_rates[rarity];
                      return (
                        <div
                          key={rarity}
                          className={`px-2 py-1.5 rounded-[2px] border flex items-center justify-between gap-1 ${
                            isDark ? meta.darkBadgeClass : meta.lightBadgeClass
                          }`}
                        >
                          <span className="font-semibold">{meta.label}</span>
                          <span className="font-bold">{pct}%</span>
                        </div>
                      );
                    })}
                  </div>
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
                            <div className="min-w-0 flex flex-col">
                              <span className="text-sm font-bold truncate">Batu</span>
                              <span
                                className="text-[11px] font-bold leading-tight mt-0.5"
                                style={{ color: NOTOPLAY_ZONK_META.colorHex }}
                              >
                                {NOTOPLAY_ZONK_META.label}
                              </span>
                            </div>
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

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigateToPage('account', 'left')}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
                      isDark
                        ? 'border-[#262626] bg-[#121212] text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                    }`}
                  >
                    Kelola di Play Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setGachaResults(null)}
                    className="min-h-[40px] px-4 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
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
    </div>
  );
};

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
