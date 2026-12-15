/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  RotateCcw,
  Coffee,
  Feather,
  Disc,
  Camera,
  Leaf,
  Star,
  Flame,
  Sparkles,
  Sun,
  Moon,
  Delete,
  CornerDownLeft,
  Trophy,
  Timer,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  ArrowLeftRight,
  Check,
  Lock,
} from 'lucide-react';
import { NotoplayDifficulty, NotoplayGameType } from '../../types';
import { NOTOPLAY_DIFFICULTY_META } from '../../lib/notoplayCatalog';
import { playNotoplaySfx } from '../../lib/notomediaAudioManager';
import { isValidWordieGuess, pickRandomWordieTarget } from '../../lib/notoplayWordieWords';
import {
  CrosswordDirection,
  CrosswordEntry,
  CrosswordPuzzle,
  peekCrosswordPuzzleFromBag,
  pickNextCrosswordPuzzleShuffleBag,
} from '../../lib/notoplayCrosswordPuzzles';
import { RecordGameSessionOutcome } from '../../hooks/useNotoplay';

export interface NotoplayArenaProps {
  isDark: boolean;
  muted: boolean;
  currentUserId?: string;
  remainingQuota?: number;
  difficulty?: NotoplayDifficulty;
  locked?: boolean;
  autoStart?: boolean;
  onRequestNewSession?: () => void;
  onRecordSession: (input: {
    gameType: NotoplayGameType;
    score: number;
    won: boolean;
    moves?: number;
    elapsedSec?: number;
    difficulty: NotoplayDifficulty;
    performanceBonusRatio: number;
  }) => Promise<RecordGameSessionOutcome>;
}

function computeTimeProgressPct(timeLeft: number, initialRoundDuration: number): number {
  const safeDuration = Math.max(1, initialRoundDuration);
  return Math.min(100, Math.max(0, (timeLeft / safeDuration) * 100));
}

function formatSessionSaveError(rawError?: string): string {
  const msg = String(rawError || '').trim();
  if (!msg) {
    return 'Gagal menyimpan sesi ke server, hadiah dibatalkan sementara. Silakan coba lagi.';
  }
  if (
    /violates check constraint|check constraint|row-level security|permission|postgres|supabase|sql|relation|column|duplicate key|foreign key|syntax|pgrst|jwt|timeout|failed to fetch|network/i.test(
      msg
    )
  ) {
    return 'Gagal menyimpan sesi ke server, hadiah dibatalkan sementara. Silakan coba lagi.';
  }
  if (/^(Masuk terlebih dahulu|Kuota harian)/i.test(msg)) {
    return msg;
  }
  return 'Gagal menyimpan sesi ke server, hadiah dibatalkan sementara. Silakan coba lagi.';
}

function renderRewardSummaryText(
  rewardOutcome: RecordGameSessionOutcome | null,
  won: boolean,
  savingLabel = 'Menyimpan hasil...'
): string {
  if (!rewardOutcome) {
    return savingLabel;
  }
  if (!rewardOutcome.success) {
    return formatSessionSaveError(rewardOutcome.error);
  }
  if (won) {
    return `+${rewardOutcome.basePc} PC selesai + ${rewardOutcome.winPc} PC menang + ${rewardOutcome.bonusPc} PC bonus cepat/cerdas = +${rewardOutcome.coinsEarned} Play Coins`;
  }
  return `+${rewardOutcome.basePc} PC selesai = +${rewardOutcome.coinsEarned} Play Coins`;
}

type LetterState = 'empty' | 'typing' | 'correct' | 'present' | 'absent';

const QWERTY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

function evaluateWordieGuess(guess: string, target: string): LetterState[] {
  const result: LetterState[] = Array(5).fill('absent');
  const targetChars = target.split('');
  const guessChars = guess.split('');

  for (let i = 0; i < 5; i += 1) {
    if (guessChars[i] === targetChars[i]) {
      result[i] = 'correct';
      targetChars[i] = '*';
      guessChars[i] = '#';
    }
  }

  for (let i = 0; i < 5; i += 1) {
    if (guessChars[i] === '#') continue;
    const matchIdx = targetChars.indexOf(guessChars[i]);
    if (matchIdx !== -1) {
      result[i] = 'present';
      targetChars[matchIdx] = '*';
    }
  }

  return result;
}

function validateWordieHardMode(
  guessWord: string,
  priorGuesses: string[],
  target: string
): string | null {
  const guessChars = guessWord.split('');
  const guessCounts: Record<string, number> = {};
  guessChars.forEach((ch) => {
    guessCounts[ch] = (guessCounts[ch] || 0) + 1;
  });

  // 1. All green hints must remain in their exact positions
  for (const prev of priorGuesses) {
    const states = evaluateWordieGuess(prev, target);
    for (let i = 0; i < 5; i += 1) {
      if (states[i] === 'correct' && guessChars[i] !== prev[i]) {
        return `Mode Kyawthuite: Huruf ke-${i + 1} harus tetap "${prev[i]}".`;
      }
    }
  }

  // 2. All yellow/green hints discovered in any previous guess must be included
  for (const prev of priorGuesses) {
    const states = evaluateWordieGuess(prev, target);
    const revealedCounts: Record<string, number> = {};
    for (let i = 0; i < 5; i += 1) {
      if (states[i] === 'correct' || states[i] === 'present') {
        const ch = prev[i];
        revealedCounts[ch] = (revealedCounts[ch] || 0) + 1;
      }
    }
    for (const [ch, needed] of Object.entries(revealedCounts)) {
      if ((guessCounts[ch] || 0) < needed) {
        return needed > 1
          ? `Mode Kyawthuite: Kata wajib menyertakan ${needed}× huruf "${ch}".`
          : `Mode Kyawthuite: Kata wajib menyertakan huruf "${ch}".`;
      }
    }
  }

  return null;
}

export const WordieArena: React.FC<NotoplayArenaProps> = ({
  isDark,
  muted,
  remainingQuota,
  difficulty = 'normal',
  locked = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const diffMeta = NOTOPLAY_DIFFICULTY_META[difficulty];
  const wordieCfg = diffMeta.wordie;

  const [target, setTarget] = useState<string>(() => pickRandomWordieTarget());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState<string>('');
  const [timeLeft, setTimeLeft] = useState<number>(wordieCfg.durationSec);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing');
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);

  const recordedRef = useRef(false);
  const guessesRef = useRef<string[]>([]);
  const currentGuessRef = useRef<string>('');
  const timeLeftRef = useRef<number>(wordieCfg.durationSec);
  const initialDurationRef = useRef<number>(wordieCfg.durationSec);
  const endTimeMsRef = useRef<number>(0);

  const resetGame = useCallback(() => {
    setTarget((prev) => pickRandomWordieTarget(prev));
    guessesRef.current = [];
    currentGuessRef.current = '';
    initialDurationRef.current = wordieCfg.durationSec;
    timeLeftRef.current = wordieCfg.durationSec;
    endTimeMsRef.current = 0;
    setGuesses([]);
    setCurrentGuess('');
    setTimeLeft(wordieCfg.durationSec);
    setTimedOut(false);
    setStatusMessage(null);
    setPhase('playing');
    setRewardOutcome(null);
    recordedRef.current = false;
  }, [wordieCfg.durationSec]);

  useEffect(() => {
    if (locked) {
      resetGame();
    }
  }, [difficulty, locked, resetGame]);

  const finishRound = useCallback(
    async (won: boolean, attemptsUsed: number, isTimeout = false, remainingSec = 0) => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      setTimedOut(isTimeout);
      setPhase(won ? 'won' : 'lost');
      playNotoplaySfx(won ? 'win' : 'lose', { muted });

      const timeRatio = won
        ? Math.min(1, Math.max(0, remainingSec / wordieCfg.durationSec))
        : 0;
      const attemptRatio = won
        ? Math.min(
            1,
            Math.max(
              0,
              (wordieCfg.maxAttempts - attemptsUsed) / Math.max(1, wordieCfg.maxAttempts - 1)
            )
          )
        : 0;
      const performanceBonusRatio = won ? 0.5 * timeRatio + 0.5 * attemptRatio : 0;

      const score = won ? Math.max(20, (wordieCfg.maxAttempts + 1 - attemptsUsed) * 20) : 10;
      const outcome = await onRecordSession({
        gameType: 'wordie',
        score,
        won,
        difficulty,
        performanceBonusRatio,
      });
      setRewardOutcome(outcome);
    },
    [difficulty, muted, onRecordSession, wordieCfg.durationSec, wordieCfg.maxAttempts]
  );

  // Timestamp-delta countdown timer when arena is unlocked & active
  useEffect(() => {
    if (locked || phase !== 'playing') return;
    const roundSec = wordieCfg.durationSec;
    initialDurationRef.current = roundSec;
    endTimeMsRef.current = Date.now() + roundSec * 1000;
    timeLeftRef.current = roundSec;
    setTimeLeft(roundSec);

    const interval = window.setInterval(() => {
      const remainingMs = Math.max(0, endTimeMsRef.current - Date.now());
      const nextSec = Math.ceil(remainingMs / 1000);
      if (nextSec !== timeLeftRef.current) {
        timeLeftRef.current = nextSec;
        setTimeLeft(nextSec);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [locked, phase, wordieCfg.durationSec]);

  // End round cleanly as loss when countdown hits 00:00
  useEffect(() => {
    if (locked || phase !== 'playing' || timeLeft > 0) return;
    void finishRound(false, guessesRef.current.length, true, 0);
  }, [finishRound, locked, phase, timeLeft]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (locked || phase !== 'playing') return;

      if (key === 'BACK' || key === 'BACKSPACE') {
        if (currentGuessRef.current.length > 0) {
          playNotoplaySfx('tap', { muted, step: currentGuessRef.current.length - 1 });
        }
        const nextVal = currentGuessRef.current.slice(0, -1);
        currentGuessRef.current = nextVal;
        setCurrentGuess(nextVal);
        setStatusMessage(null);
        return;
      }

      if (key === 'ENTER') {
        const guessWord = currentGuessRef.current;
        if (guessWord.length < 5) {
          playNotoplaySfx('error', { muted });
          setStatusMessage('Masukkan 5 huruf lengkap.');
          return;
        }
        if (!isValidWordieGuess(guessWord)) {
          playNotoplaySfx('error', { muted });
          setStatusMessage(`Kata "${guessWord}" tidak valid. Gunakan minimal 1 vokal.`);
          return;
        }

        if (wordieCfg.hardMode && guessesRef.current.length > 0) {
          const hardErr = validateWordieHardMode(guessWord, guessesRef.current, target);
          if (hardErr) {
            playNotoplaySfx('error', { muted });
            setStatusMessage(hardErr);
            return;
          }
        }

        const nextGuesses = [...guessesRef.current, guessWord];
        guessesRef.current = nextGuesses;
        currentGuessRef.current = '';
        setGuesses(nextGuesses);
        setCurrentGuess('');
        setStatusMessage(null);

        if (guessWord === target) {
          void finishRound(true, nextGuesses.length, false, timeLeftRef.current);
        } else if (nextGuesses.length >= wordieCfg.maxAttempts) {
          void finishRound(false, nextGuesses.length, false, timeLeftRef.current);
        } else {
          const states = evaluateWordieGuess(guessWord, target);
          const correctHits = states.filter((s) => s === 'correct').length;
          const presentHits = states.filter((s) => s === 'present').length;
          if (correctHits > 0 || presentHits > 0) {
            playNotoplaySfx('match', { muted, streak: Math.max(1, correctHits) });
          } else {
            playNotoplaySfx('tap', { muted, step: nextGuesses.length });
          }
        }
        return;
      }

      if (/^[A-Z]$/.test(key) && currentGuessRef.current.length < 5) {
        playNotoplaySfx('key', { muted, step: currentGuessRef.current.length });
        const nextVal = `${currentGuessRef.current}${key}`;
        currentGuessRef.current = nextVal;
        setCurrentGuess(nextVal);
        setStatusMessage(null);
      }
    },
    [finishRound, locked, muted, phase, target, wordieCfg.hardMode, wordieCfg.maxAttempts]
  );

  useEffect(() => {
    if (locked || phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = document.activeElement as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleKeyInput('ENTER');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyInput('BACK');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        handleKeyInput(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyInput, locked, phase]);

  // Compute keyboard letter best states
  const keyStateMap = React.useMemo(() => {
    const priority: Record<LetterState, number> = {
      empty: 0,
      typing: 0,
      absent: 1,
      present: 2,
      correct: 3,
    };
    const map: Record<string, LetterState> = {};
    guesses.forEach((g) => {
      const states = evaluateWordieGuess(g, target);
      g.split('').forEach((ch, idx) => {
        const nextSt = states[idx];
        const prevSt = map[ch] || 'empty';
        if (priority[nextSt] > priority[prevSt]) {
          map[ch] = nextSt;
        }
      });
    });
    return map;
  }, [guesses, target]);

  const tileColorClass = (state: LetterState) => {
    if (state === 'correct') return 'bg-[#10B981] border-[#059669] text-white';
    if (state === 'present') return 'bg-[#D97706] border-[#B45309] text-white';
    if (state === 'absent') {
      return isDark
        ? 'bg-[#262626] border-[#333333] text-[#A8A8A8]'
        : 'bg-[#78716C] border-[#57534E] text-white';
    }
    if (state === 'typing') {
      return isDark
        ? 'bg-[#171717] border-[#C85A32] text-[#F5F5F5]'
        : 'bg-[#FFFDF9] border-[#C85A32] text-[#2B241E]';
    }
    return isDark
      ? 'bg-[#121212] border-[#262626] text-[#F5F5F5]'
      : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#2B241E]';
  };

  const formattedTime = `${String(Math.floor(timeLeft / 60)).padStart(2, '0')}:${String(
    timeLeft % 60
  ).padStart(2, '0')}`;
  const isLowTime = timeLeft <= 15;
  const wordieTimePct = computeTimeProgressPct(timeLeft, initialDurationRef.current);
  const wordieQuotaExhausted =
    rewardOutcome !== null
      ? rewardOutcome.remainingQuota <= 0
      : remainingQuota !== undefined && remainingQuota <= 0;

  return (
    <div className="space-y-3.5">
      {/* Countdown Timer + Synced Progress Bar + Active Difficulty Indicator */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`px-2.5 py-1 rounded-[2px] border text-[11px] font-bold uppercase tracking-wider ${
              wordieCfg.hardMode
                ? isDark
                  ? 'border-rose-800/80 bg-rose-950/40 text-rose-300'
                  : 'border-rose-300 bg-rose-50 text-rose-800'
                : isDark
                ? 'border-[#262626] bg-[#141414] text-[#D4D4D4]'
                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#594E44]'
            }`}
          >
            {diffMeta.label} · {wordieCfg.maxAttempts} Baris
            {wordieCfg.hardMode ? ' · Hard Mode' : ''}
          </span>

          <div
            aria-label={`Sisa waktu ${formattedTime}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[2px] border text-sm font-bold tabular-nums transition-colors ${
              isLowTime
                ? isDark
                  ? 'border-rose-800/80 bg-rose-950/40 text-rose-400'
                  : 'border-rose-300 bg-rose-50 text-rose-600'
                : isDark
                ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
            }`}
          >
            <Timer className="w-4 h-4 shrink-0" />
            <span>{formattedTime}</span>
          </div>
        </div>

        <div
          className={`h-1.5 w-full rounded-[2px] overflow-hidden ${
            isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
          }`}
        >
          <div
            style={{ width: `${wordieTimePct}%` }}
            className={`h-full transition-[width] duration-300 ease-linear ${
              isLowTime ? 'bg-rose-500' : 'bg-[#C85A32]'
            }`}
          />
        </div>
      </div>

      {/* Inline Validation Message directly above the board */}
      {statusMessage && (
        <div
          className={`px-3 py-2 rounded-[2px] border text-xs font-medium flex items-center justify-center gap-1.5 ${
            isDark
              ? 'border-amber-800/70 bg-[#1F150C] text-amber-200'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Wordie Grid (6x5 or 5x5 on Hard) */}
      <div
        className={`grid ${
          wordieCfg.maxAttempts === 5 ? 'grid-rows-5' : 'grid-rows-6'
        } gap-1.5 max-w-[290px] mx-auto`}
      >
        {Array.from({ length: wordieCfg.maxAttempts }).map((_, rowIdx) => {
          const submitted = guesses[rowIdx];
          const isCurrent = rowIdx === guesses.length && phase === 'playing';
          const rowWord = submitted ?? (isCurrent ? currentGuess : '');
          const states = submitted ? evaluateWordieGuess(submitted, target) : null;

          return (
            <div key={rowIdx} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }).map((__, colIdx) => {
                const ch = rowWord[colIdx] || '';
                const state: LetterState = states
                  ? states[colIdx]
                  : ch
                  ? 'typing'
                  : 'empty';
                return (
                  <div
                    key={colIdx}
                    className={`aspect-square rounded-[2px] border-2 flex items-center justify-center text-xl font-bold uppercase select-none transition-colors duration-200 ${tileColorClass(
                      state
                    )}`}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Round Result Card */}
      {phase !== 'playing' && (
        <div
          className={`p-3.5 rounded-[2px] border text-center space-y-2.5 ${
            phase === 'won'
              ? isDark
                ? 'border-emerald-800 bg-emerald-950/35 text-emerald-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : isDark
              ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
          }`}
        >
          <div className="flex items-center justify-center gap-2 text-sm font-bold">
            {phase === 'won' ? (
              <Trophy className="w-4 h-4 text-[#10B981]" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#C85A32]" />
            )}
            <span>
              {phase === 'won'
                ? `Hebat! Kata "${target}" tertebak dalam ${guesses.length} percobaan.`
                : timedOut
                ? `Waktu habis! Kata jawabannya adalah "${target}".`
                : `Percobaan habis! Kata jawabannya adalah "${target}".`}
            </span>
          </div>

          <p className="text-xs font-semibold tabular-nums leading-relaxed">
            {renderRewardSummaryText(rewardOutcome, phase === 'won')}
          </p>

          {wordieQuotaExhausted ? (
            <button
              type="button"
              disabled
              className="min-h-[42px] px-5 py-2 rounded-[2px] bg-[#78716C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 opacity-65 cursor-not-allowed"
            >
              <Lock className="w-4 h-4" />
              <span>Kuota Habis (Reset 00:00 WIB)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (onRequestNewSession) {
                  onRequestNewSession();
                } else {
                  resetGame();
                }
              }}
              className="min-h-[42px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          )}
        </div>
      )}

      {/* Touch QWERTY Keyboard */}
      {phase === 'playing' && (
        <div className="space-y-1.5 pt-1">
          {QWERTY_ROWS.map((row, idx) => (
            <div key={idx} className="flex items-center justify-center gap-1">
              {row.map((key) => {
                const isAction = key === 'ENTER' || key === 'BACK';
                const st = !isAction ? keyStateMap[key] || 'empty' : 'empty';
                const keyClass =
                  st === 'correct'
                    ? 'bg-[#10B981] border-[#059669] text-white'
                    : st === 'present'
                    ? 'bg-[#D97706] border-[#B45309] text-white'
                    : st === 'absent'
                    ? isDark
                      ? 'bg-[#1E1E1E] border-[#262626] text-[#737373]'
                      : 'bg-[#D6CEC3] border-[#C5BBAE] text-[#594E44]'
                    : key === 'ENTER'
                    ? 'bg-[#C85A32] border-[#A84824] text-white'
                    : isDark
                    ? 'bg-[#1A1A1A] border-[#2E2E2E] text-[#F5F5F5] hover:bg-[#262626]'
                    : 'bg-[#F2ECE3] border-[#D9CEBF] text-[#2B241E] hover:bg-[#E7DDD0]';

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={locked}
                    onClick={() => handleKeyInput(key)}
                    aria-label={key === 'BACK' ? 'Hapus huruf' : key === 'ENTER' ? 'Kirim tebakan' : key}
                    className={`h-11 rounded-[2px] border font-bold text-xs flex items-center justify-center transition-colors cursor-pointer touch-manipulation active:scale-95 disabled:cursor-not-allowed ${
                      isAction ? 'px-2.5 sm:px-3.5 min-w-[46px]' : 'flex-1 max-w-[38px]'
                    } ${keyClass}`}
                  >
                    {key === 'BACK' ? (
                      <Delete className="w-4 h-4" />
                    ) : key === 'ENTER' ? (
                      <CornerDownLeft className="w-4 h-4" />
                    ) : (
                      key
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 2. MEMORY CARD (Icon-Only 3x4 / 4x4 / 4x5 Matching with Optional Timer)
// =========================================================================

const MEMORY_SYMBOLS = [
  { id: 'coffee', label: 'Espresso', Icon: Coffee, color: '#8C5327' },
  { id: 'feather', label: 'Catatan', Icon: Feather, color: '#C85A32' },
  { id: 'disc', label: 'Musik', Icon: Disc, color: '#2563EB' },
  { id: 'camera', label: 'Momen', Icon: Camera, color: '#059669' },
  { id: 'leaf', label: 'Matcha', Icon: Leaf, color: '#65A30D' },
  { id: 'star', label: 'Bintang', Icon: Star, color: '#D97706' },
  { id: 'flame', label: 'Hangat', Icon: Flame, color: '#DC2626' },
  { id: 'sparkles', label: 'Inspirasi', Icon: Sparkles, color: '#7C3AED' },
  { id: 'sun', label: 'Matahari', Icon: Sun, color: '#EAB308' },
  { id: 'moon', label: 'Bulan', Icon: Moon, color: '#0EA5E9' },
];

interface MemoryCardSlot {
  uid: number;
  symbolId: string;
  flipped: boolean;
  matched: boolean;
}

function createShuffledDeck(pairsCount: number): MemoryCardSlot[] {
  const pool = [...MEMORY_SYMBOLS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosen = pool.slice(0, Math.min(pairsCount, pool.length));
  const paired = [...chosen, ...chosen].map((item, idx) => ({
    uid: idx,
    symbolId: item.id,
    flipped: false,
    matched: false,
  }));
  for (let i = paired.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [paired[i], paired[j]] = [paired[j], paired[i]];
  }
  return paired;
}

export const MemoryCardArena: React.FC<NotoplayArenaProps> = ({
  isDark,
  muted,
  remainingQuota,
  difficulty = 'normal',
  locked: externalLocked = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const diffMeta = NOTOPLAY_DIFFICULTY_META[difficulty];
  const memCfg = diffMeta.memory;

  const [cards, setCards] = useState<MemoryCardSlot[]>(() => createShuffledDeck(memCfg.pairs));
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing');
  const [timeLeft, setTimeLeft] = useState<number>(memCfg.durationSec ?? 0);
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);

  const timerRef = useRef<number | null>(null);
  const mismatchSfxTimerRef = useRef<number | null>(null);
  const pairStreakRef = useRef<number>(0);
  const recordedRef = useRef(false);
  const timeLeftRef = useRef<number>(memCfg.durationSec ?? 0);
  const initialDurationRef = useRef<number>(memCfg.durationSec ?? 0);
  const endTimeMsRef = useRef<number>(0);
  const matchedPairsRef = useRef<number>(0);
  const movesRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (mismatchSfxTimerRef.current) window.clearTimeout(mismatchSfxTimerRef.current);
    };
  }, []);

  const resetDeck = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (mismatchSfxTimerRef.current) {
      window.clearTimeout(mismatchSfxTimerRef.current);
      mismatchSfxTimerRef.current = null;
    }
    pairStreakRef.current = 0;
    setCards(createShuffledDeck(memCfg.pairs));
    setSelectedIndices([]);
    setMoves(0);
    movesRef.current = 0;
    matchedPairsRef.current = 0;
    setLocked(false);
    setPhase('playing');
    const initialDuration = memCfg.durationSec ?? 0;
    initialDurationRef.current = initialDuration;
    endTimeMsRef.current = 0;
    setTimeLeft(initialDuration);
    timeLeftRef.current = initialDuration;
    setRewardOutcome(null);
    recordedRef.current = false;
  }, [memCfg.durationSec, memCfg.pairs]);

  useEffect(() => {
    if (externalLocked) {
      resetDeck();
    }
  }, [difficulty, externalLocked, resetDeck]);

  // Timestamp-delta countdown timer for timed difficulties (Normal: 75s, Hard: 55s)
  useEffect(() => {
    if (memCfg.durationSec === null || externalLocked || phase !== 'playing') return;
    const roundSec = memCfg.durationSec;
    initialDurationRef.current = roundSec;
    endTimeMsRef.current = Date.now() + roundSec * 1000;
    timeLeftRef.current = roundSec;
    setTimeLeft(roundSec);

    const interval = window.setInterval(() => {
      const remainingMs = Math.max(0, endTimeMsRef.current - Date.now());
      const nextSec = Math.ceil(remainingMs / 1000);
      if (nextSec !== timeLeftRef.current) {
        timeLeftRef.current = nextSec;
        setTimeLeft(nextSec);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [externalLocked, memCfg.durationSec, phase]);

  // Track matched pairs count & handle win detection outside pure state updaters
  useEffect(() => {
    const matchedNow = cards.filter((c) => c.matched).length / 2;
    matchedPairsRef.current = matchedNow;

    if (
      externalLocked ||
      phase !== 'playing' ||
      cards.length === 0 ||
      matchedNow < memCfg.pairs ||
      !cards.every((c) => c.matched) ||
      recordedRef.current
    ) {
      return;
    }

    recordedRef.current = true;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (mismatchSfxTimerRef.current) {
      window.clearTimeout(mismatchSfxTimerRef.current);
      mismatchSfxTimerRef.current = null;
    }
    setLocked(true);
    setPhase('won');
    playNotoplaySfx('win', { muted });

    const finalMoves = movesRef.current;
    const movesRatio = Math.min(
      1,
      Math.max(0, (memCfg.pairs * 2.5 - finalMoves) / (memCfg.pairs * 1.5))
    );
    const timeRatio =
      memCfg.durationSec !== null
        ? Math.min(1, Math.max(0, timeLeftRef.current / memCfg.durationSec))
        : null;
    const performanceBonusRatio =
      timeRatio !== null ? 0.5 * movesRatio + 0.5 * timeRatio : movesRatio;

    const score = Math.max(40, memCfg.pairs * 28 - finalMoves * 6);
    void onRecordSession({
      gameType: 'memory',
      score,
      won: true,
      moves: finalMoves,
      difficulty,
      performanceBonusRatio,
    }).then((outcome) => setRewardOutcome(outcome));
  }, [
    cards,
    difficulty,
    externalLocked,
    memCfg.durationSec,
    memCfg.pairs,
    muted,
    onRecordSession,
    phase,
  ]);

  // Timeout loss handler
  useEffect(() => {
    if (memCfg.durationSec === null || externalLocked || phase !== 'playing' || timeLeft > 0) {
      return;
    }
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (mismatchSfxTimerRef.current) {
      window.clearTimeout(mismatchSfxTimerRef.current);
      mismatchSfxTimerRef.current = null;
    }
    setLocked(true);
    setPhase('lost');
    playNotoplaySfx('lose', { muted });
    const partialScore = Math.max(10, matchedPairsRef.current * 8);
    void onRecordSession({
      gameType: 'memory',
      score: partialScore,
      won: false,
      moves: movesRef.current,
      difficulty,
      performanceBonusRatio: 0,
    }).then((outcome) => setRewardOutcome(outcome));
  }, [difficulty, externalLocked, memCfg.durationSec, muted, onRecordSession, phase, timeLeft]);

  const handleCardTap = (idx: number) => {
    if (externalLocked || locked || phase !== 'playing') return;
    const card = cards[idx];
    if (!card || card.flipped || card.matched) return;

    const nextCards = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const nextSelected = [...selectedIndices, idx];
    playNotoplaySfx('flip', {
      muted,
      step: matchedPairsRef.current + nextSelected.length - 1,
    });
    setCards(nextCards);
    setSelectedIndices(nextSelected);

    if (nextSelected.length === 2) {
      const [firstIdx, secondIdx] = nextSelected;
      const nextMoves = moves + 1;
      movesRef.current = nextMoves;
      setMoves(nextMoves);
      setLocked(true);

      const firstCard = nextCards[firstIdx];
      const secondCard = nextCards[secondIdx];

      if (firstCard.symbolId === secondCard.symbolId) {
        timerRef.current = window.setTimeout(() => {
          pairStreakRef.current += 1;
          playNotoplaySfx('match', { muted, streak: pairStreakRef.current });
          setCards((prev) =>
            prev.map((c, i) =>
              i === firstIdx || i === secondIdx ? { ...c, matched: true, flipped: true } : c
            )
          );
          setSelectedIndices([]);
          setLocked(false);
        }, 200);
      } else {
        pairStreakRef.current = 0;
        if (mismatchSfxTimerRef.current) {
          window.clearTimeout(mismatchSfxTimerRef.current);
        }
        mismatchSfxTimerRef.current = window.setTimeout(() => {
          mismatchSfxTimerRef.current = null;
          playNotoplaySfx('error', { muted });
        }, 160);
        timerRef.current = window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c, i) =>
              i === firstIdx || i === secondIdx ? { ...c, flipped: false } : c
            )
          );
          setSelectedIndices([]);
          setLocked(false);
        }, memCfg.flipDelayMs);
      }
    }
  };

  const matchedPairs = cards.filter((c) => c.matched).length / 2;
  const memTimePct =
    memCfg.durationSec !== null
      ? computeTimeProgressPct(timeLeft, initialDurationRef.current || memCfg.durationSec)
      : 100;
  const memQuotaExhausted =
    rewardOutcome !== null
      ? rewardOutcome.remainingQuota <= 0
      : remainingQuota !== undefined && remainingQuota <= 0;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          <span
            className={`px-2.5 py-1 rounded-[2px] border ${
              isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
            }`}
          >
            Pasangan: {matchedPairs}/{memCfg.pairs}
          </span>

          {memCfg.durationSec !== null ? (
            <span
              className={`px-2.5 py-1 rounded-[2px] border inline-flex items-center gap-1 ${
                timeLeft <= 15
                  ? isDark
                    ? 'border-rose-800/80 bg-rose-950/40 text-rose-400'
                    : 'border-rose-300 bg-rose-50 text-rose-600'
                  : isDark
                  ? 'border-[#262626] bg-[#141414]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2]'
              }`}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span>{timeLeft}d</span>
            </span>
          ) : (
            <span
              className={`px-2.5 py-1 rounded-[2px] border ${
                isDark ? 'border-[#262626] bg-[#141414] text-[#A8A8A8]' : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A]'
              }`}
            >
              Tanpa Timer
            </span>
          )}

          <span
            className={`px-2.5 py-1 rounded-[2px] border ${
              isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
            }`}
          >
            Langkah: {moves}
          </span>
        </div>

        {memCfg.durationSec !== null && (
          <div
            className={`h-1.5 w-full rounded-[2px] overflow-hidden ${
              isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
            }`}
          >
            <div
              style={{ width: `${memTimePct}%` }}
              className={`h-full transition-[width] duration-300 ease-linear ${
                timeLeft <= 15 ? 'bg-rose-500' : 'bg-[#C85A32]'
              }`}
            />
          </div>
        )}
      </div>

      {/* 4-Column Grid (3x4 = 12 cards, 4x4 = 16 cards, 4x5 = 20 cards) */}
      <div className="grid grid-cols-4 gap-2 sm:gap-2.5 max-w-[340px] mx-auto">
        {cards.map((card, idx) => {
          const sym = MEMORY_SYMBOLS.find((s) => s.id === card.symbolId) || MEMORY_SYMBOLS[0];
          const IconComp = sym.Icon;
          const isOpen = card.flipped || card.matched;

          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleCardTap(idx)}
              disabled={externalLocked || isOpen || locked || phase !== 'playing'}
              aria-label={isOpen ? sym.label : `Kartu memori ${idx + 1}`}
              className={`aspect-square rounded-[2px] border flex items-center justify-center transition-all duration-150 cursor-pointer touch-manipulation active:scale-95 ${
                card.matched
                  ? isDark
                    ? 'border-emerald-700 bg-emerald-950/50'
                    : 'border-emerald-400 bg-emerald-50'
                  : isOpen
                  ? isDark
                    ? 'border-[#C85A32] bg-[#1A1A1A]'
                    : 'border-[#C85A32] bg-[#FFFDF9]'
                  : isDark
                  ? 'border-[#262626] bg-[#141414] hover:border-[#C85A32]/70'
                  : 'border-[#D9CEBF] bg-[#F2ECE3] hover:border-[#C85A32]/70'
              }`}
            >
              {isOpen ? (
                <IconComp className="w-7 h-7 sm:w-8 sm:h-8" style={{ color: sym.color }} />
              ) : (
                <span className="text-base font-bold text-[#C85A32]/50 select-none">N</span>
              )}
            </button>
          );
        })}
      </div>

      {phase !== 'playing' && (
        <div
          className={`p-3.5 rounded-[2px] border text-center space-y-2.5 ${
            phase === 'won'
              ? isDark
                ? 'border-emerald-800 bg-emerald-950/35 text-emerald-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : isDark
              ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
          }`}
        >
          <div className="flex items-center justify-center gap-2 text-sm font-bold">
            {phase === 'won' ? (
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-500" />
            )}
            <span>
              {phase === 'won'
                ? `Semua ${memCfg.pairs} pasangan selesai dalam ${moves} langkah!`
                : `Waktu habis! Terbuka ${matchedPairs}/${memCfg.pairs} pasangan.`}
            </span>
          </div>
          <p className="text-xs font-semibold tabular-nums leading-relaxed">
            {renderRewardSummaryText(rewardOutcome, phase === 'won')}
          </p>
          {memQuotaExhausted ? (
            <button
              type="button"
              disabled
              className="min-h-[42px] px-5 py-2 rounded-[2px] bg-[#78716C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 opacity-65 cursor-not-allowed"
            >
              <Lock className="w-4 h-4" />
              <span>Kuota Habis (Reset 00:00 WIB)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (onRequestNewSession) {
                  onRequestNewSession();
                } else {
                  resetDeck();
                }
              }}
              className="min-h-[42px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 3. MATEMATIKA CEPAT (Difficulty-Scaled Arithmetic + Mistake Limit + Anti-Spam)
// =========================================================================

interface MathProblem {
  prompt: string;
  answer: number;
  options: number[];
}

function generateMathProblem(difficulty: NotoplayDifficulty): MathProblem {
  const ops =
    difficulty === 'easy'
      ? (['+', '-'] as const)
      : (['+', '-', '×', '÷'] as const);
  const op = ops[Math.floor(Math.random() * ops.length)];

  let a = 2;
  let b = 2;
  let answer = 4;

  if (difficulty === 'easy') {
    if (op === '+') {
      a = 2 + Math.floor(Math.random() * 18);
      b = 2 + Math.floor(Math.random() * 18);
      answer = a + b;
    } else {
      b = 1 + Math.floor(Math.random() * 14);
      answer = 1 + Math.floor(Math.random() * 16);
      a = b + answer;
    }
  } else if (difficulty === 'normal') {
    if (op === '+') {
      a = 4 + Math.floor(Math.random() * 35);
      b = 3 + Math.floor(Math.random() * 35);
      answer = a + b;
    } else if (op === '-') {
      b = 3 + Math.floor(Math.random() * 25);
      answer = 2 + Math.floor(Math.random() * 30);
      a = b + answer;
    } else if (op === '×') {
      a = 2 + Math.floor(Math.random() * 11);
      b = 2 + Math.floor(Math.random() * 11);
      answer = a * b;
    } else {
      b = 2 + Math.floor(Math.random() * 10);
      answer = 2 + Math.floor(Math.random() * 11);
      a = b * answer;
    }
  } else {
    // Hard: larger 2-digit additions/subtractions and bigger × / ÷
    if (op === '+') {
      a = 15 + Math.floor(Math.random() * 75);
      b = 14 + Math.floor(Math.random() * 75);
      answer = a + b;
    } else if (op === '-') {
      b = 14 + Math.floor(Math.random() * 55);
      answer = 12 + Math.floor(Math.random() * 68);
      a = b + answer;
    } else if (op === '×') {
      a = 4 + Math.floor(Math.random() * 13);
      b = 3 + Math.floor(Math.random() * 12);
      answer = a * b;
    } else {
      b = 3 + Math.floor(Math.random() * 13);
      answer = 4 + Math.floor(Math.random() * 13);
      a = b * answer;
    }
  }

  const wrongSet = new Set<number>();
  const spread = difficulty === 'easy' ? 6 : difficulty === 'hard' ? 12 : 8;
  while (wrongSet.size < 3) {
    const delta =
      (Math.random() > 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * spread));
    const candidate = Math.max(0, answer + delta);
    if (candidate !== answer) wrongSet.add(candidate);
  }

  const options = [answer, ...Array.from(wrongSet)];
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    prompt: `${a} ${op} ${b} = ?`,
    answer,
    options,
  };
}

export const FastMathArena: React.FC<NotoplayArenaProps> = ({
  isDark,
  muted,
  remainingQuota,
  difficulty = 'normal',
  locked = false,
  autoStart = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const diffMeta = NOTOPLAY_DIFFICULTY_META[difficulty];
  const mathCfg = diffMeta.math;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'finished'>(() =>
    autoStart && !locked ? 'playing' : 'ready'
  );
  const [timeLeft, setTimeLeft] = useState(mathCfg.durationSec);
  const [problem, setProblem] = useState<MathProblem>(() => generateMathProblem(difficulty));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [didWin, setDidWin] = useState(false);
  const [lostByMistakes, setLostByMistakes] = useState(false);
  const [answerPaused, setAnswerPaused] = useState(false);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);

  const scoreRef = useRef(0);
  const wrongCountRef = useRef(0);
  const recordedRef = useRef(false);
  const timeLeftRef = useRef(mathCfg.durationSec);
  const initialDurationRef = useRef(mathCfg.durationSec);
  const endTimeMsRef = useRef(0);
  const countdownIntervalRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) window.clearInterval(countdownIntervalRef.current);
      if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const startSession = useCallback(() => {
    if (countdownIntervalRef.current) window.clearInterval(countdownIntervalRef.current);
    if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    initialDurationRef.current = mathCfg.durationSec;
    timeLeftRef.current = mathCfg.durationSec;
    endTimeMsRef.current = Date.now() + mathCfg.durationSec * 1000;
    setTimeLeft(mathCfg.durationSec);
    setProblem(generateMathProblem(difficulty));
    setScore(0);
    scoreRef.current = 0;
    setStreak(0);
    setCorrectCount(0);
    setWrongCount(0);
    wrongCountRef.current = 0;
    setDidWin(false);
    setLostByMistakes(false);
    setAnswerPaused(false);
    setFeedback(null);
    setRewardOutcome(null);
    recordedRef.current = false;
    setPhase('playing');
  }, [difficulty, mathCfg.durationSec]);

  useEffect(() => {
    if (locked) {
      if (countdownIntervalRef.current) window.clearInterval(countdownIntervalRef.current);
      if (cooldownTimerRef.current) window.clearTimeout(cooldownTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      initialDurationRef.current = mathCfg.durationSec;
      timeLeftRef.current = mathCfg.durationSec;
      endTimeMsRef.current = 0;
      setTimeLeft(mathCfg.durationSec);
      setProblem(generateMathProblem(difficulty));
      setScore(0);
      scoreRef.current = 0;
      setStreak(0);
      setCorrectCount(0);
      setWrongCount(0);
      wrongCountRef.current = 0;
      setDidWin(false);
      setLostByMistakes(false);
      setAnswerPaused(false);
      setFeedback(null);
      setRewardOutcome(null);
      recordedRef.current = false;
      setPhase('ready');
    }
  }, [difficulty, locked, mathCfg.durationSec]);

  useEffect(() => {
    if (autoStart && !locked && phase === 'ready') {
      startSession();
    }
  }, [autoStart, locked, phase, startSession]);

  // Timestamp-delta countdown timer decoupled from answer/problem state
  useEffect(() => {
    if (phase !== 'playing' || locked) return;
    const roundSec = mathCfg.durationSec;
    initialDurationRef.current = roundSec;
    endTimeMsRef.current = Date.now() + roundSec * 1000;
    timeLeftRef.current = roundSec;
    setTimeLeft(roundSec);

    countdownIntervalRef.current = window.setInterval(() => {
      const remainingMs = Math.max(0, endTimeMsRef.current - Date.now());
      const nextSec = Math.ceil(remainingMs / 1000);
      if (nextSec !== timeLeftRef.current) {
        timeLeftRef.current = nextSec;
        setTimeLeft(nextSec);
      }
    }, 250);
    return () => {
      if (countdownIntervalRef.current) {
        window.clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
    };
  }, [locked, mathCfg.durationSec, phase]);

  // Handle round completion when countdown reaches 0 outside pure state updater
  useEffect(() => {
    if (locked || phase !== 'playing' || timeLeft > 0) return;
    if (recordedRef.current) return;
    recordedRef.current = true;

    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (cooldownTimerRef.current) {
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }

    const finalScore = scoreRef.current;
    const finalWrong = wrongCountRef.current;
    const won = finalWrong <= mathCfg.maxWrong && finalScore >= mathCfg.winTargetScore;
    setDidWin(won);
    setLostByMistakes(false);
    setPhase('finished');
    playNotoplaySfx(won ? 'win' : 'lose', { muted });

    const accuracyFactor = Math.max(0, 1 - finalWrong / (mathCfg.maxWrong + 1));
    const scoreMarginFactor = Math.min(
      1,
      Math.max(
        0,
        (finalScore - mathCfg.winTargetScore) /
          Math.max(30, Math.round(mathCfg.winTargetScore * 0.6))
      )
    );
    const performanceBonusRatio = won ? 0.5 * accuracyFactor + 0.5 * scoreMarginFactor : 0;

    void onRecordSession({
      gameType: 'math',
      score: finalScore,
      won,
      difficulty,
      performanceBonusRatio,
    }).then((outcome) => setRewardOutcome(outcome));
  }, [
    difficulty,
    locked,
    mathCfg.maxWrong,
    mathCfg.winTargetScore,
    muted,
    onRecordSession,
    phase,
    timeLeft,
  ]);

  const handleSelectOption = (chosen: number) => {
    if (locked || phase !== 'playing' || answerPaused || recordedRef.current) return;

    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);

    if (chosen === problem.answer) {
      const nextStreak = streak + 1;
      const multiplier = nextStreak >= 6 ? 3 : nextStreak >= 3 ? 2 : 1;
      const gained = 10 * multiplier;
      const nextScore = scoreRef.current + gained;
      scoreRef.current = nextScore;
      setScore(nextScore);
      setStreak(nextStreak);
      setCorrectCount((prev) => prev + 1);
      setFeedback('correct');
      playNotoplaySfx('match', { muted, streak: nextStreak });
      setProblem(generateMathProblem(difficulty));
      feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 200);
    } else {
      const nextWrong = wrongCountRef.current + 1;
      wrongCountRef.current = nextWrong;
      setWrongCount(nextWrong);
      setStreak(0);
      setFeedback('wrong');

      if (nextWrong > mathCfg.maxWrong) {
        playNotoplaySfx('lose', { muted });
        if (countdownIntervalRef.current) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        recordedRef.current = true;
        setDidWin(false);
        setLostByMistakes(true);
        setPhase('finished');
        void onRecordSession({
          gameType: 'math',
          score: scoreRef.current,
          won: false,
          difficulty,
          performanceBonusRatio: 0,
        }).then((outcome) => setRewardOutcome(outcome));
        return;
      }

      playNotoplaySfx('error', { muted });
      // Brief 150ms anti-spam cooldown after a wrong answer
      setAnswerPaused(true);
      cooldownTimerRef.current = window.setTimeout(() => {
        setAnswerPaused(false);
        setFeedback(null);
        setProblem(generateMathProblem(difficulty));
      }, 150);
    }
  };

  const multiplier = streak >= 6 ? 3 : streak >= 3 ? 2 : 1;
  const isNearMistakeLimit = wrongCount >= Math.max(1, mathCfg.maxWrong - 1);

  if (phase === 'ready') {
    if (locked) {
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
              <span>Waktu: {mathCfg.durationSec}d</span>
              <span className="text-[#C85A32]">Kombo ×1</span>
              <span>Salah: 0/{mathCfg.maxWrong}</span>
              <span>Skor: 0</span>
            </div>
            <div
              className={`h-2 w-full rounded-[2px] overflow-hidden ${
                isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
              }`}
            >
              <div className="h-full w-full bg-[#C85A32]" />
            </div>
          </div>

          <div
            className={`py-8 px-4 rounded-[2px] border text-center ${
              isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
            }`}
          >
            <p className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">? + ? = ?</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {['—', '—', '—', '—'].map((placeholder, idx) => (
              <button
                key={idx}
                type="button"
                disabled
                className={`min-h-[56px] rounded-[2px] border text-xl font-bold tabular-nums ${
                  isDark
                    ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                }`}
              >
                {placeholder}
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="py-6 text-center space-y-4">
        <div
          className={`w-14 h-14 mx-auto rounded-[2px] border flex items-center justify-center ${
            isDark
              ? 'border-[#C85A32]/50 bg-[#C85A32]/15 text-[#C85A32]'
              : 'border-[#C85A32]/40 bg-[#C85A32]/10 text-[#C85A32]'
          }`}
        >
          <Timer className="w-7 h-7" />
        </div>
        <div className="space-y-1.5 max-w-sm mx-auto">
          <h3 className="text-base font-bold">
            Siap Hitung Cepat {mathCfg.durationSec} Detik ({diffMeta.label})?
          </h3>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
            {mathCfg.ruleSummary}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            playNotoplaySfx('tap', { muted });
            startSession();
          }}
          className="min-h-[44px] px-6 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold cursor-pointer touch-manipulation"
        >
          Mulai Hitung
        </button>
      </div>
    );
  }

  const mathQuotaExhausted =
    rewardOutcome !== null
      ? rewardOutcome.remainingQuota <= 0
      : remainingQuota !== undefined && remainingQuota <= 0;

  if (phase === 'finished') {
    return (
      <div
        className={`p-5 rounded-[2px] border text-center space-y-3 ${
          didWin
            ? isDark
              ? 'border-emerald-800 bg-emerald-950/35 text-emerald-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : isDark
            ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
        }`}
      >
        <Trophy
          className={`w-8 h-8 mx-auto ${didWin ? 'text-[#10B981]' : 'text-[#C85A32]'}`}
        />
        <div className="space-y-1">
          <p className="text-xl font-bold tabular-nums">{score} Poin</p>
          <p className="text-xs opacity-90 leading-relaxed">
            {lostByMistakes
              ? `Kalah! Batas kesalahan terlampaui (${wrongCount}/${mathCfg.maxWrong} salah).`
              : didWin
              ? `${correctCount} jawaban benar (${wrongCount} salah) · Target ${mathCfg.winTargetScore} poin tercapai!`
              : `${correctCount} jawaban benar (${wrongCount} salah) · Butuh ${mathCfg.winTargetScore} poin untuk menang.`}
          </p>
        </div>
        <p className="text-xs font-semibold tabular-nums leading-relaxed">
          {renderRewardSummaryText(rewardOutcome, didWin, 'Menyimpan skor...')}
        </p>
        {mathQuotaExhausted ? (
          <button
            type="button"
            disabled
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#78716C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 opacity-65 cursor-not-allowed"
          >
            <Lock className="w-4 h-4" />
            <span>Kuota Habis (Reset 00:00 WIB)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (onRequestNewSession) {
                onRequestNewSession();
              } else {
                startSession();
              }
            }}
            className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Main Lagi</span>
          </button>
        )}
      </div>
    );
  }

  const timePct = computeTimeProgressPct(
    timeLeft,
    initialDurationRef.current || mathCfg.durationSec
  );

  return (
    <div className="space-y-4">
      {/* Timer Bar + Combo + Mistake Counter + Score */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
          <span className={timeLeft <= 10 ? 'text-rose-500' : ''}>Waktu: {timeLeft}d</span>
          <span className="text-[#C85A32]">
            Kombo ×{multiplier} {streak > 0 ? `(${streak})` : ''}
          </span>
          <span
            className={
              isNearMistakeLimit
                ? 'text-rose-500'
                : isDark
                ? 'text-[#D4D4D4]'
                : 'text-[#594E44]'
            }
          >
            Salah: {wrongCount}/{mathCfg.maxWrong}
          </span>
          <span>
            Skor: {score}/{mathCfg.winTargetScore}
          </span>
        </div>
        <div
          className={`h-2 w-full rounded-[2px] overflow-hidden ${
            isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
          }`}
        >
          <div
            style={{ width: `${timePct}%` }}
            className={`h-full transition-[width] duration-300 ease-linear ${
              timeLeft <= 10 ? 'bg-rose-500' : 'bg-[#C85A32]'
            }`}
          />
        </div>
      </div>

      {/* Question Card */}
      <div
        className={`py-8 px-4 rounded-[2px] border text-center transition-colors ${
          feedback === 'correct'
            ? isDark
              ? 'border-emerald-700 bg-emerald-950/30'
              : 'border-emerald-400 bg-emerald-50'
            : feedback === 'wrong'
            ? isDark
              ? 'border-rose-800 bg-rose-950/30'
              : 'border-rose-300 bg-rose-50'
            : isDark
            ? 'border-[#262626] bg-[#141414]'
            : 'border-[#D9CEBF] bg-[#FAF7F2]'
        }`}
      >
        <p className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
          {problem.prompt}
        </p>
      </div>

      {/* 4 Touch Answer Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        {problem.options.map((opt) => (
          <button
            key={opt}
            type="button"
            disabled={answerPaused}
            onClick={() => handleSelectOption(opt)}
            className={`min-h-[56px] rounded-[2px] border text-xl font-bold tabular-nums transition-all cursor-pointer touch-manipulation active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed ${
              isDark
                ? 'border-[#262626] bg-[#141414] hover:border-[#C85A32] hover:bg-[#1E1E1E] text-[#F5F5F5]'
                : 'border-[#D9CEBF] bg-[#FFFDF9] hover:border-[#C85A32] hover:bg-[#FAF7F2] text-[#2B241E]'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
};

// =========================================================================
// 4. Teka-Teki Silang (CrosswordArena)
// =========================================================================

const CROSSWORD_QWERTY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

function getEntryCellCoords(entry: CrosswordEntry): Array<{ row: number; col: number; key: string }> {
  const coords: Array<{ row: number; col: number; key: string }> = [];
  for (let i = 0; i < entry.answer.length; i += 1) {
    const r = entry.direction === 'across' ? entry.row : entry.row + i;
    const c = entry.direction === 'across' ? entry.col + i : entry.col;
    coords.push({ row: r, col: c, key: `${r},${c}` });
  }
  return coords;
}

function buildPuzzleDerivedMaps(puzzle: CrosswordPuzzle) {
  const solutionGrid: (string | null)[][] = Array.from({ length: puzzle.size }, () =>
    Array<string | null>(puzzle.size).fill(null)
  );
  const cellNumberMap = new Map<string, number>();
  const cellEntriesMap = new Map<
    string,
    { across?: CrosswordEntry; down?: CrosswordEntry }
  >();

  const acrossEntries = puzzle.entries
    .filter((e) => e.direction === 'across')
    .slice()
    .sort((a, b) => a.number - b.number);
  const downEntries = puzzle.entries
    .filter((e) => e.direction === 'down')
    .slice()
    .sort((a, b) => a.number - b.number);

  puzzle.entries.forEach((entry) => {
    const startKey = `${entry.row},${entry.col}`;
    const existingNum = cellNumberMap.get(startKey);
    if (existingNum === undefined || entry.number < existingNum) {
      cellNumberMap.set(startKey, entry.number);
    }
    for (let i = 0; i < entry.answer.length; i += 1) {
      const r = entry.direction === 'across' ? entry.row : entry.row + i;
      const c = entry.direction === 'across' ? entry.col + i : entry.col;
      if (r >= 0 && r < puzzle.size && c >= 0 && c < puzzle.size) {
        solutionGrid[r][c] = entry.answer[i];
        const key = `${r},${c}`;
        const prev = cellEntriesMap.get(key) || {};
        cellEntriesMap.set(key, {
          ...prev,
          [entry.direction]: entry,
        });
      }
    }
  });

  const activeCells: Array<{ row: number; col: number; key: string; answer: string }> = [];
  for (let r = 0; r < puzzle.size; r += 1) {
    for (let c = 0; c < puzzle.size; c += 1) {
      const ch = solutionGrid[r][c];
      if (ch) {
        activeCells.push({ row: r, col: c, key: `${r},${c}`, answer: ch });
      }
    }
  }

  const firstEntry = acrossEntries[0] || downEntries[0] || puzzle.entries[0];

  return {
    solutionGrid,
    cellNumberMap,
    cellEntriesMap,
    acrossEntries,
    downEntries,
    activeCells,
    firstEntry,
  };
}

export const CrosswordArena: React.FC<NotoplayArenaProps> = ({
  isDark,
  muted,
  currentUserId,
  remainingQuota,
  difficulty = 'normal',
  locked = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const diffMeta = NOTOPLAY_DIFFICULTY_META[difficulty];
  const cwCfg = diffMeta.crossword;

  const lastPlayedPuzzleIdRef = useRef<string | undefined>(undefined);
  const [puzzle, setPuzzle] = useState<CrosswordPuzzle>(() => {
    if (locked) {
      return peekCrosswordPuzzleFromBag(difficulty, currentUserId);
    }
    const chosen = pickNextCrosswordPuzzleShuffleBag(difficulty, currentUserId);
    lastPlayedPuzzleIdRef.current = chosen.id;
    return chosen;
  });
  const derived = React.useMemo(() => buildPuzzleDerivedMaps(puzzle), [puzzle]);

  const [userGrid, setUserGrid] = useState<Record<string, string>>({});
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>(() => ({
    row: derived.firstEntry.row,
    col: derived.firstEntry.col,
  }));
  const [direction, setDirection] = useState<CrosswordDirection>(derived.firstEntry.direction);
  const [clueTab, setClueTab] = useState<CrosswordDirection>(derived.firstEntry.direction);
  const [timeLeft, setTimeLeft] = useState<number>(cwCfg.durationSec);
  const [timedOut, setTimedOut] = useState(false);
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [lockedHintKeys, setLockedHintKeys] = useState<string[]>([]);
  const [wordChecksUsed, setWordChecksUsed] = useState(0);
  const [cellFeedback, setCellFeedback] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);

  const recordedRef = useRef(false);
  const timeLeftRef = useRef(cwCfg.durationSec);
  const initialDurationRef = useRef(cwCfg.durationSec);
  const endTimeMsRef = useRef(0);
  const wasLockedRef = useRef<boolean>(locked);
  const solvedWordsRef = useRef<Set<string>>(new Set());
  const lastFullErrorSigRef = useRef<string>('');

  const applyPuzzleState = useCallback(
    (nextPuzzle: CrosswordPuzzle, nextDifficulty: NotoplayDifficulty) => {
      const nextCfg = NOTOPLAY_DIFFICULTY_META[nextDifficulty].crossword;
      const nextDerived = buildPuzzleDerivedMaps(nextPuzzle);
      setPuzzle(nextPuzzle);
      setUserGrid({});
      setSelectedCell({
        row: nextDerived.firstEntry.row,
        col: nextDerived.firstEntry.col,
      });
      setDirection(nextDerived.firstEntry.direction);
      setClueTab(nextDerived.firstEntry.direction);
      initialDurationRef.current = nextCfg.durationSec;
      timeLeftRef.current = nextCfg.durationSec;
      endTimeMsRef.current = 0;
      setTimeLeft(nextCfg.durationSec);
      setTimedOut(false);
      setPhase('playing');
      setHintsUsed(0);
      setLockedHintKeys([]);
      setWordChecksUsed(0);
      setCellFeedback({});
      setStatusMessage(null);
      setRewardOutcome(null);
      recordedRef.current = false;
      solvedWordsRef.current = new Set();
      lastFullErrorSigRef.current = '';
    },
    []
  );

  const resetGame = useCallback(
    (nextDifficulty: NotoplayDifficulty = difficulty, consumeBag = true) => {
      const nextPuzzle = consumeBag
        ? pickNextCrosswordPuzzleShuffleBag(
            nextDifficulty,
            currentUserId,
            lastPlayedPuzzleIdRef.current ?? puzzle.id
          )
        : peekCrosswordPuzzleFromBag(nextDifficulty, currentUserId);
      if (consumeBag) {
        lastPlayedPuzzleIdRef.current = nextPuzzle.id;
      }
      applyPuzzleState(nextPuzzle, nextDifficulty);
    },
    [applyPuzzleState, currentUserId, difficulty, puzzle.id]
  );

  useEffect(() => {
    if (locked) {
      wasLockedRef.current = true;
      applyPuzzleState(peekCrosswordPuzzleFromBag(difficulty, currentUserId), difficulty);
      return;
    }

    if (wasLockedRef.current) {
      wasLockedRef.current = false;
      const nextPuzzle = pickNextCrosswordPuzzleShuffleBag(
        difficulty,
        currentUserId,
        lastPlayedPuzzleIdRef.current
      );
      lastPlayedPuzzleIdRef.current = nextPuzzle.id;
      applyPuzzleState(nextPuzzle, difficulty);
    }
  }, [applyPuzzleState, currentUserId, difficulty, locked]);

  const lockedHintSet = React.useMemo(() => new Set(lockedHintKeys), [lockedHintKeys]);

  const activeEntry = React.useMemo(() => {
    const key = `${selectedCell.row},${selectedCell.col}`;
    const cellEntries = derived.cellEntriesMap.get(key);
    if (cellEntries?.[direction]) return cellEntries[direction]!;
    if (cellEntries?.across) return cellEntries.across;
    if (cellEntries?.down) return cellEntries.down;
    return derived.firstEntry;
  }, [derived, direction, selectedCell.col, selectedCell.row]);

  const activeEntryKeySet = React.useMemo(() => {
    return new Set(getEntryCellCoords(activeEntry).map((c) => c.key));
  }, [activeEntry]);

  const completedWordCount = React.useMemo(() => {
    return puzzle.entries.filter((entry) =>
      getEntryCellCoords(entry).every((c, idx) => (userGrid[c.key] || '') === entry.answer[idx])
    ).length;
  }, [puzzle.entries, userGrid]);

  // Timestamp-delta countdown timer decoupled from typing/clue/hint state
  useEffect(() => {
    if (locked || phase !== 'playing') return;
    const roundSec = cwCfg.durationSec;
    initialDurationRef.current = roundSec;
    endTimeMsRef.current = Date.now() + roundSec * 1000;
    timeLeftRef.current = roundSec;
    setTimeLeft(roundSec);

    const interval = window.setInterval(() => {
      const remainingMs = Math.max(0, endTimeMsRef.current - Date.now());
      const nextSec = Math.ceil(remainingMs / 1000);
      if (nextSec !== timeLeftRef.current) {
        timeLeftRef.current = nextSec;
        setTimeLeft(nextSec);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [cwCfg.durationSec, locked, phase]);

  // Timeout -> transition to lost
  useEffect(() => {
    if (locked || phase !== 'playing' || timeLeft > 0) return;
    setTimedOut(true);
    setPhase('lost');
    playNotoplaySfx('lose', { muted });
  }, [locked, muted, phase, timeLeft]);

  // Word completion SFX + automatic board verification when all cells are filled
  useEffect(() => {
    if (locked || phase !== 'playing') return;

    let newlySolvedWord = false;
    puzzle.entries.forEach((entry) => {
      const entryId = `${entry.number}-${entry.direction}`;
      const isWordCorrect = getEntryCellCoords(entry).every(
        (c, idx) => (userGrid[c.key] || '') === entry.answer[idx]
      );
      if (isWordCorrect) {
        if (!solvedWordsRef.current.has(entryId)) {
          solvedWordsRef.current.add(entryId);
          newlySolvedWord = true;
        }
      } else {
        solvedWordsRef.current.delete(entryId);
      }
    });

    const allFilled = derived.activeCells.every((c) => (userGrid[c.key] || '').length === 1);
    if (!allFilled) {
      lastFullErrorSigRef.current = '';
      if (newlySolvedWord) {
        playNotoplaySfx('match', { muted, streak: solvedWordsRef.current.size });
      }
      return;
    }

    const mismatchedKeys: string[] = [];
    derived.activeCells.forEach((c) => {
      if ((userGrid[c.key] || '') !== c.answer) {
        mismatchedKeys.push(c.key);
      }
    });

    if (mismatchedKeys.length === 0) {
      setCellFeedback({});
      setStatusMessage(null);
      setPhase('won');
      playNotoplaySfx('win', { muted });
      return;
    }

    const sig = derived.activeCells.map((c) => userGrid[c.key] || '_').join('');
    if (lastFullErrorSigRef.current !== sig) {
      lastFullErrorSigRef.current = sig;
      const wrongFeedback: Record<string, 'correct' | 'wrong'> = {};
      mismatchedKeys.forEach((k) => {
        wrongFeedback[k] = 'wrong';
      });
      setCellFeedback(wrongFeedback);
      setStatusMessage(
        `Semua kotak sudah terisi, masih ada ${mismatchedKeys.length} huruf yang keliru.`
      );
      playNotoplaySfx('error', { muted });
    }
  }, [derived.activeCells, locked, muted, phase, puzzle.entries, userGrid]);

  // Single-fire session recording effect
  useEffect(() => {
    if (locked || (phase !== 'won' && phase !== 'lost') || recordedRef.current) return;
    recordedRef.current = true;

    const won = phase === 'won';
    const remainingSec = won ? timeLeftRef.current : 0;
    const elapsedSec = Math.max(1, cwCfg.durationSec - remainingSec);
    const correctCount = derived.activeCells.filter(
      (c) => (userGrid[c.key] || '') === c.answer
    ).length;
    const totalCells = Math.max(1, derived.activeCells.length);

    const timeRatio = won ? Math.min(1, Math.max(0, remainingSec / cwCfg.durationSec)) : 0;
    const hintPenalty = hintsUsed * 0.15;
    const performanceBonusRatio = won ? Math.max(0, Math.min(1, timeRatio - hintPenalty)) : 0;

    const score = won
      ? Math.round(100 + timeRatio * 60 - hintsUsed * 10)
      : Math.max(5, Math.round((correctCount / totalCells) * 45));

    void onRecordSession({
      gameType: 'crossword',
      score,
      won,
      elapsedSec,
      difficulty,
      performanceBonusRatio,
    }).then((outcome) => {
      setRewardOutcome(outcome);
    });
  }, [cwCfg.durationSec, derived.activeCells, difficulty, hintsUsed, locked, onRecordSession, phase, userGrid]);

  const handleSelectCell = useCallback(
    (row: number, col: number) => {
      if (locked || phase !== 'playing') return;
      const key = `${row},${col}`;
      const cellEntries = derived.cellEntriesMap.get(key);
      if (!cellEntries) return;

      playNotoplaySfx('tap', { muted });
      const isSameCell = selectedCell.row === row && selectedCell.col === col;

      if (isSameCell && cellEntries.across && cellEntries.down) {
        const nextDir: CrosswordDirection = direction === 'across' ? 'down' : 'across';
        setDirection(nextDir);
        setClueTab(nextDir);
        return;
      }

      let nextDir = direction;
      if (!cellEntries[nextDir]) {
        nextDir = cellEntries.across ? 'across' : 'down';
      }
      setSelectedCell({ row, col });
      setDirection(nextDir);
      setClueTab(nextDir);
    },
    [derived.cellEntriesMap, direction, locked, muted, phase, selectedCell.col, selectedCell.row]
  );

  const handleToggleDirection = useCallback(() => {
    if (locked || phase !== 'playing') return;
    const key = `${selectedCell.row},${selectedCell.col}`;
    const cellEntries = derived.cellEntriesMap.get(key);
    const desiredDir: CrosswordDirection = direction === 'across' ? 'down' : 'across';

    playNotoplaySfx('tap', { muted });
    if (cellEntries?.[desiredDir]) {
      setDirection(desiredDir);
      setClueTab(desiredDir);
      return;
    }

    const fallbackList = desiredDir === 'across' ? derived.acrossEntries : derived.downEntries;
    const firstTarget = fallbackList[0];
    if (firstTarget) {
      const coords = getEntryCellCoords(firstTarget);
      const firstEmpty = coords.find((c) => !(userGrid[c.key] || ''));
      const dest = firstEmpty || coords[0];
      setDirection(desiredDir);
      setClueTab(desiredDir);
      setSelectedCell({ row: dest.row, col: dest.col });
    }
  }, [
    derived.acrossEntries,
    derived.cellEntriesMap,
    derived.downEntries,
    direction,
    locked,
    muted,
    phase,
    selectedCell.col,
    selectedCell.row,
    userGrid,
  ]);

  const handleSelectEntry = useCallback(
    (entry: CrosswordEntry) => {
      if (locked || phase !== 'playing') return;
      playNotoplaySfx('tap', { muted });
      const coords = getEntryCellCoords(entry);
      const firstEmpty = coords.find((c) => !(userGrid[c.key] || ''));
      const target = firstEmpty || coords[0];
      setDirection(entry.direction);
      setClueTab(entry.direction);
      setSelectedCell({ row: target.row, col: target.col });
    },
    [locked, muted, phase, userGrid]
  );

  const handleTypeLetter = useCallback(
    (rawLetter: string) => {
      if (locked || phase !== 'playing') return;
      const letter = rawLetter.toUpperCase();
      if (!/^[A-Z]$/.test(letter)) return;

      const coords = getEntryCellCoords(activeEntry);
      const currentKey = `${selectedCell.row},${selectedCell.col}`;
      const curIdx = Math.max(
        0,
        coords.findIndex((c) => c.key === currentKey)
      );

      let nextGrid = userGrid;
      if (!lockedHintSet.has(currentKey)) {
        nextGrid = { ...userGrid, [currentKey]: letter };
        setUserGrid(nextGrid);
        setCellFeedback((prev) => {
          if (!prev[currentKey]) return prev;
          const copy = { ...prev };
          delete copy[currentKey];
          return copy;
        });
        setStatusMessage(null);
      }

      playNotoplaySfx('key', { muted, step: curIdx });

      // Auto-advance cursor to next empty cell within the active word
      let nextCoord: { row: number; col: number; key: string } | undefined;
      for (let i = curIdx + 1; i < coords.length; i += 1) {
        if (!(nextGrid[coords[i].key] || '') && !lockedHintSet.has(coords[i].key)) {
          nextCoord = coords[i];
          break;
        }
      }
      if (!nextCoord) {
        for (let i = 0; i < curIdx; i += 1) {
          if (!(nextGrid[coords[i].key] || '') && !lockedHintSet.has(coords[i].key)) {
            nextCoord = coords[i];
            break;
          }
        }
      }
      if (!nextCoord && curIdx + 1 < coords.length) {
        nextCoord = coords[curIdx + 1];
      }
      if (nextCoord) {
        setSelectedCell({ row: nextCoord.row, col: nextCoord.col });
      }
    },
    [activeEntry, locked, lockedHintSet, muted, phase, selectedCell.col, selectedCell.row, userGrid]
  );

  const handleBackspace = useCallback(() => {
    if (locked || phase !== 'playing') return;
    const coords = getEntryCellCoords(activeEntry);
    const currentKey = `${selectedCell.row},${selectedCell.col}`;
    const curIdx = Math.max(
      0,
      coords.findIndex((c) => c.key === currentKey)
    );

    playNotoplaySfx('tap', { muted });
    setStatusMessage(null);

    if ((userGrid[currentKey] || '') && !lockedHintSet.has(currentKey)) {
      setUserGrid((prev) => {
        const copy = { ...prev };
        delete copy[currentKey];
        return copy;
      });
      setCellFeedback((prev) => {
        if (!prev[currentKey]) return prev;
        const copy = { ...prev };
        delete copy[currentKey];
        return copy;
      });
      return;
    }

    for (let i = curIdx - 1; i >= 0; i -= 1) {
      const prevCoord = coords[i];
      setSelectedCell({ row: prevCoord.row, col: prevCoord.col });
      if (!lockedHintSet.has(prevCoord.key)) {
        if (userGrid[prevCoord.key]) {
          setUserGrid((prev) => {
            const copy = { ...prev };
            delete copy[prevCoord.key];
            return copy;
          });
        }
        setCellFeedback((prev) => {
          if (!prev[prevCoord.key]) return prev;
          const copy = { ...prev };
          delete copy[prevCoord.key];
          return copy;
        });
        break;
      }
    }
  }, [activeEntry, locked, lockedHintSet, muted, phase, selectedCell.col, selectedCell.row, userGrid]);

  const wordCheckAllowed =
    cwCfg.maxWordChecks === null || wordChecksUsed < cwCfg.maxWordChecks;
  const wordChecksRemaining =
    cwCfg.maxWordChecks === null ? null : Math.max(0, cwCfg.maxWordChecks - wordChecksUsed);

  const handleCheckActiveWord = useCallback(() => {
    if (locked || phase !== 'playing') return;
    if (cwCfg.maxWordChecks === 0) {
      playNotoplaySfx('error', { muted });
      setStatusMessage('Cek Kata nonaktif pada mode Kyawthuite. Papan dicek otomatis saat penuh.');
      return;
    }
    if (!wordCheckAllowed) {
      playNotoplaySfx('error', { muted });
      setStatusMessage('Kesempatan Cek Kata untuk ronde ini sudah habis.');
      return;
    }

    const coords = getEntryCellCoords(activeEntry);
    const hasAnyTyped = coords.some((c) => (userGrid[c.key] || '').length === 1);
    if (!hasAnyTyped) {
      playNotoplaySfx('error', { muted });
      setStatusMessage('Isi minimal satu huruf pada kata aktif sebelum memeriksa.');
      return;
    }

    const nextFeedback: Record<string, 'correct' | 'wrong'> = { ...cellFeedback };
    let wrongCount = 0;
    let filledCount = 0;

    coords.forEach((c, idx) => {
      const typed = userGrid[c.key] || '';
      if (!typed) {
        delete nextFeedback[c.key];
        return;
      }
      filledCount += 1;
      if (typed === activeEntry.answer[idx]) {
        nextFeedback[c.key] = 'correct';
      } else {
        nextFeedback[c.key] = 'wrong';
        wrongCount += 1;
      }
    });

    setCellFeedback(nextFeedback);
    if (cwCfg.maxWordChecks !== null) {
      setWordChecksUsed((prev) => prev + 1);
    }

    if (wrongCount > 0) {
      playNotoplaySfx('error', { muted });
      setStatusMessage(`${wrongCount} huruf pada kata ini belum tepat.`);
    } else if (filledCount === coords.length) {
      playNotoplaySfx('match', { muted, streak: solvedWordsRef.current.size + 1 });
      setStatusMessage('Kata aktif sudah tepat!');
    } else {
      playNotoplaySfx('tap', { muted });
      setStatusMessage('Huruf yang sudah diisi sudah tepat.');
    }
  }, [
    activeEntry,
    cellFeedback,
    cwCfg.maxWordChecks,
    locked,
    muted,
    phase,
    userGrid,
    wordCheckAllowed,
  ]);

  const hintsRemaining = Math.max(0, cwCfg.maxHints - hintsUsed);

  const handleRevealHint = useCallback(() => {
    if (locked || phase !== 'playing' || cwCfg.maxHints <= 0) return;
    if (hintsUsed >= cwCfg.maxHints) {
      playNotoplaySfx('error', { muted });
      setStatusMessage('Bantuan Buka 1 Huruf sudah habis (maks 2×).');
      return;
    }

    const activeCoords = getEntryCellCoords(activeEntry);
    const targetInActive =
      activeCoords.find(
        (c, idx) =>
          !lockedHintSet.has(c.key) && (userGrid[c.key] || '') !== activeEntry.answer[idx]
      ) || null;

    let revealTarget: { row: number; col: number; key: string; answer: string } | null = null;
    if (targetInActive) {
      const cellAns = derived.solutionGrid[targetInActive.row][targetInActive.col];
      if (cellAns) {
        revealTarget = { ...targetInActive, answer: cellAns };
      }
    } else {
      revealTarget =
        derived.activeCells.find(
          (c) => !lockedHintSet.has(c.key) && (userGrid[c.key] || '') !== c.answer
        ) || null;
    }

    if (!revealTarget) return;

    playNotoplaySfx('tap', { muted });
    setUserGrid((prev) => ({ ...prev, [revealTarget!.key]: revealTarget!.answer }));
    setLockedHintKeys((prev) =>
      prev.includes(revealTarget!.key) ? prev : [...prev, revealTarget!.key]
    );
    setCellFeedback((prev) => ({ ...prev, [revealTarget!.key]: 'correct' }));
    setHintsUsed((prev) => prev + 1);
    setSelectedCell({ row: revealTarget.row, col: revealTarget.col });
    setStatusMessage(
      `1 huruf dibuka di (${revealTarget.row + 1}, ${revealTarget.col + 1}).`
    );
  }, [
    activeEntry,
    cwCfg.maxHints,
    derived.activeCells,
    derived.solutionGrid,
    hintsUsed,
    locked,
    lockedHintSet,
    muted,
    phase,
    userGrid,
  ]);

  // Desktop physical keyboard support
  useEffect(() => {
    if (locked || phase !== 'playing') return;

    const moveSelection = (dr: number, dc: number) => {
      let nr = selectedCell.row + dr;
      let nc = selectedCell.col + dc;
      while (nr >= 0 && nr < puzzle.size && nc >= 0 && nc < puzzle.size) {
        if (derived.solutionGrid[nr][nc]) {
          handleSelectCell(nr, nc);
          return;
        }
        nr += dr;
        nc += dc;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleTypeLetter(e.key.toUpperCase());
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleCheckActiveWord();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleToggleDirection();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveSelection(0, 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveSelection(0, -1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveSelection(1, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveSelection(-1, 0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    derived.solutionGrid,
    handleBackspace,
    handleCheckActiveWord,
    handleSelectCell,
    handleToggleDirection,
    handleTypeLetter,
    locked,
    phase,
    puzzle.size,
    selectedCell.col,
    selectedCell.row,
  ]);

  const timePct = computeTimeProgressPct(
    timeLeft,
    initialDurationRef.current || cwCfg.durationSec
  );
  const timerMins = Math.floor(timeLeft / 60);
  const timerSecs = timeLeft % 60;
  const timerFormatted = `${String(timerMins).padStart(2, '0')}:${String(timerSecs).padStart(2, '0')}`;
  const elapsedOnFinish = Math.max(1, cwCfg.durationSec - timeLeft);
  const cwQuotaExhausted =
    rewardOutcome !== null
      ? rewardOutcome.remainingQuota <= 0
      : remainingQuota !== undefined && remainingQuota <= 0;

  const visibleClues = clueTab === 'across' ? derived.acrossEntries : derived.downEntries;

  return (
    <div className="space-y-4">
      {/* Header Timer + Progress */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          <span>
            {diffMeta.label} · {puzzle.title}
          </span>
          <span
            className={`font-bold ${
              timeLeft <= 15 && phase === 'playing' ? 'text-rose-500' : ''
            }`}
          >
            Sisa Waktu: {timerFormatted}
          </span>
          <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}>
            Kata: {completedWordCount}/{puzzle.entries.length}
          </span>
        </div>
        <div
          className={`h-1.5 w-full rounded-[2px] overflow-hidden ${
            isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
          }`}
        >
          <div
            style={{ width: `${timePct}%` }}
            className={`h-full transition-[width] duration-300 ease-linear ${
              timeLeft <= 15 ? 'bg-rose-500' : 'bg-[#0F766E]'
            }`}
          />
        </div>
      </div>

      {/* Active Clue Banner Above Grid */}
      <div
        className={`p-3 rounded-[2px] border space-y-1 ${
          isDark
            ? 'border-[#0F766E]/60 bg-[#0B1F1D] text-[#F5F5F5]'
            : 'border-[#0F766E]/40 bg-[#F0FDFA] text-[#134E4A]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider">
          <span>
            {activeEntry.number} {activeEntry.direction === 'across' ? 'Mendatar' : 'Menurun'}
          </span>
          <span className="tabular-nums opacity-85">{activeEntry.answer.length} Huruf</span>
        </div>
        <p className="text-xs sm:text-sm font-medium leading-snug">{activeEntry.clue}</p>
      </div>

      {/* Status Toast / Feedback */}
      {statusMessage && phase === 'playing' && (
        <div
          className={`px-3 py-2 rounded-[2px] border text-xs font-medium flex items-center gap-1.5 ${
            isDark
              ? 'border-[#333333] bg-[#141414] text-[#F5F5F5]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Crossword Grid */}
      <div className="w-full flex justify-center">
        <div
          className={`grid gap-1 p-1.5 rounded-[2px] border w-full ${
            puzzle.size <= 5
              ? 'max-w-[290px]'
              : puzzle.size === 6
              ? 'max-w-[330px]'
              : 'max-w-[360px]'
          } ${
            isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#E6DDD1]'
          }`}
          style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))` }}
          role="grid"
          aria-label="Papan Teka-Teki Silang"
        >
          {derived.solutionGrid.map((rowArr, r) =>
            rowArr.map((solutionChar, c) => {
              const key = `${r},${c}`;
              if (!solutionChar) {
                return (
                  <div
                    key={key}
                    aria-hidden="true"
                    className={`aspect-square rounded-[2px] ${
                      isDark ? 'bg-[#050505]' : 'bg-[#2B241E]/85'
                    }`}
                  />
                );
              }

              const isSelected = selectedCell.row === r && selectedCell.col === c;
              const isInActiveWord = activeEntryKeySet.has(key);
              const cellNum = derived.cellNumberMap.get(key);
              const letter = phase === 'lost' ? userGrid[key] || '' : userGrid[key] || '';
              const feedback = cellFeedback[key];
              const isHintLocked = lockedHintSet.has(key);

              let cellClasses = isDark
                ? 'border-[#2E2E2E] bg-[#0A0A0A] text-[#F5F5F5]'
                : 'border-[#CFC3B4] bg-[#FFFDF9] text-[#2B241E]';

              if (phase === 'won') {
                cellClasses = isDark
                  ? 'border-emerald-700 bg-emerald-950/50 text-emerald-200'
                  : 'border-emerald-500 bg-emerald-50 text-emerald-900';
              } else if (feedback === 'wrong') {
                cellClasses = isDark
                  ? 'border-rose-500 bg-rose-950/60 text-rose-200'
                  : 'border-rose-500 bg-rose-50 text-rose-800';
              } else if (feedback === 'correct' || isHintLocked) {
                cellClasses = isDark
                  ? 'border-emerald-600 bg-emerald-950/40 text-emerald-200'
                  : 'border-emerald-500 bg-emerald-50 text-emerald-900';
              } else if (isSelected) {
                cellClasses = isDark
                  ? 'border-[#0F766E] bg-[#0F766E] text-white ring-2 ring-[#2DD4BF]/50'
                  : 'border-[#0F766E] bg-[#0F766E] text-white ring-2 ring-[#0F766E]/35';
              } else if (isInActiveWord) {
                cellClasses = isDark
                  ? 'border-[#0F766E]/70 bg-[#0F766E]/25 text-[#F5F5F5]'
                  : 'border-[#0F766E]/60 bg-[#CCFBF1]/60 text-[#134E4A]';
              }

              return (
                <button
                  key={key}
                  type="button"
                  disabled={locked || phase !== 'playing'}
                  onClick={() => handleSelectCell(r, c)}
                  aria-label={`Kotak baris ${r + 1} kolom ${c + 1}${
                    cellNum ? ` nomor ${cellNum}` : ''
                  }${letter ? ` huruf ${letter}` : ' kosong'}`}
                  className={`relative aspect-square rounded-[2px] border flex items-center justify-center font-bold uppercase transition-colors cursor-pointer touch-manipulation select-none ${
                    puzzle.size >= 7 ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
                  } ${cellClasses}`}
                >
                  {cellNum !== undefined && (
                    <span
                      className={`absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-bold leading-none tabular-nums ${
                        isSelected
                          ? 'text-white/90'
                          : isDark
                          ? 'text-[#A8A8A8]'
                          : 'text-[#6F645A]'
                      }`}
                    >
                      {cellNum}
                    </span>
                  )}
                  <span>{letter}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* End-of-Round Summary OR Action Controls + QWERTY + Clue Tabs */}
      {phase !== 'playing' ? (
        <div
          className={`p-4 rounded-[2px] border text-center space-y-2.5 ${
            phase === 'won'
              ? isDark
                ? 'border-emerald-800 bg-emerald-950/35 text-emerald-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : isDark
              ? 'border-rose-900 bg-rose-950/35 text-rose-200'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <p className="text-sm font-bold flex items-center justify-center gap-1.5">
            {phase === 'won' ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                <span>Teka-Teki Silang tuntas dalam {elapsedOnFinish} detik!</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-rose-500" />
                <span>
                  {timedOut ? 'Waktu habis!' : 'Permainan selesai!'} ({completedWordCount}/
                  {puzzle.entries.length} kata benar)
                </span>
              </>
            )}
          </p>
          <p className="text-xs font-semibold tabular-nums leading-relaxed">
            {renderRewardSummaryText(rewardOutcome, phase === 'won')}
          </p>
          {cwQuotaExhausted ? (
            <button
              type="button"
              disabled
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#78716C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 opacity-65 cursor-not-allowed"
            >
              <Lock className="w-4 h-4" />
              <span>Kuota Habis (Reset 00:00 WIB)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (onRequestNewSession) {
                  onRequestNewSession();
                } else {
                  resetGame(difficulty);
                }
              }}
              className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Main Lagi</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Tool Row: Arah | Cek Kata | Buka 1 Huruf (Quartz only) | Hapus */}
          <div
            className={`grid gap-1.5 ${
              cwCfg.maxHints > 0 ? 'grid-cols-4' : 'grid-cols-3'
            }`}
          >
            <button
              type="button"
              disabled={locked}
              onClick={handleToggleDirection}
              className={`min-h-[42px] px-2 py-1.5 rounded-[2px] border text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer touch-manipulation transition-colors ${
                isDark
                  ? 'border-[#262626] bg-[#161616] text-[#F5F5F5] hover:border-[#0F766E]'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#0F766E]'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
              <span className="truncate">
                {direction === 'across' ? 'Mendatar' : 'Menurun'}
              </span>
            </button>

            <button
              type="button"
              disabled={locked || cwCfg.maxWordChecks === 0 || !wordCheckAllowed}
              onClick={handleCheckActiveWord}
              title={
                cwCfg.maxWordChecks === 0
                  ? 'Nonaktif pada mode Kyawthuite (cek otomatis saat penuh)'
                  : wordChecksRemaining !== null
                  ? `Sisa Cek Kata: ${wordChecksRemaining}`
                  : 'Periksa huruf pada kata aktif'
              }
              className={`min-h-[42px] px-2 py-1.5 rounded-[2px] border text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer touch-manipulation transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                cwCfg.maxWordChecks === 0 || !wordCheckAllowed
                  ? isDark
                    ? 'border-[#262626] bg-[#121212] text-[#737373]'
                    : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#8F8275]'
                  : isDark
                  ? 'border-[#0F766E] bg-[#0F766E]/20 text-[#5EEAD4] hover:bg-[#0F766E]/35'
                  : 'border-[#0F766E]/60 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]'
              }`}
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {cwCfg.maxWordChecks === 0
                  ? 'Cek Off'
                  : wordChecksRemaining !== null
                  ? `Cek (${wordChecksRemaining})`
                  : 'Cek Kata'}
              </span>
            </button>

            {cwCfg.maxHints > 0 && (
              <button
                type="button"
                disabled={locked || hintsRemaining <= 0}
                onClick={handleRevealHint}
                title="Buka 1 huruf benar pada kotak"
                className={`min-h-[42px] px-2 py-1.5 rounded-[2px] border text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer touch-manipulation transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                  isDark
                    ? 'border-amber-700/70 bg-amber-950/30 text-amber-300 hover:bg-amber-950/50'
                    : 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate tabular-nums">Huruf ({hintsRemaining})</span>
              </button>
            )}

            <button
              type="button"
              disabled={locked}
              onClick={handleBackspace}
              className={`min-h-[42px] px-2 py-1.5 rounded-[2px] border text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer touch-manipulation transition-colors ${
                isDark
                  ? 'border-[#262626] bg-[#161616] text-[#F5F5F5] hover:border-rose-500'
                  : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-rose-500'
              }`}
            >
              <Delete className="w-3.5 h-3.5 shrink-0" />
              <span>Hapus</span>
            </button>
          </div>

          {/* On-Screen QWERTY Keyboard */}
          <div className="space-y-1.5 select-none">
            {CROSSWORD_QWERTY_ROWS.map((rowKeys, rIdx) => (
              <div key={rIdx} className="flex justify-center gap-1">
                {rowKeys.map((keyLabel) => (
                  <button
                    key={keyLabel}
                    type="button"
                    disabled={locked}
                    onClick={() => handleTypeLetter(keyLabel)}
                    className={`min-h-[42px] min-w-[28px] sm:min-w-[32px] flex-1 max-w-[38px] rounded-[2px] border text-xs sm:text-sm font-bold flex items-center justify-center transition-colors cursor-pointer touch-manipulation active:scale-95 ${
                      isDark
                        ? 'border-[#2E2E2E] bg-[#171717] text-[#F5F5F5] hover:bg-[#242424]'
                        : 'border-[#D9CEBF] bg-[#EFE8DD] text-[#2B241E] hover:bg-[#E4DACB]'
                    }`}
                  >
                    {keyLabel}
                  </button>
                ))}
              </div>
            ))}
          </div>

          {/* Clue List Tabs (Mendatar | Menurun) Below Keyboard */}
          <div
            className={`rounded-[2px] border overflow-hidden ${
              isDark ? 'border-[#262626] bg-[#0D0D0D]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
            }`}
          >
            <div
              role="tablist"
              aria-label="Daftar Petunjuk Teka-Teki Silang"
              className={`grid grid-cols-2 border-b ${
                isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
              }`}
            >
              {(
                [
                  { id: 'across', label: `Mendatar (${derived.acrossEntries.length})` },
                  { id: 'down', label: `Menurun (${derived.downEntries.length})` },
                ] as const
              ).map((tab, idx) => {
                const isTabActive = clueTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isTabActive}
                    onClick={() => setClueTab(tab.id)}
                    className={`min-h-[40px] px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      idx === 0
                        ? isDark
                          ? 'border-r border-[#262626]'
                          : 'border-r border-[#D9CEBF]'
                        : ''
                    } ${
                      isTabActive
                        ? 'bg-[#0F766E] text-white'
                        : isDark
                        ? 'bg-[#121212] text-[#A8A8A8] hover:text-[#F5F5F5]'
                        : 'bg-[#F2ECE3] text-[#6F645A] hover:text-[#2B241E]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              className={`divide-y max-h-[210px] overflow-y-auto ${
                isDark ? 'divide-[#262626]' : 'divide-[#EAE2D8]'
              }`}
            >
              {visibleClues.map((entry) => {
                const isCurrentEntry =
                  activeEntry.number === entry.number &&
                  activeEntry.direction === entry.direction;
                const coords = getEntryCellCoords(entry);
                const isFilledComplete = coords.every((c) => (userGrid[c.key] || '').length === 1);

                return (
                  <button
                    key={`${entry.number}-${entry.direction}`}
                    type="button"
                    onClick={() => handleSelectEntry(entry)}
                    className={`w-full text-left px-3 py-2.5 flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                      isCurrentEntry
                        ? isDark
                          ? 'bg-[#0F766E]/20 text-[#F5F5F5]'
                          : 'bg-[#CCFBF1]/50 text-[#134E4A]'
                        : isDark
                        ? 'hover:bg-[#161616] text-[#D4D4D4]'
                        : 'hover:bg-[#EFE8DD]/60 text-[#2B241E]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 text-xs leading-relaxed">
                      <span className="font-bold tabular-nums mr-1.5 text-[#0F766E]">
                        {entry.number}.
                      </span>
                      <span>{entry.clue}</span>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-bold tabular-nums ${
                        isFilledComplete
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : isDark
                          ? 'text-[#8C8C8C]'
                          : 'text-[#8F8275]'
                      }`}
                    >
                      {isFilledComplete ? '✓ ' : ''}
                      {entry.answer.length}h
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
