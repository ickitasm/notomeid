/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useStorage, DEFAULT_ENABLED_MODULES } from './hooks/useStorage';
import { useAuth } from './hooks/useAuth';
import { Navigation, ActiveTab } from './components/Navigation';
import { MediaView } from './components/MediaTracker/MediaView';
import { NutritionView } from './components/NutritionTracker/NutritionView';
import { PetView } from './components/PetTracker/PetView';
import { MasterCalendarView } from './components/MasterCalendar/MasterCalendarView';
import { NotesView } from './components/Notes/NotesView';
import { DreamCatcherView } from './components/DreamCatcher/DreamCatcherView';
import { MusicVaultView } from './components/MusicVault/MusicVaultView';
import { SportTrackerView } from './components/SportTracker/SportTrackerView';
import { SettingsView } from './components/Settings/SettingsView';
import { AuthView } from './components/Auth/AuthView';
import { AccessDeniedView } from './components/Auth/AccessDeniedView';
import { AdminDashboardView } from './components/Admin/AdminDashboardView';
import { ToCenterView } from './components/ToCenter/ToCenterView';
import { useToCenter } from './hooks/useToCenter';
import { EventInboxModal } from './components/Notifications/EventInboxModal';
import { useCalendarReminders } from './hooks/useCalendarReminders';
import { translations, Language } from './lib/translations';
import { ChristmasSnowEffect } from './components/ChristmasSnowEffect';
import { useMaintenance } from './hooks/useMaintenance';
import { MaintenanceView } from './components/Maintenance/MaintenanceView';
import { BrandLogo } from './components/Brand/BrandLogo';
import { PortalTransitionOverlay } from './components/Brand/PortalTransitionOverlay';
import { useDeviceDetection } from './hooks/useDeviceDetection';
import { ModuleId, AppDimension, SocialPost } from './types';
import { NotomediaPortalView } from './components/Notomedia/NotomediaPortalView';
import { parseNotomediaContent, stripNotomediaHtmlToPlainText } from './lib/notomediaContent';
import {
  SpotlightTutorialOverlay,
  SpotlightTutorialStep,
  TutorialThemeVariant,
} from './components/Common/SpotlightTutorialOverlay';
import {
  evaluateAndConsumeLoginTutorialTrigger,
  isTutorialPermanentlyDisabled,
  markTutorialPortalDone,
  resetTutorialSessionProgress,
} from './lib/tutorialStorage';

export const MODULE_TO_TAB: Record<ModuleId, ActiveTab> = {
  notes: 'notes',
  calendar: 'calendar',
  media: 'media',
  nutrition: 'nutrition',
  pet: 'pets',
  dream: 'dreams',
  music: 'music',
  sport: 'sports',
};

export const TAB_TO_MODULE: Record<ActiveTab, ModuleId> = {
  notes: 'notes',
  calendar: 'calendar',
  media: 'media',
  nutrition: 'nutrition',
  pets: 'pet',
  dreams: 'dream',
  music: 'music',
  sports: 'sport',
};

const TAB_LABELS_ID: Record<ActiveTab, string> = {
  media: 'Film',
  nutrition: 'Nutrisi',
  pets: 'Hewan',
  calendar: 'Kalender',
  notes: 'Catatan',
  music: 'Musik',
  dreams: 'Mimpi',
  sports: 'Olahraga',
};

type NotomeeTutorialStepId = '1' | '2' | '3' | '4a' | '4b' | '5';

const NOTOMEE_TUTORIAL_STEPS: Record<NotomeeTutorialStepId, SpotlightTutorialStep> = {
  '1': {
    id: '1',
    targetId: 'notomee-fab-add',
    stepNumberLabel: '1/5',
    title: 'Buat Entri Pertama',
    description:
      'Ketuk tombol + kapan saja untuk membuat catatan, jadwal, atau entri baru. Di halaman baca atau formulir penuh, gunakan tombol bulat Kembali di pojok kanan bawah.',
    padding: 8,
    borderRadius: 6,
  },
  '2': {
    id: '2',
    targetId: 'notomee-bottom-nav',
    stepNumberLabel: '2/5',
    title: 'Navigasi Modul Notomee',
    description:
      'Gunakan bilah ini untuk berpindah di antara 5 modul inti (Catatan, Kalender, Film, Nutrisi, Hewan) serta 3 modul tambahan (Mimpi, Musik, Olahraga) yang bisa diaktifkan di Pengaturan.',
    padding: 6,
    borderRadius: 6,
  },
  '3': {
    id: '3',
    targetId: 'notomee-theme-toggle',
    stepNumberLabel: '3/5',
    title: 'Ganti Tema Instan',
    description:
      'Ketuk ikon ini untuk mengganti suasana antarmuka dengan cepat antara Warm Paper, Dark Coffee, atau Christmas Eve.',
    padding: 6,
    borderRadius: 6,
  },
  '4a': {
    id: '4a',
    targetId: 'notomee-profile-btn',
    stepNumberLabel: '4/5',
    title: 'Menu Profil & Pengaturan',
    description:
      'Ketuk foto profil Anda atau tekan Lanjut untuk melihat Kotak Masuk, Pengaturan, dan to Center.',
    allowTargetClick: true,
    padding: 6,
    borderRadius: 8,
  },
  '4b': {
    id: '4b',
    targetId: 'notomee-profile-menu-group',
    stepNumberLabel: '4/5',
    title: 'Isi Menu Profil',
    description: 'Di dalam menu profil, tersedia tiga fitur utama:',
    bullets: [
      {
        label: 'Kotak Masuk',
        text: 'Pantau pengingat jadwal Kalender, notifikasi layar bawaan (Web Push), dan pembaruan terbaru.',
      },
      {
        label: 'Pengaturan',
        text: 'Atur tema, aktifkan modul opsional (Mimpi, Musik, Olahraga), notifikasi layar, dan cadangan JSON.',
      },
      {
        label: 'to Center',
        text: 'Akses panduan pengguna lengkap, QnA, kebijakan privasi, log rilis, dan kirim masukan.',
      },
    ],
    padding: 6,
    borderRadius: 4,
  },
  '5': {
    id: '5',
    targetId: 'notomee-brand-logo',
    stepNumberLabel: '5/5',
    title: 'Masuk ke Portal Notomedia',
    description:
      'Ketuk logo Notomee di pojok kiri atas untuk masuk ke portal sosial Notomedia dan berbagi foto, video YouTube, catatan, lagu, maupun polling!',
    allowTargetClick: true,
    isLastStep: true,
    padding: 6,
    borderRadius: 6,
  },
};

export default function App() {
  const initialRequestedTabRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('tab')
      : null
  );
  const launchedWithDeepLinkRef = useRef<boolean>(
    initialRequestedTabRef.current === 'calendar' ||
      initialRequestedTabRef.current === 'notomedia'
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    initialRequestedTabRef.current === 'calendar' ? 'calendar' : 'notes'
  );
  const [tabNavSeq, setTabNavSeq] = useState(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isToCenterOpen, setIsToCenterOpen] = useState(false);
  const [isEventInboxOpen, setIsEventInboxOpen] = useState(false);

  const [activeDimension, setActiveDimension] = useState<AppDimension>(() =>
    initialRequestedTabRef.current === 'notomedia' ? 'notomedia' : 'notomee'
  );
  const [isTransitioningDimension, setIsTransitioningDimension] = useState(false);
  const [isClosingToCenter, setIsClosingToCenter] = useState(false);
  const [isEnteringNotomedia, setIsEnteringNotomedia] = useState(false);
  const [portalOriginRect, setPortalOriginRect] = useState<DOMRect | null>(null);
  const [notomediaMountKey, setNotomediaMountKey] = useState(0);
  const [notomeeTutorialStep, setNotomeeTutorialStep] = useState<NotomeeTutorialStepId | null>(null);
  const [isTutorialProfileOpen, setIsTutorialProfileOpen] = useState(false);
  const returnFadeTimerRef = useRef<number | null>(null);
  const returnFadeRafRef = useRef<number | null>(null);
  const toCenterFadeTimerRef = useRef<number | null>(null);
  const toCenterFadeRafRef = useRef<number | null>(null);
  const tutorialStartTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (returnFadeTimerRef.current) window.clearTimeout(returnFadeTimerRef.current);
      if (returnFadeRafRef.current) window.cancelAnimationFrame(returnFadeRafRef.current);
      if (toCenterFadeTimerRef.current) window.clearTimeout(toCenterFadeTimerRef.current);
      if (toCenterFadeRafRef.current) window.cancelAnimationFrame(toCenterFadeRafRef.current);
      if (tutorialStartTimerRef.current) window.clearTimeout(tutorialStartTimerRef.current);
    };
  }, []);

  useEffect(() => {
    document.title = 'Notomee';
  }, [activeDimension]);

  // Handle ?tab=calendar or ?tab=notomedia deep link on load and clean the query parameter from URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const requestedTab = url.searchParams.get('tab');
    if (requestedTab === 'calendar') {
      launchedWithDeepLinkRef.current = true;
      setActiveDimension('notomee');
      setIsSettingsOpen(false);
      setIsAdminOpen(false);
      setIsToCenterOpen(false);
      setIsEventInboxOpen(false);
      setActiveTab('calendar');
      setTabNavSeq((prev) => prev + 1);
    } else if (requestedTab === 'notomedia') {
      launchedWithDeepLinkRef.current = true;
      setIsSettingsOpen(false);
      setIsAdminOpen(false);
      setIsToCenterOpen(false);
      setIsEventInboxOpen(false);
      setIsEnteringNotomedia(false);
      setIsTransitioningDimension(false);
      setActiveDimension('notomedia');
    }
    if (url.searchParams.has('tab')) {
      url.searchParams.delete('tab');
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', cleanUrl || '/');
    }
  }, []);

  // Handle navigation messages from Service Worker and fallback notification clicks
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const cleanTabSearchParam = () => {
      const url = new URL(window.location.href);
      if (url.searchParams.has('tab')) {
        url.searchParams.delete('tab');
        const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState(window.history.state, '', cleanUrl || '/');
      }
    };

    const openCalendarFromNotification = () => {
      launchedWithDeepLinkRef.current = true;
      setActiveDimension('notomee');
      setIsEnteringNotomedia(false);
      setIsTransitioningDimension(false);
      setIsClosingToCenter(false);
      setIsSettingsOpen(false);
      setIsAdminOpen(false);
      setIsToCenterOpen(false);
      setIsEventInboxOpen(false);
      setIsTutorialProfileOpen(false);
      setActiveTab('calendar');
      setTabNavSeq((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: 'instant' });
      cleanTabSearchParam();
    };

    const openNotomediaFromNotification = () => {
      launchedWithDeepLinkRef.current = true;
      setIsEnteringNotomedia(false);
      setIsTransitioningDimension(false);
      setIsClosingToCenter(false);
      setIsSettingsOpen(false);
      setIsAdminOpen(false);
      setIsToCenterOpen(false);
      setIsEventInboxOpen(false);
      setIsTutorialProfileOpen(false);
      setActiveDimension('notomedia');
      window.scrollTo({ top: 0, behavior: 'instant' });
      cleanTabSearchParam();
    };

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'NOTOMEE_NAVIGATE_TAB') {
        const targetTab =
          data.tab ||
          (typeof data.url === 'string'
            ? new URL(data.url, window.location.origin).searchParams.get('tab')
            : null);
        if (targetTab === 'notomedia') {
          openNotomediaFromNotification();
        } else if (targetTab === 'calendar') {
          openCalendarFromNotification();
        }
      }
    };

    window.addEventListener('notomee:open-calendar', openCalendarFromNotification);
    window.addEventListener('notomee:open-notomedia', openNotomediaFromNotification);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }
    return () => {
      window.removeEventListener('notomee:open-calendar', openCalendarFromNotification);
      window.removeEventListener('notomee:open-notomedia', openNotomediaFromNotification);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
    };
  }, []);

  const auth = useAuth();
  const storage = useStorage(
    auth.user?.provider === 'guest' ? null : auth.user?.id,
    activeDimension === 'notomedia'
  );
  const toCenter = useToCenter(auth.user, auth.isPrimaryAdmin, storage.showCloudToast);
  const maintenance = useMaintenance();
  const isUserAuthorized = Boolean(auth.user && (auth.isPrimaryAdmin || auth.isWhitelisted === true));
  const calendarReminders = useCalendarReminders(isUserAuthorized ? storage.calendarEvents : []);
  const device = useDeviceDetection();
  const [manualSidebarCollapsed, setManualSidebarCollapsed] = useState<boolean | null>(null);
  const prevBreakpointRef = useRef(device.deviceType);

  useEffect(() => {
    if (prevBreakpointRef.current !== device.deviceType) {
      prevBreakpointRef.current = device.deviceType;
      setManualSidebarCollapsed(null);
    }
  }, [device.deviceType]);

  const isSidebarCollapsed =
    manualSidebarCollapsed !== null ? manualSidebarCollapsed : device.isTablet;

  const enabledModules: ModuleId[] = useMemo(() => {
    const raw = storage.preferences.enabledModules;
    if (!Array.isArray(raw) || raw.length === 0) {
      return DEFAULT_ENABLED_MODULES;
    }
    return raw;
  }, [storage.preferences.enabledModules]);

  // Ensure activeTab always points to an enabled module
  useEffect(() => {
    const currentModuleId = TAB_TO_MODULE[activeTab];
    if (!enabledModules.includes(currentModuleId)) {
      const firstEnabled = enabledModules[0] || 'notes';
      setActiveTab(MODULE_TO_TAB[firstEnabled]);
    }
  }, [activeTab, enabledModules]);

  const handleTabSelect = (targetTab: ActiveTab) => {
    const targetModule = TAB_TO_MODULE[targetTab];
    if (!enabledModules.includes(targetModule)) {
      const fallback = MODULE_TO_TAB[enabledModules[0] || 'notes'];
      setActiveTab(fallback);
    } else {
      setActiveTab(targetTab);
    }
    setTabNavSeq((prev) => prev + 1);
    setIsSettingsOpen(false);
    setIsAdminOpen(false);
    setIsToCenterOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const switchDimension = (target: AppDimension, originRect?: DOMRect) => {
    if (target === activeDimension || isEnteringNotomedia || isTransitioningDimension) return;

    if (target === 'notomedia') {
      if (notomeeTutorialStep !== null && auth.user?.id) {
        markTutorialPortalDone(auth.user.id, 'notomee');
        setIsTutorialProfileOpen(false);
        setNotomeeTutorialStep(null);
      }
      let resolvedRect: DOMRect | null =
        originRect && originRect.width > 0 && originRect.height > 0 ? originRect : null;

      if (!resolvedRect && typeof document !== 'undefined') {
        const candidates = document.querySelectorAll('[data-brand-logo="true"]');
        for (const el of Array.from(candidates)) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            resolvedRect = rect;
            break;
          }
        }
      }

      setPortalOriginRect(resolvedRect);
      setIsEnteringNotomedia(true);
      return;
    }

    if (returnFadeTimerRef.current) window.clearTimeout(returnFadeTimerRef.current);
    if (returnFadeRafRef.current) window.cancelAnimationFrame(returnFadeRafRef.current);

    setIsTransitioningDimension(true);
    returnFadeTimerRef.current = window.setTimeout(() => {
      setActiveDimension('notomee');
      window.scrollTo({ top: 0, behavior: 'instant' });
      returnFadeRafRef.current = window.requestAnimationFrame(() => {
        setIsTransitioningDimension(false);
      });
    }, 200);
  };

  const handlePortalBeforeFadeOut = useCallback(() => {
    setNotomediaMountKey((prev) => prev + 1);
    setActiveDimension('notomedia');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handlePortalEnterComplete = useCallback(() => {
    setIsEnteringNotomedia(false);
    setPortalOriginRect(null);
  }, []);

  const closeToCenterWithFade = useCallback(() => {
    if (isClosingToCenter) return;
    if (toCenterFadeTimerRef.current) window.clearTimeout(toCenterFadeTimerRef.current);
    if (toCenterFadeRafRef.current) window.cancelAnimationFrame(toCenterFadeRafRef.current);

    setIsClosingToCenter(true);
    toCenterFadeTimerRef.current = window.setTimeout(() => {
      setIsToCenterOpen(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
      toCenterFadeRafRef.current = window.requestAnimationFrame(() => {
        setIsClosingToCenter(false);
      });
    }, 200);
  }, [isClosingToCenter]);

  const handleSaveNotomediaPostToNotes = (post: SocialPost) => {
    const parsed = parseNotomediaContent(post.content, post.postType);
    const plainBody = stripNotomediaHtmlToPlainText(parsed.bodyContent);
    const firstLine = plainBody
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean);
    const titleBase = firstLine
      ? firstLine.slice(0, 64) + (firstLine.length > 64 ? '...' : '')
      : parsed.poll
      ? parsed.poll.question.slice(0, 64)
      : `Postingan ${post.postType === 'photo' ? 'Foto' : 'Catatan'} oleh @${post.author.username}`;

    const sections: string[] = [];
    if (plainBody) {
      sections.push(plainBody);
    }
    if (parsed.moreText) {
      sections.push(parsed.moreText);
    }
    if (parsed.poll) {
      const pollLines = [
        `Polling: ${parsed.poll.question}`,
        ...parsed.poll.options.map((opt, idx) => `${idx + 1}. ${opt}`),
      ];
      sections.push(pollLines.join('\n'));
    }
    const photoList =
      post.mediaUrls && post.mediaUrls.length > 0
        ? post.mediaUrls
        : post.imageUrl
        ? [post.imageUrl]
        : [];
    if (photoList.length === 1) {
      sections.push(`Lampiran Foto Notomedia: ${photoList[0]}`);
    } else if (photoList.length > 1) {
      sections.push(
        `Lampiran Foto Notomedia (${photoList.length}):\n${photoList
          .map((u, idx) => `${idx + 1}. ${u}`)
          .join('\n')}`
      );
    }
    sections.push(
      `— Disimpan dari Notomedia (@${post.author.username} · ${post.author.displayName}${
        post.noteTag ? ` · #${post.noteTag}` : ''
      })`
    );

    void storage.addNote({
      title: titleBase,
      content: sections.join('\n\n'),
      category: 'personal',
      isPinned: false,
      footnotes: [],
    });
  };

  const currentLanguage: Language = 'id';

  // Auto-dismiss notice after 7 seconds
  useEffect(() => {
    if (auth.notice) {
      const timer = setTimeout(() => {
        auth.clearNotice();
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [auth.notice, auth.clearNotice]);

  // Reset local tutorial UI if user signs out or becomes Primary Admin
  useEffect(() => {
    if (!auth.user || auth.isPrimaryAdmin) {
      if (tutorialStartTimerRef.current) {
        window.clearTimeout(tutorialStartTimerRef.current);
        tutorialStartTimerRef.current = null;
      }
      setNotomeeTutorialStep(null);
      setIsTutorialProfileOpen(false);
    }
  }, [auth.user, auth.isPrimaryAdmin]);

  // Auto-trigger Stage 1 Tutorial on fresh login for regular users only (!isPrimaryAdmin)
  useEffect(() => {
    const canAutoStart =
      Boolean(auth.user?.id) &&
      !auth.loading &&
      !auth.checkingWhitelist &&
      isUserAuthorized &&
      !auth.isPrimaryAdmin &&
      !(maintenance.isMaintenance && !auth.isPrimaryAdmin);

    if (!canAutoStart || !auth.user?.id || launchedWithDeepLinkRef.current) return;

    const disabled = isTutorialPermanentlyDisabled(auth.user.id, auth.user.tutorialDisabled);
    const shouldStart = evaluateAndConsumeLoginTutorialTrigger({
      userId: auth.user.id,
      sessionToken: auth.sessionAccessToken,
      authEvent: auth.lastAuthEvent,
      disabled,
    });

    if (!shouldStart) return;

    if (tutorialStartTimerRef.current) {
      window.clearTimeout(tutorialStartTimerRef.current);
    }
    setActiveDimension('notomee');
    setIsSettingsOpen(false);
    setIsAdminOpen(false);
    setIsToCenterOpen(false);
    setIsEventInboxOpen(false);
    if (enabledModules.includes('notes')) {
      setActiveTab('notes');
    }
    setIsTutorialProfileOpen(false);
    tutorialStartTimerRef.current = window.setTimeout(() => {
      tutorialStartTimerRef.current = null;
      setNotomeeTutorialStep('1');
    }, 450);
  }, [
    auth.user?.id,
    auth.user?.tutorialDisabled,
    auth.loading,
    auth.checkingWhitelist,
    auth.sessionAccessToken,
    auth.lastAuthEvent,
    auth.isPrimaryAdmin,
    isUserAuthorized,
    maintenance.isMaintenance,
    enabledModules,
  ]);

  const handleNotomeeTutorialNext = useCallback(() => {
    setNotomeeTutorialStep((prev) => {
      if (prev === '1') return '2';
      if (prev === '2') return '3';
      if (prev === '3') {
        setIsTutorialProfileOpen(false);
        return '4a';
      }
      if (prev === '4a') {
        setIsTutorialProfileOpen(true);
        return '4b';
      }
      if (prev === '4b') {
        setIsTutorialProfileOpen(false);
        return '5';
      }
      if (prev === '5') {
        if (auth.user?.id) {
          markTutorialPortalDone(auth.user.id, 'notomee');
        }
        setIsTutorialProfileOpen(false);
        return null;
      }
      return null;
    });
  }, [auth.user?.id]);

  const handleNotomeeTutorialSkip = useCallback(() => {
    if (auth.user?.id) {
      markTutorialPortalDone(auth.user.id, 'notomee');
    }
    setIsTutorialProfileOpen(false);
    setNotomeeTutorialStep(null);
  }, [auth.user?.id]);

  const handleDisableTutorialForever = useCallback(() => {
    if (tutorialStartTimerRef.current) {
      window.clearTimeout(tutorialStartTimerRef.current);
      tutorialStartTimerRef.current = null;
    }
    void auth.setTutorialDisabled(true);
    if (auth.user?.id) {
      markTutorialPortalDone(auth.user.id, 'notomee');
      markTutorialPortalDone(auth.user.id, 'notomedia');
    }
    setIsTutorialProfileOpen(false);
    setNotomeeTutorialStep(null);
    storage.showCloudToast(
      'success',
      'Tutorial interaktif dinonaktifkan. Anda dapat memutarnya kembali di Pengaturan.'
    );
  }, [auth, storage]);

  const handleTutorialProfileOpenChange = useCallback(
    (open: boolean) => {
      if (notomeeTutorialStep === '4a') {
        if (open) {
          setIsTutorialProfileOpen(true);
          setNotomeeTutorialStep('4b');
        } else {
          setIsTutorialProfileOpen(false);
        }
        return;
      }
      if (notomeeTutorialStep === '4b') {
        // Keep dropdown bright & open until user clicks Lanjut / Lewati / Jangan tampilkan lagi
        setIsTutorialProfileOpen(true);
      }
    },
    [notomeeTutorialStep]
  );

  const handleReplayTutorial = useCallback(() => {
    if (!auth.user?.id || auth.isPrimaryAdmin) return;
    if (tutorialStartTimerRef.current) {
      window.clearTimeout(tutorialStartTimerRef.current);
    }
    void auth.setTutorialDisabled(false);
    resetTutorialSessionProgress(auth.user.id);
    if (!enabledModules.includes('notes')) {
      storage.updatePreferences({ enabledModules: ['notes', ...enabledModules] });
    }
    setIsSettingsOpen(false);
    setIsAdminOpen(false);
    setIsToCenterOpen(false);
    setIsEventInboxOpen(false);
    setActiveDimension('notomee');
    setActiveTab('notes');
    setTabNavSeq((prev) => prev + 1);
    setIsTutorialProfileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    tutorialStartTimerRef.current = window.setTimeout(() => {
      tutorialStartTimerRef.current = null;
      setNotomeeTutorialStep('1');
    }, 180);
  }, [auth, enabledModules, storage]);

  // If user is logged in but not authorized, OR was immediately signed out due to revoked/uninvited status
  if (
    auth.accessDeniedInfo ||
    (auth.user && auth.isWhitelisted === false && !auth.isPrimaryAdmin)
  ) {
    return (
      <AccessDeniedView
        user={auth.user}
        deniedEmail={auth.accessDeniedInfo?.email || auth.user?.email}
        reason={auth.accessDeniedInfo?.reason || 'not_invited'}
        message={auth.accessDeniedInfo?.message}
        onSignOut={auth.signOut}
        theme={storage.preferences.theme}
        onToggleTheme={storage.toggleTheme}
      />
    );
  }

  // If user is not authenticated, render Google Invite-Only Login Screen
  if (!auth.user) {
    return (
      <AuthView
        onSignInWithGoogle={auth.signInWithGoogle}
        isSupabaseConfigured={auth.isSupabaseConfigured}
        theme={storage.preferences.theme}
        onToggleTheme={storage.toggleTheme}
        error={auth.error}
        notice={auth.notice}
        onClearNotice={auth.clearNotice}
      />
    );
  }

  // If checking whitelist status on initial cold load
  if (auth.checkingWhitelist) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF7F2] text-[#2D2823] dark:bg-[#161311] dark:text-[#EAE3DA]">
        <div className="mb-4">
          <BrandLogo size="lg" animatePulse />
        </div>
        <p className="text-sm font-mono text-[#8F8275]">
          Memeriksa otorisasi akses whitelist...
        </p>
      </div>
    );
  }

  // If system maintenance mode is active AND user is NOT primary admin, hold on Maintenance screen
  if (maintenance.isMaintenance && !auth.isPrimaryAdmin) {
    return (
      <MaintenanceView
        user={auth.user}
        reason={maintenance.reason}
        activatedAt={maintenance.activatedAt}
        onSignOut={auth.signOut}
        theme={storage.preferences.theme}
        onToggleTheme={storage.toggleTheme}
      />
    );
  }

  const tNav = translations.id.nav;
  const firstActiveTab = MODULE_TO_TAB[enabledModules[0] || 'notes'];

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#FAF7F2] text-[#2D2823] dark:bg-[#161311] dark:text-[#EAE3DA] transition-opacity duration-200 motion-reduce:transition-none ${
        isTransitioningDimension || isClosingToCenter ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {activeDimension === 'notomee' && storage.preferences.theme === 'christmas' && (
        <ChristmasSnowEffect />
      )}

      {/* Primary Admin Active Maintenance Indicator Banner */}
      {maintenance.isMaintenance && auth.isPrimaryAdmin && (
        <div className="bg-rose-600 dark:bg-rose-950 text-white px-4 py-2 text-sm font-semibold flex items-center justify-between gap-3 border-b border-rose-700 dark:border-rose-800 sticky top-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#FFFDF9] dark:bg-[#EDE3D8] animate-pulse shrink-0" />
            <span className="truncate">
              Mode Pemeliharaan Aktif — Pengguna umum tertahan di layar maintenance. Anda memiliki akses penuh sebagai Primary Admin.
            </span>
          </div>
          <button
            type="button"
            onClick={() => maintenance.setMaintenanceMode(false, '', auth.user?.email)}
            className="px-3 py-1 rounded-[2px] bg-[#FFFDF9] dark:bg-[#261A13] text-rose-700 dark:text-[#EDE3D8] text-sm font-bold hover:bg-rose-50 dark:hover:bg-rose-900/50 transition-colors shrink-0 cursor-pointer border border-rose-200 dark:border-rose-800"
          >
            Buka Akses Normal
          </button>
        </div>
      )}

      {activeDimension === 'notomedia' ? (
        <NotomediaPortalView
          key={notomediaMountKey}
          user={auth.user}
          appTheme={storage.preferences.theme}
          onReturnToNotomee={() => switchDimension('notomee')}
          onSavePostToNotes={handleSaveNotomediaPostToNotes}
          tutorialDisabled={isTutorialPermanentlyDisabled(
            auth.user?.id,
            auth.user?.tutorialDisabled
          )}
          onDisableTutorialForever={handleDisableTutorialForever}
        />
      ) : isToCenterOpen ? (
        <ToCenterView
          user={auth.user}
          isPrimaryAdmin={auth.isPrimaryAdmin}
          theme={storage.preferences.theme}
          onToggleTheme={storage.toggleTheme}
          onBackToNotomee={closeToCenterWithFade}
          onOpenSettings={() => {
            setIsToCenterOpen(false);
            setIsAdminOpen(false);
            setIsSettingsOpen(true);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
          onOpenAdminPanel={() => {
            setIsToCenterOpen(false);
            setIsSettingsOpen(false);
            setIsAdminOpen(true);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
          onOpenEventInbox={() => setIsEventInboxOpen(true)}
          unreadEventCount={calendarReminders.unreadCount}
          onSignOut={auth.signOut}
          appLogs={toCenter.appLogs}
          logsLoading={toCenter.logsLoading}
          onRefreshLogs={toCenter.fetchAppLogs}
          onAddLog={toCenter.addAppLog}
          onUpdateLog={toCenter.updateAppLog}
          onDeleteLog={toCenter.deleteAppLog}
          feedbackItems={toCenter.feedbackItems}
          onRefreshFeedback={toCenter.fetchFeedback}
          onSubmitFeedback={toCenter.submitFeedback}
        />
      ) : (
        /* Responsive Shell: Left Collapsible Sidebar (Tablet/Desktop) + Mobile Bottom Nav */
        <Navigation
          activeTab={activeTab}
          onTabChange={handleTabSelect}
          activeOverlay={isAdminOpen ? 'admin' : isSettingsOpen ? 'settings' : null}
          enabledModules={enabledModules}
          theme={storage.preferences.theme}
          onToggleTheme={storage.toggleTheme}
          onSetTheme={storage.setTheme}
          onOpenSettings={() => {
            setIsAdminOpen(false);
            setIsSettingsOpen(true);
          }}
          onOpenAdminPanel={() => {
            setIsSettingsOpen(false);
            setIsAdminOpen(true);
          }}
          onOpenToCenter={() => {
            setIsAdminOpen(false);
            setIsSettingsOpen(false);
            setIsToCenterOpen(true);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
          onOpenEventInbox={() => setIsEventInboxOpen(true)}
          unreadEventCount={calendarReminders.unreadCount}
          isPrimaryAdmin={auth.isPrimaryAdmin}
          language={currentLanguage}
          user={auth.user}
          onSignOut={auth.signOut}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setManualSidebarCollapsed(!isSidebarCollapsed)}
          onBrandClick={(rect) => switchDimension('notomedia', rect)}
          homeTab={firstActiveTab}
          isProfileMenuOpen={
            notomeeTutorialStep === '4a' || notomeeTutorialStep === '4b'
              ? isTutorialProfileOpen
              : undefined
          }
          onProfileMenuOpenChange={
            notomeeTutorialStep === '4a' || notomeeTutorialStep === '4b'
              ? handleTutorialProfileOpenChange
              : undefined
          }
          disableProfileAutoClose={
            notomeeTutorialStep === '4a' || notomeeTutorialStep === '4b'
          }
        >
        {/* Main Content Area - Centered max-w-7xl container */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-28 sm:pb-32 md:pb-12 min-w-0">
          {/* Verification / Auth Alert Banner */}
          {auth.notice && (
            <div
              className={`mb-6 p-4 rounded-[2px] border flex items-center justify-between gap-3 transition-all ${
                auth.notice.type === 'success'
                  ? 'bg-[#5B7A58]/15 border-[#5B7A58]/40 text-[#2D2823] dark:text-[#EAE3DA]'
                  : auth.notice.type === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-900/60 text-amber-800 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-3">
                {auth.notice.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-[#5B7A58] shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <span className="text-sm font-medium leading-relaxed">
                  {auth.notice.message}
                </span>
              </div>
              <button
                type="button"
                onClick={auth.clearNotice}
                className="p-1.5 rounded-[2px] text-[#8F8275] hover:text-[#2D2823] dark:hover:text-[#EAE3DA] cursor-pointer"
                title="Tutup pemberitahuan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {isAdminOpen ? (
            <AdminDashboardView
              onBack={() => setIsAdminOpen(false)}
              previousTabName={TAB_LABELS_ID[activeTab]}
              invitedUsers={auth.invitedUsers}
              onAddUser={auth.addInvitedUser}
              onUpdateStatus={auth.updateInvitedUserStatus}
              onDeleteUser={auth.deleteInvitedUser}
              onRefresh={auth.fetchInvitedUsers}
              language={currentLanguage}
              isMaintenance={maintenance.isMaintenance}
              maintenanceReason={maintenance.reason}
              onToggleMaintenance={(enabled, reason) =>
                maintenance.setMaintenanceMode(enabled, reason, auth.user?.email)
              }
              adminEmail={auth.user?.email}
              feedbackItems={toCenter.feedbackItems}
              feedbackLoading={toCenter.feedbackLoading}
              onRefreshFeedback={toCenter.fetchFeedback}
              onUpdateFeedbackStatus={toCenter.updateFeedbackStatus}
              onDeleteFeedback={toCenter.deleteFeedback}
            />
          ) : isSettingsOpen ? (
            <SettingsView
              onBack={() => setIsSettingsOpen(false)}
              previousTabName={TAB_LABELS_ID[activeTab]}
              preferences={storage.preferences}
              onUpdatePreferences={storage.updatePreferences}
              onExportData={storage.exportAllData}
              onImportData={storage.importAllData}
              onClearAllData={storage.clearAllData}
              isPrimaryAdmin={auth.isPrimaryAdmin}
              onReplayTutorial={handleReplayTutorial}
            />
          ) : (
            <React.Fragment key={`${activeTab}-${tabNavSeq}`}>
              {activeTab === 'media' && enabledModules.includes('media') && (
                <MediaView
                  mediaItems={storage.mediaItems}
                  onAddItem={storage.addMediaItem}
                  onUpdateItem={storage.updateMediaItem}
                  onDeleteItem={storage.deleteMediaItem}
                  onIncrementEpisode={storage.incrementEpisode}
                  onDecrementEpisode={storage.decrementEpisode}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'nutrition' && enabledModules.includes('nutrition') && (
                <NutritionView
                  logs={storage.nutritionLogs}
                  getLogForDate={storage.getLogForDate}
                  onAddMeal={storage.addMealToDate}
                  onUpdateMeal={storage.updateMealInDate}
                  onDeleteMeal={storage.deleteMealFromDate}
                  onUpdateWeight={storage.updateWeightForDate}
                  onUpdateWater={storage.updateWaterForDate}
                  calorieGoal={storage.preferences.defaultCalorieGoal}
                  sugarLimit={storage.preferences.defaultSugarLimit}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'pets' && enabledModules.includes('pet') && (
                <PetView
                  pets={storage.pets}
                  medicalRecords={storage.medicalRecords}
                  medications={storage.medications}
                  onAddPet={storage.addPet}
                  onUpdatePet={storage.updatePet}
                  onDeletePet={storage.deletePet}
                  onAddMedicalRecord={storage.addMedicalRecord}
                  onUpdateMedicalRecord={storage.updateMedicalRecord}
                  onDeleteMedicalRecord={storage.deleteMedicalRecord}
                  onAddMedication={storage.addMedication}
                  onUpdateMedication={storage.updateMedication}
                  onDeleteMedication={storage.deleteMedication}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'calendar' && enabledModules.includes('calendar') && (
                <MasterCalendarView
                  customEvents={storage.calendarEvents}
                  mediaItems={storage.mediaItems}
                  nutritionLogs={storage.nutritionLogs}
                  medicalRecords={storage.medicalRecords}
                  pets={storage.pets}
                  onAddEvent={storage.addCalendarEvent}
                  onUpdateEvent={storage.updateCalendarEvent}
                  onDeleteEvent={storage.deleteCalendarEvent}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'notes' && enabledModules.includes('notes') && (
                <NotesView
                  notes={storage.notes}
                  onAddNote={storage.addNote}
                  onUpdateNote={storage.updateNote}
                  onDeleteNote={storage.deleteNote}
                  onTogglePin={storage.togglePinNote}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'dreams' && enabledModules.includes('dream') && (
                <DreamCatcherView
                  dreams={storage.dreamLogs}
                  onAddDream={storage.addDreamLog}
                  onUpdateDream={storage.updateDreamLog}
                  onDeleteDream={storage.deleteDreamLog}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'music' && enabledModules.includes('music') && (
                <MusicVaultView
                  tracks={storage.musicTracks}
                  onAddTrack={storage.addMusicTrack}
                  onUpdateTrack={storage.updateMusicTrack}
                  onDeleteTrack={storage.deleteMusicTrack}
                  onTogglePin={storage.togglePinMusicTrack}
                  onImportBatch={storage.importMusicTracksBatch}
                  language={currentLanguage}
                />
              )}

              {activeTab === 'sports' && enabledModules.includes('sport') && (
                <SportTrackerView
                  activities={storage.sportActivities}
                  nutritionLogs={storage.nutritionLogs}
                  theme={storage.preferences.theme}
                  onAddActivity={storage.addSportActivity}
                  onUpdateActivity={storage.updateSportActivity}
                  onDeleteActivity={storage.deleteSportActivity}
                />
              )}
            </React.Fragment>
          )}
        </main>

        {/* Quiet Footer - Hidden on mobile screens */}
        <footer className="hidden md:block border-t border-[#E5DDD2] dark:border-[#2D2722] py-6 mt-auto text-sm text-[#8F8275] dark:text-[#7A7067]">
          <div className="max-w-7xl mx-auto px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#2D2823] dark:text-[#EAE3DA]">Notome</span>
              <span>·</span>
              <span>
                Ruang Pribadi Catatan, Kalender, Hiburan, Nutrisi, Hewan, Mimpi, Musik & Olahraga
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {enabledModules.includes('media') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('media')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.media}
                </button>
              )}
              {enabledModules.includes('nutrition') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('nutrition')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.nutrition}
                </button>
              )}
              {enabledModules.includes('pet') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('pets')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.pets}
                </button>
              )}
              {enabledModules.includes('calendar') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('calendar')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.calendar}
                </button>
              )}
              {enabledModules.includes('notes') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('notes')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.notes}
                </button>
              )}
              {enabledModules.includes('dream') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('dreams')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.dreams}
                </button>
              )}
              {enabledModules.includes('music') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('music')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.music}
                </button>
              )}
              {enabledModules.includes('sport') && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('sports')}
                  className="hover:text-[#2D2823] dark:hover:text-[#EAE3DA] transition-colors cursor-pointer"
                >
                  {tNav.sports}
                </button>
              )}
            </div>
          </div>
        </footer>
      </Navigation>
      )}

      {/* Calendar Event Inbox & Screen Push Notification Modal */}
      <EventInboxModal
        isOpen={isEventInboxOpen}
        onClose={() => setIsEventInboxOpen(false)}
        userId={auth.user?.provider === 'guest' ? null : auth.user?.id}
        inboxItems={calendarReminders.inboxItems}
        unreadCount={calendarReminders.unreadCount}
        onSyncPermission={calendarReminders.syncPermission}
        onSelectItem={(item) => {
          calendarReminders.markAsRead(item.id);
          setIsEventInboxOpen(false);
          setActiveDimension('notomee');
          setIsToCenterOpen(false);
          handleTabSelect('calendar');
        }}
        onMarkAllAsRead={calendarReminders.markAllAsRead}
        onClearAll={calendarReminders.clearAll}
      />

      {/* Global Cloud Save / Error Status Toast */}
      {storage.cloudToast && (
        <div
          role={storage.cloudToast.type === 'error' ? 'alert' : 'status'}
          className={`fixed top-4 right-4 sm:top-6 sm:right-6 z-[120] max-w-[calc(100vw-2rem)] sm:max-w-md px-4 py-3 rounded-[2px] border shadow-lg flex items-start gap-2.5 text-sm font-medium animate-in fade-in duration-150 ${
            storage.cloudToast.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100'
              : 'bg-[#FFFDF9] dark:bg-[#1C1815] border-[#5B7A58] text-[#2D2823] dark:text-[#EAE3DA]'
          }`}
        >
          {storage.cloudToast.type === 'success' ? (
            <CheckCircle2 className="w-4.5 h-4.5 text-[#5B7A58] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-snug">{storage.cloudToast.message}</p>
            {storage.cloudToast.detail && (
              <p className="mt-1 text-xs font-mono break-words text-rose-700 dark:text-rose-300 leading-relaxed">
                {storage.cloudToast.detail}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={storage.dismissCloudToast}
            aria-label="Tutup notifikasi status cloud"
            className="p-1 -mr-1 rounded-[2px] opacity-70 hover:opacity-100 transition-opacity cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      <PortalTransitionOverlay
        isOpen={isEnteringNotomedia}
        originRect={portalOriginRect}
        onBeforeFadeOut={handlePortalBeforeFadeOut}
        onComplete={handlePortalEnterComplete}
      />

      <SpotlightTutorialOverlay
        isOpen={
          activeDimension === 'notomee' &&
          notomeeTutorialStep !== null &&
          !auth.isPrimaryAdmin &&
          !isSettingsOpen &&
          !isAdminOpen &&
          !isToCenterOpen &&
          !isEventInboxOpen &&
          !isEnteringNotomedia
        }
        step={notomeeTutorialStep ? NOTOMEE_TUTORIAL_STEPS[notomeeTutorialStep] : null}
        themeVariant={storage.preferences.theme as TutorialThemeVariant}
        onNext={handleNotomeeTutorialNext}
        onSkip={handleNotomeeTutorialSkip}
        onDisableForever={handleDisableTutorialForever}
      />
    </div>
  );
}
