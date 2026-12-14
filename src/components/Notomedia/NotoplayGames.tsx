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
  Delete,
  CornerDownLeft,
  Trophy,
  Timer,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { NotoplayGameType } from '../../types';
import { playNotoplaySound } from '../../lib/notoplayCatalog';
import { isValidWordieGuess, pickRandomWordieTarget } from '../../lib/notoplayWordieWords';
import { RecordGameSessionOutcome } from '../../hooks/useNotoplay';

export interface NotoplayArenaProps {
  isDark: boolean;
  muted: boolean;
  isPractice: boolean;
  locked?: boolean;
  autoStart?: boolean;
  onRequestNewSession?: () => void;
  onRecordSession: (input: {
    gameType: NotoplayGameType;
    score: number;
    won: boolean;
    moves?: number;
  }) => Promise<RecordGameSessionOutcome>;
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

const WORDIE_DURATION_SEC = 90;

export const WordieArena: React.FC<NotoplayArenaProps> = ({
  isDark,
  muted,
  isPractice,
  locked = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const [target, setTarget] = useState<string>(() => pickRandomWordieTarget());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [currentGuess, setCurrentGuess] = useState<string>('');
  const [timeLeft, setTimeLeft] = useState<number>(WORDIE_DURATION_SEC);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing');
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);

  const recordedRef = useRef(false);
  const guessesRef = useRef<string[]>([]);
  const currentGuessRef = useRef<string>('');

  const resetGame = useCallback(() => {
    setTarget((prev) => pickRandomWordieTarget(prev));
    guessesRef.current = [];
    currentGuessRef.current = '';
    setGuesses([]);
    setCurrentGuess('');
    setTimeLeft(WORDIE_DURATION_SEC);
    setTimedOut(false);
    setStatusMessage(null);
    setPhase('playing');
    setRewardOutcome(null);
    recordedRef.current = false;
  }, []);

  const finishRound = useCallback(
    async (won: boolean, attemptsUsed: number, isTimeout = false) => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      setTimedOut(isTimeout);
      setPhase(won ? 'won' : 'lost');
      playNotoplaySound(won ? 'win' : 'lose', muted);
      const score = won ? Math.max(20, (7 - attemptsUsed) * 20) : 10;
      const outcome = await onRecordSession({
        gameType: 'wordie',
        score,
        won,
      });
      setRewardOutcome(outcome);
    },
    [muted, onRecordSession]
  );

  // 90-second countdown timer when arena is unlocked & active
  useEffect(() => {
    if (locked || phase !== 'playing') return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [locked, phase]);

  // End round cleanly as loss when countdown hits 00:00
  useEffect(() => {
    if (locked || phase !== 'playing' || timeLeft > 0) return;
    void finishRound(false, guessesRef.current.length, true);
  }, [finishRound, locked, phase, timeLeft]);

  const handleKeyInput = useCallback(
    (key: string) => {
      if (locked || phase !== 'playing') return;

      if (key === 'BACK' || key === 'BACKSPACE') {
        const nextVal = currentGuessRef.current.slice(0, -1);
        currentGuessRef.current = nextVal;
        setCurrentGuess(nextVal);
        setStatusMessage(null);
        return;
      }

      if (key === 'ENTER') {
        const guessWord = currentGuessRef.current;
        if (guessWord.length < 5) {
          setStatusMessage('Masukkan 5 huruf lengkap.');
          return;
        }
        if (!isValidWordieGuess(guessWord)) {
          setStatusMessage(`Kata "${guessWord}" tidak valid. Gunakan minimal 1 vokal.`);
          return;
        }

        const nextGuesses = [...guessesRef.current, guessWord];
        guessesRef.current = nextGuesses;
        currentGuessRef.current = '';
        setGuesses(nextGuesses);
        setCurrentGuess('');
        setStatusMessage(null);

        if (guessWord === target) {
          void finishRound(true, nextGuesses.length);
        } else if (nextGuesses.length >= 6) {
          void finishRound(false, nextGuesses.length);
        } else {
          playNotoplaySound('tap', muted);
        }
        return;
      }

      if (/^[A-Z]$/.test(key) && currentGuessRef.current.length < 5) {
        playNotoplaySound('tap', muted);
        const nextVal = `${currentGuessRef.current}${key}`;
        currentGuessRef.current = nextVal;
        setCurrentGuess(nextVal);
        setStatusMessage(null);
      }
    },
    [finishRound, locked, muted, phase, target]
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

  return (
    <div className="space-y-3.5">
      {/* Countdown Timer Only (No Score/Points Label) */}
      <div className="flex items-center justify-center">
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

      {/* Inline Validation Message directly above the 6x5 board */}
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

      {/* 6 x 5 Grid */}
      <div className="grid grid-rows-6 gap-1.5 max-w-[290px] mx-auto">
        {Array.from({ length: 6 }).map((_, rowIdx) => {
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

          <p className="text-xs font-semibold tabular-nums">
            {rewardOutcome
              ? rewardOutcome.coinsEarned > 0
                ? `+${rewardOutcome.coinsEarned} Play Coins ditambahkan ke dompet Anda!`
                : 'Mode Latihan selesai (0 PC — kuota hadiah harian telah terpakai).'
              : isPractice
              ? 'Mode Latihan (0 PC)'
              : 'Menyimpan hasil...'}
          </p>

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
// 2. MEMORY CARD (4x4 Coffee & Notomee Icon Matching)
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
];

interface MemoryCardSlot {
  uid: number;
  symbolId: string;
  flipped: boolean;
  matched: boolean;
}

function createShuffledDeck(): MemoryCardSlot[] {
  const paired = [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS].map((item, idx) => ({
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
  isPractice,
  locked: externalLocked = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const [cards, setCards] = useState<MemoryCardSlot[]>(() => createShuffledDeck());
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);
  const timerRef = useRef<number | null>(null);
  const recordedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const resetDeck = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setCards(createShuffledDeck());
    setSelectedIndices([]);
    setMoves(0);
    setLocked(false);
    setCompleted(false);
    setRewardOutcome(null);
    recordedRef.current = false;
  };

  const handleCardTap = (idx: number) => {
    if (externalLocked || locked || completed) return;
    const card = cards[idx];
    if (!card || card.flipped || card.matched) return;

    playNotoplaySound('tap', muted);

    const nextCards = cards.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const nextSelected = [...selectedIndices, idx];
    setCards(nextCards);
    setSelectedIndices(nextSelected);

    if (nextSelected.length === 2) {
      const [firstIdx, secondIdx] = nextSelected;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      setLocked(true);

      const firstCard = nextCards[firstIdx];
      const secondCard = nextCards[secondIdx];

      if (firstCard.symbolId === secondCard.symbolId) {
        timerRef.current = window.setTimeout(() => {
          playNotoplaySound('match', muted);
          setCards((prev) => {
            const updated = prev.map((c, i) =>
              i === firstIdx || i === secondIdx ? { ...c, matched: true, flipped: true } : c
            );
            const allMatched = updated.every((c) => c.matched);
            if (allMatched && !recordedRef.current) {
              recordedRef.current = true;
              setCompleted(true);
              playNotoplaySound('win', muted);
              const score = Math.max(40, 220 - nextMoves * 6);
              void onRecordSession({
                gameType: 'memory',
                score,
                won: true,
                moves: nextMoves,
              }).then((outcome) => setRewardOutcome(outcome));
            }
            return updated;
          });
          setSelectedIndices([]);
          setLocked(false);
        }, 220);
      } else {
        timerRef.current = window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c, i) =>
              i === firstIdx || i === secondIdx ? { ...c, flipped: false } : c
            )
          );
          setSelectedIndices([]);
          setLocked(false);
        }, 620);
      }
    }
  };

  const matchedPairs = cards.filter((c) => c.matched).length / 2;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold tabular-nums">
        <span
          className={`px-2.5 py-1 rounded-[2px] border ${
            isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
          }`}
        >
          Pasangan: {matchedPairs}/8
        </span>
        <span
          className={`px-2.5 py-1 rounded-[2px] border ${
            isDark ? 'border-[#262626] bg-[#141414]' : 'border-[#D9CEBF] bg-[#FAF7F2]'
          }`}
        >
          Langkah: {moves}
        </span>
      </div>

      {/* 4x4 Grid */}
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
              disabled={externalLocked || isOpen || locked}
              aria-label={isOpen ? sym.label : `Kartu memori ${idx + 1}`}
              className={`aspect-square rounded-[2px] border flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer touch-manipulation active:scale-95 ${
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
                <>
                  <IconComp className="w-6 h-6 sm:w-7 sm:h-7" style={{ color: sym.color }} />
                  <span className="text-[10px] font-semibold opacity-80">{sym.label}</span>
                </>
              ) : (
                <span className="text-base font-bold text-[#C85A32]/50 select-none">N</span>
              )}
            </button>
          );
        })}
      </div>

      {completed && (
        <div
          className={`p-3.5 rounded-[2px] border text-center space-y-2.5 ${
            isDark
              ? 'border-emerald-800 bg-emerald-950/35 text-emerald-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex items-center justify-center gap-2 text-sm font-bold">
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
            <span>Semua 8 pasangan selesai dalam {moves} langkah!</span>
          </div>
          <p className="text-xs font-semibold tabular-nums">
            {rewardOutcome
              ? rewardOutcome.coinsEarned > 0
                ? `+${rewardOutcome.coinsEarned} Play Coins ditambahkan!`
                : 'Mode Latihan selesai (0 PC).'
              : isPractice
              ? 'Mode Latihan (0 PC)'
              : 'Menyimpan hasil...'}
          </p>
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
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 3. MATEMATIKA CEPAT (45s Rapid Arithmetic + Combo Multiplier)
// =========================================================================

interface MathProblem {
  prompt: string;
  answer: number;
  options: number[];
}

function generateMathProblem(): MathProblem {
  const ops = ['+', '-', '×', '÷'] as const;
  const op = ops[Math.floor(Math.random() * ops.length)];

  let a = 2;
  let b = 2;
  let answer = 4;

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

  const wrongSet = new Set<number>();
  while (wrongSet.size < 3) {
    const delta =
      (Math.random() > 0.5 ? 1 : -1) * (1 + Math.floor(Math.random() * 8));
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

const MATH_DURATION_SEC = 45;
const MATH_WIN_THRESHOLD_SCORE = 80;

export const FastMathArena: React.FC<NotoplayArenaProps> = ({
  isDark,
  muted,
  isPractice,
  locked = false,
  autoStart = false,
  onRequestNewSession,
  onRecordSession,
}) => {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'finished'>(() =>
    autoStart && !locked ? 'playing' : 'ready'
  );
  const [timeLeft, setTimeLeft] = useState(MATH_DURATION_SEC);
  const [problem, setProblem] = useState<MathProblem>(() => generateMathProblem());
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [rewardOutcome, setRewardOutcome] = useState<RecordGameSessionOutcome | null>(null);

  const scoreRef = useRef(0);
  const recordedRef = useRef(false);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  const startSession = useCallback(() => {
    setTimeLeft(MATH_DURATION_SEC);
    setProblem(generateMathProblem());
    setScore(0);
    scoreRef.current = 0;
    setStreak(0);
    setCorrectCount(0);
    setFeedback(null);
    setRewardOutcome(null);
    recordedRef.current = false;
    setPhase('playing');
  }, []);

  useEffect(() => {
    if (autoStart && !locked && phase === 'ready') {
      startSession();
    }
  }, [autoStart, locked, phase, startSession]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setPhase('finished');
          if (!recordedRef.current) {
            recordedRef.current = true;
            const finalScore = scoreRef.current;
            const won = finalScore >= MATH_WIN_THRESHOLD_SCORE;
            playNotoplaySound(won ? 'win' : 'tap', muted);
            void onRecordSession({
              gameType: 'math',
              score: finalScore,
              won,
            }).then((outcome) => setRewardOutcome(outcome));
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [muted, onRecordSession, phase]);

  const handleSelectOption = (chosen: number) => {
    if (locked || phase !== 'playing') return;
    if (chosen === problem.answer) {
      const nextStreak = streak + 1;
      const multiplier = nextStreak >= 6 ? 3 : nextStreak >= 3 ? 2 : 1;
      const gained = 10 * multiplier;
      setScore((prev) => {
        const next = prev + gained;
        scoreRef.current = next;
        return next;
      });
      setStreak(nextStreak);
      setCorrectCount((prev) => prev + 1);
      setFeedback('correct');
      playNotoplaySound('match', muted);
    } else {
      setStreak(0);
      setFeedback('wrong');
      playNotoplaySound('lose', muted);
    }
    setProblem(generateMathProblem());
    window.setTimeout(() => setFeedback(null), 220);
  };

  const multiplier = streak >= 6 ? 3 : streak >= 3 ? 2 : 1;

  if (phase === 'ready') {
    if (locked) {
      return (
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold tabular-nums">
              <span>Waktu: {MATH_DURATION_SEC}d</span>
              <span className="text-[#C85A32]">Kombo ×1</span>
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
          <h3 className="text-base font-bold">Siap Hitung Cepat 45 Detik?</h3>
          <p className={`text-xs leading-relaxed ${isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}`}>
            Jawab soal penjumlahan, pengurangan, perkalian, dan pembagian secepat mungkin.
            Pertahankan kombo untuk pengganda skor hingga <strong>3×</strong>! Raih minimal{' '}
            <strong>{MATH_WIN_THRESHOLD_SCORE} poin</strong> untuk bonus +5 PC.
          </p>
        </div>
        <button
          type="button"
          onClick={startSession}
          className="min-h-[44px] px-6 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold cursor-pointer touch-manipulation"
        >
          Mulai Hitung
        </button>
      </div>
    );
  }

  if (phase === 'finished') {
    const won = score >= MATH_WIN_THRESHOLD_SCORE;
    return (
      <div
        className={`p-5 rounded-[2px] border text-center space-y-3 ${
          won
            ? isDark
              ? 'border-emerald-800 bg-emerald-950/35 text-emerald-200'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            : isDark
            ? 'border-[#262626] bg-[#141414] text-[#F5F5F5]'
            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
        }`}
      >
        <Trophy
          className={`w-8 h-8 mx-auto ${won ? 'text-[#10B981]' : 'text-[#C85A32]'}`}
        />
        <div className="space-y-1">
          <p className="text-xl font-bold tabular-nums">{score} Poin</p>
          <p className="text-xs opacity-90">
            {correctCount} jawaban benar dalam 45 detik
            {won ? ' · Target skor tercapai!' : ` · Butuh ${MATH_WIN_THRESHOLD_SCORE} poin untuk bonus menang.`}
          </p>
        </div>
        <p className="text-xs font-semibold tabular-nums">
          {rewardOutcome
            ? rewardOutcome.coinsEarned > 0
              ? `+${rewardOutcome.coinsEarned} Play Coins ditambahkan!`
              : 'Mode Latihan selesai (0 PC).'
            : isPractice
            ? 'Mode Latihan (0 PC)'
            : 'Menyimpan skor...'}
        </p>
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
      </div>
    );
  }

  const timePct = Math.max(0, Math.round((timeLeft / MATH_DURATION_SEC) * 100));

  return (
    <div className="space-y-4">
      {/* Timer Bar + Score + Combo */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold tabular-nums">
          <span className={timeLeft <= 10 ? 'text-rose-500' : ''}>Waktu: {timeLeft}d</span>
          <span className="text-[#C85A32]">
            Kombo ×{multiplier} {streak > 0 ? `(${streak})` : ''}
          </span>
          <span>Skor: {score}</span>
        </div>
        <div
          className={`h-2 w-full rounded-[2px] overflow-hidden ${
            isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
          }`}
        >
          <div
            style={{ width: `${timePct}%` }}
            className={`h-full transition-all duration-300 ${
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
            onClick={() => handleSelectOption(opt)}
            className={`min-h-[56px] rounded-[2px] border text-xl font-bold tabular-nums transition-all cursor-pointer touch-manipulation active:scale-95 ${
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
