/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Smartphone,
  Tablet,
  Laptop,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  Sun,
  Coffee,
  Trees,
  ShieldCheck,
  QrCode,
} from 'lucide-react';
import { BrandLogo } from '../Brand/BrandLogo';
import { ThemeMode } from '../../types';
import { PRIMARY_ADMIN_EMAIL, checkIsAdmin } from '../../hooks/useAuth';

interface DesktopBlockedViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAdminOverride?: () => void;
}

export const DesktopBlockedView: React.FC<DesktopBlockedViewProps> = ({
  theme,
  onToggleTheme,
  onAdminOverride,
}) => {
  const [copied, setCopied] = useState(false);
  const [showAdminBypass, setShowAdminBypass] = useState(false);
  const [adminInput, setAdminInput] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  const currentUrl = typeof window !== 'undefined' ? window.location.href : 'https://notomee.vercel.app';
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(
    currentUrl
  )}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleVerifyAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (checkIsAdmin(adminInput) || adminInput.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL) {
      setAdminError(null);
      if (onAdminOverride) {
        onAdminOverride();
      }
    } else {
      setAdminError('Hanya Primary Admin (mike777rafael@gmail.com) yang dapat mengakses pratinjau desktop.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FAF7F2] text-[#2D2823] dark:bg-[#161311] dark:text-[#EAE3DA] transition-colors duration-200">
      <header className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center">
          <BrandLogo size="sm" />
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Ganti tema"
          className="p-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FFFDF9] dark:bg-[#1C1815] text-[#6F645A] dark:text-[#A89C90] hover:text-[#2B241E] dark:hover:text-[#EFE9E2] hover:bg-[#EFE8DD] dark:hover:bg-[#28221D] transition-colors cursor-pointer"
          title={`Tema: ${theme}`}
        >
          {theme === 'christmas' ? (
            <Trees className="w-4.5 h-4.5 text-[#10B981]" />
          ) : theme === 'dark-coffee' ? (
            <Coffee className="w-4.5 h-4.5 text-[#C99666]" />
          ) : (
            <Sun className="w-4.5 h-4.5 text-[#C85A32]" />
          )}
        </button>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 flex items-center justify-center">
        <div className="w-full rounded-[2px] border border-[#D8CEC1] dark:border-[#3D352E] bg-[#FFFDF9] dark:bg-[#1C1815] p-6 sm:p-10 shadow-2xl text-center space-y-6">
          <div className="flex justify-center">
            <div className="p-3 sm:p-4 rounded-[2px] bg-[#F4ECE3] dark:bg-[#25201C] border border-[#E0D7CB] dark:border-[#38312B] inline-flex items-center justify-center">
              <BrandLogo size="lg" showSubtitle />
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[2px] bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-400 text-sm font-semibold">
            <Smartphone className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>Akses Khusus iPhone, Android & Tablet</span>
          </div>

          <div className="space-y-2.5 max-w-lg mx-auto">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#2B241E] dark:text-[#EFE9E2] tracking-tight">
              Akses Melalui Desktop Ditutup
            </h1>
            <p className="text-sm sm:text-base text-[#7B6F63] dark:text-[#9F9184] leading-relaxed">
              Notomee dikhususkan untuk perangkat seluler dan tablet guna memberikan privasi ruang pribadi terbaik. Silakan buka tautan ini melalui browser di ponsel iPhone, Android, atau iPad/Tablet Anda.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5 max-w-md mx-auto pt-1">
            <div className="p-3 sm:p-3.5 rounded-[2px] border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 flex flex-col items-center justify-center gap-1.5 text-center">
              <Smartphone className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
                iPhone & Android
              </span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Didukung</span>
              </span>
            </div>

            <div className="p-3 sm:p-3.5 rounded-[2px] border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/20 flex flex-col items-center justify-center gap-1.5 text-center">
              <Tablet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
                iPad & Tablet
              </span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Didukung</span>
              </span>
            </div>

            <div className="p-3 sm:p-3.5 rounded-[2px] border border-rose-500/30 bg-rose-500/5 dark:bg-rose-950/20 flex flex-col items-center justify-center gap-1.5 text-center opacity-85">
              <Laptop className="w-6 h-6 text-rose-600 dark:text-rose-400" />
              <span className="text-xs font-semibold text-[#2B241E] dark:text-[#EFE9E2]">
                PC & Laptop
              </span>
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5" />
                <span>Ditutup</span>
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] max-w-sm mx-auto flex flex-col items-center gap-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#7B6F63] dark:text-[#9F9184]">
              <QrCode className="w-4 h-4 text-[#C85A32]" />
              <span>Pindai Kamera Ponsel Anda</span>
            </div>

            <div className="p-2.5 bg-white rounded-[2px] border border-stone-300">
              <img
                src={qrCodeUrl}
                alt="Pindai untuk membuka di iPhone atau Android"
                className="w-36 h-36 sm:w-40 sm:h-40 object-contain"
                loading="lazy"
              />
            </div>

            <p className="text-xs text-[#8F8275] text-center leading-snug">
              Arahkan kamera ponsel Anda ke kode QR di atas untuk langsung membuka Notomee.
            </p>

            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full mt-1 px-4 py-2.5 rounded-[2px] border border-[#E0D7CB] dark:border-[#38312B] bg-white dark:bg-[#1C1815] hover:bg-[#F3ECE4] dark:hover:bg-[#25201C] text-sm font-medium text-[#2B241E] dark:text-[#EFE9E2] flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    Tautan Berhasil Disalin!
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#C85A32]" />
                  <span>Salin Tautan Notomee</span>
                </>
              )}
            </button>
          </div>

          <div className="pt-2 border-t border-[#EAE2D8] dark:border-[#2D2722]">
            {!showAdminBypass ? (
              <button
                type="button"
                onClick={() => setShowAdminBypass(true)}
                className="text-xs font-mono text-[#8F8275] hover:text-[#C85A32] underline underline-offset-4 cursor-pointer transition-colors"
              >
                Akses Khusus Primary Admin (Mike)? Masuk di sini
              </button>
            ) : (
              <form onSubmit={handleVerifyAdmin} className="max-w-xs mx-auto space-y-2.5 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#2B241E] dark:text-[#EFE9E2] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#C85A32]" />
                    <span>Verifikasi Primary Admin</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAdminBypass(false)}
                    className="text-xs text-[#8F8275] hover:text-[#2B241E] cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="email"
                    required
                    value={adminInput}
                    onChange={(e) => {
                      setAdminInput(e.target.value);
                      setAdminError(null);
                    }}
                    placeholder="mike777rafael@gmail.com"
                    className="flex-1 px-3 py-2 rounded-[2px] border border-[#DED4C7] dark:border-[#38312B] bg-[#FAF7F2] dark:bg-[#14110F] text-sm font-mono text-[#2B241E] dark:text-[#EFE9E2] focus:outline-hidden focus:border-[#C85A32]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-[2px] bg-[#C85A32] text-white text-sm font-semibold hover:bg-[#B34D28] transition-colors cursor-pointer shrink-0"
                  >
                    Buka
                  </button>
                </div>

                {adminError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 leading-tight">
                    {adminError}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-[#8F8275] border-t border-[#E5DDD2] dark:border-[#2D2722]">
        Notomee · Ruang Seluler & Tablet
      </footer>
    </div>
  );
};
