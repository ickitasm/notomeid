/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Package, Sparkles, X } from 'lucide-react';
import {
  NotoplayCatalogItem,
  NotoplayConfig,
  NotoplayItemCategory,
  NotoplayWallet,
} from '../../types';
import {
  GachaPullResultItem,
  NOTOPLAY_RARITY_META,
  NOTOPLAY_ZONK_META,
} from '../../lib/notoplayCatalog';
import { playNotoplaySfx } from '../../lib/notomediaAudioManager';
import { InfoHint } from '../Common/InfoHint';
import { ItemMiniPreview, PlayCoinsCard, ZonkStonePreview } from './NotoplayCosmetics';

const GACHA_CATEGORY_LABELS: Record<NotoplayItemCategory, string> = {
  frame: 'Ava Frame',
  note_theme: 'Note Pallete',
  mini_badge: 'Stickon-Name',
  pet: 'Virtual Pet',
};

export interface NotoplayGachaTabProps {
  isDark: boolean;
  surfaceCardClass: string;
  wallet: NotoplayWallet;
  config: NotoplayConfig;
  muted: boolean;
  unlockedCount: number;
  totalCatalogCount: number;
  gachaAnimating: boolean;
  spinningGacha: boolean;
  spinningButtonCount: 1 | 5 | null;
  gachaResults: {
    pulls: GachaPullResultItem[];
    costSpent: number;
    duplicateRefund: number;
  } | null;
  gachaResultsRef: React.RefObject<HTMLElement | null>;
  onOpenCollectionModal: () => void;
  onSpin: (count: 1 | 5) => Promise<void> | void;
  onClearResults: () => void;
  onNavigateToAccount: () => void;
  getEquippedIdForCategory: (cat: NotoplayItemCategory) => string | null;
  onToggleEquip: (item: NotoplayCatalogItem) => Promise<void> | void;
}

export const NotoplayGachaTab: React.FC<NotoplayGachaTabProps> = ({
  isDark,
  surfaceCardClass,
  wallet,
  config,
  muted,
  unlockedCount,
  totalCatalogCount,
  gachaAnimating,
  spinningGacha,
  spinningButtonCount,
  gachaResults,
  gachaResultsRef,
  onOpenCollectionModal,
  onSpin,
  onClearResults,
  onNavigateToAccount,
  getEquippedIdForCategory,
  onToggleEquip,
}) => {
  return (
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
            playNotoplaySfx('tap', { muted });
            onOpenCollectionModal();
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
            onClick={() => void onSpin(1)}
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
            onClick={() => void onSpin(5)}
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
              onClick={() => {
                playNotoplaySfx('tap', { muted });
                onClearResults();
              }}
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
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <ItemMiniPreview item={pulledItem} isDark={isDark} />
                    <div className="min-w-0 flex flex-col">
                      <span className="text-sm font-bold truncate">{pulledItem.name}</span>
                      <span
                        className={`text-[11px] font-medium leading-tight mt-0.5 truncate ${
                          isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                        }`}
                      >
                        {GACHA_CATEGORY_LABELS[pulledItem.category]}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-bold uppercase tracking-wide whitespace-nowrap ${
                        isDark ? rarityMeta.darkBadgeClass : rarityMeta.lightBadgeClass
                      }`}
                    >
                      {rarityMeta.label}
                    </span>

                    {pull.isDuplicate ? (
                      <span className="text-xs font-bold text-[#C85A32] tabular-nums whitespace-nowrap">
                        +{pull.refundCoins} PC
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onToggleEquip(pulledItem)}
                        className={`px-2.5 py-1.5 rounded-[2px] text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          isEquipped
                            ? 'border border-[#C85A32] text-[#C85A32]'
                            : 'bg-[#C85A32] hover:bg-[#B24E29] text-white'
                        }`}
                      >
                        {isEquipped ? 'Lepas' : 'Pasang'}
                      </button>
                    )}
                  </div>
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
              onClick={onNavigateToAccount}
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
              onClick={() => {
                playNotoplaySfx('tap', { muted });
                onClearResults();
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs font-semibold text-center cursor-pointer transition-colors"
            >
              Selesai
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
