/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ShieldAlert, LogOut } from 'lucide-react';
import { AppUser } from '../../hooks/useAuth';
import { ThemeMode } from '../../types';
import { BrandLogo } from '../Brand/BrandLogo';

interface AccessDeniedViewProps {
  user?: AppUser | null;
  deniedEmail?: string;
  reason?: 'revoked' | 'not_invited';
  message?: string;
  onSignOut: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export const AccessDeniedView: React.FC<AccessDeniedViewProps> = ({
  user,
  deniedEmail,
  reason = 'not_invited',
  message,
  onSignOut,
}) => {
  const displayEmail = deniedEmail || user?.email || 'Tidak terdeteksi';
  const isRevoked = reason === 'revoked';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FAF7F2] text-[#2D2823] dark:bg-[#161311] dark:text-[#EAE3DA] transition-colors duration-200">
      {/* Top-Left Brand Header (No Theme Toggle) */}
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center">
          <BrandLogo size="sm" />
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 py-8 sm:py-16 flex items-center justify-center">
        <div className="w-full rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] p-6 sm:p-8 shadow-xl text-center space-y-6">
          <div className="mx-auto w-14 h-14 rounded-[2px] bg-[#C85A32]/10 border border-[#C85A32]/30 flex items-center justify-center text-[#C85A32]">
            <ShieldAlert className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2B241E] dark:text-[#EFE9E2]">
              {isRevoked ? 'Akses Akun Dinonaktifkan' : 'Akses Terbatas: Sistem Undangan'}
            </h1>
            <p className="text-sm text-[#7B6F63] dark:text-[#9F9184] leading-relaxed max-w-sm mx-auto">
              {message ||
                (isRevoked
                  ? 'Akses akun Anda telah dinonaktifkan oleh admin.'
                  : 'Notomee adalah ruang pribadi. Akun Google Anda telah terautentikasi, namun belum masuk dalam daftar akses yang diizinkan.')}
            </p>
          </div>

          <div className="p-3.5 rounded-[2px] bg-[#F4ECE3]/60 dark:bg-[#25201C] border border-[#E0D7CB] dark:border-[#38312B] text-left text-sm space-y-1">
            <div className="text-xs font-medium text-[#8F8275]">
              {isRevoked ? 'Akun yang Dibatasi Aksesnya:' : 'Akun Google Anda yang Terdeteksi:'}
            </div>
            <div className="font-mono font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate">
              {displayEmail}
            </div>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[46px] py-3 px-4 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#EFE8DD] dark:bg-[#25201C] hover:bg-[#E5DDD2] dark:hover:bg-[#28221D] text-[#2B241E] dark:text-[#EFE9E2] font-semibold text-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>{isRevoked ? 'Kembali ke Halaman Masuk' : 'Keluar & Gunakan Akun Lain'}</span>
            </button>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E5DDD2] dark:border-[#2D2722] py-5 px-4 text-xs sm:text-sm text-[#8F8275] text-center">
        Notomee 2026
      </footer>
    </div>
  );
};
