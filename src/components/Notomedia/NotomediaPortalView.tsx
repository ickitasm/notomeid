/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  Feather,
  Search,
  Home,
  Inbox,
  User as UserIcon,
  RefreshCw,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  Bell,
  ArrowLeft,
  Clock,
  Shield,
  Heart,
  MessageSquare,
  AtSign,
  UserPlus,
  CheckCheck,
  Gamepad2,
} from 'lucide-react';
import { AppUser, checkIsAdmin } from '../../hooks/useAuth';
import {
  AchievementBadgeId,
  NotomediaInboxItem,
  NotomediaNotification,
  SocialModerationStatus,
  SocialNoteTag,
  SocialMusicTrack,
  SocialPost,
  SocialPostType,
  SocialProfile,
  ThemeMode,
} from '../../types';
import { BrandLogo } from '../Brand/BrandLogo';
import {
  formatRelativeTimeId,
  parseReplyMarker,
  useNotomedia,
} from '../../hooks/useNotomedia';
import { useNotoplay } from '../../hooks/useNotoplay';
import { isSafeImageUrl } from '../../lib/imageCompression';
import {
  formatQuotaInfoToastMessage,
  formatQuotaLimitToastMessage,
  getDefaultAchievementMetrics,
} from '../../lib/notomediaAchievements';
import { parseNotomediaContent } from '../../lib/notomediaContent';
import { notomediaAudioManager } from '../../lib/notomediaAudioManager';
import { PostCard } from './PostCard';
import { PostComposerView } from './PostComposerView';
import { SocialProfileSubView, SocialProfileView } from './SocialProfileView';
import { NotomediaInboxView } from './NotomediaInboxView';
import { CommentBottomSheetModal } from './CommentBottomSheetModal';
import { NotomediaAdminQuotaView } from './NotomediaAdminQuotaView';
import { NotomediaModerationView } from './NotomediaModerationView';
import { NotoplayView } from './NotoplayView';
import {
  SpotlightTutorialOverlay,
  SpotlightTutorialStep,
} from '../Common/SpotlightTutorialOverlay';
import {
  isTutorialPermanentlyDisabled,
  isTutorialPortalDone,
  markTutorialPortalDone,
  persistTutorialDisabledLocal,
} from '../../lib/tutorialStorage';

type NotomediaTutorialStepNum = 1 | 2 | 3 | 4;

const NOTOMEDIA_TUTORIAL_STEPS: Record<NotomediaTutorialStepNum, SpotlightTutorialStep> = {
  1: {
    id: 'notomedia-1',
    targetId: 'notomedia-nav-feed',
    stepNumberLabel: '1/4',
    title: 'Feed Notomedia',
    description:
      'Jelajahi Carousel foto, video YouTube (filter YOUTUBE), catatan berwarna, lagu eksternal, mention @username, dan polling. Ketuk + untuk membuat kiriman baru.',
    padding: 6,
    borderRadius: 6,
  },
  2: {
    id: 'notomedia-2',
    targetId: 'notomedia-nav-inbox',
    stepNumberLabel: '2/4',
    title: 'Inbox Sosial & Notifikasi',
    description:
      'Pantau komentar, balasan, mention @username, dan suka (like) terbaru di Inbox atau lonceng notifikasi, termasuk notifikasi layar Web Push bila diaktifkan.',
    padding: 6,
    borderRadius: 6,
  },
  3: {
    id: 'notomedia-3',
    targetId: 'notomedia-nav-profile',
    stepNumberLabel: '3/4',
    title: 'Profil & Pencapaian',
    description:
      'Kelola biodata, @username, foto profil, emblem lencana yang dipasang, serta progres 10 Achievement Anda. Gunakan tombol bulat Kembali di pojok kanan bawah saat membuka sub-halaman.',
    padding: 6,
    borderRadius: 6,
  },
  4: {
    id: 'notomedia-4',
    targetId: 'notomedia-nav-notoplay',
    stepNumberLabel: '4/4',
    title: 'Notoplay · Mini-Game & Gachapon',
    description:
      'Mainkan mini-game harian Wordie, Memory Cards, dan Quick Math untuk mengumpulkan Play Coins (PC), lalu putar Gachapon guna mengoleksi kosmetik profil dan Virtual Pet.',
    isLastStep: true,
    padding: 6,
    borderRadius: 6,
  },
};

interface NotomediaPortalViewProps {
  user: AppUser | null;
  appTheme?: ThemeMode;
  onReturnToNotomee: () => void;
  onSavePostToNotes: (post: SocialPost) => void;
  tutorialDisabled?: boolean;
  onDisableTutorialForever?: () => void;
}

interface PortalToast {
  id: number;
  type: 'success' | 'error' | 'inbox' | 'info';
  message: string;
  subtitle?: string;
  actionTab?: 'inbox';
}

const EDITORIAL_TAGS: SocialNoteTag[] = ['Catatan', 'Kutipan', 'Momen', 'Ulasan'];
const NOTOMEDIA_THEME_KEY = 'notomedia_theme_v1';

function readInitialNotomediaDark(): boolean {
  try {
    return localStorage.getItem(NOTOMEDIA_THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}

function formatInboxSummaryToast(items: NotomediaInboxItem[]): {
  message: string;
  subtitle: string;
} {
  let comments = 0;
  let replies = 0;
  let likes = 0;
  let adminNotices = 0;

  items.forEach((item) => {
    if (item.kind === 'social_comment') comments += 1;
    else if (item.kind === 'social_reply') replies += 1;
    else if (item.kind === 'social_like') likes += 1;
    else if (
      item.kind === 'admin_quota_updated' ||
      item.kind === 'moderation_warning' ||
      item.kind === 'moderation_deleted'
    ) {
      adminNotices += 1;
    }
  });

  const parts: string[] = [];
  if (comments > 0) parts.push(`${comments} komentar`);
  if (replies > 0) parts.push(`${replies} balasan`);
  if (likes > 0) parts.push(`${likes} apresiasi`);
  if (adminNotices > 0) parts.push(`${adminNotices} info admin`);

  const message =
    parts.length > 0
      ? `${parts.join(', ')} baru di Inbox`
      : `${items.length} pemberitahuan baru di Inbox`;

  return {
    message,
    subtitle: 'Ketuk untuk buka Inbox',
  };
}

export const NotomediaPortalView: React.FC<NotomediaPortalViewProps> = ({
  user,
  appTheme = 'light',
  onReturnToNotomee,
  onSavePostToNotes,
  tutorialDisabled,
  onDisableTutorialForever,
}) => {
  const notomedia = useNotomedia(user, true);
  const isPrimaryAdmin = checkIsAdmin(user?.email);
  const notoplay = useNotoplay(user, isPrimaryAdmin, {
    onRefreshProfiles: notomedia.refreshAllProfiles,
  });

  const [portalTab, setPortalTab] = useState<'feed' | 'inbox' | 'notoplay' | 'profile' | 'admin'>('feed');
  const [notoplaySplashPhase, setNotoplaySplashPhase] = useState<'idle' | 'solid' | 'fading'>('idle');
  const notoplaySplashTimersRef = useRef<number[]>([]);
  const [profileSubView, setProfileSubView] = useState<SocialProfileSubView>('overview');
  const [selectedProfilePostId, setSelectedProfilePostId] = useState<string | null>(null);
  const [selectedBadgeId, setSelectedBadgeId] = useState<AchievementBadgeId | null>(null);
  const [isDark, setIsDark] = useState<boolean>(readInitialNotomediaDark);
  const [composerOpen, setComposerOpen] = useState(false);
  const [moderatingPost, setModeratingPost] = useState<SocialPost | null>(null);
  const [notomediaTutorialStep, setNotomediaTutorialStep] =
    useState<NotomediaTutorialStepNum | null>(null);

  // Active post whose Instagram-style Comment Bottom Sheet is open
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);

  // Member profile drill-down when clicking another member's name/avatar
  const [viewedProfile, setViewedProfile] = useState<SocialProfile | null>(null);
  const [viewedPosts, setViewedPosts] = useState<SocialPost[]>([]);
  const [loadingMemberProfile, setLoadingMemberProfile] = useState(false);

  // Jump-to-post highlight when navigating from Inbox
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  // Top-right floating toast state
  const [toast, setToast] = useState<PortalToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const notifiedInboxIdsRef = useRef<Set<string>>(new Set());
  const lastFocusSyncRef = useRef<number>(0);

  // Header Notification Bell popover state
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notifPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notificationsOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (notifPanelRef.current && !notifPanelRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notificationsOpen]);

  const handleToggleNotomediaTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(NOTOMEDIA_THEME_KEY, next ? 'dark' : 'light');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const showToast = useCallback(
    (
      type: PortalToast['type'],
      message: string,
      options?: { subtitle?: string; actionTab?: 'inbox'; durationMs?: number }
    ) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const nextToast: PortalToast = {
        id: Date.now(),
        type,
        message,
        subtitle: options?.subtitle,
        actionTab: options?.actionTab,
      };
      setToast(nextToast);

      const duration = options?.durationMs ?? (type === 'inbox' ? 4800 : 3200);
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === nextToast.id ? null : prev));
      }, duration);
    },
    []
  );

  // Seed session-toasted Inbox IDs when user changes
  useEffect(() => {
    notifiedInboxIdsRef.current = new Set();
    if (!user?.id) return;
    try {
      const raw = sessionStorage.getItem(`notomedia_inbox_toasted_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((id) => {
            if (typeof id === 'string') notifiedInboxIdsRef.current.add(id);
          });
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [user?.id]);

  // Detect newly arrived unread social notifications in Inbox & surface clickable top-right toast
  useEffect(() => {
    if (!user?.id || notomedia.loadingInbox) return;

    const unreadSocial = notomedia.inboxItems.filter(
      (item) => !item.isRead && item.category === 'activity'
    );
    if (unreadSocial.length === 0) return;

    const freshItems = unreadSocial.filter((item) => !notifiedInboxIdsRef.current.has(item.id));
    if (freshItems.length === 0) return;

    freshItems.forEach((item) => notifiedInboxIdsRef.current.add(item.id));
    try {
      const serialized = JSON.stringify(Array.from(notifiedInboxIdsRef.current).slice(-300));
      sessionStorage.setItem(`notomedia_inbox_toasted_${user.id}`, serialized);
    } catch {
      // ignore storage errors
    }

    // Avoid firing toast if user is already reading Inbox tab
    if (portalTab === 'inbox') return;

    const summary = formatInboxSummaryToast(freshItems);
    showToast('inbox', summary.message, {
      subtitle: summary.subtitle,
      actionTab: 'inbox',
      durationMs: 4800,
    });
  }, [notomedia.inboxItems, notomedia.loadingInbox, portalTab, showToast, user?.id]);

  // Refresh Inbox silently when browser tab regains focus (throttled to >= 20s)
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 20000) return;
      lastFocusSyncRef.current = now;
      void notomedia.refreshInbox();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [notomedia]);

  const clearNotoplaySplashTimers = useCallback(() => {
    notoplaySplashTimersRef.current.forEach((id) => window.clearTimeout(id));
    notoplaySplashTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      clearNotoplaySplashTimers();
    };
  }, [clearNotoplaySplashTimers]);

  // Auto-trigger Stage 2 Notomedia Spotlight Tutorial (1600ms after entry) for regular users
  const effectiveTutorialDisabled =
    tutorialDisabled ?? isTutorialPermanentlyDisabled(user?.id, user?.tutorialDisabled);

  useEffect(() => {
    if (!user?.id || isPrimaryAdmin || effectiveTutorialDisabled) {
      setNotomediaTutorialStep(null);
      return;
    }
    if (isTutorialPortalDone(user.id, 'notomedia')) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (isTutorialPortalDone(user.id, 'notomedia')) return;
      setComposerOpen(false);
      setModeratingPost(null);
      setActiveCommentPostId(null);
      setViewedProfile(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setSelectedBadgeId(null);
      setPortalTab('feed');
      window.scrollTo({ top: 0, behavior: 'instant' });
      setNotomediaTutorialStep(1);
    }, 1600);

    return () => window.clearTimeout(timer);
  }, [user?.id, isPrimaryAdmin, effectiveTutorialDisabled]);

  const handleSelectAuthor = useCallback(
    async (targetUserId: string) => {
      setComposerOpen(false);
      setModeratingPost(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setSelectedBadgeId(null);
      if (user && targetUserId === user.id) {
        setViewedProfile(null);
        setPortalTab('profile');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      setPortalTab('profile');
      setLoadingMemberProfile(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const res = await notomedia.fetchMemberProfileAndPosts(targetUserId);
        setViewedProfile(res.profile);
        setViewedPosts(res.posts);
      } finally {
        setLoadingMemberProfile(false);
      }
    },
    [notomedia, user]
  );

  // Clicking Feed tab switches to Feed immediately (no exit transition), or refreshes when already on Feed
  const handleFeedTabClick = useCallback(() => {
    const alreadyOnFeed =
      !composerOpen &&
      !moderatingPost &&
      portalTab === 'feed' &&
      !viewedProfile;
    clearNotoplaySplashTimers();
    setNotoplaySplashPhase('idle');
    setComposerOpen(false);
    setModeratingPost(null);
    setViewedProfile(null);
    setProfileSubView('overview');
    setSelectedProfilePostId(null);
    setSelectedBadgeId(null);
    setPortalTab('feed');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (alreadyOnFeed) {
      void notomedia.refreshFeed();
    }
  }, [clearNotoplaySplashTimers, composerOpen, moderatingPost, notomedia, portalTab, viewedProfile]);

  const handleInboxTabClick = useCallback(() => {
    clearNotoplaySplashTimers();
    setNotoplaySplashPhase('idle');
    setComposerOpen(false);
    setModeratingPost(null);
    setViewedProfile(null);
    setProfileSubView('overview');
    setSelectedProfilePostId(null);
    setSelectedBadgeId(null);
    setPortalTab('inbox');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void notomedia.refreshInbox();
  }, [clearNotoplaySplashTimers, notomedia]);

  const handleNotoplayTabClick = useCallback(() => {
    const alreadyOnNotoplay = !composerOpen && !moderatingPost && portalTab === 'notoplay';
    setComposerOpen(false);
    setModeratingPost(null);
    setViewedProfile(null);
    setProfileSubView('overview');
    setSelectedProfilePostId(null);
    setSelectedBadgeId(null);

    if (!alreadyOnNotoplay) {
      clearNotoplaySplashTimers();
      setNotoplaySplashPhase('solid');
      setPortalTab('notoplay');
      window.scrollTo({ top: 0, behavior: 'instant' });
      const fadeTimer = window.setTimeout(() => {
        setNotoplaySplashPhase('fading');
      }, 520);
      const endTimer = window.setTimeout(() => {
        setNotoplaySplashPhase('idle');
      }, 700);
      notoplaySplashTimersRef.current = [fadeTimer, endTimer];
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    void notoplay.refreshNotoplay();
  }, [clearNotoplaySplashTimers, composerOpen, moderatingPost, notoplay, portalTab]);

  // Clicking Profil Saya returns to own profile overview, or refreshes + scrolls top when already there
  const handleProfileTabClick = useCallback(() => {
    const alreadyOnOwnProfileOverview =
      !composerOpen &&
      !moderatingPost &&
      portalTab === 'profile' &&
      !viewedProfile &&
      profileSubView === 'overview' &&
      !selectedProfilePostId;
    clearNotoplaySplashTimers();
    setNotoplaySplashPhase('idle');
    setComposerOpen(false);
    setModeratingPost(null);
    setViewedProfile(null);
    setProfileSubView('overview');
    setSelectedProfilePostId(null);
    setSelectedBadgeId(null);
    setPortalTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (alreadyOnOwnProfileOverview) {
      void notomedia.refreshMyProfile();
    }
  }, [
    clearNotoplaySplashTimers,
    composerOpen,
    moderatingPost,
    notomedia,
    portalTab,
    profileSubView,
    selectedProfilePostId,
    viewedProfile,
  ]);

  const handleAdminTabClick = useCallback(() => {
    if (!isPrimaryAdmin) return;
    clearNotoplaySplashTimers();
    setNotoplaySplashPhase('idle');
    setComposerOpen(false);
    setModeratingPost(null);
    setViewedProfile(null);
    setProfileSubView('overview');
    setSelectedProfilePostId(null);
    setSelectedBadgeId(null);
    setPortalTab('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [clearNotoplaySplashTimers, isPrimaryAdmin]);

  const handleNotomediaTutorialNext = useCallback(() => {
    setNotomediaTutorialStep((prev) => {
      if (prev === 1) {
        handleInboxTabClick();
        return 2;
      }
      if (prev === 2) {
        handleProfileTabClick();
        return 3;
      }
      if (prev === 3) {
        return 4;
      }
      if (prev === 4) {
        if (user?.id) {
          markTutorialPortalDone(user.id, 'notomedia');
        }
        return null;
      }
      return null;
    });
  }, [handleInboxTabClick, handleProfileTabClick, user?.id]);

  const handleNotomediaTutorialSkip = useCallback(() => {
    if (user?.id) {
      markTutorialPortalDone(user.id, 'notomedia');
    }
    setNotomediaTutorialStep(null);
  }, [user?.id]);

  const handleNotomediaDisableForever = useCallback(() => {
    if (user?.id) {
      markTutorialPortalDone(user.id, 'notomedia');
      persistTutorialDisabledLocal(user.id, true);
    }
    setNotomediaTutorialStep(null);
    if (onDisableTutorialForever) {
      onDisableTutorialForever();
    } else {
      showToast('success', 'Tutorial interaktif dinonaktifkan permanen.');
    }
  }, [onDisableTutorialForever, showToast, user?.id]);

  const handleQuotaIndicatorClick = useCallback(async () => {
    const freshQuota = await notomedia.refreshQuota();
    const info = formatQuotaInfoToastMessage(
      freshQuota.quotaUsed,
      notomedia.quotaLimit,
      freshQuota.nextQuotaResetAt
    );
    showToast(freshQuota.isQuotaReached ? 'error' : 'info', info.message, {
      subtitle: info.subtitle,
      durationMs: 4200,
    });
  }, [notomedia, showToast]);

  const handleOpenComposer = useCallback(async () => {
    const freshQuota = await notomedia.refreshQuota();
    if (freshQuota.isQuotaReached) {
      showToast(
        'error',
        formatQuotaLimitToastMessage(freshQuota.nextQuotaResetAt, freshQuota.quotaLimit),
        {
          durationMs: 4800,
        }
      );
      return;
    }
    setModeratingPost(null);
    setComposerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [notomedia, showToast]);

  const handleSaveToNotes = (post: SocialPost) => {
    onSavePostToNotes(post);
    showToast('success', 'Tersimpan ke Catatan');
  };

  const handleTagFilterClick = (tag: SocialNoteTag) => {
    notomedia.setYoutubeFilter(false);
    notomedia.setBotFilter(false);
    notomedia.setTagFilter((prev) => (prev === tag ? null : tag));
    if (portalTab !== 'feed' || composerOpen || moderatingPost) {
      setComposerOpen(false);
      setModeratingPost(null);
      setViewedProfile(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setSelectedBadgeId(null);
      setPortalTab('feed');
    }
  };

  const handleYoutubeFilterClick = () => {
    notomedia.setTagFilter(null);
    notomedia.setBotFilter(false);
    notomedia.setYoutubeFilter((prev) => !prev);
    if (portalTab !== 'feed' || composerOpen || moderatingPost) {
      setComposerOpen(false);
      setModeratingPost(null);
      setViewedProfile(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setSelectedBadgeId(null);
      setPortalTab('feed');
    }
  };

  const handleBotFilterClick = () => {
    notomedia.setTagFilter(null);
    notomedia.setYoutubeFilter(false);
    notomedia.setBotFilter((prev) => !prev);
    if (portalTab !== 'feed' || composerOpen || moderatingPost) {
      setComposerOpen(false);
      setModeratingPost(null);
      setViewedProfile(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setSelectedBadgeId(null);
      setPortalTab('feed');
    }
  };

  const handleCreatePostWithToast = async (input: {
    postType: SocialPostType;
    content: string;
    noteTag?: SocialNoteTag;
    imageFile?: File | null;
    imageFiles?: File[];
    youtubeVideoId?: string | null;
    musicTrack?: SocialMusicTrack | null;
    moderationStatus?: SocialModerationStatus;
  }) => {
    const res = await notomedia.createPost(input);
    if (res.success) {
      const isPending = res.post?.moderationStatus === 'pending';
      showToast(
        'success',
        isPending
          ? input.youtubeVideoId
            ? 'Video YouTube dikirim'
            : input.postType === 'photo'
            ? 'Foto dikirim'
            : 'Catatan dikirim'
          : input.youtubeVideoId
          ? 'Video YouTube berhasil diterbitkan'
          : input.postType === 'photo'
          ? 'Foto berhasil diterbitkan'
          : 'Catatan berhasil diterbitkan',
        isPending ? { subtitle: 'Sedang diverifikasi keamanan...' } : undefined
      );
    } else if (res.quotaReached) {
      showToast('error', res.error || formatQuotaLimitToastMessage(res.nextResetAt ?? null), {
        durationMs: 4800,
      });
    } else if (res.error) {
      showToast('error', res.error);
    }
    return res;
  };

  const handleSelectInboxItem = useCallback(
    async (item: NotomediaInboxItem) => {
      notomedia.markInboxItemRead(item.id);

      if (!item.postId || item.kind === 'log_post_deleted' || item.kind === 'moderation_deleted') {
        return;
      }

      notomedia.setSearchQuery('');
      notomedia.setTagFilter(null);
      notomedia.setYoutubeFilter(false);

      const loadedPost = await notomedia.ensurePostLoaded(item.postId);
      if (!loadedPost) {
        showToast('error', 'Postingan tersebut sudah dihapus atau tidak tersedia.');
        return;
      }

      setModeratingPost(null);
      setViewedProfile(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setPortalTab('feed');
      setHighlightedPostId(item.postId);

      if (item.kind === 'social_comment' || item.kind === 'social_reply') {
        setActiveCommentPostId(item.postId);
      }

      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedPostId(null);
      }, 2400);

      const targetId = item.postId;
      window.setTimeout(() => {
        const el = document.getElementById(`notomedia-post-${targetId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    },
    [notomedia, showToast]
  );

  const handleSelectNotification = useCallback(
    async (notif: NotomediaNotification) => {
      void notomedia.markNotificationRead(notif.id);
      setNotificationsOpen(false);

      if (notif.type === 'follow' || !notif.postId) {
        if (notif.actorId) {
          await handleSelectAuthor(notif.actorId);
        }
        return;
      }

      notomedia.setSearchQuery('');
      notomedia.setTagFilter(null);
      notomedia.setYoutubeFilter(false);

      const loaded = await notomedia.ensurePostLoaded(notif.postId);
      if (!loaded) {
        showToast('error', 'Postingan tersebut sudah dihapus atau tidak tersedia.');
        return;
      }

      setComposerOpen(false);
      setModeratingPost(null);
      setViewedProfile(null);
      setProfileSubView('overview');
      setSelectedProfilePostId(null);
      setSelectedBadgeId(null);
      setPortalTab('feed');
      setHighlightedPostId(notif.postId);

      if (notif.type === 'comment') {
        setActiveCommentPostId(notif.postId);
      }

      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedPostId(null);
      }, 2400);

      const targetId = notif.postId;
      window.setTimeout(() => {
        const el = document.getElementById(`notomedia-post-${targetId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    },
    [handleSelectAuthor, notomedia, showToast]
  );

  const handleToggleFollowMember = useCallback(
    async (targetProfile: SocialProfile) => {
      const res = await notomedia.toggleFollow(targetProfile.id);
      if (res.success) {
        showToast(
          'success',
          res.isFollowing
            ? `Mulai mengikuti @${targetProfile.username}`
            : `Berhenti mengikuti @${targetProfile.username}`
        );
      } else {
        showToast('error', 'Gagal memperbarui status ikuti.');
      }
    },
    [notomedia, showToast]
  );

  const handleToggleBotNotify = useCallback(async () => {
    const res = await notomedia.toggleBotNotifySubscription();
    if (res.success) {
      showToast(
        'success',
        res.subscribed
          ? 'Notifikasi kiriman baru NotoBot diaktifkan'
          : 'Notifikasi kiriman baru NotoBot dinonaktifkan'
      );
    } else {
      showToast('error', 'Gagal memperbarui notifikasi NotoBot.');
    }
  }, [notomedia, showToast]);

  const handleUpdateProfileWithToast = async (input: {
    displayName: string;
    username: string;
    bio: string;
    avatarFile?: File | null;
  }) => {
    const res = await notomedia.updateProfile(input);
    if (res.success) {
      showToast('success', 'Profil Notomedia diperbarui');
    }
    return res;
  };

  const handleDeletePostWithToast = async (post: SocialPost) => {
    const res = await notomedia.deletePost(post);
    if (res.success) {
      setViewedPosts((prev) => prev.filter((p) => p.id !== post.id));
      if (activeCommentPostId === post.id) {
        setActiveCommentPostId(null);
      }
      if (selectedProfilePostId === post.id) {
        setSelectedProfilePostId(null);
      }
      showToast('success', 'Postingan dihapus');
    } else if (res.error) {
      showToast('error', res.error);
    }
    return res;
  };

  const handleOpenModerationForPost = useCallback((target: SocialPost) => {
    setComposerOpen(false);
    setModeratingPost(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleModerateDeleteWithSync = useCallback(
    async (target: SocialPost, category: string, reason: string) => {
      const res = await notomedia.moderateDeletePost(target, category, reason);
      if (res.success) {
        setViewedPosts((prev) => prev.filter((p) => p.id !== target.id));
        if (activeCommentPostId === target.id) {
          setActiveCommentPostId(null);
        }
        if (selectedProfilePostId === target.id) {
          setSelectedProfilePostId(null);
        }
      }
      return res;
    },
    [activeCommentPostId, notomedia, selectedProfilePostId]
  );

  const handleToggleLike = (postId: string) => {
    const target =
      viewedPosts.find((p) => p.id === postId) || notomedia.posts.find((p) => p.id === postId);
    if (
      target &&
      (target.likesDisabled ||
        parseNotomediaContent(target.content, target.postType).likesDisabled)
    ) {
      return;
    }
    setViewedPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: !p.likedByMe,
              likesCount: Math.max(0, p.likesCount + (p.likedByMe ? -1 : 1)),
            }
          : p
      )
    );
    void notomedia.toggleLike(postId, target?.likedByMe);
  };

  const handleVotePoll = async (postId: string, optionIndex: number) => {
    const viewedTarget = viewedPosts.find((p) => p.id === postId);
    const feedTarget = notomedia.posts.find((p) => p.id === postId);
    const previousVote = viewedTarget?.myPollVote ?? feedTarget?.myPollVote ?? null;

    if (previousVote === optionIndex) return;

    setViewedPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextVotes: Record<number, number> = { ...(p.pollVotes || {}) };
        if (previousVote !== null && previousVote !== undefined && nextVotes[previousVote]) {
          nextVotes[previousVote] = Math.max(0, nextVotes[previousVote] - 1);
        }
        nextVotes[optionIndex] = (nextVotes[optionIndex] || 0) + 1;
        return {
          ...p,
          pollVotes: nextVotes,
          totalPollVotes: Object.values(nextVotes).reduce((sum, n) => sum + n, 0),
          myPollVote: optionIndex,
        };
      })
    );

    const res = await notomedia.votePoll(postId, optionIndex, previousVote);
    if (!res.success && res.error) {
      showToast('error', res.error);
    }
  };

  const handleAddComment = async (postId: string, content: string) => {
    const res = await notomedia.addComment(postId, content);
    if (res.success && res.comment) {
      const created = res.comment;
      setViewedPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: [...p.comments, created],
              }
            : p
        )
      );
      const isReply = Boolean(parseReplyMarker(content).parentId);
      showToast('success', isReply ? 'Balasan terkirim' : 'Komentar terkirim');
    } else if (res.error) {
      showToast('error', res.error);
    }
    return res;
  };

  const handleDeleteComment = async (commentId: string, postId: string) => {
    const res = await notomedia.deleteComment(commentId, postId);
    if (res.success) {
      setViewedPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, comments: p.comments.filter((c) => c.id !== commentId) }
            : p
        )
      );
      showToast('success', 'Komentar dihapus');
    } else if (res.error) {
      showToast('error', res.error);
    }
    return res;
  };

  const handleRefreshCommentStatus = useCallback(
    async (postId: string, commentId: string) => {
      const updatedComment = await notomedia.syncCommentById(commentId, postId);
      if (!updatedComment) return;
      setViewedPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          if (
            updatedComment.moderationStatus === 'quarantined' &&
            updatedComment.userId !== user?.id
          ) {
            return {
              ...p,
              comments: p.comments.filter((c) => c.id !== commentId),
            };
          }
          return {
            ...p,
            comments: p.comments.map((c) =>
              c.id === commentId ? { ...c, ...updatedComment } : c
            ),
          };
        })
      );
    },
    [notomedia, user?.id]
  );

  const activeCommentPost = useMemo(() => {
    if (!activeCommentPostId) return null;
    return (
      notomedia.posts.find((p) => p.id === activeCommentPostId) ||
      viewedPosts.find((p) => p.id === activeCommentPostId) ||
      null
    );
  }, [activeCommentPostId, notomedia.posts, viewedPosts]);

  const isViewingOwnProfile =
    portalTab === 'profile' && (!viewedProfile || (user && viewedProfile.id === user.id));

  const activeProfileData: SocialProfile | null = isViewingOwnProfile
    ? notomedia.myProfile
    : viewedProfile;

  const activeProfilePosts: SocialPost[] = isViewingOwnProfile
    ? notomedia.posts.filter((p) => user && p.userId === user.id)
    : viewedPosts;

  const isEditProfileOpen =
    portalTab === 'profile' &&
    profileSubView === 'edit' &&
    Boolean(isViewingOwnProfile);

  const isProfilePostDetailOpen =
    portalTab === 'profile' &&
    profileSubView === 'overview' &&
    Boolean(selectedProfilePostId && activeProfilePosts.some((p) => p.id === selectedProfilePostId));

  const isAchievementDetailOpen =
    portalTab === 'profile' &&
    profileSubView === 'achievement' &&
    Boolean(selectedBadgeId);

  const isAchievementListOpen =
    portalTab === 'profile' &&
    profileSubView === 'achievement' &&
    !selectedBadgeId;

  const handleChangeProfileSubView = useCallback(
    (nextSubView: SocialProfileSubView) => {
      setProfileSubView(nextSubView);
      if (nextSubView !== 'achievement') {
        setSelectedBadgeId(null);
      } else if (activeProfileData?.id) {
        void notomedia.fetchAchievementMetrics(activeProfileData.id);
      }
    },
    [activeProfileData?.id, notomedia]
  );

  const isModerationOpen = Boolean(isPrimaryAdmin && moderatingPost);
  const isAdminQuotaPanelOpen = Boolean(
    isPrimaryAdmin && !composerOpen && !isModerationOpen && portalTab === 'admin'
  );

  const hasBackContext = Boolean(
    isModerationOpen ||
      isEditProfileOpen ||
      isAchievementDetailOpen ||
      isAchievementListOpen ||
      isProfilePostDetailOpen
  );

  const unreadCount = notomedia.unreadInboxCount;

  // Pause feed/detail audio when leaving feed/post-detail views or opening overlays
  useEffect(() => {
    const shouldPauseAudio =
      composerOpen ||
      isModerationOpen ||
      isAdminQuotaPanelOpen ||
      Boolean(activeCommentPostId) ||
      (portalTab !== 'feed' && !isProfilePostDetailOpen);

    if (shouldPauseAudio) {
      notomediaAudioManager.stopAll(false);
    }
  }, [
    activeCommentPostId,
    composerOpen,
    isAdminQuotaPanelOpen,
    isModerationOpen,
    isProfilePostDetailOpen,
    portalTab,
  ]);

  useEffect(() => {
    return () => {
      notomediaAudioManager.stopAll(false);
    };
  }, []);

  return (
    <div
      className={`notomedia-portal font-sans min-h-screen w-full max-w-full overflow-x-clip flex flex-col transition-colors duration-200 ${
        isDark ? 'bg-[#000000] text-[#F5F5F5]' : 'bg-[#FAF7F2] text-[#2B241E]'
      }`}
    >
      {/* Full-Width Sticky Header — Brand at Top-Left & Plain-Text Upload Quota at Top-Right */}
      <header
        className={`sticky top-0 z-30 w-full h-16 border-b backdrop-blur-md shrink-0 transition-colors duration-200 ${
          isDark
            ? 'border-[#262626] bg-[#000000]/95'
            : 'border-[#D9CEBF] bg-[#FAF7F2]/95'
        }`}
      >
        <div className="w-full px-4 sm:px-6 h-full flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onReturnToNotomee}
            title="Klik untuk kembali ke Notomee"
            aria-label="Kembali ke Notomee"
            className="flex items-center text-left group cursor-pointer active:scale-95 transition-transform shrink-0"
          >
            <BrandLogo size="sm" brandName="Notomedia" darkMode={isDark} />
          </button>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Notification Bell + Dropdown Panel */}
            <div ref={notifPanelRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => {
                    const next = !prev;
                    if (next) void notomedia.refreshNotifications();
                    return next;
                  });
                }}
                aria-label={`Notifikasi interaksi${
                  notomedia.unreadNotificationCount > 0
                    ? ` (${notomedia.unreadNotificationCount} belum dibaca)`
                    : ''
                }`}
                aria-expanded={notificationsOpen}
                title="Notifikasi interaksi"
                className={`relative min-w-[40px] min-h-[40px] rounded-[2px] flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
                  notificationsOpen
                    ? isDark
                      ? 'bg-[#1A1A1A] text-[#C85A32]'
                      : 'bg-[#EFE6DA] text-[#C85A32]'
                    : isDark
                    ? 'text-[#F5F5F5] hover:bg-[#1A1A1A]'
                    : 'text-[#2B241E] hover:bg-[#EFE6DA]'
                }`}
              >
                <Bell className="w-5 h-5" />
                {notomedia.unreadNotificationCount > 0 && (
                  <span
                    className={`absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-[2px] bg-[#C85A32] text-white text-[9px] font-bold tabular-nums flex items-center justify-center leading-none border ${
                      isDark ? 'border-[#000000]' : 'border-[#FAF7F2]'
                    }`}
                  >
                    {notomedia.unreadNotificationCount > 99
                      ? '99+'
                      : notomedia.unreadNotificationCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div
                  role="dialog"
                  aria-label="Daftar Notifikasi Notomedia"
                  className={`fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 max-h-[72vh] flex flex-col rounded-[2px] border shadow-xl z-50 overflow-hidden ${
                    isDark
                      ? 'bg-[#0A0A0A] border-[#262626] text-[#F5F5F5]'
                      : 'bg-[#FFFDF9] border-[#D9CEBF] text-[#2B241E]'
                  }`}
                >
                  <div
                    className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
                      isDark ? 'border-[#262626] bg-[#121212]' : 'border-[#EAE2D8] bg-[#FAF7F2]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold uppercase tracking-wider truncate">
                        Notifikasi
                      </span>
                      {notomedia.unreadNotificationCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-[2px] bg-[#C85A32] text-white text-[10px] font-bold tabular-nums">
                          {notomedia.unreadNotificationCount}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void notomedia.refreshNotifications()}
                        aria-label="Segarkan notifikasi"
                        title="Segarkan notifikasi"
                        className={`p-1.5 rounded-[2px] cursor-pointer transition-colors ${
                          isDark
                            ? 'text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1F1F1F]'
                            : 'text-[#6F645A] hover:text-[#2B241E] hover:bg-[#EFE6DA]'
                        }`}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            notomedia.loadingNotifications ? 'animate-spin text-[#C85A32]' : ''
                          }`}
                        />
                      </button>

                      {notomedia.unreadNotificationCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void notomedia.markAllNotificationsRead()}
                          className="text-[11px] font-semibold text-[#C85A32] hover:underline inline-flex items-center gap-1 px-1.5 py-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>Tandai dibaca</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    className={`flex-1 overflow-y-auto divide-y ${
                      isDark ? 'divide-[#262626]' : 'divide-[#EAE2D8]'
                    }`}
                  >
                    {notomedia.notifications.length === 0 ? (
                      <div className="p-6 text-center space-y-1">
                        <Bell
                          className={`w-6 h-6 mx-auto opacity-50 ${
                            isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                          }`}
                        />
                        <p className="text-xs font-semibold">Belum ada notifikasi interaksi</p>
                        <p className={`text-[11px] ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                          Like, komentar, mention @username, dan pengikut baru akan tampil di sini.
                        </p>
                      </div>
                    ) : (
                      notomedia.notifications.map((notif) => {
                        const actorInitial = (notif.actorName || 'A').charAt(0).toUpperCase();
                        const actionLabel =
                          notif.type === 'like'
                            ? 'menyukai postingan Anda'
                            : notif.type === 'comment'
                            ? 'mengomentari postingan Anda'
                            : notif.type === 'mention'
                            ? 'menyebut Anda'
                            : 'mulai mengikuti Anda';

                        return (
                          <button
                            key={notif.id}
                            type="button"
                            onClick={() => void handleSelectNotification(notif)}
                            className={`w-full px-3.5 py-3 flex items-start gap-3 text-left transition-colors cursor-pointer touch-manipulation ${
                              !notif.isRead
                                ? isDark
                                  ? 'bg-[#C85A32]/10 hover:bg-[#181818]'
                                  : 'bg-[#C85A32]/8 hover:bg-[#F5EFE6]'
                                : isDark
                                ? 'hover:bg-[#141414]'
                                : 'hover:bg-[#FAF7F2]'
                            }`}
                          >
                            <div className="relative shrink-0">
                              <div
                                className={`w-9 h-9 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-xs font-bold ${
                                  isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                                }`}
                              >
                                {isSafeImageUrl(notif.actorProfile?.avatarUrl) ? (
                                  <img
                                    src={notif.actorProfile?.avatarUrl}
                                    alt={notif.actorName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  actorInitial
                                )}
                              </div>
                              <span
                                className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-[2px] border flex items-center justify-center text-white ${
                                  notif.type === 'like'
                                    ? 'bg-rose-600'
                                    : notif.type === 'comment'
                                    ? 'bg-[#C85A32]'
                                    : notif.type === 'mention'
                                    ? 'bg-amber-600'
                                    : 'bg-emerald-600'
                                } ${isDark ? 'border-[#0A0A0A]' : 'border-[#FFFDF9]'}`}
                              >
                                {notif.type === 'like' ? (
                                  <Heart className="w-2.5 h-2.5 fill-white" />
                                ) : notif.type === 'comment' ? (
                                  <MessageSquare className="w-2.5 h-2.5" />
                                ) : notif.type === 'mention' ? (
                                  <AtSign className="w-2.5 h-2.5" />
                                ) : (
                                  <UserPlus className="w-2.5 h-2.5" />
                                )}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-xs leading-snug">
                                <strong className="font-bold">{notif.actorName}</strong>{' '}
                                <span className={isDark ? 'text-[#D4D4D4]' : 'text-[#594E44]'}>
                                  {actionLabel}
                                </span>
                              </p>
                              {notif.contentPreview && (
                                <p
                                  className={`text-[11px] line-clamp-2 ${
                                    isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                                  }`}
                                >
                                  {notif.contentPreview}
                                </p>
                              )}
                              <p
                                className={`text-[10px] tabular-nums ${
                                  isDark ? 'text-[#8C8C8C]' : 'text-[#8F8275]'
                                }`}
                              >
                                {formatRelativeTimeId(notif.createdAt)}
                              </p>
                            </div>

                            {!notif.isRead && (
                              <span
                                aria-label="Belum dibaca"
                                className="w-2 h-2 rounded-full bg-[#C85A32] shrink-0 mt-1.5"
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleQuotaIndicatorClick()}
              aria-label={`Kuota unggahan 24 jam: ${notomedia.quotaUsed} dari ${notomedia.quotaLimit}`}
              title="Ketuk untuk melihat info kuota unggah 24 jam"
              className={`font-sans text-xs sm:text-sm font-semibold tabular-nums cursor-pointer transition-colors px-1 py-1 shrink-0 ${
                notomedia.isQuotaReached
                  ? isDark
                    ? 'text-amber-400 hover:text-amber-300'
                    : 'text-amber-500 hover:text-amber-600'
                  : isDark
                  ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                  : 'text-[#6F645A] hover:text-[#2B241E]'
              }`}
            >
              {notomedia.quotaUsed}/{notomedia.quotaLimit}
            </button>
          </div>
        </div>
      </header>

      {/* Centered Vertical Column (max-w-[680px]) From Below Header to Bottom of Screen */}
      <div
        className={`flex-1 flex flex-col max-w-[680px] w-full mx-auto overflow-x-hidden md:border-x transition-colors duration-200 ${
          isDark
            ? 'bg-[#000000] md:border-[#262626]'
            : 'bg-[#FAF7F2] md:border-[#D9CEBF]'
        }`}
      >
        <main className="flex-1 w-full max-w-full overflow-x-hidden">
          {composerOpen ? (
            <PostComposerView
              isDark={isDark}
              profiles={notomedia.allProfiles}
              unlockedItems={notoplay.wallet.unlocked_items}
              equippedNoteTheme={notoplay.wallet.equipped_note_theme}
              onCancel={() => setComposerOpen(false)}
              onCreatePost={handleCreatePostWithToast}
            />
          ) : isModerationOpen && moderatingPost ? (
            <NotomediaModerationView
              post={moderatingPost}
              isDark={isDark}
              onWarnOwner={notomedia.warnPostOwner}
              onDeleteWithReason={handleModerateDeleteWithSync}
              onDone={(action) => {
                const targetUsername = moderatingPost.author.username || 'anggota';
                setModeratingPost(null);
                showToast(
                  'success',
                  action === 'delete'
                    ? `Postingan @${targetUsername} dihapus & alasan dikirim ke Inbox`
                    : `Peringatan dikirim ke Inbox @${targetUsername}`
                );
              }}
            />
          ) : isAdminQuotaPanelOpen ? (
            <NotomediaAdminQuotaView
              currentUserId={user?.id}
              currentUserEmail={user?.email}
              isDark={isDark}
              appTheme={appTheme}
              quotaOverrides={notomedia.quotaOverrides}
              fetchMembers={notomedia.fetchAllMembersForAdmin}
              onUpdateQuota={notomedia.updateMemberQuotaLimit}
              fetchQuarantinedPosts={notomedia.fetchQuarantinedAndReportedPosts}
              onRestorePost={notomedia.restoreQuarantinedPost}
              onDeletePostPermanently={notomedia.permanentlyDeleteReportedPost}
              fetchQuarantinedComments={notomedia.fetchQuarantinedComments}
              onRestoreComment={notomedia.restoreQuarantinedComment}
              onDeleteCommentPermanently={async (commentId) => {
                const res = await notomedia.permanentlyDeleteQuarantinedComment(commentId);
                if (res.success) {
                  setViewedPosts((prev) =>
                    prev.map((p) => ({
                      ...p,
                      comments: p.comments.filter((c) => c.id !== commentId),
                    }))
                  );
                }
                return res;
              }}
              notoplayConfig={notoplay.config}
              savingNotoplayConfig={notoplay.savingConfig}
              onUpdateNotoplayConfig={notoplay.updateAdminConfig}
              onRefreshNotoplay={notoplay.refreshNotoplay}
              playCoinsByUserId={notoplay.playCoinsByUserId}
              grantingPlayCoins={notoplay.grantingCoins}
              onGrantPlayCoins={notoplay.adminGrantPlayCoins}
              resettingNotoplayData={notoplay.resettingData}
              onResetNotoplayData={notoplay.adminResetNotoplayData}
              onShowToast={(type, message) => showToast(type, message)}
            />
          ) : portalTab === 'notoplay' ? (
            <NotoplayView
              isDark={isDark}
              currentUserId={user?.id || ''}
              config={notoplay.config}
              wallet={notoplay.wallet}
              quotaByGame={notoplay.quotaByGame}
              wibDateToday={notoplay.wibDateToday}
              cosmeticsByUserId={notoplay.cosmeticsByUserId}
              memberProfiles={notomedia.allProfiles}
              trades={notoplay.trades}
              pendingIncomingTradesCount={notoplay.pendingIncomingTradesCount}
              loading={notoplay.loading}
              spinningGacha={notoplay.spinningGacha}
              onRefresh={notoplay.refreshNotoplay}
              onRecordGameSession={notoplay.recordGameSession}
              onSpinGachapon={notoplay.spinGachapon}
              onEquipCosmetic={notoplay.equipCosmetic}
              onClaimDailyPc={notoplay.claimDailyPc}
              onClaimAdventDay={notoplay.claimAdventDay}
              onCreateTradeOffer={notoplay.createTradeOffer}
              onRespondToTradeOffer={notoplay.respondToTradeOffer}
              onShowToast={(type, message) => showToast(type, message)}
            />
          ) : portalTab === 'feed' ? (
            <div className="pb-36">
              {/* Flush Feed Filter Strip (Attached Seamlessly to Top Header & First Post) */}
              <section
                className={`border-b px-4 sm:px-5 py-3.5 sm:py-4 space-y-2.5 ${
                  isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
                }`}
              >
                <div className="relative">
                  <Search
                    className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                    }`}
                  />
                  <input
                    type="text"
                    value={notomedia.searchQuery}
                    onChange={(e) => notomedia.setSearchQuery(e.target.value)}
                    placeholder="Cari isi postingan, nama, atau @username"
                    className={`w-full min-h-[44px] pl-9 pr-9 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                      isDark
                        ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] placeholder-[#8F8275] focus:bg-[#FFFDF9]'
                    }`}
                  />
                  {notomedia.searchQuery && (
                    <button
                      type="button"
                      onClick={() => notomedia.setSearchQuery('')}
                      aria-label="Hapus pencarian"
                      className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${
                        isDark
                          ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                          : 'text-[#8F8275] hover:text-[#2B241E]'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap whitespace-nowrap scrollbar-none pb-0.5">
                  {EDITORIAL_TAGS.map((tag) => {
                    const active = notomedia.tagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleTagFilterClick(tag)}
                        className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-[2px] border text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                          active
                            ? 'border-[#C85A32] bg-[#C85A32] text-white'
                            : isDark
                            ? 'border-[#262626] bg-[#000000] text-[#A8A8A8] hover:border-[#C85A32]/60 hover:text-[#F5F5F5]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:border-[#C85A32]/60 hover:text-[#2B241E]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleYoutubeFilterClick}
                    aria-pressed={notomedia.youtubeFilter}
                    className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-[2px] border text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                      notomedia.youtubeFilter
                        ? 'border-[#C85A32] bg-[#C85A32] text-white'
                        : isDark
                        ? 'border-[#262626] bg-[#000000] text-[#A8A8A8] hover:border-[#C85A32]/60 hover:text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:border-[#C85A32]/60 hover:text-[#2B241E]'
                    }`}
                  >
                    YOUTUBE
                  </button>

                  <button
                    type="button"
                    onClick={handleBotFilterClick}
                    aria-pressed={notomedia.botFilter}
                    className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-[2px] border text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                      notomedia.botFilter
                        ? 'border-[#C85A32] bg-[#C85A32] text-white'
                        : isDark
                        ? 'border-[#262626] bg-[#000000] text-[#A8A8A8] hover:border-[#C85A32]/60 hover:text-[#F5F5F5]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#6F645A] hover:border-[#C85A32]/60 hover:text-[#2B241E]'
                    }`}
                  >
                    BOT
                  </button>

                  {(notomedia.tagFilter || notomedia.youtubeFilter || notomedia.botFilter) && (
                    <button
                      type="button"
                      onClick={() => {
                        notomedia.setTagFilter(null);
                        notomedia.setYoutubeFilter(false);
                        notomedia.setBotFilter(false);
                      }}
                      className="shrink-0 whitespace-nowrap px-2 py-1 text-xs font-medium text-[#C85A32] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </section>

              {/* Subtle Top Sync Indicator when Refreshing Existing Feed */}
              {notomedia.loadingPosts && notomedia.posts.length > 0 && (
                <div
                  className={`flex items-center justify-center gap-2 py-2 border-b text-xs ${
                    isDark
                      ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#7B6F63]'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
                  <span>Menyegarkan Feed...</span>
                </div>
              )}

              {/* Error State */}
              {notomedia.error && (
                <div
                  className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 text-sm ${
                    isDark
                      ? 'border-[#262626] bg-rose-950/50 text-rose-200'
                      : 'border-[#D9CEBF] bg-rose-50 text-rose-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{notomedia.error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void notomedia.refreshFeed()}
                    className={`px-3 py-1.5 rounded-[2px] border text-xs font-semibold cursor-pointer shrink-0 ${
                      isDark
                        ? 'border-rose-900 bg-[#121212] text-rose-200 hover:bg-rose-950'
                        : 'border-rose-300 dark:border-rose-900 bg-[#FFFDF9] dark:bg-[#1C130E] text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-950'
                    }`}
                  >
                    Coba Lagi
                  </button>
                </div>
              )}

              {/* Flush Feed Stream */}
              {notomedia.loadingPosts && notomedia.posts.length === 0 ? (
                <div
                  className={`divide-y border-b ${
                    isDark
                      ? 'divide-[#262626] border-[#262626]'
                      : 'divide-[#D9CEBF] border-[#D9CEBF]'
                  }`}
                >
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`p-4 sm:p-5 space-y-3 animate-pulse ${
                        isDark ? 'bg-[#000000]' : 'bg-[#FAF7F2]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-[2px] ${
                            isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
                          }`}
                        />
                        <div className="space-y-1.5 flex-1">
                          <div
                            className={`h-3.5 w-40 rounded-[2px] ${
                              isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
                            }`}
                          />
                          <div
                            className={`h-3 w-24 rounded-[2px] ${
                              isDark ? 'bg-[#1A1A1A]' : 'bg-[#F2ECE3]'
                            }`}
                          />
                        </div>
                      </div>
                      <div
                        className={`h-16 rounded-[2px] ${
                          isDark ? 'bg-[#1A1A1A]' : 'bg-[#F4ECE3]'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              ) : notomedia.posts.length === 0 ? (
                <div
                  className={`border-b p-10 text-center space-y-3 ${
                    isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
                  }`}
                >
                  <p
                    className={`text-base font-bold ${
                      isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                    }`}
                  >
                    Belum ada postingan yang cocok
                  </p>
                  <p
                    className={`text-sm max-w-md mx-auto ${
                      isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                    }`}
                  >
                    {notomedia.searchQuery ||
                    notomedia.tagFilter ||
                    notomedia.youtubeFilter ||
                    notomedia.botFilter
                      ? 'Ubah filter atau kata kunci pencarian untuk melihat postingan lain.'
                      : 'Jadilah yang pertama membagikan momen foto atau kartu catatan di ruang Notomedia.'}
                  </p>
                  <div className="pt-1 flex items-center justify-center gap-2">
                    {(notomedia.searchQuery ||
                      notomedia.tagFilter ||
                      notomedia.youtubeFilter ||
                      notomedia.botFilter) && (
                      <button
                        type="button"
                        onClick={() => {
                          notomedia.setSearchQuery('');
                          notomedia.setTagFilter(null);
                          notomedia.setYoutubeFilter(false);
                          notomedia.setBotFilter(false);
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-medium cursor-pointer ${
                          isDark
                            ? 'border-[#262626] bg-[#000000] text-[#F5F5F5]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E]'
                        }`}
                      >
                        Reset Filter
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleOpenComposer()}
                      className="min-h-[44px] px-4 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Feather className="w-4 h-4" />
                      <span>Buat Media</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div
                    className={`divide-y border-b ${
                      isDark
                        ? 'divide-[#262626] border-[#262626]'
                        : 'divide-[#D9CEBF] border-[#D9CEBF]'
                    }`}
                  >
                    {notomedia.posts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        currentUserId={user?.id}
                        isHighlighted={highlightedPostId === post.id}
                        isDark={isDark}
                        appTheme={appTheme}
                        enableAutoAudio={!composerOpen && !isModerationOpen && !activeCommentPostId}
                        flush
                        profilesByUsername={notomedia.profilesByUsername}
                        cosmeticsByUserId={notoplay.cosmeticsByUserId}
                        onToggleLike={notomedia.toggleLike}
                        onVotePoll={handleVotePoll}
                        onOpenComments={(target) => setActiveCommentPostId(target.id)}
                        onDeletePost={handleDeletePostWithToast}
                        onSaveToNotes={handleSaveToNotes}
                        onSelectAuthor={handleSelectAuthor}
                        onSelectTag={handleTagFilterClick}
                        showModerationAction={isPrimaryAdmin}
                        onModeratePost={handleOpenModerationForPost}
                        onReportPost={notomedia.reportPost}
                        onShowToast={(type, message) => showToast(type, message)}
                      />
                    ))}
                  </div>

                  {notomedia.hasMore && (
                    <div className="py-5 px-4 flex justify-center">
                      <button
                        type="button"
                        onClick={() => void notomedia.loadMore()}
                        disabled={notomedia.loadingMore}
                        className={`min-h-[44px] px-6 py-2.5 rounded-[2px] border text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          isDark
                            ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] hover:border-[#C85A32]'
                            : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                        }`}
                      >
                        {notomedia.loadingMore ? 'Memuat postingan...' : 'Muat lebih banyak'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : portalTab === 'inbox' ? (
            <NotomediaInboxView
              items={notomedia.inboxItems}
              unreadCount={notomedia.unreadInboxCount}
              loading={notomedia.loadingInbox}
              isDark={isDark}
              onMarkAllRead={notomedia.markAllInboxRead}
              onSelectItem={(item) => void handleSelectInboxItem(item)}
            />
          ) : activeProfileData ? (
            (() => {
              const followStats = notomedia.getFollowStats(activeProfileData.id);
              const baseMetrics =
                notomedia.achievementMetricsByUser[activeProfileData.id] ||
                getDefaultAchievementMetrics();
              const profileCosmetics =
                notoplay.cosmeticsByUserId[activeProfileData.id] ||
                (isViewingOwnProfile && notoplay.wallet ? notoplay.wallet : undefined);
              const gs = profileCosmetics?.game_stats;
              const wordiePlayed = gs?.wordie_played ?? 0;
              const memoryPlayed = gs?.memory_played ?? 0;
              const mathPlayed = gs?.math_played ?? 0;
              const crosswordPlayed = gs?.crossword_played ?? 0;
              const wordieWins = gs?.wordie_won ?? 0;
              const memoryWins = gs?.memory_won ?? 0;
              const crosswordWins = gs?.crossword_won ?? 0;
              const mergedMetrics = {
                ...baseMetrics,
                notoplayTotalPlayed: Math.max(
                  baseMetrics.notoplayTotalPlayed ?? 0,
                  wordiePlayed + memoryPlayed + mathPlayed + crosswordPlayed
                ),
                wordieWins: Math.max(baseMetrics.wordieWins ?? 0, wordieWins),
                gachaSpins: Math.max(baseMetrics.gachaSpins ?? 0, gs?.gacha_spins ?? 0),
                memoryWins: Math.max(baseMetrics.memoryWins ?? 0, memoryWins),
                mathHighScore: Math.max(baseMetrics.mathHighScore ?? 0, gs?.math_high_score ?? 0),
                gachaUnlockedCount: Math.max(
                  baseMetrics.gachaUnlockedCount ?? 0,
                  profileCosmetics?.unlocked_items?.length ?? 0
                ),
                arenaTotalWins: Math.max(
                  baseMetrics.arenaTotalWins ?? 0,
                  wordieWins + memoryWins + crosswordWins
                ),
              };
              return (
                <SocialProfileView
                  profile={activeProfileData}
                  posts={activeProfilePosts}
                  isOwnProfile={Boolean(isViewingOwnProfile)}
                  currentUserId={user?.id}
                  loading={loadingMemberProfile}
                  refreshing={Boolean(isViewingOwnProfile && notomedia.refreshingProfile)}
                  subView={profileSubView}
                  onChangeSubView={handleChangeProfileSubView}
                  selectedPostId={selectedProfilePostId}
                  onSelectPost={setSelectedProfilePostId}
                  selectedBadgeId={selectedBadgeId}
                  onSelectBadge={setSelectedBadgeId}
                  achievementMetrics={mergedMetrics}
                  loadingAchievements={notomedia.loadingAchievementsForUser === activeProfileData.id}
                  isDark={isDark}
                  appTheme={appTheme}
                  onToggleTheme={handleToggleNotomediaTheme}
                  isAuthorAdmin={notomedia.isAuthorAdmin}
                  onUpdateProfile={handleUpdateProfileWithToast}
                  onUpdateEquippedBadges={notomedia.updateEquippedBadges}
                  onShowToast={(type, message) => showToast(type, message)}
                  onToggleLike={handleToggleLike}
                  onVotePoll={handleVotePoll}
                  onOpenComments={(target) => setActiveCommentPostId(target.id)}
                  onDeletePost={handleDeletePostWithToast}
                  onSaveToNotes={handleSaveToNotes}
                  onSelectAuthor={handleSelectAuthor}
                  onSelectTag={handleTagFilterClick}
                  showModerationAction={isPrimaryAdmin}
                  onModeratePost={handleOpenModerationForPost}
                  onReportPost={notomedia.reportPost}
                  profilesByUsername={notomedia.profilesByUsername}
                  cosmeticsByUserId={notoplay.cosmeticsByUserId}
                  isFollowing={followStats.isFollowing}
                  followersCount={followStats.followersCount}
                  followingCount={followStats.followingCount}
                  onToggleFollow={
                    !isViewingOwnProfile
                      ? () => void handleToggleFollowMember(activeProfileData)
                      : undefined
                  }
                  botNotifySubscribed={notomedia.botNotifySubscribed}
                  onToggleBotNotify={
                    !isViewingOwnProfile ? () => void handleToggleBotNotify() : undefined
                  }
                />
              );
            })()
          ) : (
            <div
              className={`border-b p-10 text-center text-sm ${
                isDark
                  ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
                  : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
              }`}
            >
              {notomedia.initializingProfile || loadingMemberProfile
                ? 'Menyiapkan profil Notomedia...'
                : 'Profil belum tersedia.'}
            </div>
          )}
        </main>
      </div>

      {/* Floating Right Controls inside 680px column at bottom-24 */}
      {!composerOpen && portalTab !== 'notoplay' && (
        <div className="fixed bottom-24 left-0 right-0 z-30 pointer-events-none">
          <div className="max-w-[680px] w-full mx-auto px-4 sm:px-5 flex flex-col items-end gap-3">
            {hasBackContext && (
              <button
                type="button"
                onClick={() => {
                  if (isModerationOpen) {
                    setModeratingPost(null);
                  } else if (isEditProfileOpen) {
                    handleChangeProfileSubView('overview');
                  } else if (isAchievementDetailOpen) {
                    setSelectedBadgeId(null);
                  } else if (isAchievementListOpen) {
                    handleChangeProfileSubView('overview');
                  } else {
                    setSelectedProfilePostId(null);
                  }
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                aria-label={
                  isModerationOpen
                    ? 'Kembali dari moderasi postingan'
                    : isAchievementDetailOpen
                    ? 'Kembali ke daftar Achievement'
                    : isEditProfileOpen || isAchievementListOpen
                    ? 'Kembali ke profil'
                    : 'Kembali ke grid profil'
                }
                title={
                  isModerationOpen
                    ? 'Kembali dari moderasi postingan'
                    : isAchievementDetailOpen
                    ? 'Kembali ke daftar Achievement'
                    : isEditProfileOpen || isAchievementListOpen
                    ? 'Kembali ke profil'
                    : 'Kembali ke grid profil'
                }
                className={`pointer-events-auto w-14 h-14 rounded-[4px] shadow-lg border flex items-center justify-center transition-all active:scale-95 cursor-pointer touch-manipulation ${
                  isDark
                    ? 'bg-[#000000] hover:bg-[#121212] text-[#F5F5F5] border-[#262626]'
                    : 'bg-[#FAF7F2] hover:bg-[#F2ECE3] text-[#2B241E] border-[#D9CEBF]'
                }`}
              >
                <ArrowLeft className="w-6 h-6 stroke-[2.2]" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleOpenComposer()}
              aria-label="Buat Media"
              title="Buat Media"
              className="pointer-events-auto w-14 h-14 rounded-[4px] bg-[#C85A32] hover:bg-[#B24E29] active:scale-95 text-white shadow-lg border border-[#A84824] flex items-center justify-center transition-all cursor-pointer touch-manipulation"
            >
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </button>
          </div>
        </div>
      )}

      {/* Persistent Bottom Navigation inside 680px column: 5 Tabs for Primary Admin, 4 Tabs for regular members */}
      <div className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
        <div
          className={`pointer-events-auto max-w-[680px] w-full mx-auto backdrop-blur-xl border-t md:border-x safe-area-pb select-none transition-colors duration-200 ${
            isDark
              ? 'bg-[#000000]/95 border-[#262626] shadow-[0_-4px_16px_rgba(0,0,0,0.45)]'
              : 'bg-[#FAF7F2]/95 border-[#D9CEBF] shadow-[0_-4px_16px_rgba(43,36,30,0.04)]'
          }`}
        >
          <nav
            aria-label="Navigasi Portal Notomedia"
            className={`grid items-center h-16 px-1 sm:px-2 ${
              isPrimaryAdmin ? 'grid-cols-5' : 'grid-cols-4'
            }`}
          >
            <button
              type="button"
              data-tutorial-target="notomedia-nav-feed"
              onClick={handleFeedTabClick}
              title={portalTab === 'feed' ? 'Klik untuk menyegarkan Feed' : 'Buka Feed'}
              className={`flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
                !composerOpen && !isModerationOpen && portalTab === 'feed'
                  ? 'text-[#C85A32] font-bold'
                  : isDark
                  ? 'text-[#A8A8A8] hover:text-[#F5F5F5] font-semibold'
                  : 'text-[#594E44] hover:text-[#2B241E] font-semibold'
              }`}
            >
              {!composerOpen && !isModerationOpen && portalTab === 'feed' && notomedia.loadingPosts ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Home className="w-5 h-5" />
              )}
              <span className="text-[11px] mt-1">Feed</span>
            </button>

            <button
              type="button"
              data-tutorial-target="notomedia-nav-inbox"
              onClick={handleInboxTabClick}
              title={portalTab === 'inbox' ? 'Klik untuk menyegarkan Inbox' : 'Buka Inbox'}
              className={`relative flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
                !composerOpen && !isModerationOpen && portalTab === 'inbox'
                  ? 'text-[#C85A32] font-bold'
                  : isDark
                  ? 'text-[#A8A8A8] hover:text-[#F5F5F5] font-semibold'
                  : 'text-[#594E44] hover:text-[#2B241E] font-semibold'
              }`}
            >
              <div className="relative">
                {!composerOpen && !isModerationOpen && portalTab === 'inbox' && notomedia.loadingInbox ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <Inbox className="w-5 h-5" />
                )}
                {unreadCount > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-[2px] bg-[#C85A32] text-white text-[9px] font-bold tabular-nums flex items-center justify-center leading-none border ${
                      isDark ? 'border-[#000000]' : 'border-[#FAF7F2]'
                    }`}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] mt-1">Inbox</span>
            </button>

            <button
              type="button"
              data-tutorial-target="notomedia-nav-profile"
              onClick={handleProfileTabClick}
              title={
                portalTab === 'profile' &&
                !viewedProfile &&
                profileSubView === 'overview' &&
                !selectedProfilePostId
                  ? 'Klik untuk menyegarkan Profil'
                  : 'Buka Profil Saya'
              }
              className={`flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
                !composerOpen && !isModerationOpen && portalTab === 'profile'
                  ? 'text-[#C85A32] font-bold'
                  : isDark
                  ? 'text-[#A8A8A8] hover:text-[#F5F5F5] font-semibold'
                  : 'text-[#594E44] hover:text-[#2B241E] font-semibold'
              }`}
            >
              {!composerOpen && !isModerationOpen && portalTab === 'profile' && !viewedProfile && notomedia.refreshingProfile ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <UserIcon className="w-5 h-5" />
              )}
              <span className="text-[11px] mt-1">Profil Saya</span>
            </button>

            <button
              type="button"
              data-tutorial-target="notomedia-nav-notoplay"
              onClick={handleNotoplayTabClick}
              title="Buka Notoplay · Mini-Game & Gachapon"
              className={`flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
                !composerOpen && !isModerationOpen && portalTab === 'notoplay'
                  ? 'text-[#C85A32] font-bold'
                  : isDark
                  ? 'text-[#A8A8A8] hover:text-[#F5F5F5] font-semibold'
                  : 'text-[#594E44] hover:text-[#2B241E] font-semibold'
              }`}
            >
              <Gamepad2 className="w-5 h-5" />
              <span className="text-[11px] mt-1">Notoplay</span>
            </button>

            {isPrimaryAdmin && (
              <button
                type="button"
                onClick={handleAdminTabClick}
                title="Buka Panel Admin · Kuota & Moderasi"
                className={`flex flex-col items-center justify-center min-h-[48px] py-1 transition-all cursor-pointer ${
                  !composerOpen && !isModerationOpen && portalTab === 'admin'
                    ? 'text-[#C85A32] font-bold'
                    : isDark
                    ? 'text-[#A8A8A8] hover:text-[#F5F5F5] font-semibold'
                    : 'text-[#594E44] hover:text-[#2B241E] font-semibold'
                }`}
              >
                <Shield className="w-5 h-5" />
                <span className="text-[11px] mt-1">Panel Admin</span>
              </button>
            )}
          </nav>
        </div>
      </div>

      {/* One-way Full-Screen White Entry Transition Overlay into Notoplay (~650ms) */}
      {notoplaySplashPhase !== 'idle' && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-[70] bg-[#FFFFFF] flex items-center justify-center pointer-events-none transition-opacity duration-200 ${
            notoplaySplashPhase === 'fading' ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <span className="font-sans text-4xl sm:text-5xl font-bold tracking-tight text-[#2B241E] select-none">
            Notoplay
          </span>
        </div>
      )}

      {/* Instagram-style Comment Bottom Sheet / Centered Modal */}
      <CommentBottomSheetModal
        post={activeCommentPost}
        isOpen={Boolean(activeCommentPost)}
        currentUserId={user?.id}
        isDark={isDark}
        profiles={notomedia.allProfiles}
        profilesByUsername={notomedia.profilesByUsername}
        cosmeticsByUserId={notoplay.cosmeticsByUserId}
        onClose={() => setActiveCommentPostId(null)}
        onAddComment={handleAddComment}
        onRefreshComment={handleRefreshCommentStatus}
        onDeleteComment={handleDeleteComment}
        onSelectAuthor={handleSelectAuthor}
      />

      {/* Top-Right Floating Feedback Toast (Actions + Clickable Inbox Summary) */}
      {toast && (
        <div
          role="status"
          onClick={() => {
            if (toast.actionTab === 'inbox') {
              setToast(null);
              handleInboxTabClick();
            }
          }}
          className={`fixed top-20 right-4 sm:right-6 z-50 max-w-[calc(100vw-2rem)] sm:max-w-sm px-4 py-3 rounded-[2px] border shadow-lg flex items-start gap-2.5 text-sm font-medium animate-in fade-in duration-150 ${
            toast.type === 'error'
              ? isDark
                ? 'bg-rose-950 border-rose-800 text-rose-200'
                : 'bg-rose-50 border-rose-300 text-rose-800'
              : toast.type === 'inbox'
              ? isDark
                ? 'bg-[#121212] border-[#C85A32] text-[#F5F5F5] cursor-pointer hover:bg-[#1A1A1A]'
                : 'bg-[#FFFDF9] border-[#C85A32] text-[#2B241E] cursor-pointer hover:bg-[#FAF7F2]'
              : toast.type === 'info'
              ? isDark
                ? 'bg-[#121212] border-[#C85A32]/70 text-[#F5F5F5]'
                : 'bg-[#FFFDF9] border-[#C85A32]/70 text-[#2B241E]'
              : isDark
              ? 'bg-[#121212] border-[#5B7A58] text-[#F5F5F5]'
              : 'bg-[#FFFDF9] border-[#5B7A58] text-[#2B241E]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#5B7A58] shrink-0 mt-0.5" />
          ) : toast.type === 'inbox' ? (
            <Bell className="w-4 h-4 text-[#C85A32] shrink-0 mt-0.5" />
          ) : toast.type === 'info' ? (
            <Clock className="w-4 h-4 text-[#C85A32] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          )}

          <div className="min-w-0 flex-1">
            <p className="leading-snug">{toast.message}</p>
            {toast.subtitle && (
              <p
                className={`text-xs font-medium mt-0.5 ${
                  toast.type === 'error'
                    ? isDark
                      ? 'text-rose-300'
                      : 'text-rose-700'
                    : 'text-[#C85A32]'
                }`}
              >
                {toast.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setToast(null);
            }}
            aria-label="Tutup notifikasi"
            className={`p-0.5 -mr-1 cursor-pointer shrink-0 ${
              isDark
                ? 'text-[#A8A8A8] hover:text-[#F5F5F5]'
                : 'text-[#8F8275] hover:text-[#2B241E]'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <SpotlightTutorialOverlay
        isOpen={
          notomediaTutorialStep !== null &&
          !isPrimaryAdmin &&
          !composerOpen &&
          !moderatingPost &&
          !activeCommentPost
        }
        step={notomediaTutorialStep ? NOTOMEDIA_TUTORIAL_STEPS[notomediaTutorialStep] : null}
        themeVariant={isDark ? 'notomedia-dark' : 'notomedia-light'}
        onNext={handleNotomediaTutorialNext}
        onSkip={handleNotomediaTutorialSkip}
        onDisableForever={handleNotomediaDisableForever}
      />
    </div>
  );
};
