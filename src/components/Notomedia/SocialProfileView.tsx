/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Edit3,
  Camera,
  Loader2,
  Trophy,
  Moon,
  Sun,
  RefreshCw,
  Heart,
  MessageSquare,
  Image as ImageIcon,
  Lock,
  Check,
  Layers,
  UserPlus,
  UserCheck,
  Play,
  Bell,
  BellRing,
} from 'lucide-react';
import {
  AchievementBadgeId,
  NotoplayPublicCosmetics,
  SocialAchievementMetrics,
  SocialNoteTag,
  SocialPost,
  SocialProfile,
  ThemeMode,
} from '../../types';
import {
  compressAvatarToWebP,
  isSafeImageUrl,
  validateImageFile,
} from '../../lib/imageCompression';
import {
  getNoteBackgroundOption,
  isNotomediaBotUsername,
  parseNotomediaContent,
  stripNotomediaHtmlToPlainText,
} from '../../lib/notomediaContent';
import {
  ACHIEVEMENT_CATALOG,
  MAX_EQUIPPED_BADGES,
  MAX_SOCIAL_BIO_CHARS,
  getAchievementById,
  getAchievementProgress,
  isBadgeUnlocked,
  parseProfileBioAndBadges,
} from '../../lib/notomediaAchievements';
import { PostCard } from './PostCard';
import { StatusEmblemBadge } from '../Common/StatusEmblemBadge';
import {
  AchievementBadgeIcon,
  AchievementProfileEmblem,
} from './AchievementBadgeVisuals';
import {
  NotoplayAvatarFrame,
  NotoplayMiniBadge,
  NotoplayVirtualPet,
} from './NotoplayCosmetics';

export type SocialProfileSubView = 'overview' | 'edit' | 'achievement';

interface SocialProfileViewProps {
  profile: SocialProfile;
  posts: SocialPost[];
  isOwnProfile: boolean;
  currentUserId?: string;
  loading?: boolean;
  refreshing?: boolean;
  subView: SocialProfileSubView;
  onChangeSubView: (view: SocialProfileSubView) => void;
  selectedPostId: string | null;
  onSelectPost: (postId: string | null) => void;
  selectedBadgeId: AchievementBadgeId | null;
  onSelectBadge: (badgeId: AchievementBadgeId | null) => void;
  achievementMetrics: SocialAchievementMetrics;
  loadingAchievements?: boolean;
  isDark: boolean;
  appTheme?: ThemeMode;
  onToggleTheme: () => void;
  isAuthorAdmin: (userId?: string | null, username?: string | null) => boolean;
  onUpdateProfile: (input: {
    displayName: string;
    username: string;
    bio: string;
    avatarFile?: File | null;
  }) => Promise<{ success: boolean; profile?: SocialProfile; error?: string }>;
  onUpdateEquippedBadges: (
    badges: AchievementBadgeId[]
  ) => Promise<{ success: boolean; equippedBadges?: AchievementBadgeId[]; error?: string }>;
  onShowToast?: (type: 'success' | 'error' | 'info', message: string) => void;
  onToggleLike: (postId: string) => void;
  onVotePoll?: (postId: string, optionIndex: number) => void;
  onOpenComments: (post: SocialPost) => void;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
  showModerationAction?: boolean;
  onModeratePost?: (post: SocialPost) => void;
  onReportPost?: (
    postId: string,
    reason: string
  ) => Promise<{ success: boolean; alreadyReported?: boolean; error?: string }>;
  profilesByUsername?: Record<string, SocialProfile>;
  cosmeticsByUserId?: Record<string, NotoplayPublicCosmetics>;
  isFollowing?: boolean;
  followersCount?: number;
  followingCount?: number;
  onToggleFollow?: () => void;
  botNotifySubscribed?: boolean;
  onToggleBotNotify?: () => void;
}

export const SocialProfileView: React.FC<SocialProfileViewProps> = ({
  profile,
  posts,
  isOwnProfile,
  currentUserId,
  loading = false,
  refreshing = false,
  subView,
  onChangeSubView,
  selectedPostId,
  onSelectPost,
  selectedBadgeId,
  onSelectBadge,
  achievementMetrics,
  loadingAchievements = false,
  isDark,
  appTheme = 'light',
  onToggleTheme,
  isAuthorAdmin,
  onUpdateProfile,
  onUpdateEquippedBadges,
  onShowToast,
  onToggleLike,
  onVotePoll,
  onOpenComments,
  onDeletePost,
  onSaveToNotes,
  onSelectAuthor,
  onSelectTag,
  showModerationAction = false,
  onModeratePost,
  onReportPost,
  profilesByUsername,
  cosmeticsByUserId,
  isFollowing = false,
  followersCount = 0,
  followingCount = 0,
  onToggleFollow,
  botNotifySubscribed = false,
  onToggleBotNotify,
}) => {
  const cleanInitialBio = parseProfileBioAndBadges(profile.bio)
    .cleanBio.slice(0, MAX_SOCIAL_BIO_CHARS);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(cleanInitialBio);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingBadges, setSavingBadges] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [brokenGridImages, setBrokenGridImages] = useState<Record<string, boolean>>({});
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(parseProfileBioAndBadges(profile.bio).cleanBio.slice(0, MAX_SOCIAL_BIO_CHARS));
  }, [profile]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  useEffect(() => {
    if (subView !== 'edit') {
      setAvatarFile(null);
      setAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setEditError(null);
    }
  }, [subView]);

  const parsedProfile = parseProfileBioAndBadges(profile.bio);
  const displayBio = parsedProfile.cleanBio;
  const rawEquippedBadges = (profile.equippedBadges ?? parsedProfile.equippedBadges).slice(
    0,
    MAX_EQUIPPED_BADGES
  );
  const equippedBadges = rawEquippedBadges.filter((badgeId) => {
    const def = getAchievementById(badgeId);
    if (def.category === 'notoplay') {
      return isBadgeUnlocked(badgeId, achievementMetrics);
    }
    return loadingAchievements ? true : isBadgeUnlocked(badgeId, achievementMetrics);
  });

  const totalPostsCount = Math.max(posts.length, achievementMetrics.postsUploaded);
  const totalAppreciation = Math.max(
    posts.reduce((acc, p) => acc + p.likesCount, 0),
    achievementMetrics.likesReceived
  );
  const initials = (profile.displayName || profile.username || 'N').charAt(0).toUpperCase();
  const profileIsPrimaryAdmin = isAuthorAdmin(profile.id, profile.username);
  const isBotProfile = isNotomediaBotUsername(profile.username);

  const openEditSubView = () => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(displayBio.slice(0, MAX_SOCIAL_BIO_CHARS));
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
    setEditError(null);
    onSelectPost(null);
    onSelectBadge(null);
    onChangeSubView('edit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToOverview = () => {
    if (saving) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(displayBio.slice(0, MAX_SOCIAL_BIO_CHARS));
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
    setEditError(null);
    onSelectPost(null);
    onSelectBadge(null);
    onChangeSubView('overview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAchievementSubView = () => {
    onSelectPost(null);
    onSelectBadge(null);
    onChangeSubView('achievement');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const errMsg = validateImageFile(file);
    if (errMsg) {
      setEditError(errMsg);
      return;
    }

    setEditError(null);
    try {
      const compressed = await compressAvatarToWebP(file);
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarFile(file);
      setAvatarPreview(compressed.previewUrl);
    } catch (err: any) {
      setEditError(err?.message || 'Gagal memproses foto profil.');
    } finally {
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setEditError(null);

    const res = await onUpdateProfile({
      displayName,
      username,
      bio,
      avatarFile,
    });

    setSaving(false);
    if (res.success) {
      setAvatarFile(null);
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarPreview(null);
      onChangeSubView('overview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setEditError(res.error || 'Gagal menyimpan profil.');
    }
  };

  const subViewCardSurface = isDark
    ? 'bg-[#000000] border-[#262626]'
    : 'bg-[#FAF7F2] border-[#E0D7CB]';

  // Sub-view 1: Dedicated Edit Profile Page (Back action moved to floating square button at bottom-right)
  if (subView === 'edit' && isOwnProfile) {
    return (
      <div className="font-sans px-4 sm:px-5 py-4 sm:py-5 pb-44 space-y-4">
        <section className={`border rounded-[2px] overflow-hidden ${subViewCardSurface}`}>
          <div
            className={`px-5 py-4 border-b ${
              isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'
            }`}
          >
            <h2
              className={`text-lg font-bold ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              Edit Profil Notomedia
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
              Atur identitas tampilan publikmu di ruang Notomedia
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="p-5 space-y-5">
            {/* Avatar 256x256 WebP Picker */}
            <div className="flex items-center gap-4">
              <div
                className={`w-20 h-20 ${
                  isBotProfile ? 'rounded-full' : 'rounded-[2px]'
                } overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-2xl font-bold shrink-0 ${
                  isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                }`}
              >
                {avatarPreview || isSafeImageUrl(profile.avatarUrl) ? (
                  <img
                    src={avatarPreview || profile.avatarUrl}
                    alt="Pratinjau foto profil"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>

              <div className="space-y-1.5">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className={`min-h-[40px] px-3.5 py-2 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] hover:border-[#C85A32]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32]'
                  }`}
                >
                  <Camera className="w-4 h-4 text-[#C85A32]" />
                  <span>Ganti Foto Profil</span>
                </button>
                <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                  Otomatis dipotong persegi 256×256 WebP.
                </p>
              </div>
            </div>

            {/* Display Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="notomedia-display-name"
                className={`block text-xs font-semibold uppercase tracking-wider ${
                  isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                }`}
              >
                Nama Tampilan
              </label>
              <input
                id="notomedia-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className={`w-full min-h-[44px] px-3.5 py-2 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] ${
                  isDark
                    ? 'border-[#262626] bg-[#000000] text-[#F5F5F5]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E]'
                }`}
              />
            </div>

            {/* Username */}
            <div className="space-y-1.5">
              <label
                htmlFor="notomedia-username"
                className={`block text-xs font-semibold uppercase tracking-wider ${
                  isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                }`}
              >
                Username Unik
              </label>
              <div
                className={`flex items-center rounded-[2px] border focus-within:border-[#C85A32] ${
                  isDark
                    ? 'border-[#262626] bg-[#000000]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9]'
                }`}
              >
                <span
                  className={`pl-3.5 pr-1 text-sm select-none ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                  }`}
                >
                  @
                </span>
                <input
                  id="notomedia-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  maxLength={24}
                  required
                  className={`flex-1 min-h-[44px] pr-3.5 py-2 bg-transparent text-sm focus:outline-hidden ${
                    isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                  }`}
                  placeholder="nama_pengguna"
                />
              </div>
              <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                3–24 karakter: huruf kecil, angka, atau garis bawah (_).
              </p>
            </div>

            {/* Bio (Max 120 chars to leave room for [[badges:...]] inside 140-char DB column) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="notomedia-bio"
                  className={`font-semibold uppercase tracking-wider ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                  }`}
                >
                  Bio Singkat
                </label>
                <span
                  className={`tabular-nums ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'
                  }`}
                >
                  {bio.length}/{MAX_SOCIAL_BIO_CHARS}
                </span>
              </div>
              <textarea
                id="notomedia-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, MAX_SOCIAL_BIO_CHARS))}
                maxLength={MAX_SOCIAL_BIO_CHARS}
                rows={3}
                placeholder="Tulis kutipan singkat atau hal yang sedang kamu minati..."
                className={`w-full px-3.5 py-2.5 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] resize-none ${
                  isDark
                    ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                }`}
              />
              <p className={`text-xs ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                Maksimal {MAX_SOCIAL_BIO_CHARS} karakter.
              </p>
            </div>

            {editError && (
              <div
                className={`p-3 rounded-[2px] border text-xs font-medium ${
                  isDark
                    ? 'border-rose-900/70 bg-rose-950/50 text-rose-300'
                    : 'border-rose-300 bg-rose-50 text-rose-700'
                }`}
              >
                {editError}
              </div>
            )}

            <div
              className={`pt-4 border-t flex items-center justify-end gap-2.5 ${
                isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'
              }`}
            >
              <button
                type="button"
                onClick={handleBackToOverview}
                disabled={saving}
                className={`min-h-[44px] px-4 py-2 rounded-[2px] border text-sm font-medium transition-colors cursor-pointer ${
                  isDark
                    ? 'border-[#262626] text-[#A8A8A8] hover:text-[#F5F5F5] hover:bg-[#1A1A1A]'
                    : 'border-[#D8CEC1] text-[#7B6F63] hover:text-[#2B241E] hover:bg-[#F4ECE3]'
                }`}
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{saving ? 'Menyimpan...' : 'Simpan Profil'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  // Sub-view 2: 10-Badge Achievement List & Single Badge Detail View
  if (subView === 'achievement') {
    const unlockedBadgesCount = ACHIEVEMENT_CATALOG.filter(
      (badge) => getAchievementProgress(badge, achievementMetrics).unlocked
    ).length;
    const selectedBadge = selectedBadgeId ? getAchievementById(selectedBadgeId) : null;

    if (selectedBadge) {
      const progress = getAchievementProgress(selectedBadge, achievementMetrics);
      const isEquipped = equippedBadges.includes(selectedBadge.id);
      const canEquipMore = equippedBadges.length < MAX_EQUIPPED_BADGES;

      const handleToggleEquip = async () => {
        if (!isOwnProfile || savingBadges || !progress.unlocked) return;

        if (!isEquipped && !canEquipMore) {
          onShowToast?.(
            'error',
            `Maksimal ${MAX_EQUIPPED_BADGES} emblem dapat dipasang bersamaan. Lepas salah satu terlebih dahulu.`
          );
          return;
        }

        const nextBadges = isEquipped
          ? equippedBadges.filter((id) => id !== selectedBadge.id)
          : [...equippedBadges, selectedBadge.id];

        setSavingBadges(true);
        const res = await onUpdateEquippedBadges(nextBadges);
        setSavingBadges(false);

        if (res.success) {
          onShowToast?.(
            'success',
            isEquipped
              ? `Emblem ${selectedBadge.title} dilepas dari profil`
              : `Emblem ${selectedBadge.title} dipasang di profil`
          );
        } else if (res.error) {
          onShowToast?.('error', res.error);
        }
      };

      return (
        <div className="font-sans pb-44">
          {/* Top Progress Bar */}
          <div
            className={`px-4 sm:px-5 py-4 border-b space-y-2 ${
              isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
            }`}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-semibold tabular-nums">
              <span className={isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'}>
                Progres Lencana
              </span>
              <span className={progress.unlocked ? 'text-[#C85A32]' : isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                {progress.clampedCurrent}/{progress.target} ({progress.percentage}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={progress.clampedCurrent}
              aria-valuemin={0}
              aria-valuemax={progress.target}
              aria-label={`Progres ${selectedBadge.title}`}
              className={`h-2.5 w-full rounded-full overflow-hidden ${
                isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
              }`}
            >
              <div
                style={{ width: `${progress.percentage}%` }}
                className={`h-full rounded-full transition-all duration-300 ${
                  selectedBadge.id === 'notomee' && progress.unlocked
                    ? 'bg-[#10B981]'
                    : 'bg-[#C85A32]'
                }`}
              />
            </div>
          </div>

          {/* Middle Badge Illustration + Description + Exact Count Status + Owner Toggle */}
          <section
            className={`px-5 sm:px-8 py-10 sm:py-12 border-b text-center flex flex-col items-center ${
              isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
            }`}
          >
            <div
              className={`w-28 h-28 rounded-[2px] border flex items-center justify-center mb-6 ${
                isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
              }`}
            >
              <AchievementBadgeIcon
                badgeId={selectedBadge.id}
                size="lg"
                locked={!progress.unlocked}
              />
            </div>

            <h2
              className={`text-xl sm:text-2xl font-bold tracking-tight ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              {selectedBadge.title}
            </h2>

            <p
              className={`mt-2.5 text-sm sm:text-[15px] max-w-md leading-relaxed ${
                isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'
              }`}
            >
              {selectedBadge.description}
            </p>

            {/* Exact Numeric Status Right Below Description */}
            <p
              className={`mt-3 text-xs sm:text-sm font-semibold tabular-nums ${
                progress.unlocked
                  ? 'text-[#C85A32]'
                  : isDark
                  ? 'text-[#A8A8A8]'
                  : 'text-[#7B6F63]'
              }`}
            >
              {progress.statusText}
            </p>

            {/* Owner-only Equip / Unequip Toggle with 3-Emblem Quota */}
            {isOwnProfile && (
              <div className="mt-8 w-full max-w-xs space-y-2.5">
                <div
                  className={`text-xs font-semibold tabular-nums ${
                    isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
                  }`}
                >
                  Terpasang ({equippedBadges.length}/{MAX_EQUIPPED_BADGES})
                </div>

                {!progress.unlocked ? (
                  <button
                    type="button"
                    disabled
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-[2px] border text-sm font-semibold inline-flex items-center justify-center gap-2 opacity-60 cursor-not-allowed ${
                      isDark
                        ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
                        : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#7B6F63]'
                    }`}
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Belum Terbuka</span>
                  </button>
                ) : isEquipped ? (
                  <button
                    type="button"
                    onClick={() => void handleToggleEquip()}
                    disabled={savingBadges}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-[2px] border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation disabled:opacity-50 ${
                      isDark
                        ? 'border-[#C85A32]/60 bg-[#000000] text-[#F5F5F5] hover:border-[#C85A32] hover:text-[#C85A32]'
                        : 'border-[#C85A32]/60 bg-[#FAF7F2] text-[#2B241E] hover:border-[#C85A32] hover:text-[#C85A32]'
                    }`}
                  >
                    {savingBadges ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#C85A32]" />
                    ) : (
                      <Check className="w-4 h-4 text-[#C85A32]" />
                    )}
                    <span>{savingBadges ? 'Menyimpan...' : 'Lepas'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleToggleEquip()}
                    disabled={savingBadges}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-[2px] bg-[#C85A32] hover:bg-[#B24E29] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
                  >
                    {savingBadges && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{savingBadges ? 'Menyimpan...' : 'Gunakan'}</span>
                  </button>
                )}

                {progress.unlocked && !isEquipped && !canEquipMore && (
                  <p className={`text-xs ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                    Slot emblem penuh ({MAX_EQUIPPED_BADGES}/{MAX_EQUIPPED_BADGES}). Lepas satu emblem lain untuk memasang lencana ini.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      );
    }

    // List View: Clean Emblem : x/10 Header + Tight Vertical Stack Starting from Top Row
    return (
      <div className="font-sans pb-44">
        <div
          className={`px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
            isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
          }`}
        >
          <h2
            className={`text-sm sm:text-base font-bold tracking-tight tabular-nums ${
              isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
            }`}
          >
            Emblem : {unlockedBadgesCount}/{ACHIEVEMENT_CATALOG.length}
          </h2>

          <span
            className={`text-xs font-medium truncate ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
            }`}
          >
            @{profile.username}
          </span>
        </div>

        {loadingAchievements && (
          <div
            className={`px-4 sm:px-5 py-2 border-b flex items-center gap-2 text-xs ${
              isDark
                ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#7B6F63]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
            <span>Memperbarui progres lencana...</span>
          </div>
        )}

        {[
          {
            key: 'notomedia',
            heading: 'Pencapaian Notomedia',
            items: ACHIEVEMENT_CATALOG.filter((b) => b.category !== 'notoplay'),
          },
          {
            key: 'notoplay',
            heading: 'Pencapaian Notoplay',
            items: ACHIEVEMENT_CATALOG.filter((b) => b.category === 'notoplay'),
          },
        ].map((group) => (
          <div key={group.key}>
            <div
              className={`px-4 sm:px-5 py-2 border-b text-[11px] font-bold uppercase tracking-wider ${
                isDark
                  ? 'border-[#262626] bg-[#0A0A0A] text-[#C85A32]'
                  : 'border-[#D9CEBF] bg-[#F2ECE3] text-[#C85A32]'
              }`}
            >
              {group.heading}
            </div>
            <div
              className={`divide-y border-b ${
                isDark
                  ? 'divide-[#262626] border-[#262626] bg-[#000000]'
                  : 'divide-[#D9CEBF] border-[#D9CEBF] bg-[#FAF7F2]'
              }`}
            >
              {group.items.map((badge) => {
                const progress = getAchievementProgress(badge, achievementMetrics);
                const isEquipped = equippedBadges.includes(badge.id);

                return (
                  <button
                    key={badge.id}
                    type="button"
                    onClick={() => {
                      onSelectBadge(badge.id);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-full min-h-[72px] px-4 sm:px-5 py-3.5 flex items-center gap-4 text-left transition-colors cursor-pointer touch-manipulation ${
                      isDark ? 'hover:bg-[#121212]' : 'hover:bg-[#F2ECE3]'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-[2px] border flex items-center justify-center shrink-0 ${
                        isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
                      }`}
                    >
                      <AchievementBadgeIcon
                        badgeId={badge.id}
                        size="md"
                        locked={!progress.unlocked}
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-sm sm:text-[15px] font-bold truncate ${
                              isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                            }`}
                          >
                            {badge.title}
                          </span>
                          {isEquipped && (
                            <span className="text-xs font-semibold text-[#C85A32] shrink-0">
                              · Terpasang
                            </span>
                          )}
                        </div>

                        <span
                          className={`text-xs font-semibold tabular-nums shrink-0 ${
                            progress.unlocked
                              ? 'text-[#C85A32]'
                              : isDark
                              ? 'text-[#A8A8A8]'
                              : 'text-[#6F645A]'
                          }`}
                        >
                          {progress.clampedCurrent}/{progress.target}
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-valuenow={progress.clampedCurrent}
                        aria-valuemin={0}
                        aria-valuemax={progress.target}
                        aria-label={`${badge.title} ${progress.clampedCurrent} dari ${progress.target}`}
                        className={`h-2 w-full rounded-full overflow-hidden ${
                          isDark ? 'bg-[#262626]' : 'bg-[#EAE2D8]'
                        }`}
                      >
                        <div
                          style={{ width: `${progress.percentage}%` }}
                          className={`h-full rounded-full transition-all duration-300 ${
                            badge.id === 'notomee' && progress.unlocked
                              ? 'bg-[#10B981]'
                              : progress.unlocked
                              ? 'bg-[#C85A32]'
                              : isDark
                              ? 'bg-[#737373]'
                              : 'bg-[#A89B8C]'
                          }`}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Sub-view 3A: Single Post Detail Inside Profile Column
  const selectedPost = selectedPostId ? posts.find((p) => p.id === selectedPostId) || null : null;
  if (selectedPost) {
    return (
      <div className="font-sans pb-44">
        <div className={`border-b ${isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'}`}>
          <PostCard
            post={selectedPost}
            currentUserId={currentUserId}
            isDark={isDark}
            appTheme={appTheme}
            enableAutoAudio={true}
            flush
            profilesByUsername={profilesByUsername}
            cosmeticsByUserId={cosmeticsByUserId}
            onToggleLike={onToggleLike}
            onVotePoll={onVotePoll}
            onOpenComments={onOpenComments}
            onDeletePost={onDeletePost}
            onSaveToNotes={onSaveToNotes}
            onSelectAuthor={onSelectAuthor}
            onSelectTag={onSelectTag}
            showModerationAction={showModerationAction}
            onModeratePost={onModeratePost}
            onReportPost={onReportPost}
            onShowToast={onShowToast}
          />
        </div>
      </div>
    );
  }

  // Sub-view 3B: Default Profile Overview + Seamless 2-Column Square Grid
  return (
    <div className="font-sans pb-36">
      {/* Subtle Top Sync Indicator when Refreshing Own Profile */}
      {refreshing && (
        <div
          className={`flex items-center justify-center gap-2 py-2 border-b text-xs ${
            isDark
              ? 'border-[#262626] bg-[#000000] text-[#A8A8A8]'
              : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#7B6F63]'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
          <span>Menyegarkan Profil...</span>
        </div>
      )}

      {/* Flush Editorial Profile Header + Attached Bottom Action Bar */}
      <section
        className={`relative border-b ${
          isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
        }`}
      >
        {(() => {
          const profileCosmetics = cosmeticsByUserId?.[profile.id];
          return (
            <div className="relative p-5 sm:p-6">
              <div className="flex items-start gap-4 min-w-0">
                <NotoplayAvatarFrame
                  frameId={profileCosmetics?.equipped_frame}
                  shape={isBotProfile ? 'circle' : 'square'}
                  size="lg"
                >
                  <div
                    className={`w-20 h-20 ${
                      isBotProfile ? 'rounded-full' : 'rounded-[2px]'
                    } overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-2xl font-bold shrink-0 ${
                      isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
                    }`}
                  >
                    {isSafeImageUrl(profile.avatarUrl) ? (
                      <img
                        src={profile.avatarUrl}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>
                </NotoplayAvatarFrame>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <h2
                        className={`text-xl sm:text-2xl font-bold truncate ${
                          isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                        }`}
                      >
                        {profile.displayName}
                      </h2>
                      {isBotProfile ? (
                        <span className="rounded-[2px] border border-[#C85A32]/50 bg-[#C85A32]/15 text-[#C85A32] text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 shrink-0">
                          BOT
                        </span>
                      ) : (
                        /* Profile-only Emblems: Up to 3 equipped Achievement badges (Notomee replaces default check) + Admin shield */
                        (equippedBadges.length > 0 || profileIsPrimaryAdmin) && (
                          <div className="inline-flex items-center gap-0.5 shrink-0">
                            {equippedBadges.map((badgeId) => (
                              <AchievementProfileEmblem
                                key={badgeId}
                                badgeId={badgeId}
                                isDark={isDark}
                              />
                            ))}
                            {profileIsPrimaryAdmin && (
                              <StatusEmblemBadge
                                variant="admin"
                                size="sm"
                                forceDark={isDark}
                                forceWarmPaper={!isDark}
                              />
                            )}
                          </div>
                        )
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <p className={`text-sm ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                        @{profile.username}
                      </p>
                      <NotoplayMiniBadge
                        badgeId={profileCosmetics?.equipped_mini_badge}
                        size="sm"
                      />
                    </div>
                  </div>

                  {displayBio ? (
                    <p
                      className={`text-sm sm:text-[15px] leading-relaxed max-w-xl whitespace-pre-wrap break-words ${
                        isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'
                      }`}
                    >
                      {displayBio}
                    </p>
                  ) : (
                    <p className={`text-sm italic ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
                      {isOwnProfile
                        ? 'Tambahkan bio singkat untuk memperkenalkan dirimu di Notomedia.'
                        : 'Anggota ini belum menambahkan bio.'}
                    </p>
                  )}

                  <div className="pt-2 flex items-end justify-between gap-3">
                    <div
                      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums ${
                        profileCosmetics?.equipped_pet ? 'sm:pr-14' : ''
                      } ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}
                    >
                      <span>
                        <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                          {totalPostsCount}
                        </strong>{' '}
                        Postingan
                      </span>
                      <span>·</span>
                      <span>
                        <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                          {totalAppreciation}
                        </strong>{' '}
                        Apresiasi diterima
                      </span>
                      <span>·</span>
                      <span>
                        <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                          {followersCount}
                        </strong>{' '}
                        Pengikut
                      </span>
                      <span>·</span>
                      <span>
                        <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                          {followingCount}
                        </strong>{' '}
                        Mengikuti
                      </span>
                    </div>

                    {profileCosmetics?.equipped_pet && (
                      <div className="shrink-0 pl-2 sm:pl-0 sm:absolute sm:right-5 sm:bottom-4">
                        <NotoplayVirtualPet
                          petId={profileCosmetics.equipped_pet}
                          size="sm"
                          isDark={isDark}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Attached Bottom Action Bar (3 Columns on Own Profile / Full-Width Row on Other Member) */}
        {isOwnProfile ? (
          <div
            className={`grid grid-cols-3 border-t divide-x ${
              isDark ? 'border-[#262626] divide-[#262626]' : 'border-[#D9CEBF] divide-[#D9CEBF]'
            }`}
          >
            <button
              type="button"
              onClick={openEditSubView}
              className={`min-h-[46px] px-2 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                isDark
                  ? 'text-[#F5F5F5] hover:bg-[#1A1A1A] hover:text-[#C85A32]'
                  : 'text-[#2B241E] hover:bg-[#FAF7F2] hover:text-[#C85A32]'
              }`}
            >
              <Edit3 className="w-4 h-4 text-[#C85A32] shrink-0" />
              <span className="truncate">Edit Profil</span>
            </button>

            <button
              type="button"
              onClick={openAchievementSubView}
              className={`min-h-[46px] px-2 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                isDark
                  ? 'text-[#F5F5F5] hover:bg-[#1A1A1A] hover:text-[#C85A32]'
                  : 'text-[#2B241E] hover:bg-[#FAF7F2] hover:text-[#C85A32]'
              }`}
            >
              <Trophy className="w-4 h-4 text-[#C85A32] shrink-0" />
              <span className="truncate">Achievement</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
              className={`min-h-[46px] px-2 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                isDark
                  ? 'text-[#F5F5F5] hover:bg-[#1A1A1A] hover:text-[#C85A32]'
                  : 'text-[#2B241E] hover:bg-[#FAF7F2] hover:text-[#C85A32]'
              }`}
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <span className="truncate">Mode Terang</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-[#C85A32] shrink-0" />
                  <span className="truncate">Mode Gelap</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div
            className={`grid ${onToggleFollow ? 'grid-cols-2 divide-x' : 'grid-cols-1'} border-t ${
              isDark ? 'border-[#262626] divide-[#262626]' : 'border-[#D9CEBF] divide-[#D9CEBF]'
            }`}
          >
            {onToggleFollow && (
              <button
                type="button"
                onClick={onToggleFollow}
                aria-pressed={isFollowing}
                className={`w-full min-h-[46px] px-4 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                  isFollowing
                    ? isDark
                      ? 'bg-[#121212] text-[#C85A32] hover:bg-[#1A1A1A]'
                      : 'bg-[#F4ECE3] text-[#C85A32] hover:bg-[#EAE0D3]'
                    : isDark
                    ? 'text-[#F5F5F5] hover:bg-[#1A1A1A] hover:text-[#C85A32]'
                    : 'text-[#2B241E] hover:bg-[#FAF7F2] hover:text-[#C85A32]'
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="w-4 h-4 text-[#C85A32] shrink-0" />
                    <span>Mengikuti</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4 text-[#C85A32] shrink-0" />
                    <span>Ikuti</span>
                  </>
                )}
              </button>
            )}

            {isBotProfile && onToggleBotNotify ? (
              <button
                type="button"
                onClick={onToggleBotNotify}
                aria-pressed={botNotifySubscribed}
                className={`w-full min-h-[46px] px-4 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                  botNotifySubscribed
                    ? isDark
                      ? 'bg-[#121212] text-[#C85A32] hover:bg-[#1A1A1A]'
                      : 'bg-[#F4ECE3] text-[#C85A32] hover:bg-[#EAE0D3]'
                    : isDark
                    ? 'text-[#F5F5F5] hover:bg-[#1A1A1A] hover:text-[#C85A32]'
                    : 'text-[#2B241E] hover:bg-[#FAF7F2] hover:text-[#C85A32]'
                }`}
              >
                {botNotifySubscribed ? (
                  <>
                    <BellRing className="w-4 h-4 text-[#C85A32] shrink-0" />
                    <span>Notifikasi Aktif</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-4 h-4 shrink-0" />
                    <span>Notifikasi</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={openAchievementSubView}
                className={`w-full min-h-[46px] px-4 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                  isDark
                    ? 'text-[#F5F5F5] hover:bg-[#1A1A1A] hover:text-[#C85A32]'
                    : 'text-[#2B241E] hover:bg-[#FAF7F2] hover:text-[#C85A32]'
                }`}
              >
                <Trophy className="w-4 h-4 text-[#C85A32] shrink-0" />
                <span>Lihat Achievement</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Instagram-Style 2-Column Square Post Grid (Directly Beneath Horizontal Divider Line) */}
      <section>
        {loading ? (
          <div
            className={`border-b p-10 text-center text-sm ${
              isDark
                ? 'bg-[#000000] border-[#262626] text-[#A8A8A8]'
                : 'bg-[#FAF7F2] border-[#D9CEBF] text-[#7B6F63]'
            }`}
          >
            Memuat publikasi anggota...
          </div>
        ) : posts.length === 0 ? (
          <div
            className={`border-b p-10 text-center ${
              isDark ? 'bg-[#000000] border-[#262626]' : 'bg-[#FAF7F2] border-[#D9CEBF]'
            }`}
          >
            <p className={`text-sm ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
              {isOwnProfile
                ? 'Kamu belum menerbitkan foto atau catatan di Notomedia.'
                : 'Anggota ini belum memiliki postingan.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2">
            {posts.map((post, idx) => {
              const isPhoto = post.postType === 'photo';
              const parsedPost = parseNotomediaContent(post.content, post.postType);
              const youtubeId = post.youtubeVideoId || parsedPost.embeddedYoutubeVideoId || null;
              const mediaList =
                post.mediaUrls && post.mediaUrls.length > 0
                  ? post.mediaUrls
                  : parsedPost.embeddedMediaUrls.length > 0
                  ? parsedPost.embeddedMediaUrls
                  : post.imageUrl
                  ? [post.imageUrl]
                  : [];
              const thumbUrl = youtubeId
                ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
                : mediaList[0];
              const hasPhoto =
                isPhoto && Boolean(thumbUrl) && (Boolean(youtubeId) || isSafeImageUrl(thumbUrl)) && !brokenGridImages[post.id];
              const parsedNote = !isPhoto ? parsedPost : null;
              const noteBg =
                !isPhoto && parsedNote
                  ? getNoteBackgroundOption(parsedNote.noteBackground)
                  : null;
              const notePlainSnippet = !isPhoto
                ? stripNotomediaHtmlToPlainText(post.content) ||
                  parsedNote?.poll?.question ||
                  'Kartu catatan'
                : '';
              const visibleCommentCount = post.comments.filter(
                (c) =>
                  c.moderationStatus !== 'quarantined' ||
                  Boolean(currentUserId && c.userId === currentUserId)
              ).length;

              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => {
                    onSelectPost(post.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  aria-label={
                    isPhoto
                      ? `Buka postingan ${youtubeId ? 'video YouTube' : 'foto'} ${
                          post.content ? stripNotomediaHtmlToPlainText(post.content).slice(0, 40) : ''
                        }`.trim()
                      : `Buka kartu catatan ${post.noteTag || 'Catatan'}`
                  }
                  className={`group relative aspect-square w-full overflow-hidden text-left cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-[#C85A32] border-b ${
                    idx % 2 === 0 ? 'border-r' : ''
                  } ${
                    isDark
                      ? 'border-[#262626] bg-[#000000]'
                      : 'border-[#D9CEBF] bg-[#FAF7F2]'
                  }`}
                >
                  {isPhoto ? (
                    hasPhoto ? (
                      <>
                        <img
                          src={thumbUrl}
                          alt={
                            post.content
                              ? stripNotomediaHtmlToPlainText(post.content).slice(0, 60)
                              : `${youtubeId ? 'Video YouTube' : 'Foto'} oleh @${profile.username}`
                          }
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          onError={() =>
                            setBrokenGridImages((prev) => ({ ...prev, [post.id]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                        {youtubeId ? (
                          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-[2px] bg-black/80 text-white text-[10px] font-bold inline-flex items-center gap-1 pointer-events-none">
                            <Play className="w-3 h-3 fill-white" />
                            <span>YouTube</span>
                          </span>
                        ) : (
                          mediaList.length > 1 && (
                            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-white text-[10px] font-bold tabular-nums inline-flex items-center gap-1 pointer-events-none">
                              <Layers className="w-3 h-3" />
                              <span>{mediaList.length}</span>
                            </span>
                          )
                        )}
                        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity duration-150 flex items-center justify-center gap-4 text-white text-xs sm:text-sm font-semibold tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <Heart className="w-4 h-4 fill-white" />
                            <span>{post.likesCount}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MessageSquare className="w-4 h-4 fill-white" />
                            <span>{visibleCommentCount}</span>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div
                        className={`w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-center ${
                          isDark ? 'bg-[#0A0A0A] text-[#A8A8A8]' : 'bg-[#FAF7F2] text-[#7B6F63]'
                        }`}
                      >
                        <ImageIcon className="w-6 h-6 opacity-60" />
                        <span className="text-xs">Media tidak dapat dimuat</span>
                      </div>
                    )
                  ) : (
                    <div
                      className={`w-full h-full p-3.5 sm:p-5 flex flex-col justify-between transition-all ${
                        noteBg
                          ? `${noteBg.bgClass} group-hover:brightness-[0.98]`
                          : isDark
                          ? 'bg-[#000000] group-hover:bg-[#121212]'
                          : 'bg-[#FAF7F2] group-hover:bg-[#F2ECE3]'
                      }`}
                    >
                      <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#C85A32] truncate">
                        {post.noteTag || 'Catatan'}
                      </span>

                      <div className="flex-1 flex items-center justify-center py-2 overflow-hidden">
                        <p
                          className={`text-xs sm:text-sm font-medium leading-relaxed text-center line-clamp-4 sm:line-clamp-5 break-words ${
                            noteBg?.isDarkSurface
                              ? 'text-[#FAF7F2]'
                              : noteBg
                              ? 'text-[#2B241E]'
                              : isDark
                              ? 'text-[#F5F5F5]'
                              : 'text-[#2B241E]'
                          }`}
                        >
                          {notePlainSnippet}
                        </p>
                      </div>

                      <div
                        className={`flex items-center justify-center gap-3 text-[11px] tabular-nums opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity duration-150 ${
                          noteBg?.isDarkSurface
                            ? 'text-[#E5DDD2]'
                            : noteBg
                            ? 'text-[#594E44]'
                            : isDark
                            ? 'text-[#A8A8A8]'
                            : 'text-[#7B6F63]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3" />
                          <span>{post.likesCount}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" />
                          <span>{visibleCommentCount}</span>
                        </span>
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
