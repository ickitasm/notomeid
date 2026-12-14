/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';

export interface NotomediaAudioSnapshot {
  isMuted: boolean;
  activePostId: string | null;
  isPlaying: boolean;
}

interface RegisteredPostAudioEntry {
  postId: string;
  previewUrl: string;
  element: HTMLElement;
  isIntersecting: boolean;
  intersectionRatio: number;
}

class NotomediaFeedAudioManager {
  private audio: HTMLAudioElement | null = null;
  private observer: IntersectionObserver | null = null;
  private entries = new Map<string, RegisteredPostAudioEntry>();
  private elementToPostId = new WeakMap<Element, string>();
  private listeners = new Set<(snap: NotomediaAudioSnapshot) => void>();

  private isMuted = true;
  private sfxMuted = false;
  private activePostId: string | null = null;
  private isPlaying = false;
  private currentSrc = '';
  private evalScheduled = false;
  private windowListenersAttached = false;

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'none';
      el.addEventListener('play', () => {
        this.isPlaying = true;
        this.emit();
      });
      el.addEventListener('pause', () => {
        this.isPlaying = false;
        this.emit();
      });
      el.addEventListener('ended', () => {
        this.isPlaying = false;
        this.emit();
      });
      el.addEventListener('error', () => {
        this.isPlaying = false;
        this.emit();
      });
      this.audio = el;
    }
    return this.audio;
  }

  private ensureObserver(): IntersectionObserver | null {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return null;
    if (!this.observer) {
      this.observer = new IntersectionObserver(
        (observerEntries) => {
          observerEntries.forEach((obsEntry) => {
            const postId = this.elementToPostId.get(obsEntry.target);
            if (!postId) return;
            const rec = this.entries.get(postId);
            if (!rec) return;
            rec.isIntersecting = obsEntry.isIntersecting && obsEntry.intersectionRatio > 0;
            rec.intersectionRatio = obsEntry.intersectionRatio;
          });
          this.scheduleEvaluate();
        },
        {
          threshold: [0, 0.15, 0.35, 0.55, 0.75, 1],
          rootMargin: '-10% 0px -10% 0px',
        }
      );
    }
    return this.observer;
  }

  private handleScrollOrResize = () => {
    this.scheduleEvaluate();
  };

  private handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.pauseAudio();
    } else if (!this.isMuted) {
      this.scheduleEvaluate();
    }
  };

  private attachWindowListeners() {
    if (this.windowListenersAttached || typeof window === 'undefined') return;
    this.windowListenersAttached = true;
    window.addEventListener('scroll', this.handleScrollOrResize, { passive: true });
    window.addEventListener('resize', this.handleScrollOrResize, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private detachWindowListenersIfEmpty() {
    if (!this.windowListenersAttached || this.entries.size > 0 || typeof window === 'undefined') {
      return;
    }
    this.windowListenersAttached = false;
    window.removeEventListener('scroll', this.handleScrollOrResize);
    window.removeEventListener('resize', this.handleScrollOrResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public getSnapshot(): NotomediaAudioSnapshot {
    return {
      isMuted: this.isMuted,
      activePostId: this.activePostId,
      isPlaying: this.isPlaying,
    };
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public setSfxMuted(muted: boolean) {
    this.sfxMuted = Boolean(muted);
  }

  public subscribe(listener: (snap: NotomediaAudioSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public registerPost(postId: string, previewUrl: string | undefined, element: HTMLElement | null) {
    if (!postId || !previewUrl || !element) {
      this.unregisterPost(postId);
      return;
    }

    const existing = this.entries.get(postId);
    if (existing && existing.element === element && existing.previewUrl === previewUrl) {
      return;
    }

    if (existing) {
      this.observer?.unobserve(existing.element);
    }

    const rect = element.getBoundingClientRect();
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const initiallyVisible = rect.bottom > vh * 0.1 && rect.top < vh * 0.9;

    const entry: RegisteredPostAudioEntry = {
      postId,
      previewUrl,
      element,
      isIntersecting: initiallyVisible,
      intersectionRatio: initiallyVisible ? 0.5 : 0,
    };
    this.entries.set(postId, entry);
    this.elementToPostId.set(element, postId);
    this.attachWindowListeners();
    this.ensureObserver()?.observe(element);
    this.scheduleEvaluate();
  }

  public unregisterPost(postId: string) {
    const existing = this.entries.get(postId);
    if (!existing) return;
    this.observer?.unobserve(existing.element);
    this.entries.delete(postId);
    if (this.activePostId === postId) {
      this.pauseAudio();
    }
    this.detachWindowListenersIfEmpty();
    this.scheduleEvaluate();
  }

  public toggleMute(clickedPostId?: string, clickedPreviewUrl?: string) {
    const nextMuted = !this.isMuted;
    this.isMuted = nextMuted;

    if (nextMuted) {
      this.pauseAudio();
      this.emit();
      return;
    }

    const best = this.pickCenterMostPost();
    const targetPostId = best?.postId || clickedPostId || null;
    const targetUrl = best?.previewUrl || clickedPreviewUrl || '';

    if (targetPostId && targetUrl) {
      this.playTrack(targetPostId, targetUrl);
    } else {
      this.emit();
    }
  }

  public stopAll(resetMute = false) {
    if (resetMute) {
      this.isMuted = true;
    }
    this.pauseAudio();
    this.emit();
  }

  private scheduleEvaluate() {
    if (this.evalScheduled || typeof window === 'undefined') return;
    this.evalScheduled = true;
    window.requestAnimationFrame(() => {
      this.evalScheduled = false;
      this.evaluateCenterPost();
    });
  }

  private pickCenterMostPost(): RegisteredPostAudioEntry | null {
    if (typeof window === 'undefined' || this.entries.size === 0) return null;
    const vh = window.innerHeight || 800;
    const viewportCenter = vh / 2;
    const activeTopBound = vh * 0.08;
    const activeBottomBound = vh * 0.92;

    let bestEntry: RegisteredPostAudioEntry | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    this.entries.forEach((entry) => {
      const rect = entry.element.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) return;

      const visibleTop = Math.max(rect.top, activeTopBound);
      const visibleBottom = Math.min(rect.bottom, activeBottomBound);
      const visiblePx = visibleBottom - visibleTop;
      const inCenterBand = visiblePx > Math.min(120, rect.height * 0.35);

      if (!entry.isIntersecting && !inCenterBand) return;
      if (visiblePx <= 0) return;

      const cardCenter = rect.top + rect.height / 2;
      const dist = Math.abs(cardCenter - viewportCenter);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestEntry = entry;
      }
    });

    return bestEntry;
  }

  private evaluateCenterPost() {
    if (this.isMuted) {
      if (this.isPlaying) {
        this.pauseAudio();
      }
      return;
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.pauseAudio();
      return;
    }

    const centerEntry = this.pickCenterMostPost();
    if (!centerEntry) {
      this.pauseAudio();
      return;
    }

    if (this.activePostId === centerEntry.postId && this.isPlaying) {
      return;
    }

    this.playTrack(centerEntry.postId, centerEntry.previewUrl);
  }

  private playTrack(postId: string, previewUrl: string) {
    const audio = this.ensureAudio();
    if (!audio || !previewUrl) return;

    const srcChanged = this.currentSrc !== previewUrl;
    this.activePostId = postId;

    if (srcChanged) {
      audio.pause();
      audio.src = previewUrl;
      audio.currentTime = 0;
      this.currentSrc = previewUrl;
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        this.isPlaying = false;
        this.emit();
      });
    }
    this.emit();
  }

  private pauseAudio() {
    if (this.audio) {
      this.audio.pause();
    }
    this.activePostId = null;
    this.isPlaying = false;
    this.emit();
  }
}

export const notomediaAudioManager = new NotomediaFeedAudioManager();

export function useNotomediaPostAudio(
  postId: string,
  previewUrl?: string | null,
  enabled = true
) {
  const targetRef = useRef<HTMLElement | null>(null);
  const [snap, setSnap] = useState<NotomediaAudioSnapshot>(() =>
    notomediaAudioManager.getSnapshot()
  );

  useEffect(() => {
    return notomediaAudioManager.subscribe(setSnap);
  }, []);

  useEffect(() => {
    if (!enabled || !previewUrl || !targetRef.current) {
      notomediaAudioManager.unregisterPost(postId);
      return;
    }
    notomediaAudioManager.registerPost(postId, previewUrl, targetRef.current);
    return () => {
      notomediaAudioManager.unregisterPost(postId);
    };
  }, [enabled, postId, previewUrl]);

  const isThisPostPlaying = snap.activePostId === postId && snap.isPlaying && !snap.isMuted;

  return {
    targetRef,
    isMuted: snap.isMuted,
    isThisPostPlaying,
    toggleMute: () => notomediaAudioManager.toggleMute(postId, previewUrl || undefined),
  };
}

// =========================================================================
// Notoplay Web Audio SFX Engine (Pentatonic Anti-Fatigue + Soft Limiter)
// =========================================================================

export type NotoplaySfxType =
  | 'tap'
  | 'key'
  | 'flip'
  | 'match'
  | 'error'
  | 'win'
  | 'lose'
  | 'gacha'
  | 'reveal'
  | 'rare'
  | 'coin'
  | 'equip';

export type NotoplaySfxRarity = 'common' | 'uncommon' | 'rare' | 'very_rare' | 'zonk';

export interface NotoplaySfxOptions {
  muted?: boolean;
  /** Step index (e.g., letter index or card turn) for pentatonic pitch progression */
  step?: number;
  /** Consecutive streak/combo counter to lift harmonic pitch */
  streak?: number;
  /** Gachapon/Advent item rarity for tailored reveal sparkle */
  rarity?: NotoplaySfxRarity;
  /** True when equipping, false when unequipping */
  equipped?: boolean;
}

// Major pentatonic scale: C5, D5, E5, G5, A5, C6
const PENTATONIC_MAJOR_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5] as const;
const TAP_THROTTLE_MS = 48;

// +40% master SFX gain routed through a gentle soft-knee compressor
const SFX_MASTER_GAIN = 1.4;

let sharedSfxAudioCtx: AudioContext | null = null;
let sharedSfxMasterGain: GainNode | null = null;
let sharedSfxCompressor: DynamicsCompressorNode | null = null;
let lastRapidSfxMs = 0;
let autoStepCounter = 0;

function ensureSfxAudioGraph(): {
  ctx: AudioContext;
  inputNode: GainNode;
} | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedSfxAudioCtx || sharedSfxAudioCtx.state === 'closed') {
    sharedSfxAudioCtx = new AudioCtx();
    sharedSfxMasterGain = null;
    sharedSfxCompressor = null;
  }

  const ctx = sharedSfxAudioCtx;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }

  if (!sharedSfxMasterGain || !sharedSfxCompressor) {
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(SFX_MASTER_GAIN, now);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(4, now);
    compressor.attack.setValueAtTime(0.003, now);
    compressor.release.setValueAtTime(0.15, now);

    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    sharedSfxMasterGain = masterGain;
    sharedSfxCompressor = compressor;
  }

  return { ctx, inputNode: sharedSfxMasterGain };
}

function getPentatonicNote(step: number): number {
  const len = PENTATONIC_MAJOR_HZ.length;
  const idx = ((Math.trunc(step) % len) + len) % len;
  return PENTATONIC_MAJOR_HZ[idx];
}

export function playNotoplaySfx(
  effect: NotoplaySfxType,
  options: NotoplaySfxOptions = {}
): void {
  const effectiveMuted = Boolean(options.muted) || notomediaAudioManager.isSfxMuted();
  if (effectiveMuted || typeof window === 'undefined') return;

  const isRapidTap = effect === 'tap' || effect === 'key' || effect === 'flip';
  if (isRapidTap) {
    const nowMs =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    if (nowMs - lastRapidSfxMs < TAP_THROTTLE_MS) {
      return;
    }
    lastRapidSfxMs = nowMs;
  }

  try {
    const graph = ensureSfxAudioGraph();
    if (!graph) return;
    const { ctx, inputNode } = graph;
    const now = ctx.currentTime;

    const scheduleNote = (
      freq: number,
      startOffset: number,
      duration: number,
      gainPeak: number,
      waveType: OscillatorType = 'triangle',
      attackSec = 0.008
    ) => {
      const safeWave: OscillatorType =
        waveType === 'square' || waveType === 'sawtooth' ? 'triangle' : waveType;
      const startAt = now + Math.max(0, startOffset);
      const attackEnd = startAt + Math.min(attackSec, duration * 0.45);
      const endAt = startAt + Math.max(0.025, duration);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = safeWave;
      osc.frequency.setValueAtTime(freq, startAt);

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), attackEnd);
      gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

      osc.connect(gain);
      gain.connect(inputNode);
      osc.start(startAt);
      osc.stop(endAt + 0.02);
    };

    switch (effect) {
      case 'tap': {
        const step = options.step ?? autoStepCounter++;
        const freq = getPentatonicNote(step);
        scheduleNote(freq, 0, 0.058, 0.082, 'triangle', 0.006);
        scheduleNote(freq * 0.5, 0, 0.045, 0.032, 'sine', 0.005);
        break;
      }

      case 'key': {
        const step = options.step ?? autoStepCounter++;
        const freq = getPentatonicNote(step);
        scheduleNote(freq, 0, 0.052, 0.078, 'triangle', 0.005);
        scheduleNote(freq, 0, 0.055, 0.04, 'sine', 0.005);
        break;
      }

      case 'flip': {
        const step = options.step ?? autoStepCounter++;
        const freq = getPentatonicNote(step);
        scheduleNote(freq, 0, 0.068, 0.088, 'sine', 0.006);
        scheduleNote(freq * 1.5, 0.008, 0.055, 0.035, 'triangle', 0.006);
        break;
      }

      case 'match': {
        const streakOffset = Math.min(3, Math.max(0, (options.streak ?? 1) - 1));
        const rootIdx = options.step !== undefined ? options.step : streakOffset;
        const rootFreq = getPentatonicNote(rootIdx);
        const topFreq = getPentatonicNote(rootIdx + 2);
        scheduleNote(rootFreq, 0, 0.085, 0.095, 'triangle', 0.008);
        scheduleNote(topFreq, 0.055, 0.13, 0.115, 'sine', 0.009);
        scheduleNote(topFreq * 2, 0.06, 0.09, 0.028, 'sine', 0.008);
        break;
      }

      case 'error': {
        // Gentle, non-startling low descending interval
        scheduleNote(293.66, 0, 0.075, 0.082, 'triangle', 0.008); // D4
        scheduleNote(246.94, 0.055, 0.11, 0.075, 'sine', 0.01); // B3
        break;
      }

      case 'win': {
        // Cheerful 4-note major pentatonic fanfare (C5 - E5 - G5 - C6)
        scheduleNote(523.25, 0.0, 0.11, 0.1, 'triangle', 0.009);
        scheduleNote(659.25, 0.085, 0.11, 0.105, 'triangle', 0.009);
        scheduleNote(783.99, 0.17, 0.13, 0.115, 'sine', 0.009);
        scheduleNote(1046.5, 0.26, 0.25, 0.13, 'sine', 0.01);
        scheduleNote(1567.98, 0.27, 0.2, 0.035, 'sine', 0.01);
        break;
      }

      case 'lose': {
        // Smooth, gentle descending cadence
        scheduleNote(329.63, 0.0, 0.11, 0.09, 'triangle', 0.01); // E4
        scheduleNote(293.66, 0.1, 0.11, 0.085, 'triangle', 0.01); // D4
        scheduleNote(261.63, 0.2, 0.2, 0.08, 'sine', 0.012); // C4
        break;
      }

      case 'gacha': {
        // Ascending pentatonic capsule crank
        scheduleNote(523.25, 0.0, 0.07, 0.085, 'triangle', 0.007);
        scheduleNote(587.33, 0.065, 0.07, 0.092, 'triangle', 0.007);
        scheduleNote(659.25, 0.13, 0.075, 0.1, 'sine', 0.007);
        scheduleNote(783.99, 0.195, 0.13, 0.115, 'sine', 0.008);
        break;
      }

      case 'reveal': {
        const rarity = options.rarity ?? 'common';
        if (rarity === 'zonk') {
          scheduleNote(293.66, 0.0, 0.09, 0.08, 'triangle', 0.009);
          scheduleNote(220.0, 0.085, 0.15, 0.075, 'sine', 0.01);
          break;
        }

        if (rarity === 'rare' || rarity === 'very_rare') {
          const notes =
            rarity === 'very_rare'
              ? [587.33, 739.99, 880.0, 1108.73, 1174.66, 1479.98]
              : [523.25, 659.25, 783.99, 987.77, 1046.5];
          notes.forEach((freq, idx) => {
            const offset = idx * 0.055;
            const dur = idx === notes.length - 1 ? 0.24 : 0.13;
            const peak = 0.085 + idx * 0.006;
            scheduleNote(freq, offset, dur, peak, 'sine', 0.008);
            scheduleNote(freq * 2, offset + 0.004, dur * 0.65, peak * 0.28, 'sine', 0.008);
          });
          break;
        }

        // Common / Uncommon warm reveal
        scheduleNote(523.25, 0.0, 0.09, 0.09, 'triangle', 0.008);
        scheduleNote(659.25, 0.07, 0.095, 0.098, 'sine', 0.008);
        scheduleNote(783.99, 0.14, 0.15, 0.11, 'sine', 0.009);
        break;
      }

      case 'rare': {
        const arpeggioNotes = [
          { freq: 587.33, offset: 0.0, dur: 0.13, peak: 0.088 },
          { freq: 739.99, offset: 0.055, dur: 0.13, peak: 0.092 },
          { freq: 880.0, offset: 0.11, dur: 0.14, peak: 0.098 },
          { freq: 1108.73, offset: 0.165, dur: 0.15, peak: 0.102 },
          { freq: 1174.66, offset: 0.22, dur: 0.22, peak: 0.11 },
        ];
        arpeggioNotes.forEach(({ freq, offset, dur, peak }) => {
          scheduleNote(freq, offset, dur, peak, 'sine', 0.008);
          scheduleNote(freq * 2, offset, dur * 0.7, peak * 0.3, 'sine', 0.008);
          scheduleNote(freq * 3, offset + 0.004, dur * 0.42, peak * 0.12, 'triangle', 0.008);
        });
        const chordOffset = 0.29;
        scheduleNote(587.33, chordOffset, 0.34, 0.06, 'sine', 0.01);
        scheduleNote(1174.66, chordOffset, 0.4, 0.082, 'sine', 0.01);
        scheduleNote(1479.98, chordOffset + 0.014, 0.4, 0.068, 'sine', 0.01);
        scheduleNote(1760.0, chordOffset + 0.028, 0.42, 0.065, 'sine', 0.01);
        break;
      }

      case 'coin': {
        // Crisp celebratory coin pickup chime
        scheduleNote(783.99, 0.0, 0.085, 0.095, 'sine', 0.006); // G5
        scheduleNote(1046.5, 0.065, 0.11, 0.115, 'sine', 0.007); // C6
        scheduleNote(1318.51, 0.13, 0.18, 0.11, 'sine', 0.008); // E6
        scheduleNote(1567.98, 0.135, 0.14, 0.032, 'triangle', 0.008); // G6 soft sparkle
        break;
      }

      case 'equip': {
        const isEquipping = options.equipped !== false;
        if (isEquipping) {
          scheduleNote(659.25, 0.0, 0.065, 0.09, 'triangle', 0.006); // E5
          scheduleNote(880.0, 0.055, 0.1, 0.105, 'sine', 0.007); // A5
        } else {
          scheduleNote(783.99, 0.0, 0.065, 0.082, 'triangle', 0.006); // G5
          scheduleNote(587.33, 0.055, 0.095, 0.08, 'sine', 0.007); // D5
        }
        break;
      }
    }
  } catch {
    // Ignore audio context restrictions silently
  }
}
