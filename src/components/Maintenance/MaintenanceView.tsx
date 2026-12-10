/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { RefreshCw, LogOut, Mail, Sun, Moon, Trees, ShieldAlert } from 'lucide-react';
import { AppUser } from '../../hooks/useAuth';
import { ThemeMode } from '../../types';
import { BrandLogo } from '../Brand/BrandLogo';

interface MaintenanceViewProps {
  user?: AppUser | null;
  reason?: string;
  activatedAt?: string;
  onSignOut: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  user,
  reason,
  activatedAt,
  onSignOut,
  theme,
  onToggleTheme,
}) => {
  const handleRefresh = () => {
    window.location.reload();
  };

  const formattedTime = activatedAt
    ? new Date(activatedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FAF7F2] text-[#2D2823] dark:bg-[#161311] dark:text-[#EAE3DA] transition-colors duration-200">
      <header className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center">
          <BrandLogo size="sm" />
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Ganti tema"
          className="p-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] transition-colors touch-manipulation cursor-pointer"
          title={`Tema: ${theme}`}
        >
          {theme === 'christmas' ? (
            <Trees className="w-4.5 h-4.5 text-[#10B981]" />
          ) : theme === 'dark' ? (
            <Moon className="w-4.5 h-4.5 text-[#D9822B]" />
          ) : (
            <Sun className="w-4.5 h-4.5 text-[#C85A32]" />
          )}
        </button>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-8 flex items-center justify-center">
        <div className="w-full rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] p-6 sm:p-8 shadow-xl text-center space-y-6">
          <div className="flex justify-center">
            <div className="p-3 sm:p-4 rounded-[2px] bg-[#F4ECE3] dark:bg-[#25201C] border border-[#E0D7CB] dark:border-[#38312B] inline-flex items-center justify-center">
              <BrandLogo size="lg" showSubtitle />
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[2px] bg-amber-500/10 border border-amber-500/35 text-amber-700 dark:text-amber-400 text-sm font-medium">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Sistem Sedang Dijeda · Mode Pemeliharaan</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] tracking-tight">
              Sistem Sedang Dalam Pemeliharaan
            </h1>
            <p className="text-sm sm:text-base text-[#7B6F63] dark:text-[#9F9184] leading-relaxed max-w-md mx-auto">
              {reason && reason.trim()
                ? reason
                : 'Notomee sedang menjalani pemeliharaan berkala dan peningkatan performa oleh Primary Admin. Seluruh modul sementara dijeda demi menjaga stabilitas dan privasi data.'}
            </p>
            {formattedTime && (
              <p className="text-xs font-mono text-[#8F8275] pt-1">
                Diaktifkan pada pukul {formattedTime}
              </p>
            )}
          </div>

          {user && (
            <div className="p-3.5 rounded-[2px] bg-[#FAF7F2] dark:bg-[#25201C] border border-[#E0D7CB] dark:border-[#38312B] text-left flex items-center justify-between text-sm">
              <div className="min-w-0 pr-2">
                <span className="block text-xs uppercase font-mono text-[#7B6F63] tracking-wide">
                  Akun Terhubung
                </span>
                <span className="font-semibold text-[#2B241E] dark:text-[#EFE9E2] truncate block">
                  {user.fullName || user.email}
                </span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center gap-1.5 px-3 py-2 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] hover:bg-rose-500/10 hover:border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm font-medium transition-colors shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B34D28] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Periksa Status / Muat Ulang</span>
            </button>

            <a
              href="mailto:mike777rafael@gmail.com?subject=Pertanyaan%20Status%20Maintenance%20Notomee"
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#201B17] hover:bg-[#F3ECE4] dark:hover:bg-[#28221D] text-[#594E44] dark:text-[#C5B8AA] text-sm font-medium flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <Mail className="w-4 h-4 text-[#C85A32]" />
              <span>Hubungi Admin Mike</span>
            </a>
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-[#8F8275] border-t border-[#E5DDD2] dark:border-[#2D2722]">
        Notomee · Ruang Pribadi · Dikelola oleh Mike Rafael
      </footer>
    </div>
  );
};
