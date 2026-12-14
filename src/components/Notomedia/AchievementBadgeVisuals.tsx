/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { AchievementBadgeId } from '../../types';
import { getAchievementById } from '../../lib/notomediaAchievements';

interface AchievementBadgeIconProps {
  badgeId: AchievementBadgeId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  locked?: boolean;
  className?: string;
}

export const AchievementBadgeIcon: React.FC<AchievementBadgeIconProps> = ({
  badgeId,
  size = 'md',
  locked = false,
  className = '',
}) => {
  const sizeClass =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'sm'
      ? 'w-[18px] h-[18px]'
      : size === 'lg'
      ? 'w-20 h-20'
      : 'w-9 h-9';

  const lockedClass = locked ? 'grayscale opacity-45' : '';
  const mergedClass = `${sizeClass} ${lockedClass} shrink-0 ${className}`.trim();

  switch (badgeId) {
    // 1. Notomee — Ikon centang terverifikasi
    case 'notomee':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="#10B981" fillOpacity="0.16" stroke="#10B981" strokeWidth="2.2" />
          <path
            d="M10.5 16.3L14.2 20L21.5 12.2"
            stroke="#10B981"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 2. First Note — Ikon balok kayu tunggal / log
    case 'first_note':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M6 12.5C6 10.567 7.79 9 10 9H22.5C24.71 9 26.5 10.567 26.5 12.5V19.5C26.5 21.433 24.71 23 22.5 23H10C7.79 23 6 21.433 6 19.5V12.5Z"
            fill="#9A5B32"
          />
          <ellipse cx="22.5" cy="16" rx="4" ry="7" fill="#E3C099" stroke="#784220" strokeWidth="1.6" />
          <ellipse cx="22.5" cy="16" rx="1.6" ry="3.2" stroke="#9A5B32" strokeWidth="1.2" />
          <path d="M9.5 13.5H15.5" stroke="#D7A97C" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 18.5H16.5" stroke="#6B3A1D" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11.5 9V7.5M14.5 9L16 7.5" stroke="#784220" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    // 3. Socinote — Ikon rumput / sprout
    case 'socinote':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M7 25.5H25"
            stroke="#785B45"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M16 25V13"
            stroke="#4D8B55"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M16 15.5C11 15.5 7.5 12.5 7.5 7.5C12.5 7.5 16 10.5 16 15.5Z"
            fill="#65A30D"
          />
          <path
            d="M16 18C21 18 24.5 15 24.5 10C19.5 10 16 13 16 18Z"
            fill="#4D8B55"
          />
        </svg>
      );

    // 4. Apprenote — Ikon jamur
    case 'apprenote':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M13 17.5H19V24.5C19 25.605 18.105 26.5 17 26.5H15C13.895 26.5 13 25.605 13 24.5V17.5Z"
            fill="#E7D6C1"
            stroke="#A48A72"
            strokeWidth="1.5"
          />
          <path
            d="M5.5 17.5C5.5 11.425 10.201 6.5 16 6.5C21.799 6.5 26.5 11.425 26.5 17.5C26.5 18.328 25.828 19 25 19H7C6.172 19 5.5 18.328 5.5 17.5Z"
            fill="#C85A32"
          />
          <circle cx="11.5" cy="12.5" r="2" fill="#FFFDF9" />
          <circle cx="19" cy="11" r="1.7" fill="#FFFDF9" />
          <circle cx="21.5" cy="15.2" r="1.3" fill="#FFFDF9" />
          <circle cx="14.5" cy="15.8" r="1.1" fill="#FFFDF9" />
        </svg>
      );

    // 5. Fednote — Ikon padi / wheat
    case 'fednote':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M16 27V8"
            stroke="#B47B17"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <ellipse cx="12" cy="20" rx="3" ry="1.8" transform="rotate(-35 12 20)" fill="#EAB308" />
          <ellipse cx="20" cy="20" rx="3" ry="1.8" transform="rotate(35 20 20)" fill="#D99B26" />
          <ellipse cx="12" cy="15" rx="3" ry="1.8" transform="rotate(-35 12 15)" fill="#EAB308" />
          <ellipse cx="20" cy="15" rx="3" ry="1.8" transform="rotate(35 20 15)" fill="#D99B26" />
          <ellipse cx="12.5" cy="10.2" rx="2.7" ry="1.6" transform="rotate(-35 12.5 10.2)" fill="#FACC15" />
          <ellipse cx="19.5" cy="10.2" rx="2.7" ry="1.6" transform="rotate(35 19.5 10.2)" fill="#EAB308" />
          <ellipse cx="16" cy="6.8" rx="1.7" ry="2.8" fill="#FACC15" />
        </svg>
      );

    // 6. Highnote — Ikon semut
    case 'highnote':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <ellipse cx="16" cy="22.5" rx="4.2" ry="5" fill="#9A4D24" />
          <circle cx="16" cy="14.5" r="2.7" fill="#B45309" />
          <circle cx="16" cy="9" r="3.1" fill="#9A4D24" />
          <path d="M14 6.5L11.5 4M18 6.5L20.5 4" stroke="#7C3F23" strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M13.5 13.5L8.5 11.5M18.5 13.5L23.5 11.5M13.3 15.5L8 16.5M18.7 15.5L24 16.5M12.5 19.5L8.5 22.5M19.5 19.5L23.5 22.5"
            stroke="#7C3F23"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="14.9" cy="8.5" r="0.65" fill="#FFFDF9" />
          <circle cx="17.1" cy="8.5" r="0.65" fill="#FFFDF9" />
        </svg>
      );

    // 7. Highnotees — Ikon burung
    case 'highnotees':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M23.5 12.5L27.5 11.5L24.5 14.8C24.2 20.5 19.6 25 13.5 25C9.8 25 6.8 23.2 5 20.5C8.5 20.5 10.5 18.8 11.8 16.5C12.8 11.2 16 7.5 20 7.5C22.2 7.5 23.7 9.4 23.5 12.5Z"
            fill="#2563EB"
          />
          <path
            d="M12.2 16.2C14.8 14.5 18 14.5 19.8 16.5C17.5 19.5 14 20.2 11.2 19.2"
            fill="#60A5FA"
          />
          <circle cx="20.6" cy="11.2" r="1" fill="#FFFDF9" />
        </svg>
      );

    // 8. Note Bucket — Ikon lampu / lightbulb
    case 'note_bucket':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M16 4V6M7.5 7.5L9 9M24.5 7.5L23 9M4.5 15H6.5M25.5 15H27.5"
            stroke="#EAB308"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M10.2 15C10.2 11.6 12.8 9 16 9C19.2 9 21.8 11.6 21.8 15C21.8 17.3 20.6 19.1 19.2 20.4C18.7 20.9 18.4 21.5 18.3 22.2H13.7C13.6 21.5 13.3 20.9 12.8 20.4C11.4 19.1 10.2 17.3 10.2 15Z"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="1.6"
          />
          <rect x="13" y="23.5" width="6" height="2" rx="1" fill="#94A3B8" />
          <rect x="14" y="26.5" width="4" height="1.8" rx="0.9" fill="#64748B" />
          <path d="M14.3 15.2L16 17L17.7 15.2" stroke="#854D0E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // 9. Note Factory — Ikon kertas berserakan / files
    case 'note_factory':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect
            x="5.5"
            y="8.5"
            width="13"
            height="16.5"
            rx="1.8"
            transform="rotate(-11 5.5 8.5)"
            fill="#CBD5E1"
            stroke="#64748B"
            strokeWidth="1.4"
          />
          <rect
            x="14.2"
            y="6"
            width="13"
            height="16.5"
            rx="1.8"
            transform="rotate(9 14.2 6)"
            fill="#E2E8F0"
            stroke="#64748B"
            strokeWidth="1.4"
          />
          <rect
            x="9.5"
            y="8"
            width="13.5"
            height="17"
            rx="1.8"
            fill="#FFFDF9"
            stroke="#475569"
            strokeWidth="1.6"
          />
          <path d="M12.5 13H20M12.5 16.5H20M12.5 20H17.5" stroke="#C85A32" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    // 10. The Editor — Ikon komputer / monitor
    case 'the_editor':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="4.5" y="6.5" width="23" height="15.5" rx="2.2" fill="#4F46E5" stroke="#3730A3" strokeWidth="1.6" />
          <rect x="7" y="9" width="18" height="10.5" rx="1" fill="#EEF2FF" />
          <path d="M9.5 12H16.5M9.5 14.8H21M9.5 17.3H14.5" stroke="#4F46E5" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="20.5" cy="12" r="1.4" fill="#C85A32" />
          <path d="M13 22L12 26H20L19 22" fill="#6366F1" />
          <path d="M10 26.2H22" stroke="#3730A3" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 11. First Play — Ikon gamepad saku
    case 'play_first_game':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="4" y="8.5" width="24" height="15" rx="4.5" fill="#64748B" stroke="#334155" strokeWidth="1.6" />
          <path d="M10.5 13V19M7.5 16H13.5" stroke="#FFFDF9" strokeWidth="2" strokeLinecap="round" />
          <circle cx="20.5" cy="17.5" r="1.6" fill="#FDE047" />
          <circle cx="23.5" cy="14.5" r="1.6" fill="#FB7185" />
        </svg>
      );

    // 12. Grid Initiate — Ikon kisi teka-teki silang mini 2x2
    case 'crossword_starter':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="5" y="5" width="10.5" height="10.5" rx="1.6" fill="#0F766E" stroke="#115E59" strokeWidth="1.4" />
          <rect x="16.5" y="5" width="10.5" height="10.5" rx="1.6" fill="#FFFDF9" stroke="#0F766E" strokeWidth="1.4" />
          <rect x="5" y="16.5" width="10.5" height="10.5" rx="1.6" fill="#FFFDF9" stroke="#0F766E" strokeWidth="1.4" />
          <rect x="16.5" y="16.5" width="10.5" height="10.5" rx="1.6" fill="#1E293B" stroke="#0F172A" strokeWidth="1.4" />
          <circle cx="8" cy="8" r="1.2" fill="#FFFDF9" />
          <path d="M20 9.5H23.5M8.5 21.8H12" stroke="#0F766E" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    // 13. First Spark — Ikon medali bintang kemenangan pertama
    case 'first_victory':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path d="M11 21L8.5 27.5L13 25.5L15 27.5V21.5" fill="#059669" />
          <path d="M21 21L23.5 27.5L19 25.5L17 27.5V21.5" fill="#047857" />
          <circle cx="16" cy="13.5" r="9" fill="#10B981" stroke="#065F46" strokeWidth="1.6" />
          <path
            d="M16 7.8L17.6 11.2L21.3 11.7L18.6 14.3L19.3 18L16 16.2L12.7 18L13.4 14.3L10.7 11.7L14.4 11.2L16 7.8Z"
            fill="#FEF08A"
            stroke="#065F46"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 14. Wordie Solver — Ikon kotak huruf hijau
    case 'wordie_winner':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="4.5" y="4.5" width="10.5" height="10.5" rx="1.8" fill="#10B981" stroke="#047857" strokeWidth="1.4" />
          <rect x="17" y="4.5" width="10.5" height="10.5" rx="1.8" fill="#F59E0B" stroke="#B45309" strokeWidth="1.4" />
          <rect x="4.5" y="17" width="10.5" height="10.5" rx="1.8" fill="#10B981" stroke="#047857" strokeWidth="1.4" />
          <rect x="17" y="17" width="10.5" height="10.5" rx="1.8" fill="#10B981" stroke="#047857" strokeWidth="1.4" />
          <path d="M7.5 8L8.8 11.8L9.8 9.2L10.8 11.8L12 8" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // 15. Capsule Spinner — Ikon tuas & kapsul Gachapon berputar
    case 'gacha_spinner_3':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="11" fill="#FFEDD5" stroke="#C85A32" strokeWidth="1.8" />
          <path d="M5.2 16C5.2 10 10 5.2 16 5.2C22 5.2 26.8 10 26.8 16H5.2Z" fill="#C85A32" />
          <path d="M5.2 16H26.8" stroke="#7C2D12" strokeWidth="1.8" />
          <circle cx="16" cy="16" r="4" fill="#FFFDF9" stroke="#7C2D12" strokeWidth="1.6" />
          <path d="M13.5 16H18.5" stroke="#C85A32" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    // 16. Card Maestro — Ikon pasang kartu
    case 'memory_master':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="5" y="7" width="13" height="17" rx="2" transform="rotate(-8 5 7)" fill="#F4ECE1" stroke="#C85A32" strokeWidth="1.6" />
          <rect x="14" y="8" width="13" height="17" rx="2" transform="rotate(6 14 8)" fill="#FFFDF9" stroke="#C85A32" strokeWidth="1.6" />
          <path d="M20.5 13.5L21.7 16L24.4 16.4L22.4 18.2L22.9 20.9L20.5 19.6L18.1 20.9L18.6 18.2L16.6 16.4L19.3 16L20.5 13.5Z" fill="#C85A32" />
        </svg>
      );

    // 17. Sharp Mind — Ikon tombol hitung cepat biru
    case 'math_rookie':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="5" y="5" width="22" height="22" rx="3.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.8" />
          <path d="M10.5 9V14M8 11.5H13" stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" />
          <path d="M19 11.5H24" stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" />
          <path d="M8.5 19.5L12.5 23.5M12.5 19.5L8.5 23.5" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
          <path d="M19 20.2H24M19 23H24" stroke="#C85A32" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 18. Curio Hunter — Ikon kapsul Gachapon ungu
    case 'gacha_collector':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="11.5" fill="#EDE9FE" stroke="#6D28D9" strokeWidth="1.8" />
          <path d="M4.8 16C4.8 9.8 9.8 4.8 16 4.8C22.2 4.8 27.2 9.8 27.2 16H4.8Z" fill="#7C3AED" />
          <path d="M4.8 16H27.2" stroke="#4C1D95" strokeWidth="1.8" />
          <circle cx="16" cy="16" r="2.8" fill="#FFFDF9" stroke="#4C1D95" strokeWidth="1.6" />
        </svg>
      );

    // 19. Pet Keeper — Ikon jejak kaki manis Virtual Pet
    case 'pet_keeper':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#FCE7F3" stroke="#DB2777" strokeWidth="1.7" />
          <ellipse cx="16" cy="19.8" rx="5.2" ry="4.2" fill="#EC4899" />
          <circle cx="10.2" cy="13.8" r="2.1" fill="#EC4899" />
          <circle cx="14" cy="10.8" r="2.1" fill="#EC4899" />
          <circle cx="18" cy="10.8" r="2.1" fill="#EC4899" />
          <circle cx="21.8" cy="13.8" r="2.1" fill="#EC4899" />
          <circle cx="15" cy="19.2" r="1.2" fill="#FBCFE8" />
        </svg>
      );

    // 20. Streak Seeker — Ikon kalender & api streak Daily PC
    case 'daily_devotee':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="5" y="7" width="22" height="20" rx="2.5" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.7" />
          <path d="M5 12H27" stroke="#EA580C" strokeWidth="1.7" />
          <path d="M10.5 4.8V8.5M21.5 4.8V8.5" stroke="#C2410C" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M16.2 14.5C18.5 16.5 19.5 18.6 19.5 20.4C19.5 22.5 17.9 24.2 16 24.2C14.1 24.2 12.5 22.5 12.5 20.4C12.5 19.1 13.1 17.8 14.1 16.8C14.3 18 15 18.6 15.6 18.6C15.2 17.1 15.5 15.6 16.2 14.5Z"
            fill="#F97316"
            stroke="#C2410C"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      );

    // 21. Arena Ace — Ikon piala emas
    case 'arena_champion':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path d="M9.5 6.5H22.5V13.5C22.5 17.2 19.6 20 16 20C12.4 20 9.5 17.2 9.5 13.5V6.5Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.6" />
          <path d="M9.5 8.5H6C5.5 12.2 7.2 14.5 9.5 14.8M22.5 8.5H26C26.5 12.2 24.8 14.5 22.5 14.8" stroke="#B45309" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 20V24.5" stroke="#B45309" strokeWidth="2.2" />
          <rect x="10.5" y="24.5" width="11" height="3" rx="1" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.2" />
          <path d="M16 9.5L17 11.7L19.4 12L17.6 13.6L18.1 16L16 14.8L13.9 16L14.4 13.6L12.6 12L15 11.7L16 9.5Z" fill="#FFFDF9" />
        </svg>
      );

    // 22. Crossword Ace — Ikon papan silang & pena emas
    case 'crossword_master':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="4.5" y="5" width="18.5" height="18.5" rx="2" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.6" />
          <path d="M10.7 5V23.5M16.9 5V23.5M4.5 11.2H23M4.5 17.3H23" stroke="#0F766E" strokeWidth="1.3" />
          <rect x="11" y="11.5" width="5.5" height="5.5" fill="#0F766E" />
          <path d="M25.5 12.5L28 15L19.5 23.5L16.5 24.5L17.5 21.5L25.5 12.5Z" fill="#F59E0B" stroke="#92400E" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );

    // 23. Flash Solver — Ikon petir hitung cepat
    case 'math_lightning':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.8" />
          <path d="M17.5 6.5L10.5 17H16L14.5 25.5L21.5 15H16L17.5 6.5Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );

    // 24. Vault Curator — Ikon permata zamrud koleksi
    case 'gacha_master':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path d="M9.5 6.5H22.5L27 13L16 26.5L5 13L9.5 6.5Z" fill="#10B981" stroke="#065F46" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M5 13H27M9.5 6.5L12.5 13L16 26.5L19.5 13L22.5 6.5" stroke="#A7F3D0" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );

    // 25. Mythic Seeker — Ikon bintang kristal Very Rare berkilau
    case 'very_rare_finder':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.6" />
          <path
            d="M16 5.5L18.8 12.6L26 15.5L18.8 18.4L16 25.5L13.2 18.4L6 15.5L13.2 12.6L16 5.5Z"
            fill="#F59E0B"
            stroke="#92400E"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="8" r="1.4" fill="#F59E0B" />
          <circle cx="8" cy="23.5" r="1.2" fill="#D97706" />
        </svg>
      );

    // 26. Kyawthuite Slayer — Ikon kristal Kyawthuite ungu-merah langka
    case 'kyawthuite_conqueror':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <path
            d="M16 4L25.5 9.5V22.5L16 28L6.5 22.5V9.5L16 4Z"
            fill="#9333EA"
            stroke="#581C87"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M16 4V28M6.5 9.5L25.5 22.5M25.5 9.5L6.5 22.5" stroke="#E9D5FF" strokeWidth="1.2" strokeOpacity="0.85" />
          <path d="M16 9.5L20.5 16L16 22.5L11.5 16L16 9.5Z" fill="#F97316" stroke="#FFFDF9" strokeWidth="1.2" />
        </svg>
      );

    // 27. Grand Archivist — Ikon peti harta & mahkota arsip Play Collection
    case 'grand_archivist':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <rect x="5" y="13" width="22" height="13" rx="2" fill="#4F46E5" stroke="#312E81" strokeWidth="1.6" />
          <path d="M5 13C5 9.2 9.5 7 16 7C22.5 7 27 9.2 27 13H5Z" fill="#6366F1" stroke="#312E81" strokeWidth="1.6" />
          <path d="M5 16.5H27" stroke="#FBBF24" strokeWidth="1.8" />
          <rect x="13.5" y="14" width="5" height="5.5" rx="1" fill="#FBBF24" stroke="#78350F" strokeWidth="1.2" />
          <circle cx="16" cy="16.8" r="0.9" fill="#78350F" />
        </svg>
      );

    // 28. Arcade Sovereign — Ikon mahkota tertinggi merah-emas
    case 'notoplay_legend':
      return (
        <svg viewBox="0 0 32 32" fill="none" className={mergedClass} aria-hidden="true">
          <circle cx="16" cy="16" r="12.5" fill="#FEE2E2" stroke="#B91C1C" strokeWidth="1.6" />
          <path
            d="M7.5 21L6.5 11.5L11.5 15.5L16 8.5L20.5 15.5L25.5 11.5L24.5 21H7.5Z"
            fill="#FBBF24"
            stroke="#92400E"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="8.2" y="21.2" width="15.6" height="3.2" rx="1" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.2" />
          <circle cx="16" cy="17.2" r="1.5" fill="#DC2626" />
        </svg>
      );
  }
};

interface AchievementProfileEmblemProps {
  badgeId: AchievementBadgeId;
  isDark?: boolean;
}

const POPOVER_WIDTH = 256;

interface PopoverCoords {
  top: number;
  left: number;
  arrowLeft: number;
  placement: 'bottom' | 'top';
}

export const AchievementProfileEmblem: React.FC<AchievementProfileEmblemProps> = ({
  badgeId,
  isDark = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const badge = getAchievementById(badgeId);

  const computePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === 'undefined') return;

    const rect = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_WIDTH, vw - 24);
    const centerX = rect.left + rect.width / 2;

    const left = Math.max(12, Math.min(centerX - width / 2, vw - width - 12));
    const arrowLeft = Math.max(10, Math.min(centerX - left - 5, width - 20));

    const preferTop = rect.bottom + 115 > vh && rect.top > 125;
    const top = preferTop ? rect.top - 8 : rect.bottom + 8;

    setCoords({
      top,
      left,
      arrowLeft,
      placement: preferTop ? 'top' : 'bottom',
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    computePosition();

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (buttonRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handleReposition = () => computePosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, computePosition]);

  const surfaceClasses = isDark
    ? 'bg-[#121212] text-[#F5F5F5] border-[#262626]'
    : 'bg-[#FFFDF9] text-[#2B241E] border-[#D8CEC1]';

  const bodyTextClasses = isDark ? 'text-[#A8A8A8]' : 'text-[#594E44]';
  const arrowSurfaceClasses = isDark
    ? 'bg-[#121212] border-[#262626]'
    : 'bg-[#FFFDF9] border-[#D8CEC1]';

  return (
    <span className="relative inline-flex items-center shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        aria-label={`Lencana ${badge.title}`}
        aria-expanded={isOpen}
        title={badge.title}
        className={`w-7 h-7 inline-flex items-center justify-center rounded-[2px] transition-colors cursor-pointer touch-manipulation ${
          isOpen
            ? isDark
              ? 'bg-[#1E1E1E] ring-1 ring-[#C85A32]/60'
              : 'bg-[#F4ECE3] ring-1 ring-[#C85A32]/50'
            : isDark
            ? 'hover:bg-[#1A1A1A]'
            : 'hover:bg-[#F4ECE3]'
        }`}
      >
        <AchievementBadgeIcon badgeId={badge.id} size="sm" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-achievement-emblem-popover="true"
            role="status"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: Math.min(POPOVER_WIDTH, window.innerWidth - 24),
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className={`z-[90] rounded-[2px] border p-3 shadow-xl text-xs leading-relaxed animate-in fade-in duration-150 ${surfaceClasses}`}
          >
            <span
              aria-hidden="true"
              style={{ left: coords.arrowLeft }}
              className={`absolute w-2.5 h-2.5 rotate-45 ${arrowSurfaceClasses} ${
                coords.placement === 'bottom'
                  ? '-top-[6px] border-l border-t'
                  : '-bottom-[6px] border-r border-b'
              }`}
            />

            <div className="relative flex items-center gap-2 font-bold">
              <AchievementBadgeIcon badgeId={badge.id} size="xs" />
              <span>{badge.title}</span>
            </div>
            <p className={`relative mt-1.5 ${bodyTextClasses}`}>{badge.description}</p>
          </div>,
          document.body
        )}
    </span>
  );
};
