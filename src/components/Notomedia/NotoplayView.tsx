/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Coins,
  Gamepad2,
  Sparkles,
  Volume2,
  VolumeX,
  Lock,
  Clock,
  Check,
  Package,
  X,
  Palette,
  Frame,
  Award,
  Heart,
  RefreshCw,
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
  NOTOPLAY_GAMES,
  NOTOPLAY_ITEM_CATALOG,
  NOTOPLAY_RARITY_META,
  evaluateGameAvailability,
  getItemsByCategory,
  getNotoplayItemById,
  getWibTodayLabel,
  playNotoplaySound,
} from '../../lib/notoplayCatalog';
import { getNoteBackgroundOption } from '../../lib/notomediaContent';
import { NotoplayGameQuota, RecordGameSessionOutcome, SpinGachaOutcome } from '../../hooks/useNotoplay';
import { NotoplayGameModal } from './NotoplayGames';
import {
  NotoplayAvatarFrame,
  NotoplayMiniBadge,
  NotoplayVirtualPet,
} from './NotoplayCosmetics';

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

const COLLECTION_TABS: {
  id: NotoplayItemCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'frame', label: 'Bingkai Avatar', Icon: Frame },
  { id: 'note_theme', label: 'Tema Catatan', Icon: Palette },
  { id: 'mini_badge', label: 'Lencana Mini', Icon: Award },
  { id: 'pet', label: 'Virtual Pet', Icon: Heart },
];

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
  const [activeGameModal, setActiveGameModal] = useState<NotoplayGameType | null>(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionTab, setCollectionTab] = useState<NotoplayItemCategory>('frame');
  const [muted, setMuted] = useState(false);

  // Gachapon animation & result modal state
  const [gachaAnimating, setGachaAnimating] = useState(false);
  const [gachaResults, setGachaResults] = useState<{
    pulls: GachaPullResultItem[];
    costSpent: number;
    duplicateRefund: number;
  } | null>(null);

  const wibTodayText = getWibTodayLabel();
  const totalRemainingQuota =
    quotaByGame.wordie.remaining + quotaByGame.memory.remaining + quotaByGame.math.remaining;

  const handleLaunchGame = (gameType: NotoplayGameType) => {
    const availability = evaluateGameAvailability(gameType, config);
    if (!availability.isOpen) {
      onShowToast(
        'info',
        `${NOTOPLAY_GAMES.find((g) => g.id === gameType)?.title || 'Game'} sedang tutup (${availability.nextOpenHint}).`
      );
      return;
    }
    playNotoplaySound('tap', muted);
    setActiveGameModal(gameType);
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

    // Wait ~650ms for crank twist & capsule drop animation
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

  return (
    <div className="font-sans pb-28">
      {/* 1. Compact Notoplay Header */}
      <section
        className={`border-b px-4 sm:px-5 py-4 space-y-3 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Gamepad2 className="w-5 h-5 text-[#C85A32] shrink-0" />
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">Notoplay</h1>
            </div>
            <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
              {wibTodayText} · Kuota hadiah tersisa hari ini:{' '}
              <span className="font-bold tabular-nums text-[#C85A32]">
                {totalRemainingQuota}/9 sesi
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Aktifkan suara game' : 'Matikan suara game'}
              title={muted ? 'Aktifkan suara game' : 'Matikan suara game'}
              className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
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
              className={`min-w-[40px] min-h-[40px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] text-[#A8A8A8] hover:text-[#F5F5F5]'
                  : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#6F645A] hover:text-[#2B241E]'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#C85A32]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Play Coins Balance + Koleksi & Pasang Action Bar */}
        <div
          className={`p-3 rounded-[2px] border flex flex-wrap items-center justify-between gap-3 ${surfaceCardClass}`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-[2px] bg-[#C85A32]/15 border border-[#C85A32]/40 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-[#C85A32]" />
            </div>
            <div>
              <p
                className={`text-[11px] font-semibold uppercase tracking-wider ${
                  isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                }`}
              >
                Saldo Play Coins
              </p>
              <p className="text-lg font-bold tabular-nums leading-tight">
                {wallet.play_coins.toLocaleString('id-ID')}{' '}
                <span className="text-xs font-bold text-[#C85A32]">PC</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCollectionOpen(true)}
            className={`min-h-[42px] px-3.5 py-2 rounded-[2px] border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer touch-manipulation ${
              isDark
                ? 'border-[#C85A32]/60 bg-[#C85A32]/15 text-[#F5F5F5] hover:bg-[#C85A32]/25'
                : 'border-[#C85A32]/50 bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32] hover:bg-[#F4ECE1]'
            }`}
          >
            <Package className="w-4 h-4 text-[#C85A32] shrink-0" />
            <span>Koleksi &amp; Pasang ({wallet.unlocked_items.length}/{NOTOPLAY_ITEM_CATALOG.length})</span>
          </button>
        </div>
      </section>

      {/* 2. Three Core Scheduled Games */}
      <section
        className={`border-b px-4 sm:px-5 py-5 space-y-3.5 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wider">Game Harian (WIB)</h2>
          <span className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
            Maks. 3 sesi berhadiah / game / hari
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {NOTOPLAY_GAMES.map((game) => {
            const availability = evaluateGameAvailability(game.id, config);
            const quota = quotaByGame[game.id];
            const isPracticeOnly = quota.remaining <= 0;

            return (
              <div
                key={game.id}
                className={`p-4 rounded-[2px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition-colors ${surfaceCardClass} ${
                  !availability.isOpen ? 'opacity-80' : ''
                }`}
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold">{game.title}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold uppercase tracking-wider ${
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

                  <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'}`}>
                    {game.subtitle}
                  </p>

                  <div
                    className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#C85A32]" />
                      {game.scheduleLabel}
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-[#C85A32]">{game.rewardSummary}</span>
                    <span>·</span>
                    <span>
                      Kuota: {quota.remaining}/{quota.limit} tersisa
                    </span>
                  </div>
                </div>

                <div className="shrink-0">
                  {availability.isOpen ? (
                    <button
                      type="button"
                      onClick={() => handleLaunchGame(game.id)}
                      className={`w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-[2px] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${
                        isPracticeOnly
                          ? isDark
                            ? 'border border-[#C85A32]/60 bg-[#171717] text-[#F5F5F5] hover:bg-[#C85A32]/20'
                            : 'border border-[#C85A32] bg-[#FAF7F2] text-[#C85A32] hover:bg-[#C85A32] hover:text-white'
                          : 'bg-[#C85A32] hover:bg-[#B24E29] text-white'
                      }`}
                    >
                      <Gamepad2 className="w-4 h-4 shrink-0" />
                      <span>{isPracticeOnly ? 'Mode Latihan (0 PC)' : 'Mainkan'}</span>
                    </button>
                  ) : (
                    <div
                      className={`min-h-[40px] px-3 py-2 rounded-[2px] border text-xs font-medium inline-flex items-center gap-1.5 ${
                        isDark
                          ? 'border-[#262626] bg-[#141414] text-[#8C8C8C]'
                          : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#7B6F63]'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{availability.nextOpenHint}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Japanese Gachapon Machine (Open Daily, Unlimited Spins) */}
      <section
        className={`border-b px-4 sm:px-5 py-6 space-y-4 ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider">Mesin Gachapon Notoplay</h2>
            <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
              Buka setiap hari tanpa batas putaran · Item duplikat otomatis jadi +10 PC
            </p>
          </div>
          <span
            className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold uppercase tracking-wider ${
              isDark
                ? 'border-emerald-800 bg-emerald-950/60 text-emerald-300'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800'
            }`}
          >
            Buka Tiap Hari
          </span>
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
                {/* Top Dome Cap */}
                <path
                  d="M36 42C36 24 56 14 90 14C124 14 144 24 144 42H36Z"
                  fill="#C85A32"
                  stroke="#78350F"
                  strokeWidth="2.5"
                />
                <rect x="30" y="38" width="120" height="10" rx="2" fill="#A84824" stroke="#78350F" strokeWidth="2" />
                {/* Glass Globe */}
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
                {/* Capsules Inside */}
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
                {/* Glass Glare */}
                <path d="M44 58V122" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
                {/* Machine Base */}
                <rect x="30" y="134" width="120" height="64" rx="4" fill="#C85A32" stroke="#78350F" strokeWidth="2.5" />
                {/* Crank Plate & Rotating Handle */}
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
                {/* Drop Chute */}
                <rect x="64" y="176" width="52" height="16" rx="2" fill="#2B241E" stroke="#78350F" strokeWidth="2" />
                {gachaAnimating && (
                  <circle cx="90" cy="184" r="7" fill="#F59E0B" stroke="#FFFDF9" strokeWidth="1.5" />
                )}
              </svg>
            </div>

            {/* Spin Controls & Drop Rate Table */}
            <div className="flex-1 w-full space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold">Koleksi Kosmetik &amp; Virtual Pet</h3>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]'}`}>
                  Dapatkan Bingkai Avatar, Tema Latar Catatan Eksklusif, Lencana Mini, dan
                  Virtual Pet kawaii bertema kafe yang tampil di profil Anda.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={gachaAnimating || spinningGacha || wallet.play_coins < config.gacha_cost_single}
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
                  disabled={gachaAnimating || spinningGacha || wallet.play_coins < config.gacha_cost_multi}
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
      </section>

      {/* Gacha Spin Result Modal */}
      {gachaResults && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hasil Putaran Gachapon"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGachaResults(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in duration-150"
        >
          <div
            className={`w-full max-w-md max-h-[85dvh] rounded-[2px] border shadow-2xl flex flex-col overflow-hidden ${
              isDark
                ? 'bg-[#0A0A0A] border-[#262626] text-[#F5F5F5]'
                : 'bg-[#FFFDF9] border-[#D9CEBF] text-[#2B241E]'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between ${
                isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#FAF7F2]'
              }`}
            >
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

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {gachaResults.pulls.map((pull, idx) => {
                const rarityMeta = NOTOPLAY_RARITY_META[pull.item.rarity];
                const isEquipped =
                  getEquippedIdForCategory(pull.item.category) === pull.item.id;
                return (
                  <div
                    key={`${pull.item.id}-${idx}`}
                    className={`p-3 rounded-[2px] border flex items-center justify-between gap-3 ${
                      isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ItemMiniPreview item={pull.item} isDark={isDark} />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold truncate">{pull.item.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded-[2px] border text-[10px] font-bold ${
                              isDark ? rarityMeta.darkBadgeClass : rarityMeta.lightBadgeClass
                            }`}
                          >
                            {rarityMeta.label}
                          </span>
                        </div>
                        <p className={`text-[11px] ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
                          {pull.isDuplicate
                            ? `Duplikat → dikonversi +${pull.refundCoins} PC`
                            : 'Item baru terbuka di Koleksi!'}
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

              {gachaResults.duplicateRefund > 0 && (
                <p className="text-xs font-semibold text-center text-[#C85A32] pt-1 tabular-nums">
                  Total pengembalian item duplikat: +{gachaResults.duplicateRefund} PC
                </p>
              )}
            </div>

            <div
              className={`px-4 py-3 border-t flex items-center justify-end gap-2 ${
                isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#FAF7F2]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setGachaResults(null);
                  setCollectionOpen(true);
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer ${
                  isDark
                    ? 'border-[#262626] bg-[#0A0A0A] text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                }`}
              >
                Buka Koleksi
              </button>
              <button
                type="button"
                onClick={() => setGachaResults(null)}
                className="min-h-[40px] px-4 py-1.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Koleksi & Pasang Modal */}
      {collectionOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Koleksi dan Pasang Kosmetik Notoplay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCollectionOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150"
        >
          <div
            className={`w-full max-w-lg max-h-[88dvh] rounded-[2px] border shadow-2xl flex flex-col overflow-hidden ${
              isDark
                ? 'bg-[#0A0A0A] border-[#262626] text-[#F5F5F5]'
                : 'bg-[#FFFDF9] border-[#D9CEBF] text-[#2B241E]'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between ${
                isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#FAF7F2]'
              }`}
            >
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#C85A32]" />
                <h3 className="text-sm sm:text-base font-bold">Koleksi &amp; Pasang</h3>
              </div>
              <button
                type="button"
                onClick={() => setCollectionOpen(false)}
                aria-label="Tutup koleksi"
                className="p-1.5 rounded-[2px] cursor-pointer opacity-75 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category Tabs */}
            <div
              className={`grid grid-cols-4 border-b text-[11px] font-semibold ${
                isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#F2ECE3]'
              }`}
            >
              {COLLECTION_TABS.map(({ id, label, Icon }) => {
                const active = collectionTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCollectionTab(id)}
                    className={`min-h-[44px] px-1.5 py-2 flex flex-col sm:flex-row items-center justify-center gap-1 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#C85A32] text-white'
                        : isDark
                        ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                        : 'text-[#594E44] hover:text-[#2B241E]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Items List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {collectionTab === 'note_theme' && (
                <p
                  className={`text-xs px-3 py-2 rounded-[2px] border ${
                    isDark
                      ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44]'
                  }`}
                >
                  Tema Latar Catatan yang sudah terbuka otomatis muncul di komposer postingan
                  Catatan Notomedia. Memasang tema di sini juga menjadikannya pilihan bawaan Anda.
                </p>
              )}

              {getItemsByCategory(collectionTab).map((item) => {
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
                            className={`px-1.5 py-0.5 rounded-[2px] border text-[10px] font-bold ${
                              isDark ? rarityMeta.darkBadgeClass : rarityMeta.lightBadgeClass
                            }`}
                          >
                            {rarityMeta.label}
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
                          Terkunci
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
        </div>
      )}

      {/* Playable Game Modal */}
      {activeGameModal && (
        <NotoplayGameModal
          gameType={activeGameModal}
          isDark={isDark}
          muted={muted}
          remainingQuota={quotaByGame[activeGameModal].remaining}
          quotaLimit={quotaByGame[activeGameModal].limit}
          onClose={() => setActiveGameModal(null)}
          onRecordSession={onRecordGameSession}
        />
      )}
    </div>
  );
};

// =========================================================================
// Helper Preview Icon Inside Gacha Results & Collection Modal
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

// Keep unused export silent check clean
export { getNotoplayItemById };
