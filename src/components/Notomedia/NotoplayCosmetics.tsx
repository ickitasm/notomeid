/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { getNotoplayItemById } from '../../lib/notoplayCatalog';

interface NotoplayAvatarFrameProps {
  frameId?: string | null;
  shape?: 'square' | 'circle';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export const NotoplayAvatarFrame: React.FC<NotoplayAvatarFrameProps> = ({
  frameId,
  shape = 'square',
  size = 'md',
  children,
}) => {
  if (!frameId) {
    return <>{children}</>;
  }

  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-[3px]';
  const padClass = size === 'xs' ? 'p-[2px]' : size === 'lg' ? 'p-[3px]' : 'p-[2.5px]';

  let frameStyleClass = '';
  let cornerDotClass = '';

  switch (frameId) {
    case 'frame_warm_wood':
      frameStyleClass = 'bg-gradient-to-br from-[#B57242] via-[#9A5B32] to-[#6E3E1E] shadow-sm';
      cornerDotClass = '';
      break;
    case 'frame_matcha_leaf':
      frameStyleClass = 'bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#047857] shadow-sm';
      cornerDotClass = 'bg-[#D1FAE5]';
      break;
    case 'frame_terracotta_double':
      frameStyleClass =
        'bg-gradient-to-br from-[#E27D57] via-[#C85A32] to-[#8F3A1D] ring-1 ring-[#F7DFCF]/70 shadow-sm';
      cornerDotClass = 'bg-[#FFFDF9]';
      break;
    case 'frame_golden_atelier':
      frameStyleClass =
        'bg-gradient-to-br from-[#FDE68A] via-[#F59E0B] to-[#B45309] ring-1 ring-[#FEF3C7] shadow-md';
      cornerDotClass = 'bg-[#FEF3C7]';
      break;
    default:
      return <>{children}</>;
  }

  const item = getNotoplayItemById(frameId);

  return (
    <div
      title={item?.name || 'Bingkai Avatar Notoplay'}
      className={`relative inline-flex shrink-0 ${radiusClass} ${padClass} ${frameStyleClass}`}
    >
      {children}
      {cornerDotClass && shape === 'square' && size !== 'xs' && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full ${cornerDotClass}`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-0.5 -left-0.5 w-1.5 h-1.5 rounded-full ${cornerDotClass}`}
          />
        </>
      )}
    </div>
  );
};

interface NotoplayMiniBadgeProps {
  badgeId?: string | null;
  size?: 'xs' | 'sm';
}

export const NotoplayMiniBadge: React.FC<NotoplayMiniBadgeProps> = ({
  badgeId,
  size = 'xs',
}) => {
  if (!badgeId) return null;
  const item = getNotoplayItemById(badgeId);
  const dim = size === 'sm' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  const renderSvg = () => {
    switch (badgeId) {
      case 'badge_espresso_cup':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M5 10H16V15.5C16 18 13.8 20 10.5 20C7.2 20 5 18 5 15.5V10Z" fill="#9A5B32" />
            <path d="M16 11.2H17.5C18.9 11.2 20 12.1 20 13.3C20 14.5 18.9 15.4 17.5 15.4H16" stroke="#9A5B32" strokeWidth="1.8" />
            <path d="M8.5 7C8.5 5.8 9.5 5.5 9.5 4.3M12.5 7C12.5 5.8 13.5 5.5 13.5 4.3" stroke="#C85A32" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case 'badge_clover_luck':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="9.2" cy="9.2" r="3.6" fill="#10B981" />
            <circle cx="14.8" cy="9.2" r="3.6" fill="#34D399" />
            <circle cx="9.2" cy="14.2" r="3.6" fill="#059669" />
            <circle cx="14.8" cy="14.2" r="3.6" fill="#10B981" />
            <path d="M12 15.5V21" stroke="#047857" strokeWidth="2" strokeLinecap="round" />
          </svg>
        );
      case 'badge_terracotta_gem':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M7.5 5H16.5L21 10.2L12 20L3 10.2L7.5 5Z" fill="#C85A32" />
            <path d="M7.5 5L12 10.2L16.5 5M3 10.2H21M12 10.2V20" stroke="#FDE68A" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        );
      case 'badge_golden_crown':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M3.5 17L5 8L9.5 12.5L12 6.5L14.5 12.5L19 8L20.5 17H3.5Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.3" strokeLinejoin="round" />
            <rect x="4" y="18" width="16" height="2.4" rx="1" fill="#D97706" />
          </svg>
        );
      default:
        return null;
    }
  };

  const icon = renderSvg();
  if (!icon) return null;

  return (
    <span
      title={item?.name || 'Lencana Mini Notoplay'}
      aria-label={item?.name || 'Lencana Mini'}
      className="inline-flex items-center justify-center shrink-0 align-middle"
    >
      {icon}
    </span>
  );
};

interface NotoplayVirtualPetProps {
  petId?: string | null;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  isDark?: boolean;
}

const PET_LINES: Record<string, string[]> = {
  pet_cat_espresso: ['Meow~ Ngopi dulu?', 'Purr... Semangat!', 'Espresso siap!'],
  pet_dog_croissant: ['Guk! Renyah sekali!', 'Wuff~ Hari cerah!', 'Ayo main lagi!'],
  pet_bunny_matcha: ['Hop! Matcha hangat~', 'Pyon~ Santai sejenak', 'Manis & tenang!'],
  pet_bear_latte: ['Rawr~ Latte art!', 'Peluk hangat kafe!', 'Semangat berkarya!'],
};

export const NotoplayVirtualPet: React.FC<NotoplayVirtualPetProps> = ({
  petId,
  size = 'md',
  interactive = true,
  isDark = false,
}) => {
  const [moodIdx, setMoodIdx] = useState<number | null>(null);
  if (!petId) return null;

  const item = getNotoplayItemById(petId);
  if (!item) return null;

  const dimClass =
    size === 'sm' ? 'w-11 h-11' : size === 'lg' ? 'w-20 h-20' : 'w-14 h-14 sm:w-16 sm:h-16';

  const handleTap = () => {
    if (!interactive) return;
    const lines = PET_LINES[petId] || ['Halo!'];
    setMoodIdx((prev) => (prev === null ? 0 : (prev + 1) % lines.length));
  };

  const renderMascotSvg = () => {
    switch (petId) {
      case 'pet_cat_espresso':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            {/* Steam */}
            <path d="M24 11C24 8 27 8 27 5M39 11C39 8 42 8 42 5" stroke="#C85A32" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
            {/* Ears */}
            <path d="M18 28L16 14L27 22Z" fill="#8C5327" />
            <path d="M46 28L48 14L37 22Z" fill="#8C5327" />
            <path d="M19.5 24.5L18.5 17.5L24.5 22Z" fill="#F4C7B8" />
            <path d="M44.5 24.5L45.5 17.5L39.5 22Z" fill="#F4C7B8" />
            {/* Head */}
            <ellipse cx="32" cy="31" rx="16" ry="13.5" fill="#FFF4E6" stroke="#8C5327" strokeWidth="2" />
            {/* Forehead stripes */}
            <path d="M32 18V22M28 19L29 22M36 19L35 22" stroke="#8C5327" strokeWidth="1.8" strokeLinecap="round" />
            {/* Eyes & Blush */}
            <circle cx="25.5" cy="30.5" r="2.2" fill="#2B241E" />
            <circle cx="26.2" cy="29.8" r="0.7" fill="#FFFFFF" />
            <circle cx="38.5" cy="30.5" r="2.2" fill="#2B241E" />
            <circle cx="39.2" cy="29.8" r="0.7" fill="#FFFFFF" />
            <ellipse cx="21.5" cy="34" rx="2.4" ry="1.3" fill="#F59E9E" opacity="0.75" />
            <ellipse cx="42.5" cy="34" rx="2.4" ry="1.3" fill="#F59E9E" opacity="0.75" />
            {/* Nose & Smile */}
            <path d="M30.5 33.5H33.5L32 35Z" fill="#C85A32" />
            <path d="M29.5 36C30.3 37.2 31.7 37.2 32 35.8C32.3 37.2 33.7 37.2 34.5 36" stroke="#2B241E" strokeWidth="1.5" strokeLinecap="round" />
            {/* Espresso Cup */}
            <path d="M17 41H47L44.5 55C44.2 56.7 42.7 58 41 58H23C21.3 58 19.8 56.7 19.5 55L17 41Z" fill="#C85A32" stroke="#78350F" strokeWidth="1.8" />
            <path d="M46.5 44H49.5C51.5 44 53 45.4 53 47.4C53 49.4 51.5 50.8 49.5 50.8H45.8" stroke="#78350F" strokeWidth="2" />
            <path d="M26 49.5H38" stroke="#FFFDF9" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          </svg>
        );
      case 'pet_dog_croissant':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            {/* Croissant Ears */}
            <ellipse cx="16" cy="31" rx="6.5" ry="11" transform="rotate(14 16 31)" fill="#D97706" stroke="#78350F" strokeWidth="1.8" />
            <ellipse cx="48" cy="31" rx="6.5" ry="11" transform="rotate(-14 48 31)" fill="#D97706" stroke="#78350F" strokeWidth="1.8" />
            {/* Body */}
            <ellipse cx="32" cy="48" rx="14" ry="10" fill="#FCD34D" stroke="#78350F" strokeWidth="1.8" />
            {/* Scarf */}
            <path d="M21 41C25 44 39 44 43 41L41 46C37 48 27 48 23 46Z" fill="#C85A32" />
            {/* Head */}
            <ellipse cx="32" cy="29" rx="16.5" ry="14" fill="#FDE68A" stroke="#78350F" strokeWidth="1.8" />
            {/* Croissant Cream Swirl */}
            <path d="M24 20C28 16 36 16 40 20" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
            {/* Eyes */}
            <circle cx="25.5" cy="28.5" r="2.3" fill="#2B241E" />
            <circle cx="26.2" cy="27.8" r="0.8" fill="#FFFFFF" />
            <circle cx="38.5" cy="28.5" r="2.3" fill="#2B241E" />
            <circle cx="39.2" cy="27.8" r="0.8" fill="#FFFFFF" />
            {/* Blush */}
            <ellipse cx="21" cy="32.5" rx="2.5" ry="1.4" fill="#FB7185" opacity="0.65" />
            <ellipse cx="43" cy="32.5" rx="2.5" ry="1.4" fill="#FB7185" opacity="0.65" />
            {/* Muzzle */}
            <ellipse cx="32" cy="33.5" rx="5.5" ry="4" fill="#FFFBEB" />
            <ellipse cx="32" cy="32" rx="2.2" ry="1.5" fill="#451A03" />
            <path d="M29.8 34.5C30.8 35.8 33.2 35.8 34.2 34.5" stroke="#451A03" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'pet_bunny_matcha':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            {/* Long Bunny Ears */}
            <ellipse cx="24" cy="17" rx="5" ry="13" transform="rotate(-8 24 17)" fill="#FFFDF9" stroke="#065F46" strokeWidth="1.8" />
            <ellipse cx="40" cy="17" rx="5" ry="13" transform="rotate(8 40 17)" fill="#FFFDF9" stroke="#065F46" strokeWidth="1.8" />
            <ellipse cx="24" cy="18" rx="2.4" ry="8" transform="rotate(-8 24 18)" fill="#A7F3D0" />
            <ellipse cx="40" cy="18" rx="2.4" ry="8" transform="rotate(8 40 18)" fill="#A7F3D0" />
            {/* Body */}
            <ellipse cx="32" cy="49" rx="13" ry="9.5" fill="#FFFDF9" stroke="#065F46" strokeWidth="1.8" />
            {/* Head */}
            <ellipse cx="32" cy="33" rx="16" ry="13" fill="#FFFDF9" stroke="#065F46" strokeWidth="1.8" />
            {/* Matcha Scarf */}
            <path d="M20 43C25 46 39 46 44 43L42 48.5C36 50.5 28 50.5 22 48.5Z" fill="#10B981" stroke="#065F46" strokeWidth="1.3" />
            {/* Matcha Leaf Badge */}
            <circle cx="32" cy="46.5" r="2.2" fill="#ECFDF5" />
            {/* Eyes & Cheek */}
            <circle cx="25.5" cy="32.5" r="2.2" fill="#1E293B" />
            <circle cx="26.2" cy="31.8" r="0.75" fill="#FFFFFF" />
            <circle cx="38.5" cy="32.5" r="2.2" fill="#1E293B" />
            <circle cx="39.2" cy="31.8" r="0.75" fill="#FFFFFF" />
            <ellipse cx="21" cy="36" rx="2.6" ry="1.4" fill="#FBCFE8" />
            <ellipse cx="43" cy="36" rx="2.6" ry="1.4" fill="#FBCFE8" />
            <path d="M30.6 35.5H33.4L32 37Z" fill="#F472B6" />
            <path d="M29.5 38C30.5 39.2 33.5 39.2 34.5 38" stroke="#065F46" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'pet_bear_latte':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            {/* Round Bear Ears */}
            <circle cx="18" cy="20" r="6.5" fill="#B45309" stroke="#451A03" strokeWidth="1.8" />
            <circle cx="46" cy="20" r="6.5" fill="#B45309" stroke="#451A03" strokeWidth="1.8" />
            <circle cx="18" cy="20" r="3.2" fill="#FDE68A" />
            <circle cx="46" cy="20" r="3.2" fill="#FDE68A" />
            {/* Golden Crown */}
            <path d="M25 14L27 8L32 11.5L37 8L39 14H25Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.4" strokeLinejoin="round" />
            {/* Body */}
            <ellipse cx="32" cy="49" rx="14" ry="9.5" fill="#D97706" stroke="#451A03" strokeWidth="1.8" />
            {/* Latte Heart on Chest */}
            <path d="M32 53C32 53 26.5 49.5 26.5 46.5C26.5 45 27.7 44 29.1 44C30.2 44 31.3 44.7 32 45.7C32.7 44.7 33.8 44 34.9 44C36.3 44 37.5 45 37.5 46.5C37.5 49.5 32 53 32 53Z" fill="#FFFBEB" />
            {/* Head */}
            <ellipse cx="32" cy="31" rx="16.5" ry="14" fill="#D97706" stroke="#451A03" strokeWidth="1.8" />
            {/* Eyes */}
            <circle cx="25.5" cy="30" r="2.2" fill="#2B241E" />
            <circle cx="26.2" cy="29.3" r="0.75" fill="#FFFFFF" />
            <circle cx="38.5" cy="30" r="2.2" fill="#2B241E" />
            <circle cx="39.2" cy="29.3" r="0.75" fill="#FFFFFF" />
            {/* Blush */}
            <ellipse cx="20.5" cy="33.5" rx="2.5" ry="1.4" fill="#FDA4AF" opacity="0.8" />
            <ellipse cx="43.5" cy="33.5" rx="2.5" ry="1.4" fill="#FDA4AF" opacity="0.8" />
            {/* Muzzle */}
            <ellipse cx="32" cy="34.5" rx="6" ry="4.5" fill="#FEF3C7" />
            <ellipse cx="32" cy="33" rx="2.3" ry="1.6" fill="#451A03" />
            <path d="M29.8 35.8C31 37 33 37 34.2 35.8" stroke="#451A03" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      default:
        return null;
    }
  };

  const activeLine =
    moodIdx !== null ? (PET_LINES[petId] || [])[moodIdx] || null : null;

  return (
    <div className="relative inline-flex flex-col items-center shrink-0 select-none">
      {activeLine && (
        <div
          className={`absolute -top-7 right-0 whitespace-nowrap px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold shadow-sm z-10 animate-in fade-in duration-150 ${
            isDark
              ? 'bg-[#121212] border-[#333333] text-[#F5F5F5]'
              : 'bg-[#FFFDF9] border-[#D9CEBF] text-[#2B241E]'
          }`}
        >
          {activeLine}
        </div>
      )}
      <button
        type="button"
        onClick={handleTap}
        title={`${item.name} · Ketuk untuk menyapa`}
        aria-label={item.name}
        className={`${dimClass} relative flex items-center justify-center rounded-[2px] motion-safe:animate-bounce [animation-duration:2.8s] cursor-pointer touch-manipulation focus:outline-none`}
      >
        {renderMascotSvg()}
      </button>
    </div>
  );
};
