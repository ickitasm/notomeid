/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { ThemeMode } from '../../types';

interface AuthViewProps {
  onSignInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  isSupabaseConfigured?: boolean;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  error?: string | null;
  notice?: { type: 'success' | 'error' | 'info'; message: string } | null;
  onClearNotice?: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onSignInWithGoogle,
  error: externalError,
  notice,
  onClearNotice,
}) => {
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const errorMessage = localError || externalError;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => {
      // Fallback safely when autoplay is deferred by browser policy
    });
  }, []);

  const handleGoogleClick = async () => {
    setLoading(true);
    setLocalError(null);
    const res = await onSignInWithGoogle();
    if (!res.success && res.error) {
      setLocalError(res.error);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center relative isolate bg-[#161311] text-white overflow-hidden">
      {/* Dark fallback layer when video is loading or unavailable */}
      <div className="fixed inset-0 bg-[#161311] -z-30" aria-hidden="true" />

      {/* Fullscreen Looping Background Video */}
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover -z-20 pointer-events-none select-none"
      >
        <source src="/login-bg.mp4" type="video/mp4" />
        <source src="/assets/aistudio/notomee_a1c87531.mp4" type="video/mp4" />
      </video>

      {/* Dark Contrast Overlay */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] -z-10 pointer-events-none"
      />

      {/* Centered Compact Login Card */}
      <main className="w-full flex-1 flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-[360px] rounded-[2px] border border-white/15 bg-[#161311]/75 backdrop-blur-md p-7 sm:p-8 shadow-2xl space-y-5">
          <h1 className="text-2xl font-bold tracking-tight text-white text-center">
            Masuk
          </h1>

          {notice && (
            <div
              className={`p-3 rounded-[2px] border text-xs sm:text-sm flex items-start justify-between gap-2 ${
                notice.type === 'success'
                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                  : notice.type === 'error'
                  ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                  : 'bg-amber-950/70 border-amber-500/40 text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-medium leading-relaxed break-words">
                  {notice.message}
                </span>
              </div>
              {onClearNotice && (
                <button
                  type="button"
                  onClick={onClearNotice}
                  aria-label="Tutup pemberitahuan"
                  className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer shrink-0"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-[2px] bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs sm:text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed break-words">{errorMessage}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleClick}
            disabled={loading}
            className="w-full min-h-[48px] px-5 py-3 rounded-[2px] bg-white hover:bg-[#F5EFE6] active:scale-[0.98] transition-all flex items-center justify-center gap-3 font-semibold text-sm sm:text-base text-[#181512] shadow-sm touch-manipulation cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{loading ? 'Membuka Google...' : 'Login dengan Google'}</span>
          </button>
        </div>
      </main>

      {/* Minimalist Footer */}
      <footer className="w-full py-5 px-4 text-center text-xs sm:text-sm text-white/75 tracking-wide">
        Notomee 2026
      </footer>
    </div>
  );
};
