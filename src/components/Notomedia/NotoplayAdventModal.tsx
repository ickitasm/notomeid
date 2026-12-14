/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Calendar, Check, Coins, Gift } from 'lucide-react';
import {
  ADVENT_CALENDAR_DAYS,
  ADVENT_CATCHUP_COST_PC,
  DAILY_PC_REWARDS,
  NOTOPLAY_RARITY_META,
  getNotoplayItemById,
} from '../../lib/notoplayCatalog';
import { ItemMiniPreview, PlayCoinsCard } from './NotoplayCosmetics';

export interface DailyPcClaimCardProps {
  isDark: boolean;
  surfaceCardClass: string;
  activeDailyDay: number;
  completedCycleDays: number;
  claimedDailyToday: boolean;
  claimingDaily: boolean;
  activeDailyRewardPc: number;
  onClaimDailyPc: () => Promise<void> | void;
}

export const DailyPcClaimCard: React.FC<DailyPcClaimCardProps> = ({
  isDark,
  surfaceCardClass,
  activeDailyDay,
  completedCycleDays,
  claimedDailyToday,
  claimingDaily,
  activeDailyRewardPc,
  onClaimDailyPc,
}) => {
  return (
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
        onClick={() => void onClaimDailyPc()}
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
  );
};

export interface NotoplayAdventModalProps {
  isDark: boolean;
  surfaceCardClass: string;
  playCoins: number;
  adventClaimedDays: number[];
  wibDateToday: string;
  claimingAdventDay: number | null;
  onClaimAdventDay: (dayNumber: number) => Promise<void> | void;
}

export const NotoplayAdventModal: React.FC<NotoplayAdventModalProps> = ({
  isDark,
  surfaceCardClass,
  playCoins,
  adventClaimedDays,
  wibDateToday,
  claimingAdventDay,
  onClaimAdventDay,
}) => {
  return (
    <div className="space-y-4">
      <PlayCoinsCard playCoins={playCoins} isDark={isDark} />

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
            {adventClaimedDays.length}/12 terbuka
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
            const isClaimed = adventClaimedDays.includes(entry.day);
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
                onClick={() => void onClaimAdventDay(entry.day)}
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
  );
};
