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
