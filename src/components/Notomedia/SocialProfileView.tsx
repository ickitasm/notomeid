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
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { SocialNoteTag, SocialPost, SocialProfile } from '../../types';
import {
  compressAvatarToWebP,
  isSafeImageUrl,
  validateImageFile,
} from '../../lib/imageCompression';
import { PostCard } from './PostCard';
import { StatusEmblemBadge } from '../Common/StatusEmblemBadge';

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
  isDark: boolean;
  onToggleTheme: () => void;
  isAuthorAdmin: (userId?: string | null, username?: string | null) => boolean;
  onUpdateProfile: (input: {
    displayName: string;
    username: string;
    bio: string;
    avatarFile?: File | null;
  }) => Promise<{ success: boolean; profile?: SocialProfile; error?: string }>;
  onToggleLike: (postId: string) => void;
  onOpenComments: (post: SocialPost) => void;
  onDeletePost: (post: SocialPost) => Promise<{ success: boolean; error?: string }>;
  onSaveToNotes: (post: SocialPost) => void;
  onSelectAuthor: (userId: string) => void;
  onSelectTag?: (tag: SocialNoteTag) => void;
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
  isDark,
  onToggleTheme,
  isAuthorAdmin,
  onUpdateProfile,
  onToggleLike,
  onOpenComments,
  onDeletePost,
  onSaveToNotes,
  onSelectAuthor,
  onSelectTag,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
  }, [profile]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const totalAppreciation = posts.reduce((acc, p) => acc + p.likesCount, 0);
  const initials = (profile.displayName || profile.username || 'N').charAt(0).toUpperCase();
  const profileIsPrimaryAdmin = isAuthorAdmin(profile.id, profile.username);

  const openEditSubView = () => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
    setEditError(null);
    onChangeSubView('edit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToOverview = () => {
    if (saving) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
    setEditError(null);
    onChangeSubView('overview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAchievementSubView = () => {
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

  const cardSurface = isDark
    ? 'bg-[#121212] border-[#262626]'
    : 'bg-[#FFFDF9] border-[#E0D7CB]';

  const backButtonClass = `min-h-[40px] px-3 py-1.5 rounded-[2px] border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
    isDark
      ? 'border-[#262626] bg-[#121212] text-[#F5F5F5] hover:border-[#C85A32]'
      : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] hover:border-[#C85A32]'
  }`;

  // Sub-view 1: Dedicated Edit Profile Page
  if (subView === 'edit' && isOwnProfile) {
    return (
      <div className="font-sans space-y-4 pb-28">
        <div>
          <button
            type="button"
            onClick={handleBackToOverview}
            disabled={saving}
            className={backButtonClass}
          >
            <ArrowLeft className="w-4 h-4 text-[#C85A32]" />
            <span>Profil Saya</span>
          </button>
        </div>

        <section className={`border rounded-[2px] overflow-hidden ${cardSurface}`}>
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
                className={`w-20 h-20 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-2xl font-bold shrink-0 ${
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

            {/* Bio */}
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
                  {bio.length}/140
                </span>
              </div>
              <textarea
                id="notomedia-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, 140))}
                maxLength={140}
                rows={3}
                placeholder="Tulis kutipan singkat atau hal yang sedang kamu minati..."
                className={`w-full px-3.5 py-2.5 rounded-[2px] border text-sm focus:outline-hidden focus:border-[#C85A32] resize-none ${
                  isDark
                    ? 'border-[#262626] bg-[#000000] text-[#F5F5F5] placeholder-[#A8A8A8]'
                    : 'border-[#D9CEBF] bg-[#FFFDF9] text-[#2B241E] placeholder-[#8F8275]'
                }`}
              />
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

  // Sub-view 2: Dedicated Achievement Empty-State Sub-Page
  if (subView === 'achievement') {
    return (
      <div className="font-sans space-y-4 pb-28">
        <div>
          <button
            type="button"
            onClick={() => {
              onChangeSubView('overview');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={backButtonClass}
          >
            <ArrowLeft className="w-4 h-4 text-[#C85A32]" />
            <span>{isOwnProfile ? 'Profil Saya' : 'Kembali ke Profil'}</span>
          </button>
        </div>

        <section
          className={`border rounded-[2px] p-8 sm:p-10 text-center space-y-3 ${cardSurface}`}
        >
          <div
            className={`w-12 h-12 mx-auto rounded-[2px] border flex items-center justify-center ${
              isDark
                ? 'border-[#262626] bg-[#000000] text-[#C85A32]'
                : 'border-[#D9CEBF] bg-[#FAF7F2] text-[#C85A32]'
            }`}
          >
            <Trophy className="w-6 h-6" />
          </div>

          <div className="space-y-1">
            <h2
              className={`text-lg font-bold ${
                isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
              }`}
            >
              Pencapaian Anggota
            </h2>
            <p className={`text-xs font-medium ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
              @{profile.username}
            </p>
          </div>

          <p
            className={`text-sm max-w-md mx-auto leading-relaxed ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            Daftar pencapaian segera hadir. Lencana dan tonggak aktivitas komunitas akan tampil
            di halaman ini.
          </p>
        </section>
      </div>
    );
  }

  // Sub-view 3: Default Overview
  return (
    <div className="font-sans space-y-6 pb-28">
      {/* Subtle Top Sync Indicator when Refreshing Own Profile */}
      {refreshing && (
        <div
          className={`flex items-center justify-center gap-2 py-1 text-xs ${
            isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
          }`}
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C85A32]" />
          <span>Menyegarkan Profil...</span>
        </div>
      )}

      {/* Editorial Profile Header Card + Seamlessly Attached Bottom Action Bar */}
      <section className={`border rounded-[2px] overflow-hidden ${cardSurface}`}>
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-4 min-w-0">
            <div
              className={`w-20 h-20 rounded-[2px] overflow-hidden border bg-[#C85A32] text-white flex items-center justify-center text-2xl font-bold shrink-0 ${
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

            <div className="min-w-0 flex-1 space-y-1.5">
              <div>
                <div className="flex items-center gap-1 min-w-0 flex-wrap">
                  <h2
                    className={`text-xl sm:text-2xl font-bold truncate ${
                      isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'
                    }`}
                  >
                    {profile.displayName}
                  </h2>
                  {/* Profile-only Status Emblems: Primary Admin shows BOTH verified + admin badges */}
                  <div className="inline-flex items-center gap-0.5 shrink-0">
                    <StatusEmblemBadge
                      variant="verified"
                      size="sm"
                      forceDark={isDark}
                      forceWarmPaper={!isDark}
                    />
                    {profileIsPrimaryAdmin && (
                      <StatusEmblemBadge
                        variant="admin"
                        size="sm"
                        forceDark={isDark}
                        forceWarmPaper={!isDark}
                      />
                    )}
                  </div>
                </div>
                <p className={`text-sm ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
                  @{profile.username}
                </p>
              </div>

              {profile.bio ? (
                <p
                  className={`text-sm sm:text-[15px] leading-relaxed max-w-xl whitespace-pre-wrap break-words ${
                    isDark ? 'text-[#E0E0E0]' : 'text-[#594E44]'
                  }`}
                >
                  {profile.bio}
                </p>
              ) : (
                <p className={`text-sm italic ${isDark ? 'text-[#A8A8A8]' : 'text-[#8F8275]'}`}>
                  {isOwnProfile
                    ? 'Tambahkan bio singkat untuk memperkenalkan dirimu di Notomedia.'
                    : 'Anggota ini belum menambahkan bio.'}
                </p>
              )}

              <div
                className={`pt-1 flex flex-wrap items-center gap-x-2 text-xs tabular-nums ${
                  isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'
                }`}
              >
                <span>
                  <strong className={isDark ? 'text-[#F5F5F5]' : 'text-[#2B241E]'}>
                    {posts.length}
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
              </div>
            </div>
          </div>
        </div>

        {/* Attached Bottom Action Bar (3 Columns on Own Profile / Full-Width Row on Other Member) */}
        {isOwnProfile ? (
          <div
            className={`grid grid-cols-3 border-t divide-x ${
              isDark ? 'border-[#262626] divide-[#262626]' : 'border-[#EAE2D8] divide-[#EAE2D8]'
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
          <div className={`border-t ${isDark ? 'border-[#262626]' : 'border-[#EAE2D8]'}`}>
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
          </div>
        )}
      </section>

      {/* Member Posts Stream */}
      <section className="space-y-4">
        <div
          className={`flex items-center justify-between border-b pb-2.5 ${
            isDark ? 'border-[#262626]' : 'border-[#D9CEBF]'
          }`}
        >
          <h3
            className={`text-sm font-bold uppercase tracking-wider tabular-nums ${
              isDark ? 'text-[#A8A8A8]' : 'text-[#6F645A]'
            }`}
          >
            Arsip Publikasi ({posts.length})
          </h3>
        </div>

        {loading ? (
          <div
            className={`border rounded-[2px] p-10 text-center text-sm ${
              isDark
                ? 'bg-[#121212] border-[#262626] text-[#A8A8A8]'
                : 'bg-[#FFFDF9] border-[#E0D7CB] text-[#7B6F63]'
            }`}
          >
            Memuat publikasi anggota...
          </div>
        ) : posts.length === 0 ? (
          <div
            className={`border rounded-[2px] p-10 text-center ${
              isDark ? 'bg-[#121212] border-[#262626]' : 'bg-[#FFFDF9] border-[#E0D7CB]'
            }`}
          >
            <p className={`text-sm ${isDark ? 'text-[#A8A8A8]' : 'text-[#7B6F63]'}`}>
              {isOwnProfile
                ? 'Kamu belum menerbitkan foto atau catatan di Notomedia.'
                : 'Anggota ini belum memiliki postingan.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                isDark={isDark}
                onToggleLike={onToggleLike}
                onOpenComments={onOpenComments}
                onDeletePost={onDeletePost}
                onSaveToNotes={onSaveToNotes}
                onSelectAuthor={onSelectAuthor}
                onSelectTag={onSelectTag}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
