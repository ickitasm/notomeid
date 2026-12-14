/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { NotoplayCatalogItem } from '../../types';
import { getNotoplayItemById } from '../../lib/notoplayCatalog';
import { getNoteBackgroundOption } from '../../lib/notomediaContent';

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
    case 'frame_pearl':
      frameStyleClass =
        'bg-gradient-to-br from-[#FFFFFF] via-[#E2E8F0] to-[#CBD5E1] ring-1 ring-[#F8FAFC] shadow-sm';
      cornerDotClass = 'bg-[#FFFFFF]';
      break;
    case 'frame_red_coral':
      frameStyleClass =
        'bg-gradient-to-br from-[#FB7185] via-[#E11D48] to-[#9F1239] shadow-sm';
      cornerDotClass = 'bg-[#FFE4E6]';
      break;
    case 'frame_moonstone':
      frameStyleClass =
        'bg-gradient-to-br from-[#E0E7FF] via-[#93C5FD] to-[#818CF8] ring-1 ring-[#EEF2FF] shadow-sm';
      cornerDotClass = 'bg-[#EEF2FF]';
      break;
    case 'frame_yellow_sapphire':
      frameStyleClass =
        'bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#CA8A04] ring-1 ring-[#FEF9C3] shadow-sm';
      cornerDotClass = 'bg-[#FEF9C3]';
      break;
    case 'frame_blue_sapphire':
      frameStyleClass =
        'bg-gradient-to-br from-[#60A5FA] via-[#2563EB] to-[#1E3A8A] ring-1 ring-[#BFDBFE] shadow-md';
      cornerDotClass = 'bg-[#DBEAFE]';
      break;
    case 'frame_emerald':
      frameStyleClass =
        'bg-gradient-to-br from-[#6EE7B7] via-[#10B981] to-[#065F46] ring-1 ring-[#A7F3D0] shadow-md';
      cornerDotClass = 'bg-[#D1FAE5]';
      break;
    case 'frame_ruby':
      frameStyleClass =
        'bg-gradient-to-br from-[#FDA4AF] via-[#DC2626] to-[#7F1D1D] ring-1 ring-[#FECDD3] shadow-md';
      cornerDotClass = 'bg-[#FFE4E6]';
      break;
    case 'frame_holly_wreath':
      frameStyleClass =
        'bg-gradient-to-br from-[#166534] via-[#B91C1C] to-[#15803D] ring-1 ring-[#FDE047] shadow-md';
      cornerDotClass = 'bg-[#EF4444] ring-1 ring-[#FDE047]';
      break;
    default:
      return <>{children}</>;
  }

  const item = getNotoplayItemById(frameId);

  return (
    <div
      title={item?.name || 'Ava Frame Notoplay'}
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
      case 'badge_happy_smile':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="#FACC15" stroke="#B45309" strokeWidth="1.5" />
            <circle cx="9" cy="10" r="1.2" fill="#451A03" />
            <circle cx="15" cy="10" r="1.2" fill="#451A03" />
            <path d="M8.5 14C9.5 16 14.5 16 15.5 14" stroke="#451A03" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        );
      case 'badge_cool_shades':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="#FBBF24" stroke="#92400E" strokeWidth="1.5" />
            <rect x="5" y="8.2" width="6" height="3.8" rx="1" fill="#1E293B" />
            <rect x="13" y="8.2" width="6" height="3.8" rx="1" fill="#1E293B" />
            <path d="M11 9.6H13" stroke="#1E293B" strokeWidth="1.6" />
            <path d="M9 15C10.5 16.3 13.8 16.2 15.3 14.7" stroke="#451A03" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case 'badge_sleepy_zzz':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="11.5" cy="13" r="8.5" fill="#C7D2FE" stroke="#4338CA" strokeWidth="1.5" />
            <path d="M7.8 12.2C8.4 13 9.4 13 10 12.2M13 12.2C13.6 13 14.6 13 15.2 12.2" stroke="#312E81" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="11.5" cy="15.8" r="1.3" fill="#4338CA" />
            <path d="M16.5 4H20L16.5 7.8H20" stroke="#4F46E5" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'badge_sparkle_grin':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="#FDE047" stroke="#A16207" strokeWidth="1.5" />
            <path d="M7.5 10.2C8.3 8.8 9.7 8.8 10.5 10.2M13.5 10.2C14.3 8.8 15.7 8.8 16.5 10.2" stroke="#451A03" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M8 13.5H16C15.5 16.4 13.8 17.5 12 17.5C10.2 17.5 8.5 16.4 8 13.5Z" fill="#FFFFFF" stroke="#451A03" strokeWidth="1.3" />
          </svg>
        );
      case 'badge_thinking_face':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="12" cy="11.5" r="9" fill="#FCD34D" stroke="#92400E" strokeWidth="1.5" />
            <circle cx="9.2" cy="9.8" r="1.2" fill="#451A03" />
            <circle cx="14.8" cy="10.4" r="1.2" fill="#451A03" />
            <path d="M8 7.5L10.8 8.2M13.3 8.2L16.2 7.2" stroke="#78350F" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M10 14.3H14.2" stroke="#451A03" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M8.5 16.5L10.5 21H12.5L11.5 16.5Z" fill="#F59E0B" stroke="#78350F" strokeWidth="1.2" />
          </svg>
        );
      case 'badge_peace_sign':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M8.5 12.5V5.5C8.5 4.6 9.9 4.6 9.9 5.5V11.5" fill="#FDE68A" stroke="#92400E" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M13.2 12V4.5C13.2 3.6 14.6 3.6 14.6 4.5V12" fill="#FDE68A" stroke="#92400E" strokeWidth="1.5" strokeLinecap="round" />
            <rect x="7.5" y="11" width="9.2" height="9" rx="4.2" fill="#FDE68A" stroke="#92400E" strokeWidth="1.5" />
            <path d="M10.5 14.2H14.5" stroke="#C85A32" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'badge_hot_espresso':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M5 10H16V15.5C16 18 13.8 20 10.5 20C7.2 20 5 18 5 15.5V10Z" fill="#9A5B32" />
            <path d="M16 11.2H17.5C18.9 11.2 20 12.1 20 13.3C20 14.5 18.9 15.4 17.5 15.4H16" stroke="#9A5B32" strokeWidth="1.8" />
            <path d="M8.5 7C8.5 5.8 9.5 5.5 9.5 4.3M12.5 7C12.5 5.8 13.5 5.5 13.5 4.3" stroke="#C85A32" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case 'badge_retro_cassette':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <rect x="2.5" y="5.5" width="19" height="13" rx="2" fill="#C85A32" stroke="#7C2D12" strokeWidth="1.5" />
            <rect x="5" y="8" width="14" height="5" rx="1" fill="#FFFDF9" />
            <circle cx="8.5" cy="10.5" r="1.4" fill="#2B241E" />
            <circle cx="15.5" cy="10.5" r="1.4" fill="#2B241E" />
            <path d="M7.5 16H16.5" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case 'badge_pixel_gamepad':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <rect x="2.5" y="6.5" width="19" height="11" rx="3.5" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.5" />
            <path d="M7.5 9.8V14.2M5.3 12H9.7" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
            <circle cx="15.2" cy="13.2" r="1.2" fill="#FDE047" />
            <circle cx="17.8" cy="10.8" r="1.2" fill="#FB7185" />
          </svg>
        );
      case 'badge_golden_crown':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M3.5 17L5 8L9.5 12.5L12 6.5L14.5 12.5L19 8L20.5 17H3.5Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.3" strokeLinejoin="round" />
            <rect x="4" y="18" width="16" height="2.4" rx="1" fill="#D97706" />
          </svg>
        );
      case 'badge_vip_ticket':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <path d="M3 7H21V10.2C19.8 10.2 19 11 19 12C19 13 19.8 13.8 21 13.8V17H3V13.8C4.2 13.8 5 13 5 12C5 11 4.2 10.2 3 10.2V7Z" fill="#EA580C" stroke="#9A3412" strokeWidth="1.4" />
            <path d="M7 10.2L8.3 13.8L9.6 10.2M12 10.2V13.8M14.5 13.8V10.2H16.2C16.9 10.2 17.3 10.6 17.3 11.2C17.3 11.8 16.9 12.2 16.2 12.2H14.5" stroke="#FEF3C7" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'badge_snowflake':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={dim} aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="#E0F2FE" stroke="#38BDF8" strokeWidth="1.3" />
            <path
              d="M12 4.5V19.5M5.5 8.25L18.5 15.75M18.5 8.25L5.5 15.75"
              stroke="#0284C7"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M10.2 6.2L12 7.8L13.8 6.2M10.2 17.8L12 16.2L13.8 17.8M6.6 10.2L8.3 9.8L8.1 7.9M17.4 13.8L15.7 14.2L15.9 16.1M15.9 7.9L15.7 9.8L17.4 10.2M8.1 16.1L8.3 14.2L6.6 13.8"
              stroke="#0EA5E9"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="1.8" fill="#FFFFFF" stroke="#0284C7" strokeWidth="1.2" />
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
      title={item?.name || 'Stickon-Name Notoplay'}
      aria-label={item?.name || 'Stickon-Name'}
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
  pet_hamster: ['Cuit~ Pipiku penuh kuaci!', 'Nyem nyem... Semangat!', 'Ayo main lagi!'],
  pet_marmut: ['Week week! Wortel segar~', 'Marmut siap menemani!', 'Santai dulu yuk~'],
  pet_tikus_putih: ['Cit cit! Fokus berkarya!', 'Lincah dan penuh ide!', 'Keju favoritku!'],
  pet_tupai: ['Hap! Panjat target hari ini!', 'Ekor lebat siap beraksi!', 'Ayo kumpulkan PC!'],
  pet_chinchilla: ['Lembut bagai awan~', 'Chinchilla menyapamu!', 'Tetap tenang & ceria!'],
  pet_kapibara: ['Santuy maksimal~', 'Kapibara mode zen!', 'Tidak perlu terburu-buru~'],
  pet_ayam_betina: ['Kukuruyuk! Pagi produktif!', 'Petok petok~ Semangat!', 'Hari yang cerah!'],
  pet_bebek_kuning: ['Kwek kwek! Segarnya hari ini!', 'Berenang di lautan ide!', 'Kwek~ Kamu hebat!'],
  pet_domba: ['Mbeek~ Hangat dan nyaman!', 'Bulu lembut, pikiran jernih!', 'Semangat terus!'],
  pet_sapi_perah: ['Mooo~ Susu hangat dulu!', 'Moo! Kuat dan konsisten!', 'Ayo raih rekor baru!'],
  pet_kuda_poni: ['Hiha! Melaju cepat!', 'Langkah mantap menuju menang!', 'Kuda Poni bersamamu!'],
  pet_snowman: ['Brrr~ Salju turun manis!', 'Syal merahku hangat sekali!', 'Selamat Natal & semangat terus!'],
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
      case 'pet_hamster':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="18" cy="20" r="6" fill="#F59E0B" stroke="#78350F" strokeWidth="1.8" />
            <circle cx="46" cy="20" r="6" fill="#F59E0B" stroke="#78350F" strokeWidth="1.8" />
            <circle cx="18" cy="20" r="3" fill="#FDE68A" />
            <circle cx="46" cy="20" r="3" fill="#FDE68A" />
            <ellipse cx="32" cy="48" rx="16" ry="10.5" fill="#FBBF24" stroke="#78350F" strokeWidth="1.8" />
            <ellipse cx="32" cy="50" rx="10" ry="7" fill="#FFFBEB" />
            <ellipse cx="32" cy="31" rx="18" ry="14.5" fill="#FCD34D" stroke="#78350F" strokeWidth="1.8" />
            <ellipse cx="32" cy="35" rx="11" ry="8.5" fill="#FFFBEB" />
            <circle cx="24.5" cy="29" r="2.3" fill="#2B241E" />
            <circle cx="25.2" cy="28.3" r="0.8" fill="#FFFFFF" />
            <circle cx="39.5" cy="29" r="2.3" fill="#2B241E" />
            <circle cx="40.2" cy="28.3" r="0.8" fill="#FFFFFF" />
            <ellipse cx="19" cy="33.5" rx="3.4" ry="2.2" fill="#FDA4AF" opacity="0.85" />
            <ellipse cx="45" cy="33.5" rx="3.4" ry="2.2" fill="#FDA4AF" opacity="0.85" />
            <ellipse cx="32" cy="32.5" rx="2" ry="1.3" fill="#EC4899" />
            <path d="M29.5 35C30.5 36.2 33.5 36.2 34.5 35" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'pet_marmut':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <ellipse cx="16" cy="27" rx="5.5" ry="7" transform="rotate(18 16 27)" fill="#9A5B32" stroke="#451A03" strokeWidth="1.8" />
            <ellipse cx="48" cy="27" rx="5.5" ry="7" transform="rotate(-18 48 27)" fill="#9A5B32" stroke="#451A03" strokeWidth="1.8" />
            <ellipse cx="32" cy="46" rx="17" ry="12" fill="#FFF7ED" stroke="#78350F" strokeWidth="1.8" />
            <path d="M18 44C23 40 28 43 26 53" fill="#B45309" />
            <ellipse cx="32" cy="30" rx="17" ry="13.5" fill="#FFF7ED" stroke="#78350F" strokeWidth="1.8" />
            <path d="M15 28C17 19 26 16 32 17V30C27 32 20 33 15 28Z" fill="#B45309" />
            <circle cx="25" cy="28.5" r="2.2" fill="#1E293B" />
            <circle cx="25.7" cy="27.8" r="0.7" fill="#FFFFFF" />
            <circle cx="39" cy="28.5" r="2.2" fill="#1E293B" />
            <circle cx="39.7" cy="27.8" r="0.7" fill="#FFFFFF" />
            <ellipse cx="32" cy="33" rx="2.5" ry="1.6" fill="#F472B6" />
            <path d="M29.8 35.8C31 37 33 37 34.2 35.8" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'pet_tikus_putih':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <circle cx="17" cy="19" r="8.5" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.8" />
            <circle cx="47" cy="19" r="8.5" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.8" />
            <circle cx="17" cy="19" r="4.8" fill="#FBCFE8" />
            <circle cx="47" cy="19" r="4.8" fill="#FBCFE8" />
            <path d="M46 53C53 53 57 48 54 42" stroke="#F9A8D4" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="32" cy="49" rx="14" ry="10" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.8" />
            <ellipse cx="32" cy="33" rx="15.5" ry="13" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.8" />
            <circle cx="26" cy="31" r="2.2" fill="#E11D48" />
            <circle cx="26.7" cy="30.3" r="0.7" fill="#FFFFFF" />
            <circle cx="38" cy="31" r="2.2" fill="#E11D48" />
            <circle cx="38.7" cy="30.3" r="0.7" fill="#FFFFFF" />
            <path d="M16 35H22M16 38H22M42 35H48M42 38H48" stroke="#94A3B8" strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="32" cy="35.5" r="2.1" fill="#FB7185" />
          </svg>
        );
      case 'pet_tupai':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M44 54C56 51 60 35 54 24C49 16 42 21 43 31C44 40 42 48 44 54Z" fill="#B45309" stroke="#451A03" strokeWidth="1.8" />
            <path d="M20 24L17 12L26 19Z" fill="#D97706" stroke="#451A03" strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M40 24L43 12L34 19Z" fill="#D97706" stroke="#451A03" strokeWidth="1.7" strokeLinejoin="round" />
            <ellipse cx="30" cy="48" rx="13" ry="10" fill="#D97706" stroke="#451A03" strokeWidth="1.8" />
            <ellipse cx="30" cy="49" rx="7.5" ry="7" fill="#FEF3C7" />
            <ellipse cx="30" cy="31" rx="14.5" ry="12.5" fill="#D97706" stroke="#451A03" strokeWidth="1.8" />
            <ellipse cx="30" cy="34.5" rx="9" ry="6.5" fill="#FEF3C7" />
            <circle cx="24.5" cy="29.5" r="2.1" fill="#1E293B" />
            <circle cx="25.2" cy="28.8" r="0.7" fill="#FFFFFF" />
            <circle cx="35.5" cy="29.5" r="2.1" fill="#1E293B" />
            <circle cx="36.2" cy="28.8" r="0.7" fill="#FFFFFF" />
            <ellipse cx="30" cy="33.5" rx="2" ry="1.3" fill="#451A03" />
            <path d="M27.8 36C29 37 31 37 32.2 36" stroke="#451A03" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );
      case 'pet_chinchilla':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <ellipse cx="18" cy="18" rx="7.5" ry="10" transform="rotate(-18 18 18)" fill="#CBD5E1" stroke="#475569" strokeWidth="1.8" />
            <ellipse cx="46" cy="18" rx="7.5" ry="10" transform="rotate(18 46 18)" fill="#CBD5E1" stroke="#475569" strokeWidth="1.8" />
            <ellipse cx="18" cy="19" rx="4.2" ry="6" transform="rotate(-18 18 19)" fill="#FBCFE8" />
            <ellipse cx="46" cy="19" rx="4.2" ry="6" transform="rotate(18 46 19)" fill="#FBCFE8" />
            <ellipse cx="32" cy="48" rx="15" ry="10.5" fill="#94A3B8" stroke="#475569" strokeWidth="1.8" />
            <ellipse cx="32" cy="49" rx="9.5" ry="7.5" fill="#F8FAFC" />
            <ellipse cx="32" cy="33" rx="16.5" ry="13" fill="#CBD5E1" stroke="#475569" strokeWidth="1.8" />
            <circle cx="25.5" cy="31.5" r="2.3" fill="#1E293B" />
            <circle cx="26.2" cy="30.8" r="0.8" fill="#FFFFFF" />
            <circle cx="38.5" cy="31.5" r="2.3" fill="#1E293B" />
            <circle cx="39.2" cy="30.8" r="0.8" fill="#FFFFFF" />
            <ellipse cx="20.5" cy="35" rx="2.6" ry="1.4" fill="#FDA4AF" opacity="0.8" />
            <ellipse cx="43.5" cy="35" rx="2.6" ry="1.4" fill="#FDA4AF" opacity="0.8" />
            <ellipse cx="32" cy="35" rx="2.2" ry="1.4" fill="#F472B6" />
          </svg>
        );
      case 'pet_kapibara':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <ellipse cx="20" cy="20" rx="4.5" ry="4" fill="#8C5327" stroke="#451A03" strokeWidth="1.7" />
            <ellipse cx="44" cy="20" rx="4.5" ry="4" fill="#8C5327" stroke="#451A03" strokeWidth="1.7" />
            <ellipse cx="32" cy="48" rx="17" ry="11" fill="#A1622B" stroke="#451A03" strokeWidth="1.8" />
            <rect x="14" y="20" width="36" height="24" rx="12" fill="#B87333" stroke="#451A03" strokeWidth="1.8" />
            <circle cx="32" cy="17" r="4.5" fill="#F97316" stroke="#9A3412" strokeWidth="1.4" />
            <path d="M32 12.5L34 10" stroke="#15803D" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M22.5 29.5H27.5M36.5 29.5H41.5" stroke="#2B241E" strokeWidth="2.1" strokeLinecap="round" />
            <ellipse cx="32" cy="36" rx="7" ry="5" fill="#78350F" />
            <circle cx="29.5" cy="35" r="1.2" fill="#2B241E" />
            <circle cx="34.5" cy="35" r="1.2" fill="#2B241E" />
          </svg>
        );
      case 'pet_ayam_betina':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M26 17C26 12 30 10 32 14C34 10 38 12 38 17Z" fill="#EF4444" stroke="#991B1B" strokeWidth="1.5" />
            <ellipse cx="32" cy="46" rx="16" ry="12" fill="#FFFDF9" stroke="#78350F" strokeWidth="1.8" />
            <ellipse cx="32" cy="30" rx="14" ry="13" fill="#FFFDF9" stroke="#78350F" strokeWidth="1.8" />
            <circle cx="26" cy="28" r="2.2" fill="#1E293B" />
            <circle cx="26.7" cy="27.3" r="0.7" fill="#FFFFFF" />
            <circle cx="38" cy="28" r="2.2" fill="#1E293B" />
            <circle cx="38.7" cy="27.3" r="0.7" fill="#FFFFFF" />
            <path d="M29 31.5H35L32 36.5Z" fill="#F59E0B" stroke="#92400E" strokeWidth="1.4" strokeLinejoin="round" />
            <ellipse cx="32" cy="39" rx="2.8" ry="2.2" fill="#EF4444" />
            <path d="M21 44C17 44 16 49 20 51M43 44C47 44 48 49 44 51" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        );
      case 'pet_bebek_kuning':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M30 15C30 11 33 10 35 14" stroke="#CA8A04" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="32" cy="46" rx="16" ry="12" fill="#FDE047" stroke="#A16207" strokeWidth="1.8" />
            <ellipse cx="32" cy="29" rx="14.5" ry="13" fill="#FEF08A" stroke="#A16207" strokeWidth="1.8" />
            <circle cx="25.5" cy="27" r="2.2" fill="#1E293B" />
            <circle cx="26.2" cy="26.3" r="0.75" fill="#FFFFFF" />
            <circle cx="38.5" cy="27" r="2.2" fill="#1E293B" />
            <circle cx="39.2" cy="26.3" r="0.75" fill="#FFFFFF" />
            <ellipse cx="21" cy="31" rx="2.4" ry="1.3" fill="#FDA4AF" opacity="0.75" />
            <ellipse cx="43" cy="31" rx="2.4" ry="1.3" fill="#FDA4AF" opacity="0.75" />
            <ellipse cx="32" cy="33" rx="6.5" ry="3.5" fill="#F97316" stroke="#9A3412" strokeWidth="1.5" />
          </svg>
        );
      case 'pet_domba':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <ellipse cx="14" cy="31" rx="5.5" ry="3.5" transform="rotate(-15 14 31)" fill="#334155" />
            <ellipse cx="50" cy="31" rx="5.5" ry="3.5" transform="rotate(15 50 31)" fill="#334155" />
            <circle cx="22" cy="47" r="10" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.6" />
            <circle cx="42" cy="47" r="10" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.6" />
            <circle cx="32" cy="49" r="11" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.6" />
            <ellipse cx="32" cy="32" rx="14" ry="12" fill="#334155" stroke="#0F172A" strokeWidth="1.8" />
            <circle cx="24" cy="20" r="5.5" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.5" />
            <circle cx="32" cy="18" r="6" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.5" />
            <circle cx="40" cy="20" r="5.5" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.5" />
            <circle cx="26.5" cy="31" r="2.2" fill="#FFFFFF" />
            <circle cx="26.5" cy="31" r="1.1" fill="#0F172A" />
            <circle cx="37.5" cy="31" r="2.2" fill="#FFFFFF" />
            <circle cx="37.5" cy="31" r="1.1" fill="#0F172A" />
            <path d="M29.5 36C31 37.2 33 37.2 34.5 36" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'pet_sapi_perah':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M21 17C19 13 21 10 24 14" fill="#FDE68A" stroke="#78350F" strokeWidth="1.6" />
            <path d="M43 17C45 13 43 10 40 14" fill="#FDE68A" stroke="#78350F" strokeWidth="1.6" />
            <ellipse cx="14" cy="25" rx="5.5" ry="3.5" fill="#1E293B" />
            <ellipse cx="50" cy="25" rx="5.5" ry="3.5" fill="#1E293B" />
            <ellipse cx="32" cy="48" rx="16" ry="11" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.8" />
            <circle cx="24" cy="48" r="4" fill="#1E293B" />
            <circle cx="40" cy="46" r="3.5" fill="#1E293B" />
            <ellipse cx="32" cy="29" rx="16" ry="13.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.8" />
            <path d="M18 24C21 18 27 18 28 24C26 28 21 28 18 24Z" fill="#1E293B" />
            <circle cx="25.5" cy="27.5" r="2.2" fill="#0F172A" />
            <circle cx="38.5" cy="27.5" r="2.2" fill="#0F172A" />
            <ellipse cx="32" cy="36" rx="10.5" ry="6" fill="#FBCFE8" stroke="#9D174D" strokeWidth="1.5" />
            <circle cx="28.5" cy="35" r="1.3" fill="#9D174D" />
            <circle cx="35.5" cy="35" r="1.3" fill="#9D174D" />
          </svg>
        );
      case 'pet_kuda_poni':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M21 21L19 11L27 17Z" fill="#D97706" stroke="#78350F" strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M43 21L45 11L37 17Z" fill="#D97706" stroke="#78350F" strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M26 16C29 11 36 11 38 17C35 20 29 20 26 16Z" fill="#C85A32" stroke="#78350F" strokeWidth="1.5" />
            <ellipse cx="32" cy="48" rx="15" ry="10.5" fill="#F59E0B" stroke="#78350F" strokeWidth="1.8" />
            <ellipse cx="32" cy="31" rx="15" ry="13" fill="#FBBF24" stroke="#78350F" strokeWidth="1.8" />
            <circle cx="25.5" cy="29" r="2.2" fill="#1E293B" />
            <circle cx="26.2" cy="28.3" r="0.7" fill="#FFFFFF" />
            <circle cx="38.5" cy="29" r="2.2" fill="#1E293B" />
            <circle cx="39.2" cy="28.3" r="0.7" fill="#FFFFFF" />
            <ellipse cx="32" cy="36.5" rx="8.5" ry="5.5" fill="#FEF3C7" stroke="#92400E" strokeWidth="1.4" />
            <circle cx="29" cy="35.5" r="1.2" fill="#78350F" />
            <circle cx="35" cy="35.5" r="1.2" fill="#78350F" />
          </svg>
        );
      case 'pet_snowman':
        return (
          <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
            {/* Twig arms */}
            <path d="M18 44L9 37M12 39L9 33" stroke="#78350F" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M46 44L55 37M52 39L55 33" stroke="#78350F" strokeWidth="2.1" strokeLinecap="round" />
            {/* Snow body */}
            <circle cx="32" cy="47" r="14.5" fill="#F8FAFC" stroke="#64748B" strokeWidth="1.8" />
            <circle cx="32" cy="45.5" r="1.6" fill="#1E293B" />
            <circle cx="32" cy="51.5" r="1.6" fill="#1E293B" />
            {/* Snow head */}
            <circle cx="32" cy="27.5" r="11.5" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.8" />
            {/* Red Santa Hat */}
            <path d="M21 20C23 11 35 9 43 16L41 21H22Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="20" y="19" width="24" height="4.5" rx="2.2" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
            <circle cx="44" cy="14" r="3.2" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" />
            {/* Eyes, Carrot Nose & Rosy Cheeks */}
            <circle cx="27.5" cy="26.5" r="1.8" fill="#0F172A" />
            <circle cx="36.5" cy="26.5" r="1.8" fill="#0F172A" />
            <ellipse cx="24" cy="30" rx="2.2" ry="1.2" fill="#FDA4AF" opacity="0.85" />
            <ellipse cx="40" cy="30" rx="2.2" ry="1.2" fill="#FDA4AF" opacity="0.85" />
            <path d="M31.5 28L38.5 30L31.5 31.4Z" fill="#F97316" stroke="#C2410C" strokeWidth="1" strokeLinejoin="round" />
            {/* Red & Gold Scarf */}
            <rect x="22" y="34.5" width="20" height="4.8" rx="2.2" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.3" />
            <path d="M35.5 38.5H40.5L39.5 47H35Z" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M26 36.8H38" stroke="#FDE047" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="2 2" />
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
          className={`pointer-events-none absolute -top-7 right-0 whitespace-nowrap px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold shadow-sm z-10 animate-in fade-in duration-150 ${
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

// =========================================================================
// Shared PLAY COINS Card Component
// =========================================================================

export const PlayCoinsCard: React.FC<{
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

export const ItemMiniPreview: React.FC<{ item: NotoplayCatalogItem; isDark: boolean }> = ({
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

export const ZonkStonePreview: React.FC<{ isDark: boolean }> = ({ isDark }) => (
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

