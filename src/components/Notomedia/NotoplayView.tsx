/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  Award,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Coins,
  Frame,
  Gamepad2,
  Grid3X3,
  Heart,
  Layers,
  Lock,
  Package,
  Palette,
  RefreshCw,
  Sparkles,
  Trophy,
  UserCheck,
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
  evaluateGameAvailability,
  getItemsByCategory,
  getWibTodayLabel,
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
  Icon: React.ComponentType<{ className?: string }>;
}

const NOTOPLAY_PAGES: NotoplayPageMeta[] = [
  {
    id: 'account',
    label: 'Play Account',
    accent: '#8C6D4F',
    border: '#72573E',
    Icon: UserCheck,
  },
  {
    id: 'gachapon',
    label: 'Gachapon',
    accent: '#C85A32',
    border: '#A84824',
    Icon: Sparkles,
  },
  {
    id: 'wordie',
    label: 'Wordie',
    accent: '#059669',
    border: '#047857',
    Icon: Grid3X3,
  },
  {
    id: 'memory',
    label: 'Memory Cards',
    accent: '#B45309',
    border: '#92400E',
    Icon: Layers,
  },
  {
    id: 'math',
    label: 'Quick Math',
    accent: '#2563EB',
    border: '#1D4ED8',
    Icon: Calculator,
  },
];

const GAME_PAGE_TITLES: Record<NotoplayGameType, string> = {
  wordie: 'Wordie',
  memory: 'Memory Cards',
  math: 'Quick Math',
};

const COLLECTION_FILTERS: {
  id: 'all' | NotoplayItemCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'all', label: 'Semua', Icon: Package },
  { id: 'frame', label: 'Bingkai Avatar', Icon: Frame },
  { id: 'note_theme', label: 'Tema Catatan', Icon: Palette },
  { id: 'mini_badge', label: 'Lencana Mini', Icon: Award },
  { id: 'pet', label: 'Virtual Pet', Icon: Heart },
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

  const currentIndex = NOTOPLAY_PAGES.findIndex((p) => p.id === activePage);
  const currentPageMeta = NOTOPLAY_PAGES[currentIndex] || NOTOPLAY_PAGES[1];
  const CurrentPageIcon = currentPageMeta.Icon;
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

  const wibTodayText = getWibTodayLabel();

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
        (p) => p.item.rarity === 'epic' || p.item.rarity === 'legendary'
      );
      playNotoplaySound(hasRareOrBetter ? 'rare' : 'win', muted);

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
      {/* Top Sub-Navigation Shell (To Center Style: < | Colored Active Page | > + 5 Horizontal Tabs) */}
      <section
        aria-label="Navigasi Halaman Notoplay"
        className={`border-b px-4 sm:px-5 pt-4 pb-3.5 space-y-3 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        {/* Compact Header Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gamepad2 className="w-4.5 h-4.5 text-[#C85A32] shrink-0" />
            <span className="text-sm font-bold tracking-tight">Notoplay</span>
            <span className={`text-xs truncate ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
              · {wibTodayText}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2 py-1 rounded-[2px] border text-xs font-bold tabular-nums ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
              }`}
            >
              {wallet.play_coins.toLocaleString('id-ID')}{' '}
              <span className="text-[#C85A32]">PC</span>
            </span>

            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Aktifkan suara game' : 'Matikan suara game'}
              title={muted ? 'Aktifkan suara game' : 'Matikan suara game'}
              className={`min-w-[38px] min-h-[38px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E]'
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
              className={`min-w-[38px] min-h-[38px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E]'
              }`}
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin text-[#C85A32]' : ''}`}
              />
            </button>
          </div>
        </div>

        {/* To Center-Style Left/Right Bar */}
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
            className="flex-1 min-w-0 rounded-none border px-3.5 py-2.5 flex items-center justify-center gap-2 transition-colors duration-200"
            style={{
              backgroundColor: currentPageMeta.accent,
              borderColor: currentPageMeta.border,
              color: '#FFFFFF',
            }}
          >
            <div
              className="w-7 h-7 rounded-[2px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.18)',
                color: '#FFFFFF',
              }}
            >
              <CurrentPageIcon className="w-4 h-4" />
            </div>
            <h1
              className="text-base sm:text-lg font-bold tracking-tight leading-tight truncate"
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

        {/* Horizontal 5-Page Tab Strip */}
        <div
          role="tablist"
          aria-label="Pilih Sub-Halaman Notoplay"
          className="flex items-center gap-1.5 overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none pb-0.5"
        >
          {NOTOPLAY_PAGES.map((page) => {
            const active = page.id === activePage;
            const TabIcon = page.Icon;
            return (
              <button
                key={page.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => navigateToPage(page.id)}
                className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation ${
                  active
                    ? 'text-white'
                    : isDark
                    ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#594E44] hover:text-[#2B241E]'
                }`}
                style={
                  active
                    ? {
                        backgroundColor: page.accent,
                        borderColor: page.border,
                        color: '#FFFFFF',
                      }
                    : undefined
                }
              >
                <TabIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{page.label}</span>
              </button>
            );
          })}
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
          <div className="space-y-5">
            {/* 1. Kartu PLAY COINS (Tanpa kata SALDO) */}
            <section className={`p-4 sm:p-5 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-[2px] bg-[#C85A32]/15 border border-[#C85A32]/40 flex items-center justify-center shrink-0">
                    <Coins className="w-6 h-6 text-[#C85A32]" />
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

                <button
                  type="button"
                  onClick={() => navigateToPage('gachapon', 'right')}
                  className="min-h-[42px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Putar Gachapon</span>
                </button>
              </div>
            </section>

            {/* 2. Bagian Play Time (Sisa Kuota Harian 3 Game + Tombol Pintas ke Sub-Halaman Game) */}
            <section className={`p-4 sm:p-5 rounded-[2px] border space-y-3 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider">Play Time</h2>
                <span className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  Kuota Hadiah Hari Ini (WIB)
                </span>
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
                  const isPractice = quota.remaining <= 0;
                  const gameDisplayTitle = GAME_PAGE_TITLES[game.id];

                  return (
                    <div
                      key={game.id}
                      className="p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold">{gameDisplayTitle}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              availability.isOpen
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : isDark
                                ? 'text-[#8C8C8C]'
                                : 'text-[#7B6F63]'
                            }`}
                          >
                            · {availability.isOpen ? 'Buka' : 'Tutup'}
                          </span>
                        </div>
                        <p
                          className={`text-xs tabular-nums ${
                            isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                          }`}
                        >
                          {isPractice
                            ? `0/${quota.limit} tersisa (Mode Latihan)`
                            : `${quota.remaining}/${quota.limit} sesi berhadiah tersisa`}{' '}
                          · {game.scheduleLabel}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigateToPage(game.id, 'right')}
                        className={`shrink-0 min-h-[40px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors touch-manipulation ${
                          availability.isOpen
                            ? 'border-[#C85A32] bg-[#C85A32] hover:bg-[#B24E29] text-white'
                            : isDark
                            ? 'border-[#262626] bg-[#141414] text-[#A8A8A8] hover:text-[#F5F5F5]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44] hover:text-[#2B241E]'
                        }`}
                      >
                        <span>
                          {!availability.isOpen
                            ? 'Lihat'
                            : isPractice
                            ? 'Latihan'
                            : 'Mainkan'}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 3. Bagian KPI Notoplay */}
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider">KPI Notoplay</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className={`p-3.5 rounded-[2px] border space-y-1 ${surfaceCardClass}`}>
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

                <div className={`p-3.5 rounded-[2px] border space-y-1 ${surfaceCardClass}`}>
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

                <div className={`p-3.5 rounded-[2px] border space-y-1 ${surfaceCardClass}`}>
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

            {/* 4. Bagian Koleksi & Pasang (Langsung di Halaman, Tanpa Modal) */}
            <section className={`p-4 sm:p-5 rounded-[2px] border space-y-3.5 ${surfaceCardClass}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#C85A32]" />
                  <h2 className="text-sm font-bold uppercase tracking-wider">
                    Koleksi &amp; Pasang
                  </h2>
                </div>
                <span className={`text-xs font-semibold tabular-nums ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                  {unlockedCount}/{totalCatalogCount} terbuka
                </span>
              </div>

              {/* Horizontal Category Filter Buttons */}
              <div
                role="tablist"
                aria-label="Filter Kategori Koleksi"
                className="flex items-center gap-1.5 overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none pb-0.5"
              >
                {COLLECTION_FILTERS.map(({ id, label, Icon }) => {
                  const active = collectionFilter === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCollectionFilter(id)}
                      className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation ${
                        active
                          ? 'border-[#C85A32] bg-[#C85A32] text-white'
                          : isDark
                          ? 'border-[#262626] bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                          : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44] hover:text-[#2B241E]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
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
                  Tema Catatan yang sudah terbuka otomatis tersedia di pembuat postingan
                  Catatan Notomedia.
                </p>
              )}

              {/* Direct Item Grid / List */}
              <div className="space-y-2.5">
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
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold truncate">{item.name}</span>
                            <span
                              className={`text-[11px] font-bold ${
                                isDark ? 'opacity-90' : ''
                              }`}
                              style={{ color: rarityMeta.colorHex }}
                            >
                              · {rarityMeta.label}
                            </span>
                          </div>
                          <p
                            className={`text-[11px] leading-snug ${
                              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                            }`}
                          >
                            {item.description}
                          </p>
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
                className={`min-h-[38px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  isDark
                    ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
                    : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                }`}
              >
                <Package className="w-3.5 h-3.5 text-[#C85A32]" />
                <span>Koleksi ({unlockedCount}/{totalCatalogCount})</span>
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
                      Dapatkan Bingkai Avatar, Tema Latar Catatan Eksklusif, Lencana Mini, dan
                      Virtual Pet kawaii bertema kafe yang tampil di profil Anda.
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

                  {/* Drop Rate Odds Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] tabular-nums">
                    {(['common', 'rare', 'epic', 'legendary'] as const).map((rarity) => {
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

            {/* Inline Spin Results Card (No Modal) */}
            {gachaResults && (
              <section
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
                    const rarityMeta = NOTOPLAY_RARITY_META[pull.item.rarity];
                    const isEquipped =
                      getEquippedIdForCategory(pull.item.category) === pull.item.id;
                    return (
                      <div
                        key={`${pull.item.id}-${idx}`}
                        className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                          isDark
                            ? 'border-[#262626] bg-[#121212]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ItemMiniPreview item={pull.item} isDark={isDark} />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold truncate">{pull.item.name}</span>
                              <span
                                className="text-[11px] font-bold"
                                style={{ color: rarityMeta.colorHex }}
                              >
                                · {rarityMeta.label}
                              </span>
                            </div>
                            <p
                              className={`text-[11px] ${
                                isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                              }`}
                            >
                              {pull.isDuplicate
                                ? `Duplikat → dikonversi +${pull.refundCoins} PC`
                                : 'Item baru terbuka di Play Account!'}
                            </p>
                          </div>
                        </div>

                        {!pull.isDuplicate && (
                          <button
                            type="button"
                            onClick={() => void handleToggleEquip(pull.item)}
                            className={`shrink-0 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold cursor-pointer ${
                              isEquipped
                                ? 'border border-[#C85A32] text-[#C85A32]'
                                : 'bg-[#C85A32] hover:bg-[#B24E29] text-white'
                            }`}
                          >
                            {isEquipped ? 'Terpasang' : 'Pasang'}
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
